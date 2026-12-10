/**
 * Article Routes - Định Tuyến Quản Lý Bài Báo & Bản Thảo
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 */

const express = require('express');
const router = express.Router();
const baiVietController = require('../controllers/baiViet.controller');
const docExportCtrl = require('../controllers/taiLieuXuatBanAI.controller');
const { requireStaff, requireRole } = require('../middleware/auth.middleware');

// Lấy danh sách bài viết (công khai) & bản thảo (nội bộ ban biên tập)
router.get('/', baiVietController.getAllArticles);
router.get('/drafts', requireStaff, baiVietController.getDrafts);

// Xuất bản tệp Word / PDF từ nội dung bài viết (cán bộ biên tập)
router.post('/export/word', requireStaff, docExportCtrl.exportArticleToWord);
router.post('/export/pdf', requireStaff, docExportCtrl.exportArticleToPdf);

// Chi tiết (công khai), tạo mới / sửa / xóa (cán bộ biên tập)
router.get('/:id', baiVietController.getArticleById);
router.post('/', requireStaff, baiVietController.createArticle);
router.put('/:id', requireStaff, baiVietController.updateArticle);
router.delete('/:id', requireRole('admin', 'editor'), baiVietController.deleteArticle);

// Thẩm định & Phê duyệt bài viết (Admin / Editor / Moderator)
router.post('/:id/review', requireRole('admin', 'editor', 'moderator'), baiVietController.reviewArticle);
router.put('/:id/review', requireRole('admin', 'editor', 'moderator'), baiVietController.reviewArticle);

// Tương tác cảm xúc (công khai)
router.post('/:id/react', baiVietController.reactArticle);

module.exports = router;
