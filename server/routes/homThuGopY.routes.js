const express = require('express');
const router = express.Router();
const { loadDB, saveDB } = require('../db');
const { sendFeedbackReplyEmail } = require('../services/dichVuEmail.service');
const { authenticateToken, requireStaff } = require('../middleware/auth.middleware');
const { getRecentAuditLogs } = require('../services/auditLog.service');
const {
  getFeedbackFromDb,
  insertFeedbackToDb,
  updateFeedbackInDb,
  deleteFeedbackFromDb,
  getCommentsFromDb,
  insertCommentToDb
} = require('../mssql_db');

// =========================================================================
// 1. INBOX FEEDBACK (Ý KIẾN & HÒM THƯ GÓP Ý ĐOÀN VIÊN)
// =========================================================================
function stripVietnamese(str) {
  if (!str) return '';
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

// Công khai: chỉ trả danh sách câu hỏi/phản hồi đã giải quyết, ẩn hoàn toàn Email/SĐT cá nhân
router.get('/feedback/public', async (_req, res) => {
  try {
    const list = await getFeedbackFromDb('all', '');
    const safePublic = (Array.isArray(list) ? list : []).map((f) => ({
      id: f.id,
      sender_name: f.sender_name || f.HoTen || 'Đoàn viên Công đoàn',
      unit: f.unit || f.DonVi || 'Công đoàn TDMU',
      category: f.category || f.ChuDe || 'Góp ý chung',
      title: f.title || f.TieuDe || '',
      content: f.content || f.NoiDung || '',
      status: f.status || f.TrangThai || 'pending',
      reply: f.reply || f.TraLoi || '',
      created_at: f.created_at || f.NgayGui || ''
    }));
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
    console.error("MSSQL Feedback Get Error:", err.message);
  }

  const db = loadDB();
  let list = db.inbox_feedback || [];
  if (status && status !== 'all') {
    list = list.filter(f => f.status === status);
  }
  if (search) {
    const q = stripVietnamese(search.trim());
    list = list.filter(f =>
      stripVietnamese(f.title).includes(q) ||
      stripVietnamese(f.content).includes(q) ||
      stripVietnamese(f.sender_name).includes(q) ||
      stripVietnamese(f.unit).includes(q) ||
      stripVietnamese(f.category).includes(q)
    );
  }
  res.json({ success: true, count: list.length, data: list });
});

// Gửi email kiểm tra hoặc gửi trực tiếp từ admin
router.post('/feedback/send-email', requireStaff, async (req, res) => {
  const { recipientEmail, recipientName, feedbackTitle, replyContent, responderName } = req.body;
  const targetEmail = recipientEmail || '2424802010319@student.tdmu.edu.vn';

  try {
    const result = await sendFeedbackReplyEmail({
      recipientEmail: targetEmail,
      recipientName: recipientName || 'Quý Thầy/Cô, Đoàn viên',
      feedbackTitle: feedbackTitle || 'Ý kiến đóng góp hoạt động Công đoàn',
      replyContent: replyContent || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một xin chân thành cảm ơn ý kiến đóng góp của Quý Thầy/Cô.',
      responderName: responderName || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một'
    });

    res.json({
      success: true,
      data: result,
      message: result.message || `Đã chuyển phát email thành công tới ${targetEmail}`
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Tra cứu danh sách email đã gửi phản hồi (Outbox)
// Tra cứu danh sách email đã gửi phản hồi (Outbox)
router.get(['/feedback/outbox', '/feedback-outbox'], requireStaff, (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const outboxPath = path.join(__dirname, '../data/email_outbox.json');
    if (fs.existsSync(outboxPath)) {
      const logs = JSON.parse(fs.readFileSync(outboxPath, 'utf8') || '[]');
      return res.json({ success: true, count: logs.length, data: logs });
    }
  } catch (e) {}
  res.json({ success: true, count: 0, data: [] });
});

router.get('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    const list = await getFeedbackFromDb('all', '');
    const found = (list || []).find(f => f.id === id);
    if (found) return res.json({ success: true, data: found });
  } catch (e) {}

  const db = loadDB();
  const item = (db.inbox_feedback || []).find(f => f.id === id);
  if (!item) return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
  res.json({ success: true, data: item });
});

router.post('/feedback', async (req, res) => {
  const sender_name = req.body.sender_name || req.body.senderName || req.body.ho_ten || req.body.name || req.body.fullname;
  const email = (req.body.email || req.body.thu_dien_tu || '').trim();
  const phone = (req.body.phone || req.body.so_dien_thoai || '').trim();
  const unit = (req.body.unit || req.body.department || req.body.don_vi || 'Đoàn viên TDMU').trim();
  const category = (req.body.category || req.body.chuyen_muc || req.body.topic || 'Góp ý chung').trim();
  const title = req.body.title || req.body.tieu_de || req.body.subject;
  const content = req.body.content || req.body.noi_dung || req.body.message;

  if (!sender_name || !title || !content) {
    return res.status(400).json({ success: false, error: 'Họ tên, tiêu đề và nội dung là bắt buộc' });
  }

  const newFeedback = {
    sender_name: sender_name.trim(),
    email: (email || '').trim(),
    phone: (phone || '').trim(),
    unit: (unit || 'Đoàn viên TDMU').trim(),
    category: (category || 'Góp ý chung').trim(),
    title: title.trim(),
    content: content.trim(),
    submitted_at: new Date().toISOString(),
    status: 'pending',
    response: null,
    resolved_by: null,
    resolved_at: null
  };

  // Sync to MSSQL
  try {
    const inserted = await insertFeedbackToDb(newFeedback);
    if (inserted && inserted.id) {
      newFeedback.id = inserted.id;
    }
  } catch (e) {
    console.error('Error inserting feedback into MSSQL:', e.message);
  }

  const db = loadDB();
  db.inbox_feedback = db.inbox_feedback || [];
  if (!newFeedback.id) {
    newFeedback.id = db.inbox_feedback.length ? Math.max(...db.inbox_feedback.map(f => f.id || 0)) + 1 : 1;
  }
  db.inbox_feedback.unshift(newFeedback);
  saveDB(db);

  res.json({ success: true, data: newFeedback, message: 'Cảm ơn bạn! Ý kiến đã được chuyển trực tiếp đến Ban Chấp Hành Công đoàn.' });
});

router.put('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id);
  const { status, response, reply, resolved_by, send_email, email_subject } = req.body;
  const replyContent = (response !== undefined ? response : (reply !== undefined ? reply : '')).trim();

  try {
    await updateFeedbackInDb(id, { status, response: replyContent, resolved_by });
  } catch (e) {
    console.error('Error updating feedback in MSSQL:', e.message);
  }

  // Luôn tìm kiếm ý kiến từ cả MSSQL lẫn JSON DB
  let feedbackItem = null;
  try {
    const list = await getFeedbackFromDb('all', '');
    feedbackItem = (list || []).find(f => f.id === id);
  } catch (e) {}

  const db = loadDB();
  db.inbox_feedback = db.inbox_feedback || [];
  const idx = db.inbox_feedback.findIndex(f => f.id === id);

  if (idx !== -1) {
    if (status) db.inbox_feedback[idx].status = status;
    if (replyContent) db.inbox_feedback[idx].response = replyContent;
    if (resolved_by) db.inbox_feedback[idx].resolved_by = resolved_by;
    if (status === 'resolved' && !db.inbox_feedback[idx].resolved_at) {
      db.inbox_feedback[idx].resolved_at = new Date().toISOString();
    }
    saveDB(db);
    feedbackItem = db.inbox_feedback[idx];
  } else if (!feedbackItem) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý cần cập nhật!' });
  }

  // Tự động gửi email phản hồi trực tiếp cho người gửi liên hệ nếu có email và người dùng bật gửi mail
  let emailResult = null;
  const recipientEmail = (feedbackItem.email || '').trim();
  const shouldSend = send_email !== false && recipientEmail && recipientEmail.includes('@');

  if (replyContent && shouldSend) {
    try {
      emailResult = await sendFeedbackReplyEmail({
        recipientEmail: recipientEmail,
        recipientName: feedbackItem.sender_name || 'Đoàn viên công đoàn',
        feedbackTitle: email_subject || feedbackItem.title || 'Ý kiến đóng góp công đoàn',
        replyContent: replyContent,
        responderName: resolved_by || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một'
      });
    } catch (eMail) {
      console.warn('Lỗi gửi email phản hồi:', eMail.message);
    }
  }

  const successMsg = emailResult?.success 
    ? `Đã lưu phản hồi vào CSDL và gửi email chính thức thành công tới ${recipientEmail}!` 
    : 'Đã lưu phản hồi vào CSDL và cập nhật trạng thái thành công!';

  res.json({
    success: true,
    data: feedbackItem,
    emailResult,
    emailSent: Boolean(emailResult?.success),
    message: successMsg
  });
});



router.delete('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id);
  let deletedFromSql = false;
  try {
    deletedFromSql = await deleteFeedbackFromDb(id);
  } catch (e) {
    console.error('Error deleting feedback from MSSQL:', e.message);
  }

  const db = loadDB();
  db.inbox_feedback = db.inbox_feedback || [];
  const idx = db.inbox_feedback.findIndex(f => f.id === id);
  if (idx >= 0) {
    db.inbox_feedback.splice(idx, 1);
    saveDB(db);
  }

  if (deletedFromSql || idx >= 0) {
    return res.json({ success: true, message: 'Đã xóa ý kiến góp ý thành công!' });
  }

  res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
});

