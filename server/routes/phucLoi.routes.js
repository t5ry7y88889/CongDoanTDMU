/**
 * ============================================================================
 * ĐỒ ÁN CHUYÊN NGÀNH: CÔNG ĐOÀN ĐH THỦ DẦU MỘT
 * File: server/routes/phucLoi.routes.js
 * Chức năng: Định Tuyến Phân Hệ Phúc Lợi & Chính Sách Chăm Lo Đoàn Viên (Kèm PDF)
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const phucLoiController = require('../controllers/phucLoi.controller');
const { requireStaff } = require('../middleware/auth.middleware');

// 1. Tải tệp PDF/Văn bản chính sách phúc lợi (công khai)
router.get('/download/:id', phucLoiController.downloadWelfareFile);
router.get('/:id/download', phucLoiController.downloadWelfareFile);
router.post('/:id/download', phucLoiController.downloadWelfarePdf);

// 2. CRUD Bài đăng thông báo chính sách phúc lợi kèm PDF (đúng mô hình congdoan.tdmu.edu.vn)
router.get('/:id', phucLoiController.getWelfarePostById);
router.post('/', requireStaff, phucLoiController.createWelfarePost);
router.put('/:id', requireStaff, phucLoiController.updateWelfarePost);
router.delete('/:id', requireStaff, phucLoiController.deleteWelfarePost);

// 5. Danh sách toàn bộ chính sách phúc lợi
router.get('/', phucLoiController.getAllWelfarePrograms);

module.exports = router;
