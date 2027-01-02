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

const ENTITY_LABELS = {
  user: 'tài khoản',
  article: 'bài viết',
  banner: 'banner',
  quick_notice: 'thông báo nhanh',
  external_link: 'liên kết ngoài',
  category: 'chuyên mục',
  site_settings: 'cấu hình hệ thống',
  media_asset: 'tài nguyên media',
  feedback: 'góp ý đoàn viên',
  document: 'văn bản',
  template: 'biểu mẫu',
  welfare: 'chương trình phúc lợi',
  publish_job: 'lịch phát hành',
  system: 'hệ thống'
};

const ACTION_LABELS = {
  create: 'Tạo mới',
  created: 'Tạo mới',
  added: 'Thêm mới',
  update: 'Cập nhật',
  updated: 'Cập nhật',
  draft_saved: 'Lưu bản thảo',
  delete: 'Xóa',
  deleted: 'Xóa',
  soft_delete: 'Chuyển vào thùng rác',
  restore: 'Khôi phục',
  restored: 'Khôi phục',
  purge: 'Xóa vĩnh viễn',
  purged: 'Xóa vĩnh viễn',
  change_role: 'Thay đổi vai trò',
  lock: 'Khóa',
  unlock: 'Mở khóa',
  reset_password: 'Đặt lại mật khẩu',
  approve: 'Phê duyệt',
  approved: 'Phê duyệt',
  review_approved: 'Phê duyệt',
  review_published: 'Duyệt và xuất bản',
  request_revision: 'Yêu cầu chỉnh sửa',
  revision_requested: 'Yêu cầu chỉnh sửa',
  review_revision_requested: 'Yêu cầu chỉnh sửa',
  publish: 'Xuất bản',
  published: 'Xuất bản',
  unpublish: 'Gỡ xuất bản',
  submit_review: 'Gửi duyệt',
  submitted_for_review: 'Gửi duyệt',
  reply: 'Phản hồi',
  schedule: 'Hẹn giờ đăng',
  schedule_created: 'Tạo lịch phát hành',
  schedule_cancelled: 'Hủy lịch phát hành'
};

const AUDIT_ACTION_FAMILIES = {
  create: ['create', 'created', 'added'],
  update: ['update', 'updated', 'draft_saved'],
  publish: ['publish', 'published', 'review_published'],
  approve: ['approve', 'approved', 'review_approved'],
  request_revision: ['request_revision', 'revision_requested', 'review_revision_requested'],
  submit_review: ['submit_review', 'submitted_for_review'],
  delete: ['delete', 'deleted', 'purge', 'purged'],
  soft_delete: ['soft_delete'],
  restore: ['restore', 'restored'],
  schedule: ['schedule', 'schedule_created', 'schedule_cancelled']
};

function expandAuditActionFilter(rawAction) {
  const norm = String(rawAction || '').trim().toLowerCase();
  if (!norm) return [];
  return AUDIT_ACTION_FAMILIES[norm] || [norm];
}

function safeParseAuditJson(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return null;
  }
}

function buildAuditSummary({ entityType, entityId, action, beforeData, afterData } = {}) {
  const normEntity = String(entityType || 'system').trim().toLowerCase();
  const normAction = String(action || 'update').trim().toLowerCase();
  const entityLabel = ENTITY_LABELS[normEntity] || normEntity;
  const actionLabel = ACTION_LABELS[normAction] || String(action || 'Cập nhật');
  const after = safeParseAuditJson(afterData) || {};
  const before = safeParseAuditJson(beforeData) || {};

  const subject =
    after.title ||
    after.fullName ||
    after.ho_ten ||
    after.name ||
    after.email ||
    after.fileName ||
    after.FileName ||
    before.title ||
    before.fullName ||
    before.ho_ten ||
    before.name ||
    before.email ||
    before.fileName ||
    before.FileName ||
    '';

  const idSuffix = entityId !== null && entityId !== undefined && String(entityId).trim() !== '' && String(entityId) !== 'global'
    ? `#${entityId}`
    : '';
  const targetDesc = subject
    ? `${entityLabel} "${subject}"${idSuffix && !String(subject).includes(idSuffix) ? ` (${idSuffix})` : ''}`
    : (idSuffix ? `${entityLabel} ${idSuffix}` : entityLabel);

  if (normEntity === 'site_settings' && normAction === 'update') {
    const keys = Object.keys(after).filter((k) => k && k !== 'note');
    return keys.length > 0
      ? `Cập nhật cấu hình hệ thống (${keys.length} mục: ${keys.slice(0, 4).join(', ')}${keys.length > 4 ? '…' : ''})`
      : 'Cập nhật cấu hình hệ thống';
  }

  if (normEntity === 'user' && normAction === 'change_role' && after.role) {
    const prevRole = before.role ? ` từ ${before.role}` : '';
    return `Thay đổi vai trò ${targetDesc}${prevRole} sang ${after.role}`;
  }

  if (normEntity === 'user' && normAction === 'create') {
    const rolePart = after.role ? ` - Vai trò: ${after.role}` : '';
    return `Tạo mới ${targetDesc}${rolePart}`;
  }

  if (normEntity === 'feedback' && normAction === 'reply') {
    const vis = after.isPublic === true || after.status === 'resolved' || after.status === 'approved'
      ? 'Công khai'
      : (after.status === 'in_progress' ? 'Đang xử lý' : 'Nội bộ');
    return `Phản hồi ${targetDesc} (${vis})`;
  }

  if (after.note && typeof after.note === 'string') {
    return `${actionLabel} ${targetDesc} - ${after.note.slice(0, 140)}`;
  }

  return `${actionLabel} ${targetDesc}`.trim();
}