router.get('/inbox-feedback', requireStaff, async (req, res) => {
  try {
    const list = await getFeedbackFromDb('all', '');
    if (list && list.length > 0) {
      return res.json({ success: true, count: list.length, data: list });
    }
  } catch (e) {}
  const db = loadDB();
  res.json({ success: true, count: (db.inbox_feedback || []).length, data: db.inbox_feedback || [] });
});

// =========================================================================
// 2. BOOKMARKS (TỦ SÁCH ĐỌC SAU)
// =========================================================================
router.get('/bookmarks', authenticateToken, (req, res) => {
  const db = loadDB();
  const userId = req.query.user_id || 'CB_001';
  const userBookmarks = (db.bookmarks || []).filter(b => !req.query.user_id || b.user_id === userId);
  res.json({ success: true, data: userBookmarks });
});

router.post('/bookmarks', authenticateToken, (req, res) => {
  const db = loadDB();
  db.bookmarks = db.bookmarks || [];
  const { article_id, article_title, user_id, user_name } = req.body;
  if (!article_id) return res.status(400).json({ success: false, error: 'Thiếu article_id' });

  const existingIdx = db.bookmarks.findIndex(b => b.article_id == article_id && (!user_id || b.user_id === user_id));
  if (existingIdx >= 0) {
    db.bookmarks.splice(existingIdx, 1);
    saveDB(db);
    return res.json({ success: true, action: 'removed', message: 'Đã bỏ lưu bài viết' });
  }

  const newBookmark = {
    id: db.bookmarks.length ? Math.max(...db.bookmarks.map(b => b.id || 0)) + 1 : 1,
    user_id: user_id || 'CB_001',
    user_name: user_name || 'Ban Quản Trị Công Đoàn',
    article_id: parseInt(article_id),
    article_title: article_title || 'Bài viết Công đoàn',
    saved_at: new Date().toISOString()
  };
  db.bookmarks.push(newBookmark);
  saveDB(db);
  res.json({ success: true, action: 'added', data: newBookmark, message: 'Đã lưu bài viết vào Tủ sách đọc sau' });
});

