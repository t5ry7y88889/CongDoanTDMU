/**
 * ============================================================================
 * DỊCH VỤ THEO DÕI & QUẢN TRỊ TÁC VỤ AI THỰC TẾ (dbo.AI_RUNS)
 * Ghi nhận tự động mọi lượt gọi AI (Provider, Model, Token, Latency, Status)
 * để theo dõi chi phí API Key, độ ổn định và kiểm chứng nguồn bài viết.
 * ============================================================================
 */

const sql = require('mssql');
const { getMssqlPool } = require('../mssql_db');

function estimateTokensFromText(text) {
  if (!text) return 0;
  const str = typeof text === 'string' ? text : JSON.stringify(text);
  // Ước lượng thực tế cho tiếng Việt (~3.2 ký tự / token) khi provider không trả usage
  return Math.max(1, Math.ceil(str.length / 3.2));
}

const NON_LLM_TASKS = new Set([
  'knowledge/reindex',
  'knowledge/search',
  'upload-and-parse',
  'extract-for-studio',
  'media-search',
  'style-exemplars',
  'media-match',
  'export/word',
  'export/pdf'
]);

function normalizeProviderName(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  if (s.includes('cloudflare') || s.includes('flux') || s.includes('workers.ai')) return 'cloudflare';
  if (s.includes('gemini') || s.includes('google') || s.includes('imagen')) return 'gemini';
  if (s.includes('groq') || s.includes('qwen') || s.includes('llama')) return 'groq';
  if (s.includes('system') || s.includes('deterministic') || s.includes('mssql') || s.includes('local') || s.includes('multi-media allocation')) return 'system';
  return s.slice(0, 30);
}

function inferTelemetryAttribution(taskType, req, res, capturedBody) {
  const normalizedTask = String(taskType || 'unknown').trim().toLowerCase();
  const meta = { ...res.locals?.aiMeta, ...res.locals?.aiTelemetry };

  const isNonLlmTask =
    NON_LLM_TASKS.has(normalizedTask) ||
    normalizedTask.startsWith('knowledge/') ||
    normalizedTask.startsWith('export/');

  let provider = normalizeProviderName(meta.provider || capturedBody?.provider || capturedBody?.data?.provider);
  let modelName = meta.modelName || meta.model || capturedBody?.modelName || capturedBody?.model || capturedBody?.data?.modelName || capturedBody?.data?.model || null;

  if (isNonLlmTask) {
    provider = provider || 'system';
  } else {
    // Kiểm tra trường hợp fact-check-audit chạy deterministic (không gọi LLM)
    if (capturedBody?.data?.llmUsed === false || capturedBody?.audit?.llmUsed === false) {
      provider = provider || 'system';
    }
    // Suy luận provider từ trường source / model trả về bởi controller
    if (!provider) {
      const sourceHint = [
        capturedBody?.source,
        capturedBody?.data?.source,
        modelName,
        req.body?.provider,
        req.body?.aiEngine
      ].filter(Boolean).join(' ');
      provider = normalizeProviderName(sourceHint);
    }
    if (!provider) {
      if (normalizedTask === 'generate-image') {
        provider = (process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN) ? 'cloudflare' : (process.env.GEMINI_API_KEY ? 'gemini' : 'system');
      } else if (process.env.GEMINI_API_KEY || req.body?.apiKey) {
        provider = 'gemini';
      } else if (process.env.GROQ_API_KEY || req.body?.groqApiKey) {
        provider = 'groq';
      } else {
        provider = 'system';
      }
    }
  }

  if (!modelName && provider !== 'system') {
    if (provider === 'gemini') {
      modelName = 'gemini-2.5-flash';
    } else if (provider === 'groq') {
      modelName = 'qwen/qwen3.8-27b';
    } else if (provider === 'cloudflare') {
      modelName = '@cf/black-forest-labs/flux-1-schnell';
    }
  }

  const usage = meta.usage || capturedBody?.usage || capturedBody?.usageMetadata || capturedBody?.data?.usage || {};
  const explicitPrompt = usage.prompt_tokens ?? usage.promptTokens ?? usage.promptTokenCount;
  const explicitCompletion = usage.completion_tokens ?? usage.completionTokens ?? usage.candidatesTokenCount;
  const explicitTotal = usage.total_tokens ?? usage.totalTokens ?? usage.totalTokenCount;

  return {
    provider,
    modelName: modelName ? String(modelName).slice(0, 100) : null,
    isSystemTask: provider === 'system',
    explicitPrompt: explicitPrompt !== undefined && explicitPrompt !== null ? Number(explicitPrompt) : null,
    explicitCompletion: explicitCompletion !== undefined && explicitCompletion !== null ? Number(explicitCompletion) : null,
    explicitTotal: explicitTotal !== undefined && explicitTotal !== null ? Number(explicitTotal) : null
  };
}

