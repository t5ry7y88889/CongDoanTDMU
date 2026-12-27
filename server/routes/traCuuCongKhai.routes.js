/**
 * Public read-only grounded search route.
 * Queries Hybrid BM25 + Vector index (dbo.KNOWLEDGE_CHUNKS) strictly across
 * public non-sensitive sources and strips any phone numbers / private metadata.
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const { searchKnowledgeBase } = require('../services/knowledgeBase.service');

const router = express.Router();

const ALLOWED_PUBLIC_SOURCES = [
  'site_setting',
  'org_leader',
  'org_board',
  'org_unit',
  'document',
  'template',
  'welfare',
  'article'
];

const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn tra cứu quá nhanh, vui lòng đợi một lát rồi thử lại.' }
});

function sanitizeSnippet(text) {
  if (!text) return '';
  return String(text)
    // Mask personal mobile numbers (plain or dot/dash/space formatted; keep official landline 0274.3.815.184)
    .replace(/(?<!\d)(0[35789](?:[\s.-]?\d){8})(?!\d)/g, '[ẩn SĐT]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

function resolvePublicHref(item) {
  const id = encodeURIComponent(String(item.sourceId || ''));
  switch (item.sourceType) {
    case 'article':
      return `/bai-viet?id=${id}`;
    case 'document':
      return '/van-ban';
    case 'template':
      return '/bieu-mau';
    case 'welfare':
      return '/phuc-loi-doan-vien';
    case 'org_leader':
    case 'org_board':
      return '/co-cau-to-chuc';
    case 'org_unit':
      return '/co-cau-to-chuc?tab=16-to-cong-doan';
    case 'site_setting':
      return '/lien-he';
    default:
      return '/';
  }
}

router.get('/search', searchLimiter, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 160);
    if (!q || q.length < 2) {
      return res.json({
        success: true,
        query: q,
        retrievalMode: 'idle',
        results: []
      });
    }

    const requestedType = String(req.query.type || '').trim();
    const sourceTypes =
      requestedType && ALLOWED_PUBLIC_SOURCES.includes(requestedType)
        ? [requestedType]
        : ALLOWED_PUBLIC_SOURCES;

    const topK = Math.max(1, Math.min(8, Number(req.query.limit) || 6));
    // Public search bar defaults to instant in-memory Lexical BM25 (<15ms even on cold queries).
    // Semantic vector embedding can be opted in explicitly via ?mode=semantic when needed.
    const useVector = String(req.query.mode || '').toLowerCase() === 'semantic';
    const searchRes = await searchKnowledgeBase(q, {
      topK,
      sourceTypes,
      includeInactive: false,
      useVector
    });

    const sanitizedResults = (searchRes.results || []).map((r) => ({
      sourceType: r.sourceType,
      sourceLabel: r.sourceLabel,
      sourceId: r.sourceId,
      title: r.title,
      sectionHeader: r.sectionHeader || '',
      snippet: sanitizeSnippet(r.snippet),
      effectiveStatus: r.effectiveStatus,
      publishedDate: r.publishedDate || '',
      score: r.score,
      href: resolvePublicHref(r)
    }));

    return res.json({
      success: true,
      query: q,
      retrievalMode: searchRes.retrievalMode,
      totalIndexed: searchRes.totalIndexed,
      results: sanitizedResults
    });
  } catch (err) {
    console.error('[PublicSearch] Error:', err.message);
    return res.status(500).json({
      success: false,
      message: 'Không thể thực hiện tra cứu lúc này. Vui lòng thử lại sau.'
    });
  }
});

module.exports = router;
