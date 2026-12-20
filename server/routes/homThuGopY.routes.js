const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { loadDB, saveDB } = require('../db');
const { sendFeedbackReplyEmail } = require('../services/dichVuEmail.service');
const { requireStaff } = require('../middleware/auth.middleware');
const {
  getFeedbackFromDb,
  insertFeedbackToDb,
  updateFeedbackInDb,
  deleteFeedbackFromDb,
  getCommentsFromDb,
  insertCommentToDb
} = require('../mssql_db');

function stripVietnamese(str) {
  if (!str) return '';
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

// =========================================================================
// 1. INBOX FEEDBACK (Ý KIẾN & HÒM THƯ GÓP Ý ĐOÀN VIÊN)
// =========================================================================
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
  const targetEmail = recipientEmail || '2424802010319@student.tdmu.edu.vn';

  try {
    const result = await sendFeedbackReplyEmail({
      recipientEmail: targetEmail,
      recipientName: recipientName || 'Quý Thầy/Cô, Đoàn viên',
      feedbackTitle: feedbackTitle || 'Ý kiến đóng góp hoạt động Công đoàn',
      replyContent: replyContent || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một xin chân thành cảm ơn ý kiến đóng góp của Quý Thầy/Cô.',
      responderName: responderName || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một'
    });

    return res.json({
      success: true,
      data: result,
      message: result.message || `Đã chuyển phát email thành công tới ${targetEmail}`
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
    email,
    phone,
    unit: unit || 'Đoàn viên TDMU',
    category: category || 'Góp ý chung',
    title: title.trim(),
    content: content.trim(),
    submitted_at: new Date().toISOString(),
    status: 'pending',
    response: null,
    resolved_by: null,
    resolved_at: null
  };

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
    newFeedback.id = db.inbox_feedback.length ? Math.max(...db.inbox_feedback.map((f) => f.id || 0)) + 1 : 1;
  }
  db.inbox_feedback.unshift(newFeedback);
  saveDB(db);

  return res.json({
    success: true,
    data: newFeedback,
    message: 'Cảm ơn bạn! Ý kiến đã được chuyển trực tiếp đến Ban Chấp Hành Công đoàn.'
  });
});

router.put('/feedback/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { status, response, reply, resolved_by, send_email, email_subject } = req.body;
  const replyContent = (response !== undefined ? response : reply !== undefined ? reply : '').trim();

  try {
    await updateFeedbackInDb(id, { status, response: replyContent, resolved_by });
  } catch (e) {
    console.error('Error updating feedback in MSSQL:', e.message);
  }

  let feedbackItem = null;
  try {
    const list = await getFeedbackFromDb('all', '');
    feedbackItem = (list || []).find((f) => f.id === id);
  } catch {}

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
  } else if (!feedbackItem) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý cần cập nhật!' });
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
    ? `Đã lưu phản hồi vào CSDL và gửi email chính thức thành công tới ${recipientEmail}!`
    : 'Đã lưu phản hồi vào CSDL và cập nhật trạng thái thành công!';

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
  let deletedFromSql = false;
  try {
    deletedFromSql = await deleteFeedbackFromDb(id);
  } catch (e) {
    console.error('Error deleting feedback from MSSQL:', e.message);
  }

  const db = loadDB();
  db.inbox_feedback = db.inbox_feedback || [];
  const idx = db.inbox_feedback.findIndex((f) => f.id === id);
  if (idx >= 0) {
    db.inbox_feedback.splice(idx, 1);
    saveDB(db);
  }

  if (deletedFromSql || idx >= 0) {
    return res.json({ success: true, message: 'Đã xóa ý kiến góp ý thành công!' });
  }

  return res.status(404).json({ success: false, error: 'Không tìm thấy ý kiến góp ý!' });
});

router.get('/inbox-feedback', requireStaff, async (_req, res) => {
  try {
    const list = await getFeedbackFromDb('all', '');
    if (list && list.length > 0) {
      return res.json({ success: true, count: list.length, data: list });
    }
  } catch {}
  const db = loadDB();
  return res.json({ success: true, count: (db.inbox_feedback || []).length, data: db.inbox_feedback || [] });
});

// =========================================================================
// 2. COMMENTS (BÌNH LUẬN BÀI VIẾT)
// =========================================================================
router.get('/comments', async (req, res) => {
  const articleId = req.query.articleId || req.query.article_id;
  try {
    const comments = await getCommentsFromDb(articleId);
    return res.json({ success: true, count: comments.length, data: comments });
  } catch {
    const db = loadDB();
    let comments = db.comments || [];
    if (articleId) comments = comments.filter((c) => String(c.articleId || c.article_id) === String(articleId));
    return res.json({ success: true, count: comments.length, data: comments });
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
    return res.json({ success: true, data: newComment });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/inbox/comments', requireStaff, async (_req, res) => {
  const comments = await getCommentsFromDb();
  return res.json({ success: true, data: comments || [] });
});

module.exports = router;
