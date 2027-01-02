/**
 * ============================================================================
 * DỊCH VỤ QUẢN LÝ KHO TÀI NGUYÊN SỐ (dbo.MEDIA_ASSETS)
 * Lưu trữ metadata tệp upload (SHA-256 chống trùng, kích thước, thumbnail, caption AI)
 * ============================================================================
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const sql = require('mssql');
const { getMssqlPool } = require('../mssql_db');
const { loadDB } = require('../db');

const UPLOADS_ROOT = path.resolve(__dirname, '../../public/uploads');
const USAGE_CACHE_TTL_MS = 15 * 1000;
let usageIndexCache = { fetchedAt: 0, resolver: null };

function invalidateMediaUsageCache() {
  usageIndexCache = { fetchedAt: 0, resolver: null };
}

function computeSha256(buffer) {
  if (!buffer) return null;
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function getMediaAssetByHash(sha256Hash) {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (!pool || !pool.connected || !sha256Hash) return null;
    const res = await pool.request()
      .input('hash', sql.VarChar(64), sha256Hash)
      .query(`
        SELECT TOP 1 AssetId, FileName, ObjectKey, ThumbKey, MimeType, SizeBytes, Sha256Hash, AltText, AiCaption
        FROM dbo.MEDIA_ASSETS
        WHERE Sha256Hash = @hash
      `);
    return res.recordset?.[0] || null;
  } catch {
    return null;
  }
}

async function registerMediaAsset({
  storageProvider = 'local',
  fileName,
  objectKey,
  thumbKey = null,
  mimeType = 'application/octet-stream',
  sizeBytes = 0,
  buffer = null,
  sha256Hash = null,
  altText = null,
  aiCaption = null,
  uploadedBy = null
} = {}) {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (!pool || !pool.connected) return null;

    const hash = sha256Hash || (buffer ? computeSha256(buffer) : null);

    // Chống trùng bản ghi cùng Sha256Hash
    if (hash) {
      const existing = await getMediaAssetByHash(hash);
      if (existing) {
        if (aiCaption && !existing.AiCaption) {
          await pool.request()
            .input('assetId', sql.Int, existing.AssetId)
            .input('aiCaption', sql.NVarChar(1000), String(aiCaption).slice(0, 1000))
            .query('UPDATE dbo.MEDIA_ASSETS SET AiCaption = @aiCaption WHERE AssetId = @assetId');
          existing.AiCaption = String(aiCaption).slice(0, 1000);
        }
        return existing;
      }
    }

    const req = pool.request();
    req.input('provider', sql.VarChar(20), storageProvider);
    req.input('fileName', sql.NVarChar(255), String(fileName || 'asset').slice(0, 255));
    req.input('objectKey', sql.NVarChar(500), String(objectKey || '').slice(0, 500));
    req.input('thumbKey', sql.NVarChar(500), thumbKey ? String(thumbKey).slice(0, 500) : null);
    req.input('mimeType', sql.VarChar(100), String(mimeType || 'application/octet-stream').slice(0, 100));
    req.input('sizeBytes', sql.BigInt, Math.max(0, parseInt(sizeBytes, 10) || (buffer ? buffer.length : 0)));
    req.input('sha256', sql.VarChar(64), hash);
    req.input('altText', sql.NVarChar(500), altText ? String(altText).slice(0, 500) : null);
    req.input('aiCaption', sql.NVarChar(1000), aiCaption ? String(aiCaption).slice(0, 1000) : null);
    req.input('uploadedBy', sql.Int, uploadedBy ? parseInt(uploadedBy, 10) || null : null);

    const ins = await req.query(`
      INSERT INTO dbo.MEDIA_ASSETS (
        StorageProvider, FileName, ObjectKey, ThumbKey, MimeType,
        SizeBytes, Sha256Hash, AltText, AiCaption, UploadedBy
      )
      OUTPUT INSERTED.AssetId, INSERTED.FileName, INSERTED.ObjectKey, INSERTED.ThumbKey, INSERTED.MimeType, INSERTED.SizeBytes, INSERTED.Sha256Hash, INSERTED.AiCaption
      VALUES (
        @provider, @fileName, @objectKey, @thumbKey, @mimeType,
        @sizeBytes, @sha256, @altText, @aiCaption, @uploadedBy
      )
    `);
    return ins.recordset?.[0] || null;
  } catch (err) {
    console.warn('[MediaAssets] Lỗi ghi dbo.MEDIA_ASSETS:', err.message);
    return null;
  }
}

async function saveMediaAssetAiCaption({
  sha256Hash,
  objectKey = null,
  fileName = 'asset',
  mimeType = 'image/jpeg',
  sizeBytes = 0,
  aiCaption
} = {}) {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (!pool || !pool.connected || !aiCaption) return null;
    const cleanCaption = String(aiCaption).slice(0, 1000);

    if (sha256Hash) {
      const existing = await getMediaAssetByHash(sha256Hash);
      if (existing) {
        await pool.request()
          .input('assetId', sql.Int, existing.AssetId)
          .input('aiCaption', sql.NVarChar(1000), cleanCaption)
          .query('UPDATE dbo.MEDIA_ASSETS SET AiCaption = @aiCaption WHERE AssetId = @assetId');
        return { ...existing, AiCaption: cleanCaption };
      }
    }

    if (objectKey) {
      const byPath = await pool.request()
        .input('objectKey', sql.NVarChar(500), String(objectKey).slice(0, 500))
        .query('SELECT TOP 1 AssetId, FileName, ObjectKey FROM dbo.MEDIA_ASSETS WHERE ObjectKey = @objectKey OR ThumbKey = @objectKey');
      if (byPath.recordset?.[0]) {
        await pool.request()
          .input('assetId', sql.Int, byPath.recordset[0].AssetId)
          .input('aiCaption', sql.NVarChar(1000), cleanCaption)
          .input('hash', sql.VarChar(64), sha256Hash || null)
          .query('UPDATE dbo.MEDIA_ASSETS SET AiCaption = @aiCaption, Sha256Hash = COALESCE(Sha256Hash, @hash) WHERE AssetId = @assetId');
        return { ...byPath.recordset[0], AiCaption: cleanCaption };
      }
    }

    return await registerMediaAsset({
      fileName,
      objectKey: objectKey || `/uploads/${fileName}`,
      mimeType,
      sizeBytes,
      sha256Hash,
      aiCaption: cleanCaption
    });
  } catch (err) {
    console.warn('[MediaAssets] Lỗi lưu AiCaption:', err.message);
    return null;
  }
}

const UPLOAD_PATH_RE = /\/?uploads\/[a-zA-Z0-9_./-]+/gi;

function normalizeMediaRefPath(raw) {
  const s = String(raw || '').trim().replace(/\\/g, '/').toLowerCase();
  if (!s) return '';
  return s.startsWith('/') ? s : `/${s}`;
}

function buildUsageIndexFromRows({ articles = [], members = [], banners = [], settings = [] }) {
  const refMap = new Map();
  const fallbackSources = [];

  const indexSource = (type, id, title, text) => {
    const rawText = String(text || '');
    if (!rawText) return;
    const lowerText = rawText.toLowerCase();
    fallbackSources.push({ type, id, title, lowerText });

    const seenInRow = new Set();
    const matches = rawText.match(UPLOAD_PATH_RE);
    if (matches) {
      for (const m of matches) {
        const norm = normalizeMediaRefPath(m);
        if (!norm || seenInRow.has(norm)) continue;
        seenInRow.add(norm);
        const bucket = refMap.get(norm);
        const refEntry = { type, id, title };
        if (bucket) bucket.push(refEntry);
        else refMap.set(norm, [refEntry]);
      }
    }
  };

  for (const a of articles) {
    indexSource('article', a.id, String(a.title || `Bài viết #${a.id}`), `${a.cover || ''}\n${a.content || ''}`);
  }
  for (const m of members) {
    indexSource('member', m.id, String(m.title || `Cán bộ #${m.id}`), m.url || '');
  }
  for (const b of banners) {
    indexSource('banner', b.id, String(b.title || `Banner #${b.id}`), b.url || '');
  }
  for (const s of settings) {
    indexSource('setting', s.id, String(s.title || s.id || 'Cấu hình'), s.val || '');
  }

  return function resolveAssetUsage(objectKey) {
    const rawKey = String(objectKey || '').trim().toLowerCase();
    if (!rawKey) return { usageCount: 0, usedIn: [] };

    const normKey = normalizeMediaRefPath(rawKey);
    if (normKey.startsWith('/uploads/') && !/\s/.test(normKey)) {
      const refs = refMap.get(normKey) || [];
      return {
        usageCount: refs.length,
        usedIn: refs.slice(0, 10)
      };
    }

    const altKey = rawKey.startsWith('/') ? rawKey.slice(1) : `/${rawKey}`;
    let usageCount = 0;
    const usedIn = [];
    for (const src of fallbackSources) {
      if (src.lowerText.includes(rawKey) || (altKey && src.lowerText.includes(altKey))) {
        usageCount += 1;
        if (usedIn.length < 10) {
          usedIn.push({ type: src.type, id: src.id, title: src.title });
        }
      }
    }

    return { usageCount, usedIn };
  };
}

async function getCachedMssqlUsageResolver(pool) {
  const now = Date.now();
  if (usageIndexCache.resolver && (now - usageIndexCache.fetchedAt) < USAGE_CACHE_TTL_MS) {
    return usageIndexCache.resolver;
  }
  const usageSources = await loadMssqlUsageSources(pool);
  const resolver = buildUsageIndexFromRows(usageSources);
  usageIndexCache = { fetchedAt: Date.now(), resolver };
  return resolver;
}

async function loadMssqlUsageSources(pool) {
  const [articlesRes, membersRes, bannersRes, settingsRes] = await Promise.all([
    pool.request().query(`
      SELECT ArticleId AS id, TieuDe AS title, HinhAnhDaiDien AS cover, NoiDung AS content
      FROM dbo.ARTICLES
      WHERE DeletedAt IS NULL
        AND (HinhAnhDaiDien IS NOT NULL OR NoiDung IS NOT NULL)
    `).catch(() => ({ recordset: [] })),
    pool.request().query(`
      SELECT MaNhanSu AS id, HoVaTen AS title, AvatarUrl AS url
      FROM dbo.MEMBERS
      WHERE AvatarUrl IS NOT NULL AND LTRIM(RTRIM(AvatarUrl)) <> ''
    `).catch(() => ({ recordset: [] })),
    pool.request().query(`
      SELECT BannerId AS id, TieuDe AS title, HinhAnhUrl AS url
      FROM dbo.BANNERS
      WHERE HinhAnhUrl IS NOT NULL AND LTRIM(RTRIM(HinhAnhUrl)) <> ''
    `).catch(() => ({ recordset: [] })),
    pool.request().query(`
      SELECT SettingKey AS id, SettingKey AS title, SettingValue AS val
      FROM dbo.SITE_SETTINGS
      WHERE SettingValue IS NOT NULL AND LTRIM(RTRIM(SettingValue)) <> ''
    `).catch(() => ({ recordset: [] }))
  ]);

  return {
    articles: articlesRes.recordset || [],
    members: membersRes.recordset || [],
    banners: bannersRes.recordset || [],
    settings: settingsRes.recordset || []
  };
}

function loadFallbackUsageSources(db) {
  const articles = (db.articles || [])
    .filter((a) => !a.deletedAt && !a.DeletedAt)
    .map((a) => ({
      id: a.id ?? a.ArticleId,
      title: a.title || a.TieuDe || '',
      cover: a.thumbnail || a.image || a.HinhAnhDaiDien || '',
      content: a.content || a.NoiDung || ''
    }));
  const rawMembers = db.members || db.cadres || [];
  const members = rawMembers.map((m) => ({
    id: m.id ?? m.MaNhanSu,
    title: m.name || m.HoVaTen || '',
    url: m.photo || m.avatar || m.AvatarUrl || ''
  }));
  const banners = (db.banners || []).map((b) => ({
    id: b.id ?? b.BannerId,
    title: b.title || b.TieuDe || '',
    url: b.image || b.HinhAnhUrl || ''
  }));
  const settingsObj = db.site_settings && typeof db.site_settings === 'object' ? db.site_settings : {};
  const settings = Object.entries(settingsObj).map(([k, v]) => ({
    id: k,
    title: k,
    val: v !== null && v !== undefined ? String(v) : ''
  }));
  return { articles, members, banners, settings };
}

async function listMediaAssets(limit = 60, search = '') {
  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 60));
  const trimmedSearch = typeof search === 'string' ? search.trim() : '';

  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) {
    const db = loadDB();
    let fallbackAssets = Array.isArray(db.media_assets) ? db.media_assets.slice() : [];
    if (trimmedSearch) {
      const q = trimmedSearch.toLowerCase();
      fallbackAssets = fallbackAssets.filter((a) =>
        String(a.FileName || a.fileName || '').toLowerCase().includes(q) ||
        String(a.AiCaption || a.aiCaption || '').toLowerCase().includes(q) ||
        String(a.AltText || a.altText || '').toLowerCase().includes(q) ||
        String(a.ObjectKey || a.objectKey || '').toLowerCase().includes(q)
      );
    }
    fallbackAssets = fallbackAssets.slice(0, safeLimit);
    if (fallbackAssets.length === 0) return [];
    const resolveUsage = buildUsageIndexFromRows(loadFallbackUsageSources(db));
    return fallbackAssets.map((asset) => {
      const { usageCount, usedIn } = resolveUsage(asset.ObjectKey || asset.objectKey || '');
      return { ...asset, usageCount, usedIn };
    });
  }

  const req = pool.request().input('limit', sql.Int, safeLimit);

  let whereSql = '';
  if (trimmedSearch) {
    req.input('q', sql.NVarChar(500), `%${trimmedSearch}%`);
    whereSql = 'WHERE FileName LIKE @q OR AiCaption LIKE @q OR AltText LIKE @q OR ObjectKey LIKE @q';
  }

  const [assetsRes, resolveUsage] = await Promise.all([
    req.query(`
      SELECT TOP (@limit)
        AssetId, StorageProvider, FileName, ObjectKey, ThumbKey,
        MimeType, SizeBytes, Sha256Hash, AltText, AiCaption, UploadedBy, CreatedAt
      FROM dbo.MEDIA_ASSETS
      ${whereSql}
      ORDER BY CreatedAt DESC, AssetId DESC
    `),
    getCachedMssqlUsageResolver(pool)
  ]);

  const assets = assetsRes.recordset || [];
  if (assets.length === 0) return [];

  return assets.map((asset) => {
    const { usageCount, usedIn } = resolveUsage(asset.ObjectKey || '');
    return {
      ...asset,
      usageCount,
      usedIn
    };
  });
}

function safeUnlinkLocalUpload(objectKey) {
  if (!objectKey || typeof objectKey !== 'string') return false;
  const normalized = objectKey.replace(/\\/g, '/').trim();
  let rel = null;
  if (normalized.startsWith('/uploads/')) {
    rel = normalized.slice('/uploads/'.length);
  } else if (normalized.startsWith('uploads/')) {
    rel = normalized.slice('uploads/'.length);
  } else {
    return false;
  }
  if (!rel || rel.includes('\0')) return false;

  const resolvedPath = path.resolve(UPLOADS_ROOT, rel);
  const uploadsPrefix = UPLOADS_ROOT.endsWith(path.sep) ? UPLOADS_ROOT : UPLOADS_ROOT + path.sep;
  if (!resolvedPath.startsWith(uploadsPrefix)) {
    return false;
  }

  try {
    if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
      fs.unlinkSync(resolvedPath);
      return true;
    }
  } catch (err) {
    console.warn('[MediaAssets] Không thể xóa tệp cục bộ:', err.message);
  }
  return false;
}

async function deleteMediaAsset(assetId) {
  const numericId = parseInt(assetId, 10);
  if (!numericId || Number.isNaN(numericId)) {
    return { deleted: false, reason: 'not_found' };
  }

  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) {
    return { deleted: false, reason: 'not_found' };
  }

  const fetchRes = await pool.request()
    .input('id', sql.Int, numericId)
    .query(`
      SELECT TOP 1
        AssetId, StorageProvider, FileName, ObjectKey, ThumbKey,
        MimeType, SizeBytes, Sha256Hash, AltText, AiCaption, UploadedBy, CreatedAt
      FROM dbo.MEDIA_ASSETS
      WHERE AssetId = @id
    `);

  const asset = fetchRes.recordset?.[0];
  if (!asset) {
    return { deleted: false, reason: 'not_found' };
  }

  const objectKey = String(asset.ObjectKey || '').trim();
  if (objectKey) {
    const usageRes = await pool.request()
      .input('objectKey', sql.NVarChar(500), objectKey)
      .query(`
        SELECT
          CASE WHEN EXISTS (
            SELECT 1 FROM dbo.ARTICLES
            WHERE DeletedAt IS NULL
              AND (CHARINDEX(@objectKey, COALESCE(HinhAnhDaiDien, '')) > 0 OR CHARINDEX(@objectKey, COALESCE(NoiDung, N'')) > 0)
          ) THEN 1 ELSE 0 END AS inArticles,
          CASE WHEN EXISTS (
            SELECT 1 FROM dbo.MEMBERS
            WHERE CHARINDEX(@objectKey, COALESCE(AvatarUrl, N'')) > 0
          ) THEN 1 ELSE 0 END AS inMembers,
          CASE WHEN EXISTS (
            SELECT 1 FROM dbo.BANNERS
            WHERE CHARINDEX(@objectKey, COALESCE(HinhAnhUrl, N'')) > 0
          ) THEN 1 ELSE 0 END AS inBanners,
          CASE WHEN EXISTS (
            SELECT 1 FROM dbo.SITE_SETTINGS
            WHERE CHARINDEX(@objectKey, COALESCE(SettingValue, N'')) > 0
          ) THEN 1 ELSE 0 END AS inSettings
      `);
    const u = usageRes.recordset?.[0] || {};
    if (u.inArticles || u.inMembers || u.inBanners || u.inSettings) {
      return {
        deleted: false,
        inUse: true,
        message: 'Ảnh đang được sử dụng trên cổng thông tin, không thể xóa.'
      };
    }
  }

  await pool.request()
    .input('id', sql.Int, numericId)
    .query('DELETE FROM dbo.MEDIA_ASSETS WHERE AssetId = @id');

  safeUnlinkLocalUpload(objectKey);
  invalidateMediaUsageCache();
  return { deleted: true, asset };
}

module.exports = {
  computeSha256,
  getMediaAssetByHash,
  registerMediaAsset,
  saveMediaAssetAiCaption,
  listMediaAssets,
  deleteMediaAsset
};
