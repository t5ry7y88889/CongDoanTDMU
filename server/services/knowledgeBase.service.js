/**
 * ============================================================================
 * TDMU INSTITUTIONAL KNOWLEDGE BASE & HYBRID RAG ENGINE (facade)
 *
 * The implementation lives in ./rag/:
 *   textUtils      - normalisation, HTML stripping, structured chunking, PDF text
 *   embedder       - Gemini embeddings, cosine similarity, embedding backfill
 *   cacheState     - shared live in-memory chunk cache accessors
 *   chunkStore     - MSSQL KNOWLEDGE_CHUNKS loader and knowledge-base status
 *   groundTruth    - structured official data snapshot and entity lookup
 *   chunkBuilder   - builds every chunk from the official data sources
 *   storeAndSync   - store surface and syncKnowledgeBaseFromDb
 *   hybridSearch   - BM25 + dense vector RRF retrieval
 *   mediaAndStyle  - photo archive search and style exemplars
 * ============================================================================
 */

const {
  SOURCE_LABELS,
  isExtractedDocumentMedia,
  normalizeVietnamese,
  stripHtmlToPlain,
  chunkStructuredText,
  extractPdfTextWithPyMuPdf
} = require('./rag/textUtils');
const { backfillMissingEmbeddings } = require('./rag/embedder');
const {
  syncKnowledgeBaseFromDb,
  getKnowledgeBaseStatus,
  getOfficialGroundTruthSnapshot,
  lookupOfficialEntities
} = require('./rag/storeAndSync');
const { searchKnowledgeBase } = require('./rag/hybridSearch');
const { searchMediaAssets, getStyleExemplars } = require('./rag/mediaAndStyle');

module.exports = {
  SOURCE_LABELS,
  isExtractedDocumentMedia,
  normalizeVietnamese,
  stripHtmlToPlain,
  chunkStructuredText,
  extractPdfTextWithPyMuPdf,
  getOfficialGroundTruthSnapshot,
  lookupOfficialEntities,
  syncKnowledgeBaseFromDb,
  backfillMissingEmbeddings,
  searchKnowledgeBase,
  searchMediaAssets,
  getStyleExemplars,
  getKnowledgeBaseStatus
};