async function logAiRun({
  articleId = null,
  userId = null,
  taskType = 'unknown',
  provider = 'system',
  modelName = null,
  promptTokens = 0,
  completionTokens = 0,
  totalTokens = null,
  latencyMs = 0,
  status = 'success',
  errorMessage = null,
  metadata = null
} = {}) {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (!pool || !pool.connected) return null;

    const pTok = Math.max(0, parseInt(promptTokens, 10) || 0);
    const cTok = Math.max(0, parseInt(completionTokens, 10) || 0);
    const tTok = totalTokens !== null && totalTokens !== undefined
      ? Math.max(0, parseInt(totalTokens, 10) || 0)
      : (pTok + cTok);

    const safeStatus = ['success', 'error', 'timeout', 'rate_limited'].includes(status)
      ? status
      : 'error';

    const req = pool.request();
    req.input('articleId', sql.Int, articleId ? parseInt(articleId, 10) || null : null);
    req.input('userId', sql.Int, userId ? parseInt(userId, 10) || null : null);
    req.input('taskType', sql.VarChar(60), String(taskType || 'unknown').slice(0, 60));
    req.input('provider', sql.VarChar(30), String(provider || 'system').slice(0, 30));
    req.input('modelName', sql.VarChar(100), modelName ? String(modelName).slice(0, 100) : null);
    req.input('promptTokens', sql.Int, pTok);
    req.input('completionTokens', sql.Int, cTok);
    req.input('totalTokens', sql.Int, tTok);
    req.input('latencyMs', sql.Int, Math.max(0, parseInt(latencyMs, 10) || 0));
    req.input('status', sql.VarChar(20), safeStatus);
    req.input('errorMessage', sql.NVarChar(1000), errorMessage ? String(errorMessage).slice(0, 1000) : null);
    req.input('metadataJson', sql.NVarChar(sql.MAX), metadata ? JSON.stringify(metadata).slice(0, 4000) : null);

    const result = await req.query(`
      INSERT INTO dbo.AI_RUNS (
        ArticleId, UserId, TaskType, Provider, ModelName,
        PromptTokens, CompletionTokens, TotalTokens, LatencyMs,
        Status, ErrorMessage, MetadataJson
      )
      OUTPUT INSERTED.RunId
      VALUES (
        @articleId, @userId, @taskType, @provider, @modelName,
        @promptTokens, @completionTokens, @totalTokens, @latencyMs,
        @status, @errorMessage, @metadataJson
      )
    `);
    return result.recordset?.[0]?.RunId || null;
  } catch (err) {
    console.warn('[AI Telemetry] Không thể ghi dbo.AI_RUNS:', err.message);
    return null;
  }
}

async function getAiTelemetrySummary(days = 30) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) {
    return {
      periodDays: days,
      connected: false,
      totals: { totalRuns: 0, successRuns: 0, errorRuns: 0, successRate: 0, totalTokens: 0, avgLatencyMs: 0 },
      byProvider: [],
      byTaskType: []
    };
  }

  const safeDays = Math.min(365, Math.max(1, parseInt(days, 10) || 30));

  const [totalsRes, providerRes, taskRes] = await Promise.all([
    pool.request()
      .input('days', sql.Int, safeDays)
      .query(`
        SELECT
          COUNT(*) AS totalRuns,
          SUM(CASE WHEN Status = 'success' THEN 1 ELSE 0 END) AS successRuns,
          SUM(CASE WHEN Status <> 'success' THEN 1 ELSE 0 END) AS errorRuns,
          ISNULL(SUM(PromptTokens), 0) AS promptTokens,
          ISNULL(SUM(CompletionTokens), 0) AS completionTokens,
          ISNULL(SUM(TotalTokens), 0) AS totalTokens,
          ISNULL(AVG(CAST(LatencyMs AS FLOAT)), 0) AS avgLatencyMs
        FROM dbo.AI_RUNS
        WHERE CreatedAt >= DATEADD(DAY, -@days, SYSUTCDATETIME())
      `),
    pool.request()
      .input('days', sql.Int, safeDays)
      .query(`
        SELECT
          Provider AS provider,
          COUNT(*) AS runs,
          SUM(CASE WHEN Status = 'success' THEN 1 ELSE 0 END) AS successRuns,
          ISNULL(SUM(TotalTokens), 0) AS totalTokens,
          ISNULL(AVG(CAST(LatencyMs AS FLOAT)), 0) AS avgLatencyMs
        FROM dbo.AI_RUNS
        WHERE CreatedAt >= DATEADD(DAY, -@days, SYSUTCDATETIME())
        GROUP BY Provider
        ORDER BY runs DESC
      `),
    pool.request()
      .input('days', sql.Int, safeDays)
      .query(`
        SELECT TOP 15
          TaskType AS taskType,
          COUNT(*) AS runs,
          ISNULL(SUM(TotalTokens), 0) AS totalTokens,
          ISNULL(AVG(CAST(LatencyMs AS FLOAT)), 0) AS avgLatencyMs
        FROM dbo.AI_RUNS
        WHERE CreatedAt >= DATEADD(DAY, -@days, SYSUTCDATETIME())
        GROUP BY TaskType
        ORDER BY runs DESC
      `)
  ]);

  const t = totalsRes.recordset[0] || {};
  const totalRuns = Number(t.totalRuns) || 0;
  const successRuns = Number(t.successRuns) || 0;

  return {
    periodDays: safeDays,
    connected: true,
    totals: {
      totalRuns,
      successRuns,
      errorRuns: Number(t.errorRuns) || 0,
      successRate: totalRuns > 0 ? Math.round((successRuns / totalRuns) * 1000) / 10 : 100,
      promptTokens: Number(t.promptTokens) || 0,
      completionTokens: Number(t.completionTokens) || 0,
      totalTokens: Number(t.totalTokens) || 0,
      avgLatencyMs: Math.round(Number(t.avgLatencyMs) || 0)
    },
    byProvider: providerRes.recordset.map((r) => ({
      provider: r.provider,
      runs: Number(r.runs) || 0,
      successRuns: Number(r.successRuns) || 0,
      totalTokens: Number(r.totalTokens) || 0,
      avgLatencyMs: Math.round(Number(r.avgLatencyMs) || 0)
    })),
    byTaskType: taskRes.recordset.map((r) => ({
      taskType: r.taskType,
      runs: Number(r.runs) || 0,
      totalTokens: Number(r.totalTokens) || 0,
      avgLatencyMs: Math.round(Number(r.avgLatencyMs) || 0)
    }))
  };
}

