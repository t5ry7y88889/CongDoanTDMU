/**
 * Loads KNOWLEDGE_CHUNKS from MSSQL into the shared in-memory cache and reports knowledge-base status.
 */

'use strict';

const { getMssqlPool, isMssqlConnected } = require('../../mssql_db');
const { SOURCE_LABELS } = require('./textUtils');
const { getMemoryChunks, setMemoryChunks, areEmbeddingsLoaded, getLastSyncStats } = require('./cacheState');

async function loadChunksFromMssql({ includeEmbeddings = true } = {}) {
  const pool = getMssqlPool();
  if (!isMssqlConnected() || !pool) return null;
  try {
    const embeddingCol = includeEmbeddings ? ', EmbeddingJson' : '';
    const res = await pool.request().query(`
      SELECT ChunkId, SourceType, SourceId, ChunkIndex, Title, SectionHeader,
             ContentText, NormalizedText, EffectiveStatus, PublishedDate,
             MetadataJson, ContentHash, EmbeddingModel, UpdatedAt${embeddingCol}
      FROM dbo.KNOWLEDGE_CHUNKS
    `);
    const rows = (res.recordset || []).map((r) => {
      let embedding = null;
      if (includeEmbeddings && r.EmbeddingJson) {
        try {
          embedding = JSON.parse(r.EmbeddingJson);
        } catch {}
      }
      let metadata = {};
      if (r.MetadataJson) {
        try {
          metadata = JSON.parse(r.MetadataJson);
        } catch {}
      }
      return {
        chunkId: r.ChunkId,
        sourceType: r.SourceType,
        sourceId: r.SourceId,
        chunkIndex: r.ChunkIndex,
        title: r.Title,
        sectionHeader: r.SectionHeader || '',
        contentText: r.ContentText,
        normalizedText: r.NormalizedText,
        effectiveStatus: r.EffectiveStatus || 'active',
        publishedDate: r.PublishedDate || '',
        metadata,
        contentHash: r.ContentHash,
        embeddingModel: r.EmbeddingModel || null,
        embedding,
        updatedAt: r.UpdatedAt
      };
    });
    setMemoryChunks(rows, { hasEmbeddings: includeEmbeddings });
    return rows;
  } catch (err) {
    console.warn('[KnowledgeBase] Cannot read dbo.KNOWLEDGE_CHUNKS:', err.message);
    return null;
  }
}

async function getKnowledgeBaseStatus() {
  if (!getMemoryChunks().length || !areEmbeddingsLoaded()) {
    await loadChunksFromMssql({ includeEmbeddings: true });
  }
  const bySource = {};
  let withVector = 0;
  let activeCount = 0;
  let expiredCount = 0;
  let latestUpdated = null;

  for (const c of getMemoryChunks()) {
    bySource[c.sourceType] = (bySource[c.sourceType] || 0) + 1;
    if (Array.isArray(c.embedding) && c.embedding.length > 0) withVector++;
    if (c.effectiveStatus === 'active') activeCount++;
    else expiredCount++;
    if (c.updatedAt && (!latestUpdated || new Date(c.updatedAt) > new Date(latestUpdated))) {
      latestUpdated = c.updatedAt;
    }
  }

  return {
    totalChunks: getMemoryChunks().length,
    withVector,
    activeCount,
    expiredCount,
    bySource,
    sourceLabels: SOURCE_LABELS,
    mssqlConnected: isMssqlConnected(),
    lastUpdatedAt: latestUpdated,
    lastSyncStats: getLastSyncStats()
  };
}

module.exports = {
  getKnowledgeBaseStatus,
  loadChunksFromMssql
};
