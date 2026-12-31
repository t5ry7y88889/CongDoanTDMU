const { insertArticleToDb } = require('../../mssql_db');
const { verifyArticleFacts } = require('../../services/factVerification.service');
const { fixVietnameseFont } = require('../../services/dichVuDocTaiLieu.service');
const {
  getOfficialGroundTruthSnapshot,
  searchKnowledgeBase,
  getStyleExemplars
} = require('../../services/knowledgeBase.service');
const {
  buildJournalismSystemPrompt,
  preserveVietnameseAcronymsInTitle
} = require('../../services/vietnameseEditorialRules');
const { getValidGeminiKey, getValidGroqKey } = require('../../utils/noiDungBaoChi.util');
const {
  normalizeEditorialBrief,
  buildEditorialBriefText,
  resolveGenreHashtag,
  sseWrite
} = require('./helpers');
const { normalizeGenreKey, GENRE_DEFINITIONS } = require('./genres');
const {
  prepareAutopilotPhotos,
  buildHtmlFormatRules,
  streamWebArticle,
  finalizeWebContent,
  runBoundedAutoFixPass,
  adaptSocialContent
} = require('./autopilotSteps');

function buildFileTexts(allFiles) {
  return allFiles
    .map((f, i) => `--- TÀI LIỆU ${i + 1}: ${f.name || 'Tài liệu'} ---\n${fixVietnameseFont(f.text || f.markdown || f.rawText || '')}`)
    .join('\n\n');
}

function buildPhotoList(cleanPhotos) {
  return cleanPhotos.map((p, i) => {
    const tlTag = p.timelineId ? ` | Gắn mốc timeline: ${p.timelineId}` : '';
    const plTag = p.placement ? ` | Vị trí: ${p.placement}` : '';
    return `Ảnh ${i + 1}: ${p.caption} (URL: ${p.url}${tlTag}${plTag})`;
  }).join('\n');
}

function slugifyTitle(title) {
  return title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) + '-' + Date.now();
}

