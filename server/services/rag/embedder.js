/**
 * Gemini gemini-embedding-001 helpers: single/batch embeddings (429/503 exponential backoff), cosine similarity, query embedding cache, backfill.
 */

'use strict';

const sql = require('mssql');
const { getValidGeminiKey } = require('../../utils/noiDungBaoChi.util');
const { getMssqlPool, isMssqlConnected } = require('../../mssql_db');
const { sleepMs } = require('./textUtils');
const { loadChunksFromMssql, getKnowledgeBaseStatus } = require('./chunkStore');

const EMBEDDING_MODELS = ['gemini-embedding-001'];

const queryEmbeddingCache = new Map();
const QUERY_EMBED_TTL_MS = 15 * 60 * 1000;
const QUERY_EMBED_MAX_ENTRIES = 200;

function getCachedQueryEmbedding(normKey) {
  const entry = queryEmbeddingCache.get(normKey);
  if (!entry) return null;
  if (Date.now() - entry.at > QUERY_EMBED_TTL_MS) {
    queryEmbeddingCache.delete(normKey);
    return null;
  }
  return entry.value;
}

function setCachedQueryEmbedding(normKey, value) {
  if (queryEmbeddingCache.size >= QUERY_EMBED_MAX_ENTRIES) {
    const oldestKey = queryEmbeddingCache.keys().next().value;
    if (oldestKey) queryEmbeddingCache.delete(oldestKey);
  }
  queryEmbeddingCache.set(normKey, { value, at: Date.now() });
}

function l2Normalize(vec) {
  if (!Array.isArray(vec) || vec.length === 0) return null;
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (!norm) return null;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

async function embedSingleText(text, apiKey) {
  const activeKey = getValidGeminiKey(apiKey);
  if (!activeKey || !text) return null;

  for (const model of EMBEDDING_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(activeKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: { parts: [{ text: String(text).slice(0, 3500) }] }
        }),
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const values = data?.embedding?.values;
      if (Array.isArray(values) && values.length > 0) {
        return { model, vector: l2Normalize(values) };
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function batchEmbedTexts(texts, apiKey, { maxRetries = 4 } = {}) {
  const activeKey = getValidGeminiKey(apiKey);
  if (!activeKey || !Array.isArray(texts) || texts.length === 0) return null;

  for (const model of EMBEDDING_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${encodeURIComponent(activeKey)}`;
    const requests = texts.map((t) => ({
      model: `models/${model}`,
      content: { parts: [{ text: String(t || '').slice(0, 3000) }] }
    }));

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests }),
          signal: AbortSignal.timeout(25000)
        });
        if (res.status === 429 || res.status === 503) {
          const waitMs = Math.min(20000, 3000 * Math.pow(2, attempt));
          await sleepMs(waitMs);
          continue;
        }
        if (!res.ok) break;
        const data = await res.json();
        if (Array.isArray(data?.embeddings) && data.embeddings.length === texts.length) {
          return {
            model,
            vectors: data.embeddings.map((e) => l2Normalize(e?.values))
          };
        }
        break;
      } catch {
        if (attempt < maxRetries) {
          await sleepMs(1500 * (attempt + 1));
          continue;
        }
        break;
      }
    }
  }
  return null;
}

/**
 * Backfill Gemini vector embeddings cho cac chunk dang NULL EmbeddingJson trong dbo.KNOWLEDGE_CHUNKS
 */
async function backfillMissingEmbeddings({ apiKey = '', batchSize = 20, delayMs = 350, maxChunks = 1000 } = {}) {
  const activeKey = getValidGeminiKey(apiKey);
  const pool = getMssqlPool();
  if (!activeKey) {
    return { ok: false, error: 'Chưa cấu hình GEMINI_API_KEY hợp lệ.', embedded: 0 };
  }
  if (!isMssqlConnected() || !pool) {
    return { ok: false, error: 'MSSQL chưa kết nối.', embedded: 0 };
  }

  const missingRes = await pool.request().query(`
    SELECT TOP (${Math.max(1, Math.min(2000, Number(maxChunks) || 1000))})
      ChunkId, SourceType, Title, ContentText
    FROM dbo.KNOWLEDGE_CHUNKS
    WHERE EmbeddingJson IS NULL OR LEN(EmbeddingJson) < 20
    ORDER BY
      CASE SourceType
        WHEN 'site_setting' THEN 1
        WHEN 'org_leader' THEN 2
        WHEN 'org_unit' THEN 3
        WHEN 'org_board' THEN 4
        WHEN 'welfare' THEN 5
        WHEN 'document' THEN 6
        WHEN 'template' THEN 7
        WHEN 'article' THEN 8
        ELSE 9
      END,
      ChunkId ASC
  `);

  const rows = missingRes.recordset || [];
  let embedded = 0;
  let failedBatches = 0;
  const safeBatch = Math.max(1, Math.min(50, Number(batchSize) || 20));

  for (let i = 0; i < rows.length; i += safeBatch) {
    const batch = rows.slice(i, i + safeBatch);
    const texts = batch.map((r) => `${r.Title || ''}\n${r.ContentText || ''}`.trim());
    const batchRes = await batchEmbedTexts(texts, activeKey);
    if (batchRes?.vectors) {
      for (let j = 0; j < batch.length; j++) {
        const vec = batchRes.vectors[j];
        if (!vec) continue;
        await pool.request()
          .input('ChunkId', sql.Int, batch[j].ChunkId)
          .input('EmbeddingModel', sql.NVarChar(80), batchRes.model)
          .input('EmbeddingJson', sql.NVarChar(sql.MAX), JSON.stringify(vec))
          .query(`
            UPDATE dbo.KNOWLEDGE_CHUNKS
            SET EmbeddingModel = @EmbeddingModel,
                EmbeddingJson = @EmbeddingJson,
                UpdatedAt = SYSUTCDATETIME()
            WHERE ChunkId = @ChunkId
          `);
        embedded++;
      }
    } else {
      failedBatches++;
    }
    if (i + safeBatch < rows.length && delayMs > 0) {
      await sleepMs(delayMs);
    }
  }

  await loadChunksFromMssql();
  const status = await getKnowledgeBaseStatus();
  return {
    ok: true,
    attempted: rows.length,
    embedded,
    failedBatches,
    totalChunks: status.totalChunks,
    withVector: status.withVector,
    coverage: status.totalChunks > 0 ? Number((status.withVector / status.totalChunks).toFixed(4)) : 0
  };
}

module.exports = {
  backfillMissingEmbeddings,
  batchEmbedTexts,
  getCachedQueryEmbedding,
  setCachedQueryEmbedding,
  cosineSimilarity,
  embedSingleText
};
