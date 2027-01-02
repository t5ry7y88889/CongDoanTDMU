const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { loadDB, saveDB } = require('../db');
const { sendFeedbackReplyEmail, sendNewFeedbackAlertEmail } = require('../services/dichVuEmail.service');
const { requireAuth, requireStaff } = require('../middleware/auth.middleware');
const { writeAuditLog, safeParseAuditJson } = require('../services/auditLog.service');
const {
  isMssqlConnected,
  getMssqlPool,
  getFeedbackFromDb,
  insertFeedbackToDb,
  updateFeedbackInDb,
  deleteFeedbackFromDb,
  getUserFeedbackThrottleInfo
} = require('../mssql_db');

const userFeedbackSubmissions = new Map();
const FEEDBACK_COOLDOWN_MS = 30 * 1000;
const FEEDBACK_WINDOW_MS = 10 * 60 * 1000;
const FEEDBACK_MAX_PER_WINDOW = 3;
const PUBLIC_MODERATED_STATUSES = new Set(['approved', 'resolved']);
const VALID_FEEDBACK_STATUSES = new Set(['pending', 'in_progress', 'resolved_internal', 'resolved', 'approved']);
const MAX_FEEDBACK_LENGTHS = {
  title: 200,
  content: 4000,
  phone: 30,
  senderName: 120,
  unit: 150
};

function stripVietnamese(str) {
  if (!str) return '';
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

function parseOptionalBoolean(val) {
  if (val === undefined || val === null) return undefined;
  if (typeof val === 'boolean') return val;
  if (val === 1 || val === '1' || String(val).toLowerCase() === 'true') return true;
  if (val === 0 || val === '0' || String(val).toLowerCase() === 'false') return false;
  return undefined;
}

async function loadFeedbackResolutionMetaMap() {
  const metaMap = new Map();
  try {
    const db = loadDB();
    for (const item of db.inbox_feedback || []) {
      if (!item || item.id == null) continue;
      const resolvedBy = item.resolvedBy || item.resolved_by || null;
      const resolvedAt = item.resolvedAt || item.resolved_at || null;
      if (resolvedBy || resolvedAt) {
        metaMap.set(String(item.id), { resolvedBy, resolvedAt });
      }
    }
  } catch {}

  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (isMssqlConnected() && pool && pool.connected) {
      const res = await pool.request().query(`
        SELECT l.EntityId, l.AfterJson, l.CreatedAt, COALESCE(u.HoTen, l.ActorEmail) AS ActorName
        FROM dbo.AUDIT_LOGS l
        LEFT JOIN dbo.USERS u ON l.ActorUserId = u.UserId
        WHERE l.EntityType = 'feedback' AND l.Action = 'reply'
        ORDER BY l.CreatedAt DESC, l.AuditLogId DESC
      `);
      for (const row of res.recordset || []) {
        const key = String(row.EntityId || '');
        if (!key || metaMap.has(key)) continue;
        const parsed = safeParseAuditJson(row.AfterJson) || {};
        metaMap.set(key, {
          resolvedBy: parsed.resolvedBy || row.ActorName || null,
          resolvedAt: parsed.resolvedAt || row.CreatedAt || null
        });
      }
    }
  } catch {}

  return metaMap;
}

function attachResolutionFields(item, metaMap) {
  if (!item || typeof item !== 'object') return item;
  const meta = metaMap?.get(String(item.id)) || {};
  const statusNorm = String(item.status || item.TrangThai || 'pending').trim().toLowerCase();
  const resolvedBy = item.resolvedBy || item.resolved_by || meta.resolvedBy || null;
  const resolvedAt = item.resolvedAt || item.resolved_at || meta.resolvedAt || null;
  return {
    ...item,
    status: statusNorm,
    isPublic: PUBLIC_MODERATED_STATUSES.has(statusNorm),
    resolvedBy,
    resolvedAt,
    resolved_by: resolvedBy,
    resolved_at: resolvedAt
  };
}

