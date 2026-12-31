/**
 * Hybrid retrieval: lexical BM25 + exact code/entity + Gemini dense vector + Reciprocal Rank Fusion with authority/lifecycle boosts.
 */

'use strict';

const { getValidGeminiKey } = require('../../utils/noiDungBaoChi.util');
const { SOURCE_LABELS, normalizeVietnamese, tokenizeNormalized } = require('./textUtils');
const { getCachedQueryEmbedding, setCachedQueryEmbedding, cosineSimilarity, embedSingleText } = require('./embedder');
const { loadChunksFromMssql } = require('./chunkStore');
const { syncKnowledgeBaseFromDb } = require('./storeAndSync');
const { getMemoryChunks, areEmbeddingsLoaded, getCacheLoadedAt } = require('./cacheState');

/**
 * Hybrid Search: Lexical BM25/Exact + Cosine Vector + RRF + Lifecycle Penalty
 */
async function searchKnowledgeBase(query, { topK = 6, sourceTypes = null, includeInactive = false, apiKey = '', useVector = true } = {}) {
  const isCacheEmpty = !getMemoryChunks().length;
  const isCacheStale = Date.now() - getCacheLoadedAt() > 5 * 60 * 1000;
  const needsEmbeddingUpgrade = Boolean(useVector && !areEmbeddingsLoaded());
  if (isCacheEmpty || isCacheStale || needsEmbeddingUpgrade) {
    const loaded = await loadChunksFromMssql({ includeEmbeddings: Boolean(useVector) });
    if (!loaded || loaded.length === 0) {
      await syncKnowledgeBaseFromDb({ apiKey, withEmbeddings: false });
    }
  }

  const qRaw = String(query || '').trim();
  const qNorm = normalizeVietnamese(qRaw);
  const qTokens = tokenizeNormalized(qNorm);

  const asksMedia = /\b(anh|hinh anh|photo|media|thu vien anh|backdrop|banner)\b/.test(qNorm);
  let poolChunks = getMemoryChunks();
  if (Array.isArray(sourceTypes) && sourceTypes.length > 0) {
    const allowed = new Set(sourceTypes);
    poolChunks = poolChunks.filter((c) => allowed.has(c.sourceType));
  } else if (!asksMedia) {
    // Keep general RAG crisp by excluding pure media index unless requested
    poolChunks = poolChunks.filter((c) => c.sourceType !== 'media');
  }

  if (!includeInactive) {
    poolChunks = poolChunks.filter((c) => c.effectiveStatus !== 'draft');
  }

  if (!qNorm || poolChunks.length === 0) {
    return { query: qRaw, totalIndexed: getMemoryChunks().length, retrievalMode: 'empty', results: [] };
  }

  // 1. Lexical BM25-like + Word-Boundary + Exact Phrase + Document Code Boost
  const hasWord = (paddedText, token) => paddedText.includes(` ${token} `);
  const paddedChunks = poolChunks.map((c) => ({
    chunk: c,
    paddedText: ` ${c.normalizedText} `,
    paddedTitle: ` ${normalizeVietnamese(c.title)} `
  }));

  const docFreq = new Map();
  for (const tk of qTokens) {
    let df = 0;
    for (const pc of paddedChunks) {
      if (hasWord(pc.paddedText, tk)) df++;
    }
    docFreq.set(tk, df);
  }
  const N = poolChunks.length;

  const asksPresidentOnly = /\bchu tich\b/.test(qNorm) && !/\bpho\s+chu\s+tich\b/.test(qNorm);
  const asksVicePresident = /\bpho\s+chu\s+tich\b/.test(qNorm);

  // Build Vietnamese consecutive bigrams for phrase precision ("ho tro", "hoan canh", "kho khan", "doan vien"...)
  const qBigrams = [];
  for (let i = 0; i < qTokens.length - 1; i++) {
    qBigrams.push(`${qTokens[i]} ${qTokens[i + 1]}`);
  }

  const lexicalScored = paddedChunks.map(({ chunk: c, paddedText, paddedTitle }) => {
    let score = 0;

    if (paddedText.includes(` ${qNorm} `)) score += 12;
    if (paddedTitle.includes(` ${qNorm} `)) score += 10;

    let matchedTokenCount = 0;
    for (const tk of qTokens) {
      const df = docFreq.get(tk) || 0;
      const idf = Math.log((N + 1) / (df + 0.5)) + 1;
      if (hasWord(paddedText, tk)) {
        matchedTokenCount++;
        score += idf * 1.8;
        if (hasWord(paddedTitle, tk)) score += idf * 1.4;
      }
    }

    for (const bg of qBigrams) {
      if (paddedText.includes(` ${bg} `)) {
        score += 3.5;
        if (paddedTitle.includes(` ${bg} `)) score += 2.5;
      }
    }

    const tokenOverlap = qTokens.length > 0 ? matchedTokenCount / qTokens.length : 0;
    if (score > 0 && tokenOverlap > 0) {
      score *= (1 + tokenOverlap * 0.55);
    }

    if (asksPresidentOnly && c.sourceType === 'org_leader' && paddedTitle.includes(' chu tich ') && !paddedTitle.includes(' pho chu tich ')) {
      score += 22;
    } else if (asksVicePresident && c.sourceType === 'org_leader' && paddedTitle.includes(' pho chu tich ')) {
      score += 18;
    }

    const codeTokens = qNorm.match(/\b\d+\/[a-z0-9-]+\b/g) || [];
    for (const ct of codeTokens) {
      if (c.normalizedText.includes(ct)) score += 18;
    }

    return { chunk: c, lexScore: score, tokenOverlap };
  }).filter((x) => x.lexScore > 0)
    .sort((a, b) => b.lexScore - a.lexScore);

  // 2. Dense Vector Cosine — CHI kich hoat RRF vector khi vectorCoverage >= 0.85 de tranh lech xep hang
  const totalActiveChunks = poolChunks.length;
  const chunksWithVector = poolChunks.filter((c) => Array.isArray(c.embedding) && c.embedding.length > 0).length;
  const vectorCoverage = totalActiveChunks > 0 ? chunksWithVector / totalActiveChunks : 0;
  const canUseVectorRrf = Boolean(useVector && vectorCoverage >= 0.85 && getValidGeminiKey(apiKey));

  let vectorRanked = [];
  let retrievalMode = 'lexical_bm25_weighted';

  if (canUseVectorRrf) {
    let qEmb = getCachedQueryEmbedding(qNorm);
    if (!qEmb) {
      qEmb = await embedSingleText(qRaw, apiKey);
      if (qEmb?.vector) setCachedQueryEmbedding(qNorm, qEmb);
    }
    if (qEmb?.vector) {
      retrievalMode = 'hybrid_bm25_vector_rrf';
      vectorRanked = poolChunks
        .filter((c) => Array.isArray(c.embedding) && c.embedding.length === qEmb.vector.length)
        .map((c) => ({ chunk: c, vecScore: cosineSimilarity(qEmb.vector, c.embedding) }))
        .filter((x) => x.vecScore >= 0.35)
        .sort((a, b) => b.vecScore - a.vecScore);
    }
  }

  // 3. Scoring: RRF khi vectorCoverage >= 0.85; BM25 + token overlap + authority/lifecycle khi < 0.85
  const lifecycleMultiplier = (status) => {
    if (status === 'superseded') return 0.45;
    if (status === 'expired') return 0.7;
    return 1.0;
  };

  const isLeaderIntent = /\b(chu tich|pho chu tich|chu nhiem|ubkt|ban thuong vu|ban chap hanh|uy vien|lanh dao|la ai|phu trach|nhiem vu|qd 08)\b/.test(qNorm);
  const isContactIntent = /\b(dia chi|hotline|so dien thoai|dien thoai|email|lien he|van phong)\b/.test(qNorm);
  const isUnitIntent = /\b(cdbp|to cong doan|cong doan bo phan|to truong|to pho|khoi)\b/.test(qNorm);
  const isWelfareIntent = /\b(phuc loi|ho tro|kho khan|hoan canh|tham hoi|tro cap|om dau|hiem ngheo|mai am cong doan|qua tet|chinh sach ho tro|che do|bao hiem|thai san)\b/.test(qNorm);
  const isDocumentIntent = /\b(quyet dinh|ke hoach|thong bao|cong van|nghi quyet|quy che|van ban|huong dan|so hieu)\b/.test(qNorm);

  const authorityMultiplier = (chunk) => {
    if (isLeaderIntent) {
      if (chunk.sourceType === 'org_leader') {
        const titleNorm = normalizeVietnamese(chunk.title);
        if (asksPresidentOnly && /\bchu tich\b/.test(titleNorm) && !/\bpho\s+chu\s+tich\b/.test(titleNorm)) {
          return 2.2;
        }
        return 1.75;
      }
      if (chunk.sourceType === 'org_board') return 1.25;
    }
    if (isUnitIntent && chunk.sourceType === 'org_unit') return 1.35;
    if (isContactIntent && chunk.sourceType === 'site_setting') return 1.4;
    if (isWelfareIntent) {
      if (chunk.sourceType === 'welfare') return 1.5;
      if (chunk.sourceType === 'document') return 1.15;
    }
    if (isDocumentIntent && chunk.sourceType === 'document') return 1.25;
    return 1.0;
  };

  const scoreMap = new Map();

  if (retrievalMode === 'hybrid_bm25_vector_rrf' && vectorRanked.length > 0) {
    const rrfK = 40;
    lexicalScored.slice(0, 30).forEach((item, rank) => {
      const id = `${item.chunk.sourceType}|${item.chunk.sourceId}|${item.chunk.chunkIndex}`;
      const entry = scoreMap.get(id) || { chunk: item.chunk, baseScore: 0, lexScore: item.lexScore, vecScore: 0 };
      entry.baseScore += 1 / (rrfK + rank + 1);
      entry.lexScore = item.lexScore;
      scoreMap.set(id, entry);
    });

    vectorRanked.slice(0, 30).forEach((item, rank) => {
      const id = `${item.chunk.sourceType}|${item.chunk.sourceId}|${item.chunk.chunkIndex}`;
      const entry = scoreMap.get(id) || { chunk: item.chunk, baseScore: 0, lexScore: 0, vecScore: item.vecScore };
      entry.baseScore += 1 / (rrfK + rank + 1);
      entry.vecScore = item.vecScore;
      scoreMap.set(id, entry);
    });
  } else {
    lexicalScored.slice(0, 40).forEach((item) => {
      const id = `${item.chunk.sourceType}|${item.chunk.sourceId}|${item.chunk.chunkIndex}`;
      scoreMap.set(id, {
        chunk: item.chunk,
        baseScore: item.lexScore,
        lexScore: item.lexScore,
        vecScore: 0
      });
    });
  }

  const results = [...scoreMap.values()]
    .map((entry) => {
      const finalScore = entry.baseScore * lifecycleMultiplier(entry.chunk.effectiveStatus) * authorityMultiplier(entry.chunk);
      const label = SOURCE_LABELS[entry.chunk.sourceType] || entry.chunk.sourceType;
      return {
        chunkId: entry.chunk.chunkId,
        sourceType: entry.chunk.sourceType,
        sourceLabel: label,
        sourceId: entry.chunk.sourceId,
        citation: `[Nguồn: ${label} — ${entry.chunk.title}]`,
        title: entry.chunk.title,
        sectionHeader: entry.chunk.sectionHeader,
        snippet: entry.chunk.contentText.slice(0, 600),
        effectiveStatus: entry.chunk.effectiveStatus,
        publishedDate: entry.chunk.publishedDate,
        metadata: entry.chunk.metadata || {},
        score: Number(finalScore.toFixed(4)),
        lexicalScore: Number(entry.lexScore.toFixed(2)),
        vectorScore: Number(entry.vecScore.toFixed(4))
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(20, Number(topK) || 6)));

  return {
    query: qRaw,
    totalIndexed: getMemoryChunks().length,
    retrievalMode,
    vectorCoverage: Number(vectorCoverage.toFixed(4)),
    results
  };
}

module.exports = {
  searchKnowledgeBase
};
