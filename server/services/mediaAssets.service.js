/**
 * ============================================================================
 * DỊCH VỤ QUẢN LÝ KHO TÀI NGUYÊN SỐ (dbo.MEDIA_ASSETS)
 * Lưu trữ metadata tệp upload (SHA-256 chống trùng, kích thước, thumbnail, caption AI)
 * ============================================================================
 */

const crypto = require('crypto');
const sql = require('mssql');
const { getMssqlPool } = require('../mssql_db');

function computeSha256(buffer) {
  if (!buffer) return null;
  return crypto.createHash('sha256').update(buffer).digest('hex');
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

    // Chống trùng bản ghi cùng ObjectKey hoặc cùng Sha256Hash
    if (hash) {
      const existing = await pool.request()
        .input('hash', sql.VarChar(64), hash)
        .query('SELECT TOP 1 AssetId, FileName, ObjectKey, ThumbKey, MimeType, SizeBytes FROM dbo.MEDIA_ASSETS WHERE Sha256Hash = @hash');
      if (existing.recordset && existing.recordset[0]) {
        return existing.recordset[0];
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
      OUTPUT INSERTED.AssetId, INSERTED.FileName, INSERTED.ObjectKey, INSERTED.ThumbKey, INSERTED.MimeType, INSERTED.SizeBytes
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

async function listMediaAssets(limit = 60) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) return [];

  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 60));
  const res = await pool.request()
    .input('limit', sql.Int, safeLimit)
    .query(`
      SELECT TOP (@limit)
        AssetId, StorageProvider, FileName, ObjectKey, ThumbKey,
        MimeType, SizeBytes, Sha256Hash, AltText, AiCaption, UploadedBy, CreatedAt
      FROM dbo.MEDIA_ASSETS
      ORDER BY CreatedAt DESC, AssetId DESC
    `);
  return res.recordset || [];
}

module.exports = {
  computeSha256,
  registerMediaAsset,
  listMediaAssets
};
