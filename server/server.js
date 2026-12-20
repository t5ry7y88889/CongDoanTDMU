require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { loadDB, saveDB } = require('./db');
const { getMssqlPool } = require('./mssql_db');
const { getJwtSecret } = require('./middleware/auth.middleware');

// Fail fast in production if JWT_SECRET is missing or weak.
getJwtSecret();

const triTueNhanTaoRoutes = require('./routes/triTueNhanTao.routes');
const baiVietRoutes = require('./routes/baiViet.routes');
const vanBanRoutes = require('./routes/vanBan.routes');
const phucLoiRoutes = require('./routes/phucLoi.routes');
const baoCaoThongKeRoutes = require('./routes/baoCaoThongKe.routes');
const coCauToChucRoutes = require('./routes/coCauToChuc.routes');
const homThuGopYRoutes = require('./routes/homThuGopY.routes');
const thongKeAdminRoutes = require('./routes/thongKeAdmin.routes');
const phatHanhRoutes = require('./routes/phatHanh.routes');
const bieuMauMauRoutes = require('./routes/bieuMauMau.routes');
const xacThucRoutes = require('./routes/xacThuc.routes');
const binhLuanRoutes = require('./routes/binhLuan.routes');
const heThongRoutes = require('./routes/heThong.routes');
const { startScheduleWorker } = require('./services/dichVuDaKenh.service');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(compression());

const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors(allowedOrigins.length > 0 ? { origin: allowedOrigins, credentials: true } : undefined));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ limit: '25mb', extended: true }));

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
app.use('/api/feedback', (req, res, next) => (req.method === 'POST' ? publicSubmitLimiter(req, res, next) : next()));
app.use('/api/comments', (req, res, next) => (req.method === 'POST' ? publicSubmitLimiter(req, res, next) : next()));

app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

const distDir = path.join(__dirname, '../frontend/dist');
const spaHtml = path.join(distDir, 'index.html');

app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '365d', immutable: true }));
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads'), { maxAge: '7d', etag: true }));
app.use('/Ho_So_Mau_Tu_Lieu', express.static(path.join(__dirname, '../public/Ho_So_Mau_Tu_Lieu'), { maxAge: '1d', etag: true }));
app.use('/images', express.static(path.join(__dirname, '../public/images'), { maxAge: '7d', etag: true }));
app.use('/css', express.static(path.join(__dirname, '../public/css'), { maxAge: '1d', etag: true }));
app.use(express.static(distDir, { etag: true, maxAge: '1h' }));

app.use('/api/ai', triTueNhanTaoRoutes);
app.use('/api/tri-tue-nhan-tao', triTueNhanTaoRoutes);
app.use('/api/articles', baiVietRoutes);
app.use('/api/bai-viet', baiVietRoutes);
app.use('/api/documents', vanBanRoutes);
app.use('/api/van-ban', vanBanRoutes);
app.use('/api/welfare', phucLoiRoutes);
app.use('/api/phuc-loi', phucLoiRoutes);
app.use('/api/monthly-reports', baoCaoThongKeRoutes);
app.use('/api/reports', baoCaoThongKeRoutes);
app.use('/api/bao-cao', baoCaoThongKeRoutes);
app.use('/api/publish', phatHanhRoutes);
app.use('/api/phat-hanh', phatHanhRoutes);
app.use('/api/templates', bieuMauMauRoutes);
app.use('/api/bieu-mau', bieuMauMauRoutes);
app.use('/api/auth', xacThucRoutes);
app.use('/api/xac-thuc', xacThucRoutes);
app.use('/api/comments', binhLuanRoutes);
app.use('/api/binh-luan', binhLuanRoutes);
app.use('/api/bookmarks', (req, res, next) => {
  req.url = '/bookmarks' + req.url;
  xacThucRoutes(req, res, next);
});

app.use('/api', coCauToChucRoutes);
app.use('/api', homThuGopYRoutes);
app.use('/api', thongKeAdminRoutes);
app.use('/api', heThongRoutes);

app.post('/api/generate-article', (req, res, next) => {
  req.url = '/package-stream';
  triTueNhanTaoRoutes(req, res, next);
});

async function runArticleScheduleSweep() {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      try {
        await pool.request().query(`
          UPDATE dbo.ARTICLES
          SET TrangThai = 'published', NgayXuatBan = SYSDATETIME()
          WHERE TrangThai = 'scheduled' AND NgayHenGio IS NOT NULL AND NgayHenGio <= SYSDATETIME()
        `);
      } catch (sqlErr) {
        console.warn('[Lịch hẹn MSSQL] Bỏ qua quét hẹn giờ SQL:', sqlErr.message);
      }
    }

    const db = loadDB();
    const now = new Date();
    let changed = false;

    (db.articles || []).forEach((art) => {
      if (art.status === 'scheduled' && art.scheduledAt && new Date(art.scheduledAt) <= now) {
        console.log(`[Lịch hẹn] Tự động xuất bản bài viết #${art.id}: "${art.title}"`);
        art.status = 'published';
        art.statusName = 'Đã Xuất Bản';
        art.publishedAt = now.toISOString();
        changed = true;
      }

      if (art.assignee_id && art.updatedAt) {
        const diffHours = (now - new Date(art.updatedAt)) / (1000 * 60 * 60);
        if (diffHours >= 24) {
          art.assignee_id = null;
          changed = true;
        }
      }
    });

    if (changed) saveDB(db);
  } catch (err) {
    console.error('[Lịch hẹn] Lỗi quét tự động:', err.message);
  }
}

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return next();
  }
  if (!fs.existsSync(spaHtml)) {
    return res.status(503).type('html').send(
      '<!doctype html><meta charset="utf-8"><title>Công đoàn TDMU - Chưa build giao diện</title>' +
      '<body style="font-family:system-ui,sans-serif;max-width:580px;margin:60px auto;padding:24px;color:#0F172A">' +
      '<h2>Chưa biên dịch giao diện React (`frontend/dist`)</h2>' +
      '<p>Chạy lệnh sau tại thư mục gốc dự án rồi tải lại trang:</p>' +
      '<pre style="background:#0F172A;color:#F8FAFC;padding:12px 16px;border-radius:8px">npm run build</pre>' +
      '</body>'
    );
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  return res.sendFile(spaHtml);
});

function startServer(port = PORT) {
  setInterval(runArticleScheduleSweep, 30000);
  startScheduleWorker();

  return app.listen(port, () => {
    console.log('================================================================');
    console.log('  TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT - CÔNG ĐOÀN CƠ SỞ');
    console.log('  HỆ THỐNG TRUYỀN THÔNG & PHÒNG BIÊN TẬP AI ĐA KÊNH');
    console.log('================================================================');
    console.log(`🌐 Cổng thông tin công đoàn:   http://localhost:${port}`);
    console.log(`⚙️  Phòng biên tập Studio AI:    http://localhost:${port}/admin`);
    console.log('📡 Chế độ CSDL:                 MSSQL Server & JSON Live Backup');
    console.log('🤖 Trợ lý AI tác nhân:          Groq Cloud (Qwen) + Google Gemini Flash');
    console.log('================================================================');
  });
}

if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.startServer = startServer;
