/**
 * Article Routes - Định Tuyến Quản Lý Bài Báo & Bản Thảo
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 */

const express = require('express');
const router = express.Router();
const baiVietController = require('../controllers/baiViet.controller');
const docExportCtrl = require('../controllers/taiLieuXuatBanAI.controller');
const { requireStaff, requireRole, optionalAuth } = require('../middleware/auth.middleware');

// Lấy danh sách bài viết (công khai chỉ nhận bài đã xuất bản; cán bộ xem đầy đủ theo filter)
router.get('/', optionalAuth, baiVietController.getAllArticles);
router.get('/drafts', requireStaff, baiVietController.getDrafts);

// Xuất bản tệp Word / PDF từ nội dung bài viết (cán bộ biên tập)
router.post('/export/word', requireStaff, docExportCtrl.exportArticleToWord);
router.post('/export/pdf', requireStaff, docExportCtrl.exportArticleToPdf);

// Chi tiết (công khai chỉ xem bài đã xuất bản; cán bộ xem cả bản thảo), tạo mới / sửa / xóa (cán bộ biên tập)
router.get('/:id', optionalAuth, baiVietController.getArticleById);
router.post('/', requireStaff, baiVietController.createArticle);
router.put('/:id', requireStaff, baiVietController.updateArticle);
router.post('/:id/restore', requireRole('admin', 'editor'), baiVietController.restoreArticle);
router.delete('/:id', requireRole('admin', 'editor'), baiVietController.deleteArticle);

// Thẩm định & Phê duyệt bài viết (Admin / Editor / Moderator)
router.post('/:id/review', requireRole('admin', 'editor', 'moderator'), baiVietController.reviewArticle);
router.put('/:id/review', requireRole('admin', 'editor', 'moderator'), baiVietController.reviewArticle);

// Tương tác cảm xúc (công khai)
router.post('/:id/react', baiVietController.reactArticle);

module.exports = router;
