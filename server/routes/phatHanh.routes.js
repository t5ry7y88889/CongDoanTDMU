/**
 * Publish Routes - Định Tuyến Quản Lý Phát Hành Đa Kênh & Lập Lịch
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 */

const express = require('express');
const router = express.Router();
const kenhTruyenThongController = require('../controllers/kenhTruyenThong.controller');
const zaloBotService = require('../services/dichVuZaloBot.service');
const { requireStaff, requireAdmin, requireRole } = require('../middleware/auth.middleware');

// Chỉ Quản trị viên và Biên tập viên được quyền phát hành thật & điều khiển Bot/Lịch
const requirePublisher = requireRole('admin', 'editor');

// Toàn bộ phân hệ yêu cầu đăng nhập quyền Cán bộ
router.use(requireStaff);

// 1. Cấu hình & Quản lý danh sách tài khoản gửi
router.get('/accounts', kenhTruyenThongController.getAccounts);
router.post('/accounts', requireAdmin, kenhTruyenThongController.saveAccount);
router.delete('/accounts/:channel/:id', requireAdmin, kenhTruyenThongController.deleteAccount);
router.post('/test-connection', requirePublisher, kenhTruyenThongController.testConnection);
router.get('/test-connection', requirePublisher, kenhTruyenThongController.testConnection);

// 2. Xuất bản trực tiếp Zalo & cập nhật liên kết nhóm (chỉ Admin / Biên tập viên)
router.patch('/zalo/group-link', requirePublisher, kenhTruyenThongController.updateZaloGroupLink);
router.post('/zalo', requirePublisher, kenhTruyenThongController.publishZaloDirect);
router.post('/zalo/send-group', requirePublisher, kenhTruyenThongController.publishZaloGroup);

// 3. Zalo Bot Endpoints (xem trạng thái: Staff; quét QR / đăng xuất: Admin & Editor)
router.get('/zalo/bot-status', (req, res) => {
  try {
    const status = zaloBotService.getStatus();
    res.json({ success: true, data: status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/zalo/bot-login-qr', requirePublisher, async (req, res) => {
  try {
    const qrData = await zaloBotService.startQrLogin();
    res.json({ success: true, data: qrData });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/zalo/bot-logout', requirePublisher, (req, res) => {
  try {
    const result = zaloBotService.logout();
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Phát hành đồng thời đa kênh (chỉ Admin / Biên tập viên)
router.post('/now', requirePublisher, kenhTruyenThongController.publishOmnichannelNow);

// 5. Quản lý lập lịch xuất bản
router.get('/schedules', kenhTruyenThongController.getSchedules);
router.post('/schedule', requirePublisher, kenhTruyenThongController.createSchedule);
router.delete('/schedule/:id', requirePublisher, kenhTruyenThongController.cancelSchedule);

module.exports = router;
