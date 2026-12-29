/**
 * Real photo-archive search and TDMU style exemplars (anti-ALL-CAPS, anti-cliche, anti-thumbnail filters).
 */

'use strict';

const path = require('path');
const { loadDB } = require('../../db');
const { getArticlesFromDb } = require('../../mssql_db');
const { normalizeVietnamese, stripHtmlToPlain, tokenizeNormalized, isExtractedDocumentMedia, isThumbnailDuplicateMedia, resolvePreferredThumbUrl, isRawFilenameCaption, buildHumanMediaCaption, extractFolderFromObjectKey } = require('./textUtils');
const { loadChunksFromMssql } = require('./chunkStore');
const { fetchAllMediaAssetsForKnowledge } = require('./groundTruth');
const { syncKnowledgeBaseFromDb } = require('./storeAndSync');
const { getMemoryChunks, getCacheLoadedAt } = require('./cacheState');

const GENERIC_MEDIA_TOKENS = new Set([
  'hoi', 'ngay', 'truong', 'dai', 'hoc', 'cong', 'doan', 'nam', 'tdmu',
  'anh', 'hinh', 'hoat', 'dong', 'chuong', 'trinh', 'tai', 'cua', 'cho', 'tu', 'lieu'
]);


/**
 * Tim kiem thu vien anh that cua Cong doan TDMU (dbo.MEDIA_ASSETS + lien ket bai viet)
 * - Loai bo ban sao folder='thumbs' / '/uploads/thumbs/' va trang scan tai lieu
 * - Uu tien ThumbUrl de hien thi card nhe, gan caption/tieu de tieng Viet doc duoc tu bai viet lien ket
 * - Xep hang uu tien cum tu chinh xac & nhieu tu khoa hon tu khoa don chung chung (VD: "hoi")
 * @param {string} query
 * @param {number} [limit=12]
 */