// =========================================================================
// 1. INBOX FEEDBACK (Ý KIẾN & HÒM THƯ GÓP Ý ĐOÀN VIÊN)
// =========================================================================
router.get('/feedback/public', async (_req, res) => {
  try {
    let list = null;
    if (isMssqlConnected()) {
      list = await getFeedbackFromDb('all', '');
    }
    if (!Array.isArray(list)) {
      const db = loadDB();
      list = db.inbox_feedback || [];
    }

    const moderatedOnly = list.filter((f) => {
      const st = String(f.status || f.TrangThai || '').trim().toLowerCase();
      return PUBLIC_MODERATED_STATUSES.has(st);
    });

    const safePublic = moderatedOnly.map((f) => {
      const storedSender = f.sender_name || f.HoTen || '';
      const isAnon = Boolean(f.is_anonymous || f.IsAnonymous || storedSender === 'Đoàn viên ẩn danh');
      return {
        id: f.id,
        sender_name: isAnon ? 'Đoàn viên ẩn danh' : (storedSender || 'Đoàn viên Công đoàn'),
        unit: isAnon ? 'Ẩn danh' : (f.unit || f.DonVi || 'Công đoàn TDMU'),
        is_anonymous: isAnon,
        category: f.category || f.ChuDe || 'Góp ý chung',
        title: f.title || f.TieuDe || '',
        content: f.content || f.NoiDung || '',
        status: f.status || f.TrangThai || 'approved',
        reply: f.reply || f.response || f.TraLoi || '',
        response: f.response || f.reply || f.TraLoi || '',
        submitted_at: f.submitted_at || f.created_at || f.NgayGui || '',
        created_at: f.created_at || f.submitted_at || f.NgayGui || ''
      };
    });
    return res.json({ success: true, count: safePublic.length, data: safePublic });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/feedback', requireStaff, async (req, res) => {
  const { status, search } = req.query;
  const metaMap = await loadFeedbackResolutionMetaMap();
  try {
    const list = await getFeedbackFromDb(status, search);
    if (Array.isArray(list)) {
      const enriched = list.map((f) => attachResolutionFields(f, metaMap));
      return res.json({ success: true, count: enriched.length, data: enriched });
    }
  } catch (err) {
    console.error('MSSQL Feedback Get Error:', err.message);
  }

  const db = loadDB();
  let list = db.inbox_feedback || [];
  if (status && status !== 'all') {
    list = list.filter((f) => String(f.status || '').toLowerCase() === String(status).toLowerCase());
  }
  if (search) {
    const q = stripVietnamese(search.trim());
    list = list.filter(
      (f) =>
        stripVietnamese(f.title).includes(q) ||
        stripVietnamese(f.content).includes(q) ||
        stripVietnamese(f.sender_name).includes(q) ||
        stripVietnamese(f.unit).includes(q) ||
        stripVietnamese(f.category).includes(q)
    );
  }
  const enriched = list.map((f) => attachResolutionFields(f, metaMap));
  return res.json({ success: true, count: enriched.length, data: enriched });
});

router.post('/feedback/send-email', requireStaff, async (req, res) => {
  const { recipientEmail, recipientName, feedbackTitle, replyContent, responderName } = req.body;
  const targetEmail = String(recipientEmail || '').trim();
  if (!targetEmail || !targetEmail.includes('@')) {
    return res.status(400).json({ success: false, error: 'Thiếu địa chỉ email người nhận hợp lệ.' });
  }

  try {
    const result = await sendFeedbackReplyEmail({
      recipientEmail: targetEmail,
      recipientName: recipientName || 'Quý Thầy/Cô, Đoàn viên',
      feedbackTitle: feedbackTitle || 'Ý kiến đóng góp hoạt động Công đoàn',
      replyContent: replyContent || 'Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một cảm ơn ý kiến đóng góp của Quý Thầy/Cô.',
      responderName: responderName || 'Ban Thường vụ Công đoàn Trường Đại học Thủ Dầu Một'
    });

    return res.json({
      success: Boolean(result?.success),
      emailSent: Boolean(result?.success),
      data: result,
      message: result.message
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get(['/feedback/outbox', '/feedback-outbox'], requireStaff, (_req, res) => {
  try {
    const outboxPath = path.join(__dirname, '../data/email_outbox.json');
    if (fs.existsSync(outboxPath)) {
      const logs = JSON.parse(fs.readFileSync(outboxPath, 'utf8') || '[]');
      return res.json({ success: true, count: logs.length, data: logs });
    }
  } catch {}
  return res.json({ success: true, count: 0, data: [] });
});

router.get('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const metaMap = await loadFeedbackResolutionMetaMap();
  try {
    const list = await getFeedbackFromDb('all', '');
    const found = (list || []).find((f) => f.id === id);
    if (found) return res.json({ success: true, data: attachResolutionFields(found, metaMap) });
  } catch {}

  const db = loadDB();
  const item = (db.inbox_feedback || []).find((f) => f.id === id);
  if (!item) return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
  return res.json({ success: true, data: attachResolutionFields(item, metaMap) });
});

router.post('/feedback', requireAuth, async (req, res) => {
  const userId = parseInt(req.user?.id, 10) || 0;
  const throttleKey = userId ? `user:${userId}` : `email:${String(req.user?.email || '').toLowerCase()}`;
  const now = Date.now();
  const recentMem = (userFeedbackSubmissions.get(throttleKey) || []).filter((ts) => now - ts < FEEDBACK_WINDOW_MS);

  if (recentMem.length > 0 && now - recentMem[recentMem.length - 1] < FEEDBACK_COOLDOWN_MS) {
    return res.status(429).json({
      success: false,
      error: 'Bạn vừa gửi góp ý, vui lòng chờ 30 giây trước khi gửi tiếp.'
    });
  }
  if (recentMem.length >= FEEDBACK_MAX_PER_WINDOW) {
    return res.status(429).json({
      success: false,
      error: 'Tài khoản của bạn đã đạt giới hạn 3 lần gửi góp ý trong 10 phút. Vui lòng thử lại sau.'
    });
  }

  if (userId) {
    const dbThrottle = await getUserFeedbackThrottleInfo(userId);
    if (dbThrottle) {
      if (Number(dbThrottle.withinCooldown) > 0) {
        return res.status(429).json({
          success: false,
          error: 'Bạn vừa gửi góp ý, vui lòng chờ 30 giây trước khi gửi tiếp.'
        });
      }
      if (Number(dbThrottle.recentCount) >= FEEDBACK_MAX_PER_WINDOW) {
        return res.status(429).json({
          success: false,
          error: 'Tài khoản của bạn đã đạt giới hạn 3 lần gửi góp ý trong 10 phút. Vui lòng thử lại sau.'
        });
      }
    }
  }

  const rawAnonymous = req.body.is_anonymous ?? req.body.isAnonymous ?? req.body.anonymous;
  const isAnonymous = Boolean(
    rawAnonymous === true || rawAnonymous === 'true' || rawAnonymous === 1 || rawAnonymous === '1'
  );

  const requestedSenderName = String(req.body.sender_name || req.body.senderName || '').trim();
  const authName = String(req.user?.ho_ten || req.user?.name || req.user?.email || 'Đoàn viên TDMU').trim();
  const authEmail = String(req.user?.email || '').trim();
  const authUnit = String(req.user?.unit || req.body.unit || req.body.don_vi || 'Đoàn viên TDMU').trim();
  const phone = String(req.body.phone || req.body.so_dien_thoai || '').trim();
  const category = String(req.body.category || req.body.chuyen_muc || req.body.topic || 'Góp ý chung').trim();
  const title = String(req.body.title || req.body.tieu_de || req.body.subject || '').trim();
  const content = String(req.body.content || req.body.noi_dung || req.body.message || '').trim();

  if (!title || !content) {
    return res.status(400).json({ success: false, error: 'Tiêu đề và nội dung góp ý là bắt buộc' });
  }
  if (title.length > MAX_FEEDBACK_LENGTHS.title) {
    return res.status(400).json({ success: false, error: `Tiêu đề góp ý không được vượt quá ${MAX_FEEDBACK_LENGTHS.title} ký tự.` });
  }
  if (content.length > MAX_FEEDBACK_LENGTHS.content) {
    return res.status(400).json({ success: false, error: `Nội dung góp ý không được vượt quá ${MAX_FEEDBACK_LENGTHS.content} ký tự.` });
  }
  if (phone.length > MAX_FEEDBACK_LENGTHS.phone) {
    return res.status(400).json({ success: false, error: `Số điện thoại không được vượt quá ${MAX_FEEDBACK_LENGTHS.phone} ký tự.` });
  }
  if (requestedSenderName.length > MAX_FEEDBACK_LENGTHS.senderName || authName.length > MAX_FEEDBACK_LENGTHS.senderName) {
    return res.status(400).json({ success: false, error: `Họ tên người gửi không được vượt quá ${MAX_FEEDBACK_LENGTHS.senderName} ký tự.` });
  }
  if (authUnit.length > MAX_FEEDBACK_LENGTHS.unit) {
    return res.status(400).json({ success: false, error: `Tên đơn vị không được vượt quá ${MAX_FEEDBACK_LENGTHS.unit} ký tự.` });
  }

  recentMem.push(now);
  userFeedbackSubmissions.set(throttleKey, recentMem);

  const newFeedback = {
    submitted_by_user_id: userId || null,
    sender_name: authName,
    email: authEmail,
    phone,
    unit: authUnit || 'Đoàn viên TDMU',
    category: category || 'Góp ý chung',
    title,
    content,
    is_anonymous: isAnonymous,
    submitted_at: new Date().toISOString(),
    status: 'pending',
    response: null,
    resolved_by: null,
    resolved_at: null
  };

  if (isMssqlConnected()) {
    try {
      const inserted = await insertFeedbackToDb(newFeedback);
      if (!inserted || !inserted.id) {
        return res.status(500).json({ success: false, error: 'Không thể lưu ý kiến góp ý vào cơ sở dữ liệu.' });
      }
      newFeedback.id = inserted.id;
    } catch (e) {
      console.error('Error inserting feedback into MSSQL:', e.message);
      return res.status(500).json({ success: false, error: 'Lỗi lưu ý kiến góp ý vào cơ sở dữ liệu.' });
    }
  } else {
    const db = loadDB();
    db.inbox_feedback = db.inbox_feedback || [];
    newFeedback.id = db.inbox_feedback.length ? Math.max(...db.inbox_feedback.map((f) => f.id || 0)) + 1 : 1;
    db.inbox_feedback.unshift(newFeedback);
    saveDB(db);
  }

  // Thông báo qua email tới Văn phòng (nếu cấu hình SMTP trong .env) + lưu outbox, không chặn phản hồi người gửi
  let officeNotified = false;
  try {
    const alertRes = await sendNewFeedbackAlertEmail(newFeedback);
    officeNotified = Boolean(alertRes?.success);
  } catch (eMail) {
    console.warn('Lỗi gửi thông báo góp ý mới:', eMail.message);
  }

  return res.json({
    success: true,
    officeEmailSent: officeNotified,
    data: newFeedback,
    message: 'Đã tiếp nhận ý kiến và chuyển tới Hộp thư góp ý Ban Thường vụ Công đoàn.'
  });
});

async function handleFeedbackUpdateOrReply(req, res) {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return res.status(400).json({ success: false, error: 'ID góp ý không hợp lệ.' });
  }

  const {
    status,
    isPublic,
    is_public,
    response,
    reply,
    resolved_by,
    resolvedBy,
    send_email,
    email_subject
  } = req.body || {};

  const replyContent = String(response !== undefined ? response : (reply !== undefined ? reply : '')).trim();
  const requestedStatus = status !== undefined && status !== null && String(status).trim() !== ''
    ? String(status).trim().toLowerCase()
    : null;

  if (requestedStatus && !VALID_FEEDBACK_STATUSES.has(requestedStatus)) {
    return res.status(400).json({
      success: false,
      error: 'Trạng thái góp ý không hợp lệ (chỉ chấp nhận: pending, in_progress, resolved_internal, resolved, approved).'
    });
  }

  const publicFlag = parseOptionalBoolean(isPublic !== undefined ? isPublic : is_public);
  let effectiveStatus = requestedStatus;

  if (publicFlag === false) {
    if (!effectiveStatus || effectiveStatus === 'resolved' || effectiveStatus === 'approved') {
      effectiveStatus = 'resolved_internal';
    }
  } else if (publicFlag === true) {
    if (!effectiveStatus || effectiveStatus === 'resolved_internal') {
      effectiveStatus = 'resolved';
    }
  } else if (!effectiveStatus && replyContent) {
    // Privacy-safe default when neither status nor isPublic is explicitly supplied
    effectiveStatus = 'resolved_internal';
  }

  const actorName = String(
    resolvedBy || resolved_by || req.user?.ho_ten || req.user?.name || req.user?.email || 'Ban Thường vụ Công đoàn'
  ).trim();
  const nowIso = new Date().toISOString();
  const isResolvingStatus = effectiveStatus === 'resolved' || effectiveStatus === 'resolved_internal' || effectiveStatus === 'approved';

  let feedbackItem = null;
  if (isMssqlConnected()) {
    try {
      await updateFeedbackInDb(id, {
        status: effectiveStatus,
        response: replyContent || undefined,
        resolved_by: actorName
      });
      const list = await getFeedbackFromDb('all', '');
      feedbackItem = (list || []).find((f) => f.id === id) || null;
    } catch (e) {
      console.error('Error updating feedback in MSSQL:', e.message);
      return res.status(500).json({ success: false, error: 'Lỗi cập nhật ý kiến góp ý trong cơ sở dữ liệu.' });
    }
    if (!feedbackItem) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý cần cập nhật!' });
    }
  } else {
    const db = loadDB();
    db.inbox_feedback = db.inbox_feedback || [];
    const idx = db.inbox_feedback.findIndex((f) => f.id === id);

    if (idx !== -1) {
      if (effectiveStatus) db.inbox_feedback[idx].status = effectiveStatus;
      if (replyContent) db.inbox_feedback[idx].response = replyContent;
      if (actorName && (replyContent || isResolvingStatus)) {
        db.inbox_feedback[idx].resolved_by = actorName;
        db.inbox_feedback[idx].resolvedBy = actorName;
      }
      if (isResolvingStatus && !db.inbox_feedback[idx].resolved_at) {
        db.inbox_feedback[idx].resolved_at = nowIso;
        db.inbox_feedback[idx].resolvedAt = nowIso;
      }
      saveDB(db);
      feedbackItem = db.inbox_feedback[idx];
    } else {
      return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý cần cập nhật!' });
    }
  }

  const finalStatus = String(feedbackItem.status || effectiveStatus || 'pending').trim().toLowerCase();
  const isNowPublic = PUBLIC_MODERATED_STATUSES.has(finalStatus);
  const resolvedAtValue = feedbackItem.resolvedAt || feedbackItem.resolved_at || (isResolvingStatus ? nowIso : null);
  const resolvedByValue = feedbackItem.resolvedBy || feedbackItem.resolved_by || (isResolvingStatus || replyContent ? actorName : null);

  feedbackItem = {
    ...feedbackItem,
    status: finalStatus,
    isPublic: isNowPublic,
    resolvedBy: resolvedByValue,
    resolvedAt: resolvedAtValue,
    resolved_by: resolvedByValue,
    resolved_at: resolvedAtValue
  };

  writeAuditLog({
    entityType: 'feedback',
    entityId: id,
    action: 'reply',
    actorUser: req.user,
    ipAddress: req.ip,
    afterData: {
      title: feedbackItem.title || '',
      status: finalStatus,
      isPublic: isNowPublic,
      resolvedBy: resolvedByValue,
      resolvedAt: resolvedAtValue
    }
  }).catch(() => {});

  let emailResult = null;
  const recipientEmail = (feedbackItem.email || '').trim();
  const shouldSend = send_email !== false && recipientEmail && recipientEmail.includes('@');

  if (replyContent && shouldSend) {
    try {
      emailResult = await sendFeedbackReplyEmail({
        recipientEmail,
        recipientName: feedbackItem.sender_name || 'Đoàn viên công đoàn',
        feedbackTitle: email_subject || feedbackItem.title || 'Ý kiến đóng góp công đoàn',
        replyContent,
        responderName: resolvedByValue || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một'
      });
    } catch (eMail) {
      console.warn('Lỗi gửi email phản hồi:', eMail.message);
    }
  }

  const visibilityLabel = isNowPublic ? 'và hiển thị công khai' : '(lưu nội bộ, không hiển thị công khai)';
  const successMsg = emailResult?.success
    ? `Đã lưu phản hồi vào CSDL ${visibilityLabel} và gửi email chính thức tới ${recipientEmail}.`
    : (shouldSend && replyContent
      ? `Đã lưu phản hồi vào CSDL ${visibilityLabel} (chưa gửi được email do chưa cấu hình SMTP).`
      : `Đã lưu phản hồi vào CSDL ${visibilityLabel} thành công.`);

  return res.json({
    success: true,
    data: feedbackItem,
    emailResult,
    emailSent: Boolean(emailResult?.success),
    message: successMsg
  });
}

router.put('/feedback/:id', requireStaff, handleFeedbackUpdateOrReply);
router.put('/feedback/:id/reply', requireStaff, handleFeedbackUpdateOrReply);
router.post('/feedback/:id/reply', requireStaff, handleFeedbackUpdateOrReply);

router.delete('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isMssqlConnected()) {
    try {
      const deletedFromSql = await deleteFeedbackFromDb(id);
      if (deletedFromSql) {
        writeAuditLog({
          entityType: 'feedback',
          entityId: id,
          action: 'delete',
          actorUser: req.user,
          ipAddress: req.ip
        }).catch(() => {});
        return res.json({ success: true, message: 'Đã xóa ý kiến góp ý thành công!' });
      }
      return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
    } catch (e) {
      console.error('Error deleting feedback from MSSQL:', e.message);
      return res.status(500).json({ success: false, error: 'Lỗi xóa ý kiến góp ý trong cơ sở dữ liệu.' });
    }
  }

  const db = loadDB();
  db.inbox_feedback = db.inbox_feedback || [];
  const idx = db.inbox_feedback.findIndex((f) => f.id === id);
  if (idx >= 0) {
    db.inbox_feedback.splice(idx, 1);
    saveDB(db);
    writeAuditLog({
      entityType: 'feedback',
      entityId: id,
      action: 'delete',
      actorUser: req.user,
      ipAddress: req.ip
    }).catch(() => {});
    return res.json({ success: true, message: 'Đã xóa ý kiến góp ý thành công!' });
  }

  return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
});

router.get('/inbox-feedback', requireStaff, async (_req, res) => {
  const metaMap = await loadFeedbackResolutionMetaMap();
  if (isMssqlConnected()) {
    try {
      const list = await getFeedbackFromDb('all', '');
      if (Array.isArray(list)) {
        const enriched = list.map((f) => attachResolutionFields(f, metaMap));
        return res.json({ success: true, count: enriched.length, data: enriched });
      }
    } catch (err) {
      console.error('MSSQL Inbox Feedback Get Error:', err.message);
    }
  }
  const db = loadDB();
  const enriched = (db.inbox_feedback || []).map((f) => attachResolutionFields(f, metaMap));
  return res.json({ success: true, count: enriched.length, data: enriched });
});

module.exports = router;