async function getRecentAiRuns(limit = 30) {
  const pool = getMssqlPool ? getMssqlPool() : null;
  if (!pool || !pool.connected) return [];

  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 30));
  const res = await pool.request()
    .input('limit', sql.Int, safeLimit)
    .query(`
      SELECT TOP (@limit)
        r.RunId, r.ArticleId, r.UserId, r.TaskType, r.Provider, r.ModelName,
        r.PromptTokens, r.CompletionTokens, r.TotalTokens, r.LatencyMs,
        r.Status, r.ErrorMessage, r.CreatedAt,
        u.Email AS UserEmail, u.HoTen AS UserName,
        a.TieuDe AS ArticleTitle
      FROM dbo.AI_RUNS r
      LEFT JOIN dbo.USERS u ON r.UserId = u.UserId
      LEFT JOIN dbo.ARTICLES a ON r.ArticleId = a.ArticleId
      ORDER BY r.CreatedAt DESC
    `);

  return res.recordset || [];
}

/**
 * Middleware tự động đo & ghi nhận mọi request POST vào phân hệ AI (/api/ai/*)
 */
function aiTelemetryMiddleware(req, res, next) {
  if (req.method !== 'POST') return next();
  const start = Date.now();
  const taskType = (req.path || '/unknown').replace(/^\//, '') || 'unknown';
  let capturedBody = null;

  const origJson = res.json.bind(res);
  res.json = (body) => {
    capturedBody = body;
    return origJson(body);
  };

  res.on('finish', () => {
    const latencyMs = Date.now() - start;
    const isErr = res.statusCode >= 400 || (capturedBody && capturedBody.success === false);
    const status = res.statusCode === 429 ? 'rate_limited' : (isErr ? 'error' : 'success');

    const attr = inferTelemetryAttribution(taskType, req, res, capturedBody);
    const promptTokens = attr.explicitPrompt !== null
      ? attr.explicitPrompt
      : (attr.isSystemTask ? 0 : estimateTokensFromText(req.body?.prompt || req.body?.content || req.body?.message || ''));
    const completionTokens = attr.explicitCompletion !== null
      ? attr.explicitCompletion
      : ((attr.isSystemTask || isErr) ? 0 : estimateTokensFromText(capturedBody?.data || capturedBody?.reply || capturedBody?.content || capturedBody?.result || ''));
    const totalTokens = attr.explicitTotal !== null ? attr.explicitTotal : (promptTokens + completionTokens);

    logAiRun({
      articleId: req.body?.articleId || req.body?.article_id || null,
      userId: req.user?.id || null,
      taskType,
      provider: attr.provider,
      modelName: attr.modelName,
      promptTokens,
      completionTokens,
      totalTokens,
      latencyMs,
      status,
      errorMessage: isErr ? (capturedBody?.error || capturedBody?.message || `HTTP ${res.statusCode}`) : null,
      metadata: { statusCode: res.statusCode, route: req.originalUrl }
    }).catch(() => {});
  });

  next();
}

module.exports = {
  logAiRun,
  getAiTelemetrySummary,
  getRecentAiRuns,
  aiTelemetryMiddleware
};
