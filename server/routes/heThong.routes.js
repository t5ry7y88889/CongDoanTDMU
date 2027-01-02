/**
 * Hệ Thống Routes - Quản Trị Cấu Hình Hệ Thống, Banners, Thông Báo Nhanh & Lượt Xem Thực
 * Công Đoàn Trường Đại Học Thủ Dầu Một
 */

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const {
  getBannersFromDb,
  insertBannerToDb,
  updateBannerInDb,
  deleteBannerFromDb,
  getSiteSettingsFromDb,
  updateSiteSettingsInDb,
  getQuickNoticesFromDb,
  insertQuickNoticeToDb,
  updateQuickNoticeInDb,
  deleteQuickNoticeFromDb,
  getExternalLinksFromDb,
  insertExternalLinkToDb,
  updateExternalLinkInDb,
  deleteExternalLinkFromDb,
  getCategoriesFromDb,
  insertCategoryToDb,
  updateCategoryInDb,
  deleteCategoryFromDb,
  getArticleStatsFromDb,
  getArticlesFromDb
} = require('../mssql_db');
const { resolveThumbUrl } = require('../utils/thumbResolver.util');
const { getJwtSecret, requireStaff, requireAdmin, requireRole } = require('../middleware/auth.middleware');
const { writeAuditLog, getRecentAuditLogs, formatAuditEntry } = require('../services/auditLog.service');
const { registerMediaAsset, listMediaAssets, deleteMediaAsset } = require('../services/mediaAssets.service');
const { getMssqlPool } = require('../mssql_db');

function resolveOptionalUserId(req) {
  if (req.user && req.user.id) return parseInt(req.user.id) || null;
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(authHeader.slice(7), getJwtSecret());
      if (decoded && decoded.id) return parseInt(decoded.id) || null;
    } catch { /* ignore invalid jwt */ }
  }
  return null;
}

function detectSafeRasterImageExt(buffer) {
  if (!buffer || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) return '.png';
  // GIF: GIF87a / GIF89a
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return '.gif';
  // WEBP: RIFF....WEBP
  if (
    buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
    buffer.slice(8, 12).toString('ascii') === 'WEBP'
  ) return '.webp';
  return null;
}

function isAllowedProxyHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) {
    return false;
  }
  return (
    host === 'tdmu.edu.vn' ||
    host.endsWith('.tdmu.edu.vn') ||
    host.endsWith('.fbcdn.net')
  );
}

// =========================================================================
// REAL-TIME ONLINE VISITOR TRACKER (SLIDING 5-MINUTE WINDOW)
// =========================================================================
const activeVisitors = new Map(); // sessionId / ip -> timestamp

function trackVisitor(req) {
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const sessionId = req.headers['x-session-id'] || req.query.session_id || ip;
  activeVisitors.set(sessionId, Date.now());
  // Giới hạn kích thước Map trong RAM tránh memory leak khi có bot scan
  if (activeVisitors.size > 10000) {
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [k, ts] of activeVisitors.entries()) {
      if (ts < cutoff) activeVisitors.delete(k);
    }
  }
}

