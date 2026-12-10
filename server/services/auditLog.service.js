/**
 * ============================================================================
 * DỊCH VỤ NHẬT KÝ KIỂM TOÁN TOÀN HỆ THỐNG (dbo.AUDIT_LOGS - Append-Only)
 * Ghi vết các hành động quản trị nhạy cảm (đổi quyền, khóa tài khoản, đổi cài đặt,
 * duyệt/xóa bài viết, phát hành đa kênh).
 * ============================================================================
 */

const sql = require('mssql');
const { getMssqlPool } = require('../mssql_db');

async function writeAuditLog({
  entityType,
  entityId = null,
  action,
  actorUser = null,
  ipAddress = null,
  beforeData = null,
  afterData = null
} = {}) {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (!pool || !pool.connected) return null;

    const req = pool.request();
    req.input('entityType', sql.VarChar(50), String(entityType || 'system').slice(0, 50));
    req.input('entityId', sql.VarChar(64), entityId !== null && entityId !== undefined ? String(entityId).slice(0, 64) : null);
    req.input('action', sql.VarChar(60), String(action || 'update').slice(0, 60));
    req.input('actorUserId', sql.Int, actorUser?.id ? parseInt(actorUser.id, 10) || null : null);
    req.input('actorEmail', sql.VarChar(150), actorUser?.email ? String(actorUser.email).slice(0, 150) : null);
    req.input('ipAddress', sql.VarChar(60), ipAddress ? String(ipAddress).slice(0, 60) : null);
    req.input('beforeJson', sql.NVarChar(sql.MAX), beforeData ? JSON.stringify(beforeData).slice(0, 8000) : null);
    req.input('afterJson', sql.NVarChar(sql.MAX), afterData ? JSON.stringify(afterData).slice(0, 8000) : null);

    await req.query(`
      INSERT INTO dbo.AUDIT_LOGS (
        EntityType, EntityId, Action, ActorUserId, ActorEmail, IpAddress, BeforeJson, AfterJson
      ) VALUES (
        @entityType, @entityId, @action, @actorUserId, @actorEmail, @ipAddress, @beforeJson, @afterJson
      )
    `);
    return true;
  } catch (err) {
    console.warn('[AuditLog] Không thể ghi dbo.AUDIT_LOGS:', err.message);
    return null;
  }
}

async function getRecentAuditLogs(limit = 50, entityType = null) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) return [];

  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
  const req = pool.request().input('limit', sql.Int, safeLimit);
  let where = '';
  if (entityType) {
    req.input('entityType', sql.VarChar(50), String(entityType).slice(0, 50));
    where = 'WHERE EntityType = @entityType';
  }
  const res = await req.query(`
    SELECT TOP (@limit)
      l.AuditLogId, l.EntityType, l.EntityId, l.Action,
      l.ActorUserId, COALESCE(l.ActorEmail, u.Email) AS ActorEmail,
      COALESCE(u.HoTen, N'Cán bộ Công đoàn') AS ActorName,
      l.IpAddress, l.BeforeJson, l.AfterJson, l.CreatedAt
    FROM dbo.AUDIT_LOGS l
    LEFT JOIN dbo.USERS u ON l.ActorUserId = u.UserId
    ${where ? where.replace('EntityType', 'l.EntityType') : ''}
    ORDER BY l.CreatedAt DESC
  `);
  return res.recordset || [];
}

module.exports = {
  writeAuditLog,
  getRecentAuditLogs
};