async function searchMediaAssets(query = '', limit = 12) {
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 12));
  if (!getMemoryChunks().length || Date.now() - getCacheLoadedAt() > 5 * 60 * 1000) {
    const loaded = await loadChunksFromMssql();
    if (!loaded || loaded.length === 0) {
      await syncKnowledgeBaseFromDb({ withEmbeddings: false });
    }
  }

  // Build quick article title lookup by id & also collect published article photos not yet in MEDIA_ASSETS
  const articleTitleById = new Map();
  let publishedArticles = [];
  try {
    const arts = await getArticlesFromDb('all', 'published');
    if (Array.isArray(arts)) publishedArticles = arts;
  } catch {}
  for (const a of publishedArticles) {
    if (a?.id && a?.title) articleTitleById.set(String(a.id), String(a.title).trim());
  }
  for (const c of getMemoryChunks()) {
    if (c.sourceType === 'article' && c.sourceId && c.title && !articleTitleById.has(String(c.sourceId))) {
      articleTitleById.set(String(c.sourceId), c.title);
    }
  }

  let mediaChunks = getMemoryChunks().filter((c) => c.sourceType === 'media');
  if (mediaChunks.length === 0) {
    const rawMedia = await fetchAllMediaAssetsForKnowledge();
    mediaChunks = rawMedia.map((m) => {
      const objectKey = String(m.ObjectKey || '').trim();
      const fileName = String(m.FileName || path.basename(objectKey || 'media')).trim();
      const folder = extractFolderFromObjectKey(objectKey);
      const artIdMatch = fileName.match(/^art_(\d+)_/i);
      const linkedTitle = artIdMatch ? (articleTitleById.get(artIdMatch[1]) || null) : null;
      const caption = buildHumanMediaCaption({
        aiCaption: m.AiCaption || '',
        altText: m.AltText || '',
        articleTitle: linkedTitle || '',
        folder,
        fileName
      });
      const text = `${caption} ${linkedTitle || ''} ${fileName} ${folder} ${m.AiCaption || ''} ${m.AltText || ''}`;
      return {
        sourceId: String(m.AssetId),
        title: caption,
        contentText: text,
        normalizedText: normalizeVietnamese(text),
        publishedDate: m.CreatedAt ? new Date(m.CreatedAt).toISOString().slice(0, 10) : '',
        metadata: {
          assetId: m.AssetId,
          fileName,
          objectKey,
          thumbKey: resolvePreferredThumbUrl(objectKey, m.ThumbKey || ''),
          folder,
          mimeType: m.MimeType || '',
          aiCaption: m.AiCaption || '',
          altText: m.AltText || caption,
          caption,
          articleId: artIdMatch ? Number(artIdMatch[1]) : null,
          articleTitle: linkedTitle
        }
      };
    });
  }

  // Only genuine event/article photographs (exclude scanned PDF/office pages & thumbs duplicates)
  const seenObjectKeys = new Set();
  const imageChunks = [];
  for (const c of mediaChunks) {
    const meta = c.metadata || {};
    const mime = String(meta.mimeType || '').toLowerCase();
    const fileName = String(meta.fileName || '').trim();
    const key = String(meta.objectKey || fileName || '').trim();
    const folder = String(meta.folder || extractFolderFromObjectKey(key)).trim();

    if (isExtractedDocumentMedia(fileName, key)) continue;
    if (isThumbnailDuplicateMedia(folder, key)) continue;
    if (!(mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg)$/i.test(key.toLowerCase()))) continue;

    const dedupKey = key.toLowerCase();
    if (seenObjectKeys.has(dedupKey)) continue;
    seenObjectKeys.add(dedupKey);

    // Enrich missing articleTitle from art_<id>_... pattern
    let articleId = meta.articleId || null;
    let articleTitle = meta.articleTitle || null;
    if (!articleTitle) {
      const artIdMatch = fileName.match(/^art_(\d+)_/i);
      if (artIdMatch && articleTitleById.has(artIdMatch[1])) {
        articleId = articleId || Number(artIdMatch[1]);
        articleTitle = articleTitleById.get(artIdMatch[1]);
      }
    }

    const humanCaption = buildHumanMediaCaption({
      aiCaption: meta.aiCaption || '',
      altText: meta.altText || '',
      articleTitle: articleTitle || '',
      folder,
      fileName
    });
    const resolvedThumb = resolvePreferredThumbUrl(key, meta.thumbKey || '');
    const enrichedNorm = normalizeVietnamese(`${c.normalizedText || ''} ${articleTitle || ''} ${humanCaption}`);

    imageChunks.push({
      chunk: c,
      enrichedNorm,
      meta: {
        ...meta,
        folder,
        articleId,
        articleTitle,
        caption: humanCaption,
        thumbKey: resolvedThumb
      }
    });
  }

  // Augment with genuine published article cover/inline photos so conference/event covers (e.g. art_5_cover.jpg) are always searchable
  for (const a of publishedArticles) {
    const artTitle = String(a.title || a.TieuDe || '').trim();
    const artSummary = stripHtmlToPlain(a.summary || a.TomTat || '');
    const artDate = String(a.publishedAt || a.createdAt || '').slice(0, 10);
    if (!artTitle) continue;

    const imgCandidates = [];
    const coverUrl = String(a.image || a.HinhAnhDaiDien || '').trim();
    if (coverUrl && coverUrl.startsWith('/uploads/')) {
      imgCandidates.push({ url: coverUrl, isCover: true, idx: 0 });
    }
    const contentHtml = String(a.content || a.NoiDung || '');
    let imgMatch;
    const inlineRe = /<img[^>]+src=["'](\/uploads\/[^"']+)["'][^>]*>/gi;
    let bodyIdx = 0;
    while ((imgMatch = inlineRe.exec(contentHtml)) !== null) {
      bodyIdx++;
      imgCandidates.push({ url: imgMatch[1].trim(), isCover: false, idx: bodyIdx });
    }

    for (const cand of imgCandidates) {
      const key = cand.url.split('?')[0].trim();
      const fileName = path.basename(key);
      const folder = extractFolderFromObjectKey(key);
      if (isExtractedDocumentMedia(fileName, key)) continue;
      if (isThumbnailDuplicateMedia(folder, key)) continue;
      if (!/\.(jpe?g|png|webp|gif)$/i.test(key)) continue;

      const dedupKey = key.toLowerCase();
      if (seenObjectKeys.has(dedupKey)) continue;
      seenObjectKeys.add(dedupKey);

      const humanCaption = cand.isCover
        ? `Ảnh bìa: ${artTitle}`
        : `${artTitle} (ảnh tư liệu #${cand.idx})`;
      const resolvedThumb = resolvePreferredThumbUrl(key, '');
      const enrichedNorm = normalizeVietnamese(`${artTitle} ${artSummary.slice(0, 260)} ${humanCaption} ${fileName}`);

      imageChunks.push({
        chunk: {
          sourceId: `art_${a.id}_${cand.isCover ? 'cover' : cand.idx}`,
          publishedDate: artDate
        },
        enrichedNorm,
        meta: {
          assetId: `art_${a.id}_${cand.isCover ? 'cover' : cand.idx}`,
          fileName,
          objectKey: key,
          thumbKey: resolvedThumb,
          folder,
          mimeType: key.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
          aiCaption: '',
          altText: humanCaption,
          caption: humanCaption,
          articleId: a.id,
          articleTitle: artTitle
        }
      });
    }
  }

  const qNorm = normalizeVietnamese(query || '');
  const qTokens = tokenizeNormalized(qNorm);
  const qBigrams = [];
  for (let i = 0; i < qTokens.length - 1; i++) {
    qBigrams.push(`${qTokens[i]} ${qTokens[i + 1]}`);
  }

  const scored = imageChunks.map(({ chunk: c, enrichedNorm, meta }) => {
    let score = 0;
    let matchedDistinctTokens = 0;
    let matchedSpecificTokens = 0;
    let exactPhraseHit = false;
    let bigramHits = 0;

    if (!qNorm) {
      score = (meta.aiCaption ? 3 : 1) + (meta.articleId ? 2 : 0) + (meta.thumbKey && meta.thumbKey !== meta.objectKey ? 1 : 0);
    } else {
      const hay = ` ${enrichedNorm} `;
      const captionHay = ` ${normalizeVietnamese(`${meta.aiCaption || ''} ${meta.articleTitle || ''} ${meta.caption || ''}`)} `;

      if (hay.includes(` ${qNorm} `)) {
        exactPhraseHit = true;
        score += 36;
        if (captionHay.includes(` ${qNorm} `)) score += 14;
      }

      for (const bg of qBigrams) {
        if (hay.includes(` ${bg} `)) {
          bigramHits++;
          score += 18;
          if (captionHay.includes(` ${bg} `)) score += 8;
        }
      }

      for (const tk of qTokens) {
        const isGeneric = GENERIC_MEDIA_TOKENS.has(tk);
        if (hay.includes(` ${tk} `)) {
          matchedDistinctTokens++;
          if (!isGeneric) matchedSpecificTokens++;
          score += isGeneric ? 1.2 : 6.5;
          if (captionHay.includes(` ${tk} `)) score += isGeneric ? 0.6 : 3;
        }
      }

      if (qTokens.length >= 2 && matchedDistinctTokens === qTokens.length) {
        score += 22;
      }
      if (meta.aiCaption && score > 0) score += 2;
      if (meta.articleId && score > 0) score += 1.5;
    }

    const isStrongMatch = !qNorm
      || exactPhraseHit
      || bigramHits > 0
      || (qTokens.length >= 2 && matchedDistinctTokens >= Math.min(2, qTokens.length))
      || (qTokens.length === 1 && matchedDistinctTokens === 1);

    return { chunk: c, meta, score, isStrongMatch, matchedSpecificTokens };
  });

  let picked;
  if (!qNorm) {
    picked = scored.sort((a, b) => b.score - a.score).slice(0, safeLimit);
  } else {
    const strongMatches = scored
      .filter((x) => x.isStrongMatch && x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (strongMatches.length > 0) {
      picked = strongMatches.slice(0, safeLimit);
    } else {
      const specificMatches = scored
        .filter((x) => x.matchedSpecificTokens > 0 && x.score > 0)
        .sort((a, b) => b.score - a.score);
      if (specificMatches.length > 0) {
        picked = specificMatches.slice(0, safeLimit);
      } else {
        const weakMatches = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
        picked = (weakMatches.length > 0 ? weakMatches : scored.sort((a, b) => b.score - a.score)).slice(0, safeLimit);
      }
    }
  }

  return picked.map(({ chunk, meta, score }) => {
    const cleanCaption = meta.caption || buildHumanMediaCaption({
      aiCaption: meta.aiCaption,
      altText: meta.altText,
      articleTitle: meta.articleTitle,
      folder: meta.folder,
      fileName: meta.fileName
    });
    return {
      assetId: meta.assetId || Number(chunk.sourceId) || chunk.sourceId,
      fileName: meta.fileName || '',
      title: cleanCaption,
      caption: cleanCaption,
      url: meta.objectKey || '',
      thumbUrl: meta.thumbKey || meta.objectKey || '',
      folder: meta.folder || 'root',
      mimeType: meta.mimeType || 'image/jpeg',
      aiCaption: meta.aiCaption || '',
      altText: (!isRawFilenameCaption(meta.altText) ? meta.altText : cleanCaption),
      articleId: meta.articleId || null,
      articleTitle: meta.articleTitle || null,
      publishedDate: chunk.publishedDate || '',
      score: Number(score.toFixed(2))
    };
  });
}

