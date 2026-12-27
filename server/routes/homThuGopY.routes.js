const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { loadDB, saveDB } = require('../db');
const { sendFeedbackReplyEmail, sendNewFeedbackAlertEmail } = require('../services/dichVuEmail.service');
const { requireAuth, requireStaff } = require('../middleware/auth.middleware');
const {
  isMssqlConnected,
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
const PUBLIC_MODERATED_STATUSES = new Set(['approved', 'replied', 'resolved']);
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
  try {
    const list = await getFeedbackFromDb(status, search);
    if (Array.isArray(list)) {
      return res.json({ success: true, count: list.length, data: list });
    }
  } catch (err) {
    console.error('MSSQL Feedback Get Error:', err.message);
  }

  const db = loadDB();
  let list = db.inbox_feedback || [];
  if (status && status !== 'all') {
    list = list.filter((f) => f.status === status);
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
  return res.json({ success: true, count: list.length, data: list });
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
  try {
    const list = await getFeedbackFromDb('all', '');
    const found = (list || []).find((f) => f.id === id);
    if (found) return res.json({ success: true, data: found });
  } catch {}

  const db = loadDB();
  const item = (db.inbox_feedback || []).find((f) => f.id === id);
  if (!item) return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
  return res.json({ success: true, data: item });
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

router.put('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status, response, reply, resolved_by, send_email, email_subject } = req.body;
  const replyContent = (response !== undefined ? response : reply !== undefined ? reply : '').trim();

  let feedbackItem = null;
  if (isMssqlConnected()) {
    try {
      await updateFeedbackInDb(id, { status, response: replyContent, resolved_by });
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
      if (status) db.inbox_feedback[idx].status = status;
      if (replyContent) db.inbox_feedback[idx].response = replyContent;
      if (resolved_by) db.inbox_feedback[idx].resolved_by = resolved_by;
      if (status === 'resolved' && !db.inbox_feedback[idx].resolved_at) {
        db.inbox_feedback[idx].resolved_at = new Date().toISOString();
      }
      saveDB(db);
      feedbackItem = db.inbox_feedback[idx];
    } else {
      return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý cần cập nhật!' });
    }
  }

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
        responderName: resolved_by || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một'
      });
    } catch (eMail) {
      console.warn('Lỗi gửi email phản hồi:', eMail.message);
    }
  }

  const successMsg = emailResult?.success
    ? `Đã lưu phản hồi vào CSDL và gửi email chính thức tới ${recipientEmail}.`
    : (shouldSend && replyContent
      ? 'Đã lưu phản hồi vào CSDL và hiển thị công khai (chưa gửi được email do chưa cấu hình SMTP).'
      : 'Đã lưu phản hồi vào CSDL và cập nhật trạng thái thành công.');

  return res.json({
    success: true,
    data: feedbackItem,
    emailResult,
    emailSent: Boolean(emailResult?.success),
    message: successMsg
  });
});

router.delete('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isMssqlConnected()) {
    try {
      const deletedFromSql = await deleteFeedbackFromDb(id);
      if (deletedFromSql) {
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
    return res.json({ success: true, message: 'Đã xóa ý kiến góp ý thành công!' });
  }

  return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
});

router.get('/inbox-feedback', requireStaff, async (_req, res) => {
  if (isMssqlConnected()) {
    try {
      const list = await getFeedbackFromDb('all', '');
      if (Array.isArray(list)) {
        return res.json({ success: true, count: list.length, data: list });
      }
    } catch (err) {
      console.error('MSSQL Inbox Feedback Get Error:', err.message);
    }
  }
  const db = loadDB();
  return res.json({ success: true, count: (db.inbox_feedback || []).length, data: db.inbox_feedback || [] });
});

module.exports = router;