// =========================================================================
// 0. HEALTHZ / READYZ & SYSTEM AUDIT LOGS (SRE / ENTERPRISE OBSERVABILITY)
// =========================================================================
router.get('/healthz', (_req, res) => {
  res.json({
    status: 'ok',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

router.get('/readyz', async (_req, res) => {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (!pool || !pool.connected) {
      return res.status(503).json({
        status: 'degraded',
        db: 'disconnected',
        mode: 'json_fallback',
        timestamp: new Date().toISOString()
      });
    }
    const check = await pool.request().query(`
      SELECT
        DB_NAME() AS dbName,
        (SELECT COUNT(*) FROM dbo.SCHEMA_MIGRATIONS) AS appliedMigrations,
        (SELECT COUNT(*) FROM dbo.AI_RUNS) AS aiRunsCount
    `);
    return res.json({
      status: 'ready',
      db: 'mssql_connected',
      details: check.recordset?.[0] || {},
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(503).json({
      status: 'error',
      db: 'query_failed',
      error: err.message
    });
  }
});

router.get('/audit-logs', requireAdmin, async (req, res) => {
  try {
    const rawLogs = await getRecentAuditLogs({
      limit: req.query.limit || 100,
      entityType: req.query.entityType || null,
      action: req.query.action || null,
      q: req.query.q || null,
      from: req.query.from || null,
      to: req.query.to || null
    });
    const logs = rawLogs.map((l) => ({
      ...l,
      ...formatAuditEntry(l)
    }));
    res.json({ success: true, count: logs.length, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/media-assets', requireStaff, async (req, res) => {
  try {
    const assets = await listMediaAssets(req.query.limit || 120, req.query.q || '');
    res.json({ success: true, count: assets.length, data: assets });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/media-assets/:id', requireRole('admin', 'editor'), async (req, res) => {
  try {
    const result = await deleteMediaAsset(req.params.id);
    if (result.inUse) {
      return res.status(409).json({
        success: false,
        inUse: true,
        message: result.message || 'Ảnh đang được sử dụng trên cổng thông tin, không thể xóa.'
      });
    }
    if (!result.deleted) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy tài nguyên ảnh để xóa.'
      });
    }
    writeAuditLog({
      entityType: 'media_asset',
      entityId: req.params.id,
      action: 'delete',
      actorUser: req.user,
      ipAddress: req.ip,
      beforeData: result.asset
    }).catch(() => {});
    res.json({ success: true, message: 'Đã xóa tài nguyên ảnh thành công', data: result.asset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

function getLiveOnlineCount() {
  const now = Date.now();
  const fiveMinAgo = now - 5 * 60 * 1000;
  for (const [id, lastSeen] of activeVisitors.entries()) {
    if (lastSeen < fiveMinAgo) {
      activeVisitors.delete(id);
    }
  }
  return Math.max(1, activeVisitors.size);
}

// Middleware ghi nhận mọi truy cập vào API để cập nhật người online thật
router.use((req, res, next) => {
  trackVisitor(req);
  next();
});

// =========================================================================
// 1. STATS & HEARTBEAT PING (REAL-TIME VIEWS & ONLINE COUNT)
// =========================================================================
router.get(['/stats', '/stats/realtime', '/stats/live'], async (req, res) => {
  try {
    const liveOnline = getLiveOnlineCount();
    const settings = await getSiteSettingsFromDb();
    const offset = parseInt(settings.totalViewsOffset) || 0;

    let totalArticles = 0;
    let publishedCount = 0;
    let totalViews = 0;
    let totalLikes = 0;
    let totalClaps = 0;

    const mssqlStats = await getArticleStatsFromDb();
    if (mssqlStats && mssqlStats.totalArticles > 0) {
      totalArticles = parseInt(mssqlStats.totalArticles) || 0;
      publishedCount = parseInt(mssqlStats.publishedCount) || 0;
      totalViews = (parseInt(mssqlStats.totalViews) || 0) + offset;
      totalLikes = parseInt(mssqlStats.totalLikes) || 0;
      totalClaps = parseInt(mssqlStats.totalClaps) || 0;
    } else {
      const articles = await getArticlesFromDb('all', 'all');
      totalArticles = articles.length;
      publishedCount = articles.filter(a => a.status === 'published').length;
      const articleViewsSum = articles.reduce((acc, a) => acc + (parseInt(a.viewsCount || a.LuotXem || 0)), 0);
      totalViews = articleViewsSum + offset;
      totalLikes = articles.reduce((acc, a) => acc + (parseInt(a.likesCount || a.LuotThich || 0)), 0);
      totalClaps = articles.reduce((acc, a) => acc + (parseInt(a.clapsCount || a.LuotVoTay || 0)), 0);
    }

    res.json({
      success: true,
      online: liveOnline,
      totalViews,
      totalArticles,
      publishedCount,
      totalLikes,
      totalClaps,
      data: {
        tong_bai: totalArticles,
        da_xuat_ban: publishedCount,
        tong_luot_xem: totalViews,
        tong_luot_thich: totalLikes,
        dang_truc_tuyen: liveOnline
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/stats/ping', (req, res) => {
  trackVisitor(req);
  res.json({ success: true, online: getLiveOnlineCount() });
});

function isAllRequested(req) {
  return req.query.all === 'true' || req.query.all === '1';
}

// =========================================================================
// 2. BANNERS CRUD
// =========================================================================
router.get('/banners', async (req, res) => {
  try {
    const onlyActive = !isAllRequested(req);
    const list = await getBannersFromDb(onlyActive);
    const enriched = list.map((b) => {
      const img = b.image || b.HinhAnhUrl;
      const thumbImage = resolveThumbUrl(img);
      return thumbImage && thumbImage !== img ? { ...b, thumbImage } : b;
    });
    res.json({ success: true, count: enriched.length, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/banners', requireStaff, async (req, res) => {
  try {
    const updatedBy = resolveOptionalUserId(req);
    const item = await insertBannerToDb({ ...req.body, updatedBy });
    writeAuditLog({
      entityType: 'banner',
      entityId: item?.id ?? null,
      action: 'create',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        title: item?.title || req.body?.title || '',
        linkUrl: item?.linkUrl || req.body?.linkUrl || '',
        orderIndex: item?.orderIndex ?? req.body?.orderIndex ?? 1,
        isActive: item?.isActive !== undefined ? Boolean(item.isActive) : true
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã thêm banner thành công', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/banners/:id', requireStaff, async (req, res) => {
  try {
    const updatedBy = resolveOptionalUserId(req);
    const updated = await updateBannerInDb(req.params.id, { ...req.body, updatedBy });
    writeAuditLog({
      entityType: 'banner',
      entityId: req.params.id,
      action: 'update',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        title: updated?.title || req.body?.title || '',
        linkUrl: updated?.linkUrl || req.body?.linkUrl || '',
        orderIndex: updated?.orderIndex ?? req.body?.orderIndex,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : updated?.isActive
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã cập nhật banner', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/banners/:id', requireStaff, async (req, res) => {
  try {
    await deleteBannerFromDb(req.params.id);
    writeAuditLog({
      entityType: 'banner',
      entityId: req.params.id,
      action: 'delete',
      actorUser: req.user,
      ipAddress: req.ip
    }).catch(() => {});
    res.json({ success: true, message: 'Đã xóa banner' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// 3. SITE SETTINGS (HEADER, FOOTER, CONTACT)
// =========================================================================
const SENSITIVE_SETTING_KEY_RE = /api.?key|token|secret|password|cloudflare|gemini|groq|fal|smtp/i;

function stripSensitiveSettings(settings) {
  if (!settings || typeof settings !== 'object') return {};
  const sanitized = {};
  for (const [key, value] of Object.entries(settings)) {
    if (SENSITIVE_SETTING_KEY_RE.test(key)) continue;
    sanitized[key] = value;
  }
  return sanitized;
}

router.get('/settings', async (req, res) => {
  try {
    const settings = await getSiteSettingsFromDb();
    res.json({ success: true, data: stripSensitiveSettings(settings) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/settings', requireAdmin, async (req, res) => {
  try {
    const updatedBy = resolveOptionalUserId(req);
    const { userId: _userId, updatedBy: _u, ...settingsPayload } = req.body || {};
    const updated = await updateSiteSettingsInDb(settingsPayload, updatedBy);
    writeAuditLog({
      entityType: 'site_settings',
      entityId: 'global',
      action: 'update',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: stripSensitiveSettings(settingsPayload)
    }).catch(() => {});
    res.json({ success: true, message: 'Đã lưu cấu hình hệ thống', data: stripSensitiveSettings(updated) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// 4. QUICK NOTICES (THÔNG BÁO NHANH TRANG CHỦ)
// =========================================================================
router.get('/quick-notices', async (req, res) => {
  try {
    const onlyActive = !isAllRequested(req);
    const list = await getQuickNoticesFromDb(onlyActive);
    res.json({ success: true, count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/quick-notices', requireStaff, async (req, res) => {
  try {
    const updatedBy = resolveOptionalUserId(req);
    const item = await insertQuickNoticeToDb({ ...req.body, updatedBy });
    writeAuditLog({
      entityType: 'quick_notice',
      entityId: item?.id ?? null,
      action: 'create',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        title: item?.title || req.body?.title || '',
        linkUrl: item?.linkUrl || req.body?.linkUrl || '',
        orderIndex: item?.orderIndex ?? req.body?.orderIndex ?? 1,
        isActive: item?.isActive !== undefined ? Boolean(item.isActive) : true
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã thêm thông báo nhanh', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/quick-notices/:id', requireStaff, async (req, res) => {
  try {
    const updatedBy = resolveOptionalUserId(req);
    const updated = await updateQuickNoticeInDb(req.params.id, { ...req.body, updatedBy });
    writeAuditLog({
      entityType: 'quick_notice',
      entityId: req.params.id,
      action: 'update',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        title: updated?.title || req.body?.title || '',
        linkUrl: updated?.linkUrl || req.body?.linkUrl || '',
        orderIndex: updated?.orderIndex ?? req.body?.orderIndex,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : updated?.isActive
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã cập nhật thông báo nhanh', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/quick-notices/:id', requireStaff, async (req, res) => {
  try {
    await deleteQuickNoticeFromDb(req.params.id);
    writeAuditLog({
      entityType: 'quick_notice',
      entityId: req.params.id,
      action: 'delete',
      actorUser: req.user,
      ipAddress: req.ip
    }).catch(() => {});
    res.json({ success: true, message: 'Đã xóa thông báo nhanh' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// 5. EXTERNAL LINKS (LIÊN KẾT WEBSITE NGOÀI TRANG CHỦ)
// =========================================================================
router.get('/external-links', async (req, res) => {
  try {
    const onlyActive = !isAllRequested(req);
    const list = await getExternalLinksFromDb(onlyActive);
    res.json({ success: true, count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/external-links', requireStaff, async (req, res) => {
  try {
    const updatedBy = resolveOptionalUserId(req);
    const item = await insertExternalLinkToDb({ ...req.body, updatedBy });
    writeAuditLog({
      entityType: 'external_link',
      entityId: item?.id ?? null,
      action: 'create',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        title: item?.title || req.body?.title || '',
        url: item?.url || req.body?.url || '',
        orderIndex: item?.orderIndex ?? req.body?.orderIndex ?? 1,
        isActive: item?.isActive !== undefined ? Boolean(item.isActive) : true
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã thêm liên kết website', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/external-links/:id', requireStaff, async (req, res) => {
  try {
    const updatedBy = resolveOptionalUserId(req);
    const updated = await updateExternalLinkInDb(req.params.id, { ...req.body, updatedBy });
    writeAuditLog({
      entityType: 'external_link',
      entityId: req.params.id,
      action: 'update',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        title: updated?.title || req.body?.title || '',
        url: updated?.url || req.body?.url || '',
        orderIndex: updated?.orderIndex ?? req.body?.orderIndex,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : updated?.isActive
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã cập nhật liên kết', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/external-links/:id', requireStaff, async (req, res) => {
  try {
    await deleteExternalLinkFromDb(req.params.id);
    writeAuditLog({
      entityType: 'external_link',
      entityId: req.params.id,
      action: 'delete',
      actorUser: req.user,
      ipAddress: req.ip
    }).catch(() => {});
    res.json({ success: true, message: 'Đã xóa liên kết' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// 6. CATEGORIES (CHUYÊN MỤC BÀI VIẾT)
// =========================================================================
router.get('/categories', async (req, res) => {
  try {
    const list = await getCategoriesFromDb();
    res.json({ success: true, count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/categories', requireStaff, async (req, res) => {
  try {
    const item = await insertCategoryToDb(req.body);
    writeAuditLog({
      entityType: 'category',
      entityId: item?.id ?? null,
      action: 'create',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        name: item?.name || req.body?.name || '',
        slug: item?.slug || req.body?.slug || ''
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã tạo chuyên mục mới', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/categories/:id', requireStaff, async (req, res) => {
  try {
    const updated = await updateCategoryInDb(req.params.id, req.body);
    writeAuditLog({
      entityType: 'category',
      entityId: req.params.id,
      action: 'update',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: {
        name: updated?.name || req.body?.name || '',
        slug: updated?.slug || req.body?.slug || ''
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Đã cập nhật chuyên mục', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/categories/:id', requireStaff, async (req, res) => {
  try {
    await deleteCategoryFromDb(req.params.id);
    writeAuditLog({
      entityType: 'category',
      entityId: req.params.id,
      action: 'delete',
      actorUser: req.user,
      ipAddress: req.ip
    }).catch(() => {});
    res.json({ success: true, message: 'Đã xóa chuyên mục' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


// =========================================================================
// UNIVERSAL IMAGE UPLOAD (FILE / BASE64) & REVERSE PROXY
// =========================================================================

router.post(['/upload/image', '/upload', '/upload-image'], requireStaff, (req, res) => {
  try {
    const { data, filename, name } = req.body || {};
    if (!data || typeof data !== 'string') {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp dữ liệu hình ảnh hợp lệ (Base64)!' });
    }

    let base64Content = data;
    if (data.includes(';base64,')) {
      const parts = data.split(';base64,');
      if (parts[0].toLowerCase().includes('svg')) {
        return res.status(400).json({ success: false, message: 'Không cho phép tải lên tệp SVG vì lý do bảo mật (XSS).' });
      }
      base64Content = parts[1];
    }

    const buffer = Buffer.from(base64Content, 'base64');
    if (buffer.length > 10 * 1024 * 1024) {
      return res.status(413).json({ success: false, message: 'Kích thước ảnh vượt quá giới hạn 10MB.' });
    }

    const detectedExt = detectSafeRasterImageExt(buffer);
    if (!detectedExt) {
      return res.status(400).json({
        success: false,
        message: 'Định dạng ảnh không hợp lệ! Chỉ chấp nhận JPG, PNG, GIF hoặc WEBP.'
      });
    }

    const orig = (filename || name || 'upload').replace(/[^a-zA-Z0-9_.-]/g, '_');
    const safeBase = path.basename(orig, path.extname(orig)).slice(0, 30) || 'image';
    const uniqueFileName = `${safeBase}_${Date.now()}${detectedExt}`;

    const destDir = path.join(__dirname, '../../public/uploads');
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    fs.writeFileSync(path.join(destDir, uniqueFileName), buffer);

    const fileUrl = `/uploads/${uniqueFileName}`;
    console.log(`📸 Uploaded image successfully: ${fileUrl} (${buffer.length} bytes)`);

    const mimeMap = { '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' };
    registerMediaAsset({
      fileName: uniqueFileName,
      objectKey: fileUrl,
      thumbKey: resolveThumbUrl(fileUrl),
      mimeType: mimeMap[detectedExt] || 'image/jpeg',
      sizeBytes: buffer.length,
      buffer,
      uploadedBy: req.user?.id || null
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Tải hình ảnh lên máy chủ thành công!',
      url: fileUrl,
      filename: uniqueFileName
    });
  } catch (error) {
    console.error('Lỗi upload ảnh:', error);
    res.status(500).json({ success: false, message: 'Lỗi xử lý tải ảnh lên máy chủ.' });
  }
});

router.get('/proxy/image', (req, res) => {
  const imageUrl = String(req.query.url || '').trim();
  if (!imageUrl) return res.status(400).json({ success: false, error: 'Missing url parameter' });

  let parsed;
  try {
    parsed = new URL(imageUrl);
  } catch {
    return res.status(400).json({ success: false, error: 'URL không hợp lệ' });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return res.status(400).json({ success: false, error: 'Chỉ hỗ trợ giao thức HTTP/HTTPS' });
  }

  if (!isAllowedProxyHost(parsed.hostname)) {
    return res.status(403).json({ success: false, error: 'Tên miền hình ảnh không nằm trong danh sách cho phép.' });
  }

  const https = require('https');
  const http = require('http');
  const client = parsed.protocol === 'https:' ? https : http;

  const forwardReq = client.get(parsed.toString(), {
    headers: { 'User-Agent': 'TDMU-Portal-ImageProxy/1.0' },
    timeout: 6000
  }, (remoteRes) => {
    const contentType = String(remoteRes.headers['content-type'] || '');
    if (remoteRes.statusCode !== 200 || !contentType.startsWith('image/') || contentType.includes('svg')) {
      remoteRes.resume();
      return res.redirect('/images/banner.jpg');
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    remoteRes.pipe(res);
  });
  forwardReq.on('timeout', () => {
    forwardReq.destroy();
    if (!res.headersSent) res.redirect('/images/banner.jpg');
  });
  forwardReq.on('error', () => {
    if (!res.headersSent) res.redirect('/images/banner.jpg');
  });
});

module.exports = router;

