/**
 * ============================================================================
 * DỊCH VỤ HÀNG ĐỢI PHÁT HÀNH ĐA KÊNH & KÊNH KẾT NỐI (dbo.PUBLISH_JOBS & dbo.CHANNEL_ACCOUNTS)
 * Hỗ trợ khóa nguyên tử (atomic lock) chống đăng lặp khi chạy nhiều worker.
 * ============================================================================
 */

const sql = require('mssql');
const { getMssqlPool, isMssqlConnected } = require('../mssql_db');

function normalizeChannelType(ch) {
  const s = String(ch || 'web').toLowerCase();
  if (s === 'fb' || s === 'facebook') return 'facebook';
  if (s === 'zalo_group' || s === 'zalo-group') return 'zalo_group';
  if (s === 'zalo' || s === 'zalo_oa') return 'zalo_oa';
  if (s === 'email') return 'email';
  return 'web';
}

async function createPublishJob({
  articleId = null,
  channelType = 'web',
  targetId = null,
  payload = null,
  scheduledAt = null,
  status = 'pending',
  externalPostId = null,
  externalPostUrl = null,
  errorMessage = null,
  createdBy = null
} = {}) {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (!pool || !pool.connected) return null;

    const safeStatus = ['pending', 'processing', 'published', 'failed', 'cancelled'].includes(status)
      ? status
      : 'pending';
    const schedDate = scheduledAt ? new Date(scheduledAt) : new Date();
    const executedAt = (safeStatus === 'published' || safeStatus === 'failed') ? new Date() : null;

    const req = pool.request();
    req.input('articleId', sql.Int, articleId ? parseInt(articleId, 10) || null : null);
    req.input('channelType', sql.VarChar(30), normalizeChannelType(channelType));
    req.input('targetId', sql.VarChar(150), targetId ? String(targetId).slice(0, 150) : null);
    req.input('payloadJson', sql.NVarChar(sql.MAX), payload ? JSON.stringify(payload) : null);
    req.input('scheduledAt', sql.DateTime2, schedDate);
    req.input('trangThai', sql.VarChar(20), safeStatus);
    req.input('externalPostId', sql.VarChar(150), externalPostId ? String(externalPostId).slice(0, 150) : null);
    req.input('externalPostUrl', sql.NVarChar(500), externalPostUrl ? String(externalPostUrl).slice(0, 500) : null);
    req.input('errorMessage', sql.NVarChar(1000), errorMessage ? String(errorMessage).slice(0, 1000) : null);
    req.input('createdBy', sql.Int, createdBy ? parseInt(createdBy, 10) || null : null);
    req.input('executedAt', sql.DateTime2, executedAt);

    const ins = await req.query(`
      INSERT INTO dbo.PUBLISH_JOBS (
        ArticleId, ChannelType, TargetId, PayloadJson, ScheduledAt,
        TrangThai, ExternalPostId, ExternalPostUrl, ErrorMessage, CreatedBy, ExecutedAt
      )
      OUTPUT INSERTED.*
      VALUES (
        @articleId, @channelType, @targetId, @payloadJson, @scheduledAt,
        @trangThai, @externalPostId, @externalPostUrl, @errorMessage, @createdBy, @executedAt
      )
    `);
    return ins.recordset?.[0] || null;
  } catch (err) {
    console.warn('[PublishJobs] Lỗi ghi dbo.PUBLISH_JOBS:', err.message);
    return null;
  }
}

async function claimDuePublishJobs(batchSize = 10) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) return [];

  const res = await pool.request()
    .input('batch', sql.Int, Math.min(50, Math.max(1, batchSize)))
    .query(`
      ;WITH DueJobs AS (
        SELECT TOP (@batch) *
        FROM dbo.PUBLISH_JOBS WITH (ROWLOCK, READPAST, UPDLOCK)
        WHERE TrangThai = 'pending' AND ScheduledAt <= SYSUTCDATETIME()
        ORDER BY ScheduledAt ASC
      )
      UPDATE DueJobs
      SET TrangThai = 'processing', LockedAt = SYSUTCDATETIME()
      OUTPUT INSERTED.*;
    `);
  return res.recordset || [];
}

