/**
 * ============================================================================
 * ĐỒ ÁN CHUYÊN NGÀNH: XÂY DỰNG WEBSITE TRUYỀN THÔNG CÔNG ĐOÀN ĐH THỦ DẦU MỘT
 * TÍCH HỢP TRÍ TUỆ NHÂN TẠO (AI) HỖ TRỢ TẠO VÀ ĐĂNG TẢI NỘI DUNG ĐA KÊNH
 * ============================================================================
 * File: server/server.js
 * Chức năng: Khởi động máy chủ Express Backend, đăng ký các Middleware,
 *            kết nối Cơ sở dữ liệu và ánh xạ toàn bộ API của 11 phân hệ.
 * ============================================================================
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const express = require('express');
const path = require('path');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { loadDB, saveDB } = require('./db');
const { getJwtSecret } = require('./middleware/auth.middleware');

// Kiểm tra sớm khóa JWT (fail-fast ở production nếu thiếu)
getJwtSecret();

// Khởi tạo các Route phân hệ chức năng (Đã chuẩn hóa danh xưng tiếng Việt)
const triTueNhanTaoRoutes = require('./routes/triTueNhanTao.routes');
const baiVietRoutes = require('./routes/baiViet.routes');
const vanBanRoutes = require('./routes/vanBan.routes');
const phucLoiRoutes = require('./routes/phucLoi.routes');
const baoCaoThongKeRoutes = require('./routes/baoCaoThongKe.routes');
const coCauToChucRoutes = require('./routes/coCauToChuc.routes');
const homThuGopYRoutes = require('./routes/homThuGopY.routes');
const phatHanhRoutes = require('./routes/phatHanh.routes');
const bieuMauMauRoutes = require('./routes/bieuMauMau.routes');
const xacThucRoutes = require('./routes/xacThuc.routes');
const binhLuanRoutes = require('./routes/binhLuan.routes');
const heThongRoutes = require('./routes/heThong.routes');

const app = express();
const PORT = process.env.PORT || 3001;

// 1. Cấu hình Middleware bảo mật, nén HTTP & giới hạn tải
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: false, // Cho phép CDN Bootstrap/Fonts/CKEditor hiện tại; sẽ siết CSP ở Phase 3
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(compression());
const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors(allowedOrigins.length > 0 ? { origin: allowedOrigins, credentials: true } : undefined));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ limit: '25mb', extended: true }));

// Giới hạn tốc độ (Rate Limiting) cho các nhóm API nhạy cảm
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều yêu cầu xác thực, vui lòng thử lại sau 15 phút.' }
});
const aiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều yêu cầu AI trong thời gian ngắn, vui lòng đợi giây lát.' }
});
const publicSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn đã gửi quá nhiều lần, vui lòng thử lại sau ít phút.' }
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/xac-thuc/login', authLimiter);
app.use('/api/xac-thuc/register', authLimiter);
app.use('/api/ai', aiLimiter);
app.use('/api/tri-tue-nhan-tao', aiLimiter);
app.use('/api/feedback', (req, res, next) => req.method === 'POST' ? publicSubmitLimiter(req, res, next) : next());
app.use('/api/comments', (req, res, next) => req.method === 'POST' ? publicSubmitLimiter(req, res, next) : next());

// Chống lưu bộ nhớ đệm riêng cho /api/* để dữ liệu luôn là thời gian thực
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// 2. Phục vụ tài nguyên tĩnh với Cache-Control tối ưu tốc độ tải trang
app.use('/assets', express.static(path.join(__dirname, '../frontend/dist/assets'), { maxAge: '365d', immutable: true }));
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads'), { maxAge: '7d', etag: true }));
app.use('/Ho_So_Mau_Tu_Lieu', express.static(path.join(__dirname, '../public/Ho_So_Mau_Tu_Lieu'), { maxAge: '1d', etag: true }));
app.use('/images', express.static(path.join(__dirname, '../public/images'), { maxAge: '7d', etag: true }));
app.use('/css', express.static(path.join(__dirname, '../public/css'), { maxAge: '1d', etag: true }));
app.use(express.static(path.join(__dirname, '../frontend/dist'), { etag: true, maxAge: '1h' }));

// Đường dẫn file bundle React SPA
const spaHtml = path.join(__dirname, '../frontend/dist/index.html');

// 4. Đăng ký các Endpoint API chính thức
app.use('/api/ai', triTueNhanTaoRoutes); app.use('/api/tri-tue-nhan-tao', triTueNhanTaoRoutes);
app.use('/api/articles', baiVietRoutes); app.use('/api/bai-viet', baiVietRoutes);
app.use('/api/documents', vanBanRoutes); app.use('/api/van-ban', vanBanRoutes);
app.use('/api/welfare', phucLoiRoutes);
app.use('/api/phuc-loi', phucLoiRoutes);
app.use('/api/monthly-reports', baoCaoThongKeRoutes);
app.use('/api/reports', baoCaoThongKeRoutes); app.use('/api/bao-cao', baoCaoThongKeRoutes);
app.use('/api/publish', phatHanhRoutes); app.use('/api/phat-hanh', phatHanhRoutes);
app.use('/api/templates', bieuMauMauRoutes); app.use('/api/bieu-mau', bieuMauMauRoutes);
app.use('/api/auth', xacThucRoutes); app.use('/api/xac-thuc', xacThucRoutes);
app.use('/api/comments', binhLuanRoutes); app.use('/api/binh-luan', binhLuanRoutes);
app.use('/api/bookmarks', (req, res, next) => {
  req.url = '/bookmarks' + req.url;
  xacThucRoutes(req, res, next);
});

// Ánh xạ các phân hệ Tổ chức, Nhân sự, Góp ý, Phản hồi
app.use('/api', coCauToChucRoutes);
app.use('/api', homThuGopYRoutes);
app.use('/api', heThongRoutes);

// Tương thích ngược endpoint tạo bài viết
app.post('/api/generate-article', (req, res, next) => {
  req.url = '/package-stream';
  triTueNhanTaoRoutes(req, res, next);
});

// 5. Tác vụ ngầm: Tự động phát hành bài viết theo lịch hẹn
setInterval(() => {
  try {
    const db = loadDB();
    const now = new Date();
    let changed = false;

    (db.articles || []).forEach(art => {
      if (art.status === 'scheduled' && art.scheduledAt) {
        const scheduledTime = new Date(art.scheduledAt);
        if (scheduledTime <= now) {
          console.log(`[Lịch hẹn] Tự động xuất bản bài viết #${art.id}: "${art.title}"`);
          art.status = 'published';
          art.statusName = 'Đã Xuất Bản';
          art.publishedAt = now.toISOString();
          changed = true;
        }
      }

      if (art.assignee_id && art.updatedAt) {
        const lastUpdate = new Date(art.updatedAt);
        const diffHours = (now - lastUpdate) / (1000 * 60 * 60);
        if (diffHours >= 24) {
          art.assignee_id = null;
          changed = true;
        }
      }
    });

    if (changed) {
      saveDB(db);
    }
  } catch (err) {
    console.error('[Lịch hẹn] Lỗi quét tự động:', err.message);
  }
}, 30000);

// Khởi chạy bộ lập lịch phát hành đa kênh (Fanpage Facebook & Zalo OA)
const { startScheduleWorker } = require('./services/dichVuDaKenh.service');
startScheduleWorker();

// 6. Toàn bộ các trang người dùng và quản trị được điều hướng qua React Single Page Application (SPA)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return next();
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.sendFile(spaHtml);
});

// 7. Khởi động lắng nghe máy chủ
app.listen(PORT, () => {
  console.log(`================================================================`);
  console.log(`  TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT - CÔNG ĐOÀN CƠ SỞ`);
  console.log(`  HỆ THỐNG TRUYỀN THÔNG & PHÒNG BIÊN TẬP AI ĐA KÊNH`);
  console.log(`================================================================`);
  console.log(`🌐 Cổng thông tin công đoàn:   http://localhost:${PORT}`);
  console.log(`⚙️  Phòng biên tập Studio AI:    http://localhost:${PORT}/admin.html`);
  console.log(`📡 Chế độ CSDL:                 MSSQL Server & JSON Live Backup`);
  console.log(`🤖 Trợ lý AI tác nhân:          Groq Cloud (Qwen) + Google Gemini Flash`);
  console.log(`🚀 Hệ thống đã sẵn sàng cho buổi báo cáo / nghiệm thu đồ án!`);
  console.log(`================================================================`);
});

module.exports = app;
