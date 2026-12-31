/**
 * Public store facade: shared chunk cache accessors, MSSQL load/persist, syncKnowledgeBaseFromDb, status and ground-truth lookups.
 */

'use strict';

const sql = require('mssql');
const { getValidGeminiKey } = require('../../utils/noiDungBaoChi.util');
const { getMssqlPool, isMssqlConnected } = require('../../mssql_db');
const { sleepMs } = require('./textUtils');
const { batchEmbedTexts } = require('./embedder');
const { buildAllKnowledgeChunks } = require('./chunkBuilder');
const { getMemoryChunks, setMemoryChunks, getCacheLoadedAt, getLastSyncStats, setLastSyncStats } = require('./cacheState');
const { loadChunksFromMssql, getKnowledgeBaseStatus } = require('./chunkStore');
const { getOfficialGroundTruthSnapshot, lookupOfficialEntities } = require('./groundTruth');

/**
 * Dong bo kho tri thuc vao MSSQL dbo.KNOWLEDGE_CHUNKS (chi re-embed khi doi contentHash)
 */
async function syncKnowledgeBaseFromDb({ apiKey = '', withEmbeddings = true, maxNewEmbeddings = 1000 } = {}) {
  const startedAt = Date.now();
  const builtChunks = await buildAllKnowledgeChunks();
  const pool = getMssqlPool();

  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  let removed = 0;
  let embeddedCount = 0;
  const activeKey = withEmbeddings ? getValidGeminiKey(apiKey) : '';

  if (isMssqlConnected() && pool) {
    const existingRes = await pool.request().query(`
      SELECT ChunkId, SourceType, SourceId, ChunkIndex, ContentHash, EmbeddingModel, EmbeddingJson
      FROM dbo.KNOWLEDGE_CHUNKS
    `);
    const existingMap = new Map();
    for (const row of existingRes.recordset || []) {
      existingMap.set(`${row.SourceType}|${row.SourceId}|${row.ChunkIndex}`, row);
    }

    // Batch-embed cac chunk moi hoac bi thay doi contentHash hoac chua co vector (lo 20 chunk/request)
    const pendingEmbedKeys = [];
    for (const c of builtChunks) {
      const key = `${c.sourceType}|${c.sourceId}|${c.chunkIndex}`;
      const prev = existingMap.get(key);
      const hashChanged = !prev || prev.ContentHash !== c.contentHash;
      if ((hashChanged || !prev?.EmbeddingJson) && activeKey && pendingEmbedKeys.length < maxNewEmbeddings) {
        pendingEmbedKeys.push({ key, text: `${c.title}\n${c.contentText}` });
      }
    }

    const newlyEmbeddedMap = new Map();
    const BATCH_SIZE = 20;
    for (let i = 0; i < pendingEmbedKeys.length; i += BATCH_SIZE) {
      const batch = pendingEmbedKeys.slice(i, i + BATCH_SIZE);
      const batchRes = await batchEmbedTexts(batch.map((b) => b.text), activeKey);
      if (batchRes?.vectors) {
        batch.forEach((b, idx) => {
          if (batchRes.vectors[idx]) {
            newlyEmbeddedMap.set(b.key, {
              model: batchRes.model,
              json: JSON.stringify(batchRes.vectors[idx])
            });
            embeddedCount++;
          }
        });
      }
      if (i + BATCH_SIZE < pendingEmbedKeys.length) {
        await sleepMs(300);
      }
    }

    const activeKeys = new Set();

    for (const c of builtChunks) {
      const key = `${c.sourceType}|${c.sourceId}|${c.chunkIndex}`;
      activeKeys.add(key);
      const prev = existingMap.get(key);

      let embeddingModel = prev?.EmbeddingModel || null;
      let embeddingJson = prev?.EmbeddingJson || null;
      const hashChanged = !prev || prev.ContentHash !== c.contentHash;
      const freshEmb = newlyEmbeddedMap.get(key);
      if (freshEmb) {
        embeddingModel = freshEmb.model;
        embeddingJson = freshEmb.json;
      }

      if (!prev) {
        await pool.request()
          .input('SourceType', sql.NVarChar(40), c.sourceType)
          .input('SourceId', sql.NVarChar(80), c.sourceId)
          .input('ChunkIndex', sql.Int, c.chunkIndex)
          .input('Title', sql.NVarChar(500), c.title.slice(0, 500))
          .input('SectionHeader', sql.NVarChar(400), (c.sectionHeader || '').slice(0, 400))
          .input('ContentText', sql.NVarChar(sql.MAX), c.contentText)
          .input('NormalizedText', sql.NVarChar(sql.MAX), c.normalizedText)
          .input('EffectiveStatus', sql.NVarChar(20), c.effectiveStatus)
          .input('PublishedDate', sql.NVarChar(40), c.publishedDate || null)
          .input('MetadataJson', sql.NVarChar(sql.MAX), JSON.stringify(c.metadata || {}))
          .input('ContentHash', sql.VarChar(64), c.contentHash)
          .input('EmbeddingModel', sql.NVarChar(80), embeddingModel)
          .input('EmbeddingJson', sql.NVarChar(sql.MAX), embeddingJson)
          .query(`
            INSERT INTO dbo.KNOWLEDGE_CHUNKS
              (SourceType, SourceId, ChunkIndex, Title, SectionHeader, ContentText, NormalizedText,
               EffectiveStatus, PublishedDate, MetadataJson, ContentHash, EmbeddingModel, EmbeddingJson, UpdatedAt)
            VALUES
              (@SourceType, @SourceId, @ChunkIndex, @Title, @SectionHeader, @ContentText, @NormalizedText,
               @EffectiveStatus, @PublishedDate, @MetadataJson, @ContentHash, @EmbeddingModel, @EmbeddingJson, SYSUTCDATETIME())
          `);
        inserted++;
      } else if (hashChanged || (embeddingJson && !prev.EmbeddingJson)) {
        await pool.request()
          .input('ChunkId', sql.Int, prev.ChunkId)
          .input('Title', sql.NVarChar(500), c.title.slice(0, 500))
          .input('SectionHeader', sql.NVarChar(400), (c.sectionHeader || '').slice(0, 400))
          .input('ContentText', sql.NVarChar(sql.MAX), c.contentText)
          .input('NormalizedText', sql.NVarChar(sql.MAX), c.normalizedText)
          .input('EffectiveStatus', sql.NVarChar(20), c.effectiveStatus)
          .input('PublishedDate', sql.NVarChar(40), c.publishedDate || null)
          .input('MetadataJson', sql.NVarChar(sql.MAX), JSON.stringify(c.metadata || {}))
          .input('ContentHash', sql.VarChar(64), c.contentHash)
          .input('EmbeddingModel', sql.NVarChar(80), embeddingModel)
          .input('EmbeddingJson', sql.NVarChar(sql.MAX), embeddingJson)
          .query(`
            UPDATE dbo.KNOWLEDGE_CHUNKS
            SET Title = @Title,
                SectionHeader = @SectionHeader,
                ContentText = @ContentText,
                NormalizedText = @NormalizedText,
                EffectiveStatus = @EffectiveStatus,
                PublishedDate = @PublishedDate,
                MetadataJson = @MetadataJson,
                ContentHash = @ContentHash,
                EmbeddingModel = @EmbeddingModel,
                EmbeddingJson = @EmbeddingJson,
                UpdatedAt = SYSUTCDATETIME()
            WHERE ChunkId = @ChunkId
          `);
        updated++;
      } else {
        unchanged++;
      }
    }

    // Xoa chunk mo coi
    for (const [key, row] of existingMap.entries()) {
      if (!activeKeys.has(key)) {
        await pool.request()
          .input('ChunkId', sql.Int, row.ChunkId)
          .query('DELETE FROM dbo.KNOWLEDGE_CHUNKS WHERE ChunkId = @ChunkId');
        removed++;
      }
    }

    await loadChunksFromMssql();
  } else {
    setMemoryChunks(builtChunks.map((c, idx) => ({ ...c, chunkId: idx + 1, embedding: null })), { hasEmbeddings: false });
    inserted = builtChunks.length;
  }

  const bySource = {};
  for (const c of getMemoryChunks()) {
    bySource[c.sourceType] = (bySource[c.sourceType] || 0) + 1;
  }

  const syncStats = {
    totalChunks: getMemoryChunks().length,
    bySource,
    inserted,
    updated,
    unchanged,
    removed,
    embeddedCount,
    mssqlPersisted: Boolean(isMssqlConnected() && pool),
    durationMs: Date.now() - startedAt,
    syncedAt: new Date().toISOString()
  };

  setLastSyncStats(syncStats);
  return syncStats;
}

module.exports = {
  syncKnowledgeBaseFromDb,
  getMemoryChunks,
  setMemoryChunks,
  getCacheLoadedAt,
  getLastSyncStats,
  setLastSyncStats,
  loadChunksFromMssql,
  getKnowledgeBaseStatus,
  getOfficialGroundTruthSnapshot,
  lookupOfficialEntities
};