const CLICHE_EXEMPLAR_OPENING_RE = /(?:^|[\s"“‘'(])h[oò][aà]\s+(?:chung\s+)?(?:trong\s+)?không\s+khí\b/i;

function isAllCapsHeadline(title = '') {
  const letters = String(title || '').match(/\p{L}/gu) || [];
  if (letters.length < 12) return false;
  const upperLetters = letters.filter((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase());
  return (upperLetters.length / letters.length) >= 0.8;
}


/**
 * Lay 2-3 bai bao da xuat ban that cua Cong doan TDMU lam mau van phong (Style Exemplars)
 * Loai bo tieu de ALL-CAPS va loi mo bai sao mon ("Hoa chung trong khong khi"...)
 * @param {{ query?: string, category?: string, limit?: number }} [options]
 */

async function getStyleExemplars({ query = '', category = '', limit = 3 } = {}) {
  const safeLimit = Math.max(1, Math.min(6, Number(limit) || 3));
  let articles = [];
  try {
    const fromDb = await getArticlesFromDb('all', 'published');
    if (Array.isArray(fromDb) && fromDb.length > 0) {
      articles = fromDb;
    }
  } catch {}

  if (!articles.length) {
    const fallback = loadDB();
    articles = (fallback.articles || fallback.tin_tuc || []).filter(
      (a) => !a.deletedAt && !a.DeletedAt && (a.status === 'published' || a.TrangThai === 'published')
    );
  }

  const qNorm = normalizeVietnamese(query || '');
  const qTokens = tokenizeNormalized(qNorm);
  const catNorm = normalizeVietnamese(category || '');

  const candidates = articles
    .map((a) => {
      const title = String(a.title || a.TieuDe || '').trim();
      const summary = stripHtmlToPlain(a.summary || a.TomTat || '');
      const plainBody = stripHtmlToPlain(a.content_web || a.content || a.NoiDung || '');
      const wordCount = plainBody.split(/\s+/).filter(Boolean).length;
      const catName = String(a.categoryName || a.ChuyenMuc || 'Hoạt động & Phong trào').trim();
      const publishedAt = String(a.publishedAt || a.createdAt || '').slice(0, 10);

      if (!title || wordCount < 45) return null;
      // Filter out ALL-CAPS headlines, ALL-CAPS openings/sapos and cliché openings so AI never learns bad style exemplars
      if (isAllCapsHeadline(title)) return null;
      if (isAllCapsHeadline(summary.slice(0, 120)) || isAllCapsHeadline(plainBody.slice(0, 120))) return null;
      if (CLICHE_EXEMPLAR_OPENING_RE.test(summary.slice(0, 140)) || CLICHE_EXEMPLAR_OPENING_RE.test(plainBody.slice(0, 220))) {
        return null;
      }

      let score = 1;
      const hay = normalizeVietnamese(`${title} ${summary} ${plainBody.slice(0, 800)}`);
      const catHay = normalizeVietnamese(catName);

      if (catNorm && (catHay.includes(catNorm) || catNorm.includes(catHay))) {
        score += 8;
      }
      if (qNorm && hay.includes(qNorm)) {
        score += 10;
      }
      for (const tk of qTokens) {
        if (hay.includes(tk)) score += 2.2;
      }
      // Prefer authentic editorial articles with solid length (180-1200 words)
      if (wordCount >= 180 && wordCount <= 1200) score += 2;
      if (summary.length >= 60) score += 1;

      const excerpt = plainBody.slice(0, 520).replace(/\s+\S*$/, '').trim();
      return {
        id: a.id,
        title,
        category: catName,
        summary: summary.slice(0, 260),
        excerpt,
        wordCount,
        publishedAt,
        _score: score
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (b._score !== a._score) return b._score - a._score;
      return String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''));
    });

  return candidates.slice(0, safeLimit).map((item) => {
    const copy = { ...item };
    delete copy._score;
    return copy;
  });
}

module.exports = {
  searchMediaAssets,
  getStyleExemplars
};