async function completePublishJob(jobId, { status = 'published', externalPostId = null, externalPostUrl = null, errorMessage = null } = {}) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected || !jobId) return false;

  const safeStatus = ['published', 'failed', 'cancelled'].includes(status) ? status : 'failed';
  await pool.request()
    .input('jobId', sql.BigInt, jobId)
    .input('status', sql.VarChar(20), safeStatus)
    .input('extId', sql.VarChar(150), externalPostId ? String(externalPostId).slice(0, 150) : null)
    .input('extUrl', sql.NVarChar(500), externalPostUrl ? String(externalPostUrl).slice(0, 500) : null)
    .input('err', sql.NVarChar(1000), errorMessage ? String(errorMessage).slice(0, 1000) : null)
    .query(`
      UPDATE dbo.PUBLISH_JOBS
      SET TrangThai = @status,
          ExternalPostId = COALESCE(@extId, ExternalPostId),
          ExternalPostUrl = COALESCE(@extUrl, ExternalPostUrl),
          ErrorMessage = @err,
          RetryCount = CASE WHEN @status = 'failed' THEN RetryCount + 1 ELSE RetryCount END,
          ExecutedAt = SYSUTCDATETIME()
      WHERE JobId = @jobId
    `);
  return true;
}

async function listPublishJobs(limit = 50) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!isMssqlConnected() || !pool || !pool.connected) return [];

  const res = await pool.request()
    .input('limit', sql.Int, Math.min(200, Math.max(1, parseInt(limit, 10) || 50)))
    .query(`
      SELECT TOP (@limit)
        j.JobId, j.ArticleId, j.ChannelType, j.TargetId, j.PayloadJson,
        j.ScheduledAt, j.TrangThai, j.RetryCount, j.ExternalPostId,
        j.ExternalPostUrl, j.ErrorMessage, j.ExecutedAt, j.CreatedAt,
        a.TieuDe AS ArticleTitle
      FROM dbo.PUBLISH_JOBS j
      LEFT JOIN dbo.ARTICLES a ON j.ArticleId = a.ArticleId
      ORDER BY j.CreatedAt DESC
    `);
  return (res.recordset || []).map((row) => {
    let parsedPayload = {};
    try { parsedPayload = row.PayloadJson ? JSON.parse(row.PayloadJson) : {}; } catch {}
    return {
      id: `job_${row.JobId}`,
      jobId: Number(row.JobId),
      articleId: row.ArticleId,
      title: row.ArticleTitle || parsedPayload.title || 'Bài viết phát hành',
      channels: parsedPayload.channels || [row.ChannelType],
      channelType: row.ChannelType,
      scheduledAt: row.ScheduledAt,
      status: row.TrangThai,
      retryCount: row.RetryCount,
      externalPostId: row.ExternalPostId,
      externalPostUrl: row.ExternalPostUrl,
      error: row.ErrorMessage,
      executedAt: row.ExecutedAt,
      createdAt: row.CreatedAt
    };
  });
}

async function cancelPublishJob(idOrKey) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) return false;
  const numericId = parseInt(String(idOrKey || '').replace(/^job_/, ''), 10);
  if (!numericId) return false;
  const res = await pool.request()
    .input('jobId', sql.BigInt, numericId)
    .query("UPDATE dbo.PUBLISH_JOBS SET TrangThai = 'cancelled' WHERE JobId = @jobId AND TrangThai = 'pending'");
  return (res.rowsAffected?.[0] || 0) > 0;
}

async function listChannelAccounts() {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) return [];
  const res = await pool.request().query(`
    SELECT ChannelAccountId, ChannelType, DisplayName, ExternalId, IsDefault, IsActive, LastVerifiedAt, CreatedAt
    FROM dbo.CHANNEL_ACCOUNTS
    WHERE IsActive = 1
    ORDER BY ChannelType, IsDefault DESC, ChannelAccountId ASC
  `);
  return res.recordset || [];
}

module.exports = {
  createPublishJob,
  claimDuePublishJobs,
  completePublishJob,
  listPublishJobs,
  cancelPublishJob,
  listChannelAccounts
};