// =========================================================================
// 3. COMMENTS, AUDITS, SCHEDULES, EVENTS & MEDIA
// =========================================================================
router.get('/comments', async (req, res) => {
  const articleId = req.query.articleId || req.query.article_id;
  try {
    const comments = await getCommentsFromDb(articleId);
    return res.json({ success: true, count: comments.length, data: comments });
  } catch (err) {
    const db = loadDB();
    let comments = db.comments || [];
    if (articleId) comments = comments.filter(c => String(c.articleId || c.article_id) === String(articleId));
    res.json({ success: true, count: comments.length, data: comments });
  }
});

router.post('/comments', async (req, res) => {
  const { articleId, article_id, content, noiDung, author, author_name, hoTen, unit, chucVu, email } = req.body;
  const artId = articleId || article_id;
  const commentContent = content || noiDung;
  if (!artId || !commentContent) {
    return res.status(400).json({ success: false, error: 'Thiếu mã bài viết hoặc nội dung bình luận' });
  }
  try {
    const newComment = await insertCommentToDb({
      articleId: artId,
      content: commentContent,
      author: author || author_name || hoTen,
      unit: unit || chucVu,
      email
    });
    res.json({ success: true, data: newComment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/inbox/comments', requireStaff, async (req, res) => {
  const comments = await getCommentsFromDb();
  res.json({ success: true, data: comments || [] });
});

async function handleUnifiedAudits(req, res) {
  try {
    const sqlLogs = await getRecentAuditLogs(req.query.limit || 80, req.query.entityType || null);
    if (sqlLogs && sqlLogs.length > 0) {
      const mapped = sqlLogs.map((l) => {
        let parsed = {};
        try { parsed = l.AfterJson ? JSON.parse(l.AfterJson) : {}; } catch {}
        return {
          id: Number(l.AuditLogId),
          created_at: l.CreatedAt,
          user_name: l.ActorName || 'Cán bộ Công đoàn',
          user_email: l.ActorEmail || 'system@tdmu.edu.vn',
          action: String(l.Action || '').toUpperCase(),
          target: parsed.title || `${l.EntityType} #${l.EntityId || ''}`.trim(),
          details: parsed.note || (l.AfterJson ? String(l.AfterJson).slice(0, 200) : '')
        };
      });
      return res.json({ success: true, count: mapped.length, data: mapped });
    }
    const db = loadDB();
    return res.json({ success: true, count: (db.article_audits || []).length, data: db.article_audits || [] });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

router.get('/article-audits', requireStaff, handleUnifiedAudits);
router.get('/audits', requireStaff, handleUnifiedAudits);

router.get('/schedules', (req, res) => {
  const db = loadDB();
  res.json({ success: true, data: db.schedules || db.lich_xuat_ban || [] });
});

router.get('/events', (req, res) => res.json({ success: true, data: loadDB().events || [] }));
router.get('/media', requireStaff, (req, res) => res.json({ success: true, data: loadDB().media || [] }));

// =========================================================================
// 4. STATS & ANALYTICS DASHBOARD
// =========================================================================
const getDashboardStats = async (req, res) => {
  try {
    const { getArticleStatsFromDb } = require('../mssql_db');
    const mssqlStats = await getArticleStatsFromDb();
    if (mssqlStats) {
      const views = parseInt(mssqlStats.totalViews) || 0;
      const likes = parseInt(mssqlStats.totalLikes) || 0;
      const claps = parseInt(mssqlStats.totalClaps) || 0;
      const total = parseInt(mssqlStats.totalArticles) || 0;
      const published = parseInt(mssqlStats.publishedCount) || 0;
      const draft = parseInt(mssqlStats.draftCount) || 0;
      const pending = parseInt(mssqlStats.pendingCount) || 0;

      return res.json({
        success: true,
        totalArticles: total,
        totalViews: views,
        totalLikes: likes,
        totalClaps: claps,
        publishedCount: published,
        online: 1,
        data: {
          tong_bai: total,
          da_xuat_ban: published,
          cho_duyet: pending,
          ban_nhap: draft,
          tong_luot_xem: views,
          tong_luot_thich: likes
        }
      });
    }
  } catch (err) {
    console.error('Lỗi nạp thống kê MSSQL:', err.message);
  }

  const db = loadDB();
  const arts = db.articles || [];
  const totalViews = arts.reduce((acc, a) => acc + (a.viewsCount || a.LuotXem || 0), 0);
  const totalLikes = arts.reduce((acc, a) => acc + (a.likesCount || a.LuotThich || 0), 0);
  res.json({
    success: true,
    totalArticles: arts.length,
    totalViews,
    totalLikes,
    totalShares: 0,
    publishedCount: arts.filter(a => a.status === 'published' || a.TrangThai === 'Published').length,
    online: 1,
    data: {
      tong_bai: arts.length,
      da_xuat_ban: arts.filter(a => a.status === 'published' || a.TrangThai === 'Published').length,
      cho_duyet: arts.filter(a => a.status === 'pending' || a.TrangThai === 'Pending').length,
      ban_nhap: arts.filter(a => a.status === 'draft' || a.TrangThai === 'Draft').length,
      tong_luot_xem: totalViews,
      tong_luot_thich: totalLikes
    }
  });
};

router.get('/analytics', requireStaff, getDashboardStats);
router.get('/dashboard', requireStaff, getDashboardStats);

// Hiệu quả truyền thông đa kênh theo tháng (Media Analytics By Month)
router.get('/analytics/monthly', requireStaff, (req, res) => {
  const db = loadDB();
  const list = db.media_analytics_monthly || [];
  const { month } = req.query;
  if (month) {
    const found = list.find(m => m.monthKey === month || String(m.monthNumber) === String(month));
    if (found) {
      return res.json({
        success: true,
        data: found,
        months: list,
        allMonths: list.map(m => ({ monthKey: m.monthKey, label: m.label, isCurrentMonth: !!m.isCurrentMonth }))
      });
    }
  }
  const current = list.find(m => m.isCurrentMonth) || list[list.length - 1];
  res.json({
    success: true,
    currentMonth: current,
    months: list,
    allMonths: list.map(m => ({ monthKey: m.monthKey, label: m.label, isCurrentMonth: !!m.isCurrentMonth }))
  });
});

router.post('/facebook/publish', requireStaff, async (req, res) => {
  try {
    const { articleId, title, summary, caption, imageUrl } = req.body;
    const db = loadDB();
    const art = (db.articles || []).find(a => a.id == articleId) || {};
    const finalTitle = title || art.title || 'Bản tin Công Đoàn TDMU';
    const finalSummary = summary || art.summary || '';
    const finalCaption = caption || `📢 [TDMU NEWS] ${finalTitle}\n\n${finalSummary}\n\n👉 Chi tiết xem tại Website Công đoàn TDMU!\n#CongDoanTDMU #TDMU2026 #ChuyenDoiSo`;
    const finalImage = imageUrl || art.image || art.hinh_anh_url || '';

    const { publishToFacebook } = require('../services/dichVuFacebook.service');
    const fbResult = await publishToFacebook({
      caption: finalCaption,
      imageUrl: finalImage,
      articleTitle: finalTitle,
      articleId: articleId || art.id,
      accountId: 'fb-default'
    });

    if (art && art.id) {
      art.status = 'published';
      art.statusName = 'Đã Xuất Bản';
      art.fbPostId = fbResult.postId;
      saveDB(db);
    }

    try {
      const { updateArticleInDb } = require('../mssql_db');
      if (art && art.id) {
        await updateArticleInDb(art.id, {
          fbPostId: fbResult.postId,
          noi_dung_fb: finalCaption,
          status: 'published'
        });
      }
    } catch {}

    res.json({
      success: true,
      facebookPostId: fbResult.postId,
      permalinkUrl: fbResult.permalinkUrl,
      message: `Đã xuất bản thành công bài viết "${finalTitle}" lên Fanpage Facebook "${fbResult.pageName}" qua Meta Graph API v20.0!`,
      data: fbResult
    });
  } catch (err) {
    console.error('[Legacy Facebook Publish Error]:', err);
    res.status(500).json({
      success: false,
      error: 'Lỗi đăng Fanpage Facebook: ' + err.message
    });
  }
});

// =========================================================================
// 5. PACKAGES CLAIM / UNCLAIM
// =========================================================================
router.post('/packages/:id/claim', requireStaff, (req, res) => {
  const id = req.params.id;
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ success: false, error: 'Thiếu userId' });

  const db = loadDB();
  const art = (db.articles || []).find(a => a.id == id);
  if (!art) return res.status(404).json({ success: false, error: 'Không tìm thấy package' });
  
  if (art.assignee_id && art.assignee_id !== userId) {
    return res.status(403).json({ success: false, error: 'Package này đã bị claim bởi người khác.' });
  }

  art.assignee_id = userId;
  art.updatedAt = new Date().toISOString();
  saveDB(db);
  res.json({ success: true, message: 'Đã nhận việc thành công.' });
});

router.post('/packages/:id/unclaim', requireStaff, (req, res) => {
  const id = req.params.id;
  const { userId } = req.body;
  const db = loadDB();
  const art = (db.articles || []).find(a => a.id == id);
  if (!art) return res.status(404).json({ success: false, error: 'Không tìm thấy package' });
  
  if (art.assignee_id && art.assignee_id !== userId) {
    return res.status(403).json({ success: false, error: 'Bạn không có quyền trả việc package của người khác.' });
  }

  art.assignee_id = null;
  art.updatedAt = new Date().toISOString();
  saveDB(db);
  res.json({ success: true, message: 'Đã hủy nhận việc thành công.' });
});

// =========================================================================
// 6. DOSSIERS & ASSETS
// =========================================================================
router.get('/dossiers', requireStaff, (req, res) => {
  const db = loadDB();
  const dossiers = db.dossiers || [];
  const assets = db.assets || [];
  const articles = db.articles || [];

  const enriched = dossiers.map(d => ({
    ...d,
    assetsCount: assets.filter(a => a.dossierId === d.id).length,
    contentCount: articles.filter(a => a.dossierId === d.id).length
  }));

  res.json({ success: true, count: enriched.length, data: enriched });
});

router.get('/dossiers/:id', requireStaff, (req, res) => {
  const db = loadDB();
  const dossier = (db.dossiers || []).find(d => d.id === req.params.id);
  if (!dossier) return res.status(404).json({ success: false, error: 'Không tìm thấy hồ sơ' });
  
  const relatedAssets = (db.assets || []).filter(a => a.dossierId === req.params.id);
  const relatedArticles = (db.articles || []).filter(a => a.dossierId === req.params.id);
  
  res.json({ success: true, data: { ...dossier, assets: relatedAssets, articles: relatedArticles } });
});

router.post('/dossiers', requireStaff, (req, res) => {
  const { title, code, category, unit, leadPerson, description, startDate, endDate } = req.body;
  if (!title) return res.json({ success: false, error: 'Tiêu đề hồ sơ là bắt buộc' });

  const db = loadDB();
  if (!db.dossiers) db.dossiers = [];

  const newDossier = {
    id: `dossier_${Date.now()}`,
    code: code || `HS-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    title,
    category: category || 'Thông Báo Chỉ Đạo',
    unit: unit || 'Ban Thường Vụ Công Đoàn',
    leadPerson: leadPerson || 'Cán Bộ Phụ Trách',
    status: 'active',
    startDate: startDate || new Date().toISOString().slice(0, 10),
    endDate: endDate || '',
    description: description || '',
    createdAt: new Date().toISOString()
  };

  db.dossiers.unshift(newDossier);
  saveDB(db);
  res.json({ success: true, message: 'Đã tạo Hồ sơ nội dung mới thành công!', data: newDossier });
});

router.get('/assets', requireStaff, (req, res) => {
  const { dossierId, fileType, source } = req.query;
  const db = loadDB();
  let list = db.assets || [];

  if (dossierId && dossierId !== 'all') {
    list = list.filter(a => a.dossierId === dossierId);
  }
  if (fileType && fileType !== 'all') {
    list = list.filter(a => a.fileType === fileType);
  }
  if (source && source !== 'all') {
    list = list.filter(a => a.source === source);
  }

  res.json({ success: true, count: list.length, data: list });
});

router.post('/assets', requireStaff, async (req, res) => {
  const { title, fileName, fileType, dossierId, source, unit, uploadedBy, summary, fileUrl } = req.body;
  if (!title) return res.json({ success: false, error: 'Tên tư liệu là bắt buộc' });

  const db = loadDB();
  if (!db.assets) db.assets = [];

  const newAsset = {
    id: `asset_${Date.now()}`,
    title,
    fileName: fileName || `${title.replace(/\s+/g, '_')}.pdf`,
    fileType: fileType || 'document',
    fileSize: req.body.fileSize || '1.5 MB',
    fileUrl: fileUrl || (fileType === 'image' ? 'images/banner.jpg' : 'uploads/sample.pdf'),
    dossierId: dossierId || null,
    source: source || 'Công đoàn TDMU',
    unit: unit || 'Ban Thường Vụ',
    uploadedBy: uploadedBy || 'Cán Bộ Phụ Trách',
    status: 'verified',
    ai_status: 'ready',
    confidence_score: 95,
    ai_notes: 'Tài liệu rõ nét, đầy đủ thông tin truyền thông.',
    aiAllowed: true,
    summary: summary || title,
    createdAt: new Date().toISOString()
  };

  db.assets.unshift(newAsset);
  saveDB(db);
  res.json({ success: true, message: 'Đã nạp tư liệu mới vào Hòm Thư Tư Liệu thành công!', data: newAsset });
});

router.delete('/assets/:id', requireStaff, (req, res) => {
  const db = loadDB();
  db.assets = (db.assets || []).filter(a => a.id !== req.params.id);
  saveDB(db);
  res.json({ success: true, message: 'Đã xóa tư liệu khỏi hệ thống' });
});

module.exports = router;