function formatAuditEntry(l) {
  const beforeObj = safeParseAuditJson(l.BeforeJson ?? l.beforeJson ?? null);
  const afterObj = safeParseAuditJson(l.AfterJson ?? l.afterJson ?? null);
  const entityType = String(l.EntityType || l.entityType || 'system');
  const entityId = l.EntityId !== undefined ? l.EntityId : (l.entityId !== undefined ? l.entityId : null);
  const rawAction = String(l.Action || l.action || 'update');
  const actorName = l.ActorName || l.actorName || l.user_name || 'Cán bộ Công đoàn';
  const actorEmail = l.ActorEmail || l.actorEmail || l.user_email || 'system@tdmu.edu.vn';
  const ipAddress = l.IpAddress || l.ipAddress || null;
  const createdAt = l.CreatedAt || l.createdAt || l.created_at || null;
  const beforeJson = l.BeforeJson !== undefined ? l.BeforeJson : (l.beforeJson !== undefined ? l.beforeJson : null);
  const afterJson = l.AfterJson !== undefined ? l.AfterJson : (l.afterJson !== undefined ? l.afterJson : null);
  const summary = buildAuditSummary({
    entityType,
    entityId,
    action: rawAction,
    beforeData: beforeObj,
    afterData: afterObj
  });

  const target =
    (afterObj && (afterObj.title || afterObj.fullName || afterObj.name || afterObj.email)) ||
    (beforeObj && (beforeObj.title || beforeObj.fullName || beforeObj.name || beforeObj.email)) ||
    l.target ||
    `${entityType}${entityId ? ` #${entityId}` : ''}`.trim();

  return {
    id: Number(l.AuditLogId ?? l.id) || 0,
    entityType,
    entityId: entityId !== null && entityId !== undefined ? String(entityId) : null,
    action: rawAction,
    actorName,
    actorEmail,
    ipAddress,
    beforeJson,
    afterJson,
    summary,
    createdAt,
    // Legacy aliases preserved for backward compatibility
    created_at: createdAt,
    user_name: actorName,
    user_email: actorEmail,
    target,
    details: summary
  };
}

function parseDateBoundary(val, isEndOfDay = false) {
  if (!val) return null;
  const str = String(val).trim();
  if (!str) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(str);
  const parsed = new Date(dateOnly ? `${str}${isEndOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z'}` : str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function getRecentAuditLogs(limitOrOptions = 100, entityTypeArg = null) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) return [];

  const opts = (limitOrOptions && typeof limitOrOptions === 'object')
    ? limitOrOptions
    : { limit: limitOrOptions, entityType: entityTypeArg };

  const safeLimit = Math.min(300, Math.max(1, parseInt(opts.limit, 10) || 100));
  const req = pool.request().input('limit', sql.Int, safeLimit);
  const conditions = [];

  if (opts.entityType && String(opts.entityType).trim() && String(opts.entityType).trim().toLowerCase() !== 'all') {
    req.input('entityType', sql.VarChar(50), String(opts.entityType).trim().slice(0, 50));
    conditions.push('LOWER(l.EntityType) = LOWER(@entityType)');
  }

  if (opts.action && String(opts.action).trim() && String(opts.action).trim().toLowerCase() !== 'all') {
    const actionValues = expandAuditActionFilter(opts.action);
    const placeholders = actionValues.map((val, idx) => {
      const paramName = `act${idx}`;
      req.input(paramName, sql.VarChar(60), String(val).slice(0, 60));
      return `@${paramName}`;
    });
    if (placeholders.length > 0) {
      conditions.push(`LOWER(l.Action) IN (${placeholders.join(', ')})`);
    }
  }

  if (opts.q && String(opts.q).trim()) {
    req.input('q', sql.NVarChar(200), `%${String(opts.q).trim().slice(0, 180)}%`);
    conditions.push(`(
      COALESCE(u.HoTen, N'') LIKE @q
      OR COALESCE(l.ActorEmail, u.Email, '') LIKE @q
      OR COALESCE(l.EntityType, '') LIKE @q
      OR COALESCE(l.EntityId, '') LIKE @q
      OR COALESCE(l.Action, '') LIKE @q
      OR COALESCE(l.AfterJson, N'') LIKE @q
      OR COALESCE(l.BeforeJson, N'') LIKE @q
    )`);
  }

  const fromDate = parseDateBoundary(opts.from, false);
  if (fromDate) {
    req.input('fromDate', sql.DateTime2, fromDate);
    conditions.push('l.CreatedAt >= @fromDate');
  }

  const toDate = parseDateBoundary(opts.to, true);
  if (toDate) {
    req.input('toDate', sql.DateTime2, toDate);
    conditions.push('l.CreatedAt <= @toDate');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await req.query(`
    SELECT TOP (@limit)
      l.AuditLogId, l.EntityType, l.EntityId, l.Action,
      l.ActorUserId, COALESCE(l.ActorEmail, u.Email) AS ActorEmail,
      COALESCE(u.HoTen, N'Cán bộ Công đoàn') AS ActorName,
      l.IpAddress, l.BeforeJson, l.AfterJson, l.CreatedAt
    FROM dbo.AUDIT_LOGS l
    LEFT JOIN dbo.USERS u ON l.ActorUserId = u.UserId
    ${whereClause}
    ORDER BY l.CreatedAt DESC, l.AuditLogId DESC
  `);
  return res.recordset || [];
}

module.exports = {
  writeAuditLog,
  getRecentAuditLogs,
  buildAuditSummary,
  safeParseAuditJson,
  formatAuditEntry,
  parseDateBoundary,
  expandAuditActionFilter
};