async function autopilotGenerateArticle(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const {
    sourceText,
    filesInfo,
    attachedFiles,
    photos,
    selectedPhotos,
    editorialBrief = null,
    userPrompt,
    genre: rawGenre,
    apiKey,
    groqApiKey
  } = req.body || {};
  const genre = normalizeGenreKey(rawGenre, 'tin_hoat_dong');
  const activeKey = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);

  if (!activeKey && !activeGroq) {
    sseWrite(res, { step: 'error', error: 'Chưa cấu hình Gemini hoặc Groq API Key.' });
    return res.end();
  }

  const normalizedBrief = editorialBrief ? normalizeEditorialBrief(editorialBrief) : null;
  const allFiles = [
    ...(Array.isArray(filesInfo) ? filesInfo : []),
    ...(Array.isArray(attachedFiles) ? attachedFiles : [])
  ];

  const rawPhotos = (Array.isArray(selectedPhotos) && selectedPhotos.length > 0)
    ? selectedPhotos
    : (Array.isArray(photos) ? photos : []);
  const cleanPhotos = await prepareAutopilotPhotos({
    res, rawPhotos, normalizedBrief, userPrompt, genre, activeKey, activeGroq
  });

  const genreHashtag = resolveGenreHashtag(genre);
  const genreName = GENRE_DEFINITIONS[genre]?.name || 'Tin Hoạt Động & Sự Kiện Phong Trào';
  const hasPhotos = cleanPhotos.length > 0;
  const fileTexts = buildFileTexts(allFiles);
  const photoList = hasPhotos ? buildPhotoList(cleanPhotos) : '';

  const briefBlock = normalizedBrief
    ? `HỒ SƠ SỰ KIỆN & TIMELINE ĐÃ BIÊN TẬP VIÊN PHÊ DUYỆT (BẮT BUỘC BÁM SÁT 100%, KHÔNG TỰ BỊA):\n${buildEditorialBriefText(normalizedBrief)}`
    : '';

  try {
    sseWrite(res, { step: 'status', message: 'Bước 1/3: Đang nạp CSDL chính thức TDMU, bài mẫu văn phong & chấp bút bài báo...' });

    const querySeed = [
      normalizedBrief?.eventName || '',
      userPrompt || '',
      allFiles[0]?.name || '',
      (fileTexts || sourceText || '').slice(0, 220)
    ].filter(Boolean).join(' ').slice(0, 300);

    const [officialSnapshot, styleExemplars, ragHits] = await Promise.all([
      getOfficialGroundTruthSnapshot(),
      getStyleExemplars({ query: querySeed, category: genreName, limit: 3 }),
      searchKnowledgeBase(querySeed || 'Công đoàn Trường Đại học Thủ Dầu Một', { topK: 5, apiKey: activeKey }).catch(() => ({ results: [] }))
    ]);

    const ragBlock = (ragHits?.results || [])
      .map((r, i) => `[RAG-${i + 1}] ${r.citation}: ${r.snippet.slice(0, 240)}`)
      .join('\n');

    const sourceBlock = [
      briefBlock,
      userPrompt ? `YÊU CẦU CỦA BIÊN TẬP VIÊN:\n${fixVietnameseFont(userPrompt)}` : '',
      fileTexts ? `TÀI LIỆU ĐÍNH KÈM:\n${fileTexts}` : '',
      hasPhotos ? `DANH SÁCH ẢNH TƯ LIỆU THẬT ĐÃ DUYỆT (CHỈ DÙNG CÁC URL NÀY KÈM CHÚ THÍCH BÁO CHÍ):\n${photoList}` : '',
      sourceText ? `NỘI DUNG BỔ SUNG:\n${fixVietnameseFont(sourceText)}` : '',
      ragBlock ? `NGỮ CẢNH KHO TRI THỨC TDMU:\n${ragBlock}` : ''
    ].filter(Boolean).join('\n\n---\n\n');

    const webSystemPrompt = buildJournalismSystemPrompt({
      genre: genre || genreName,
      styleExemplars,
      officialSnapshot,
      uploadedSourcesSummary: sourceBlock,
      extraInstructions: buildHtmlFormatRules(hasPhotos)
    });

    const webContent = await streamWebArticle({ res, activeKey, activeGroq, webSystemPrompt });
    let cleanWebContent = finalizeWebContent({
      webContent,
      cleanPhotos,
      hasPhotos,
      timeline: normalizedBrief?.timeline
    });

    const extractHeaderFields = (htmlStr) => {
      const tMatch = htmlStr.match(/<h1[^>]*>(.*?)<\/h1>/i);
      const sMatch = htmlStr.match(/<p class="sapo"[^>]*>.*?<strong>(.*?)<\/strong>/i) || htmlStr.match(/<p class="sapo"[^>]*>(.*?)<\/p>/i);
      return {
        extractedTitle: preserveVietnameseAcronymsInTitle(
          fixVietnameseFont(tMatch ? tMatch[1].replace(/<[^>]*>/g, '').trim() : (normalizedBrief?.eventName || (userPrompt ? userPrompt.slice(0, 100) : 'Bài Báo Mới')))
        ),
        extractedSummary: fixVietnameseFont(sMatch ? sMatch[1].replace(/<[^>]*>/g, '').trim() : htmlStr.replace(/<[^>]*>/g, '').slice(0, 200))
      };
    };

    sseWrite(res, { step: 'web_done' });
    sseWrite(res, { step: 'status', message: 'Bước 2/4: Đang kiểm chứng dữ kiện thực tế với tài liệu gốc & CSDL TDMU...' });

    const mergedSourceForAudit = [
      sourceText || '',
      userPrompt || '',
      normalizedBrief ? buildEditorialBriefText(normalizedBrief) : ''
    ].filter(Boolean).join('\n\n');

    let { extractedTitle, extractedSummary } = extractHeaderFields(cleanWebContent);
    let factReport = await verifyArticleFacts({
      title: extractedTitle,
      sapo: extractedSummary,
      bodyHtml: cleanWebContent,
      attachedFiles: allFiles,
      sourceText: mergedSourceForAudit,
      useLlm: false
    });

    // NCKH 1-pass bounded self-correction (max 1 pass to protect API quota) BEFORE adapting social channels
    const fixOutcome = await runBoundedAutoFixPass({
      res,
      html: cleanWebContent,
      factReport,
      title: extractedTitle,
      sapo: extractedSummary,
      attachedFiles: allFiles,
      sourceText: mergedSourceForAudit,
      officialSnapshot,
      cleanPhotos,
      hasPhotos,
      timeline: normalizedBrief?.timeline,
      activeKey,
      activeGroq
    });

    cleanWebContent = fixOutcome.html;
    factReport = fixOutcome.factReport;
    const autoFixMeta = fixOutcome.autoFix;
    if (autoFixMeta.accepted) {
      ({ extractedTitle, extractedSummary } = extractHeaderFields(cleanWebContent));
      sseWrite(res, {
        step: 'web_auto_fixed',
        webContent: cleanWebContent,
        autoFix: autoFixMeta,
        message: `Đã tự nắn sửa ${autoFixMeta.beforeBlockingCount - autoFixMeta.afterBlockingCount}/${autoFixMeta.beforeBlockingCount} lỗi sai lệch (vòng 1/1).`
      });
    }

    sseWrite(res, { step: 'status', message: 'Bước 3/4: AI đang chuyển thể từ bài báo đã kiểm chứng sang Fanpage Facebook & Zalo OA...' });

    const socialParsed = await adaptSocialContent({ cleanWebContent, genreHashtag, activeKey, activeGroq });
    const facebookContent = fixVietnameseFont(socialParsed.facebook || '');
    const zaloContent = fixVietnameseFont(socialParsed.zalo || '');

    sseWrite(res, {
      step: 'social_done',
      facebook: { caption: facebookContent, photos: cleanPhotos.slice(0, 3) },
      zalo: { message: zaloContent, shareLink: '' }
    });

    sseWrite(res, { step: 'status', message: 'Bước 4/4: Đang lưu bản nháp đã kiểm chứng vào hệ thống...' });

    const featuredPhoto = cleanPhotos.find((p) => p.isFeatured) || cleanPhotos[0];

    const newArticle = {
      title: extractedTitle,
      slug: slugifyTitle(extractedTitle),
      categoryId: 2,
      categoryName: genreName,
      summary: extractedSummary,
      content: cleanWebContent,
      image: (featuredPhoto && featuredPhoto.url && !featuredPhoto.url.includes('banner.jpg') && !featuredPhoto.url.includes('photo1.jpg')) ? featuredPhoto.url : '',
      author: 'Ban Biên tập Công đoàn TDMU',
      authorId: req.user?.id || 1,
      status: 'draft',
      statusName: 'Bản Nháp',
      isAiGenerated: true,
      aiPrompt: userPrompt || '',
      genre: genre || 'tin_hoat_dong',
      packageData: {
        facebook: { caption: facebookContent, photos: cleanPhotos.slice(0, 3) },
        zalo: { message: zaloContent },
        autoFix: autoFixMeta
      },
      photos: cleanPhotos
    };

    const created = await insertArticleToDb(newArticle);
    const realId = created?.id || 200;

    sseWrite(res, {
      step: 'all_done',
      articleId: realId,
      title: extractedTitle,
      summary: extractedSummary,
      webContent: cleanWebContent,
      factCheck: factReport,
      autoFix: autoFixMeta,
      slopScore: factReport.slopScore,
      styleIssues: factReport.styleIssues,
      styleExemplarsUsed: styleExemplars,
      message: autoFixMeta.accepted
        ? 'Hoàn tất! AI đã tạo bài, tự nắn sửa vòng 1/1 và đối chiếu lại trước khi lưu bản nháp.'
        : 'Hoàn tất! Bài báo đã được AI sáng tác, đối chiếu sự thật và lưu vào hệ thống.'
    });

    return res.end();
  } catch (err) {
    console.error('[AutoPilot Fatal Error]:', err.message);
    sseWrite(res, { step: 'error', error: 'Lỗi xử lý AI: ' + err.message });
    return res.end();
  }
}

module.exports = { autopilotGenerateArticle };
