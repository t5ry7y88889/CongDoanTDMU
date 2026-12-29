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
const {
  GoogleGenAI,
  callGroqAPI,
  handleAiError,
  extractJsonFromText
} = require('../../services/dichVuAI.service');
const {
  getValidGeminiKey,
  getValidGroqKey,
  sanitizeAndNormalizeFactSheet,
  eliminateBulletPoints,
  normalizeArticleHtml,
  persistBase64Photo,
  resolveJournalisticPhotoCaption
} = require('../../utils/noiDungBaoChi.util');
const {
  normalizeEditorialBrief,
  buildEditorialBriefText,
  ensureSelectedPhotosInHtml
} = require('./helpers');
const { normalizeGenreKey } = require('./genres');

async function generateFromFacts(req, res) {
  const {
    factSheet,
    editorialBrief = null,
    selectedPhotos = [],
    attachedFiles = [],
    sourceText = '',
    genre: rawGenre,
    customInstructions,
    mediaPackage,
    apiKey,
    groqApiKey
  } = req.body || {};
  const genre = normalizeGenreKey(rawGenre, 'tin_hoat_dong');

  const activeKey = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);

  if (!activeKey && !activeGroq) {
    return res.status(400).json({
      success: false,
      error: 'Chưa cấu hình Gemini hoặc Groq API Key để sinh nội dung từ hồ sơ sự thật.'
    });
  }

  const fsData = sanitizeAndNormalizeFactSheet(factSheet);
  const normalizedBrief = editorialBrief ? normalizeEditorialBrief(editorialBrief) : null;

  // Collect photos from selectedPhotos (priority) + mediaPackage
  const rawPhotoPool = [];
  if (Array.isArray(selectedPhotos) && selectedPhotos.length > 0) {
    rawPhotoPool.push(...selectedPhotos);
  }
  if (mediaPackage && Array.isArray(mediaPackage.photos) && mediaPackage.photos.length > 0) {
    rawPhotoPool.push(...mediaPackage.photos.filter((p) => p && p.url && p.inArticle !== false));
  } else if (mediaPackage && mediaPackage.featured && mediaPackage.featured.url) {
    rawPhotoPool.push(mediaPackage.featured, ...(mediaPackage.inBody || []));
  }

  const seenPhotoUrls = new Set();
  const activePhotos = [];
  for (let i = 0; i < rawPhotoPool.length; i++) {
    const p = rawPhotoPool[i];
    if (!p || !p.url) continue;
    const persisted = persistBase64Photo(p, i);
    const cleanUrl = String(persisted.url || '').trim();
    if (!cleanUrl || seenPhotoUrls.has(cleanUrl)) continue;
    seenPhotoUrls.add(cleanUrl);
    activePhotos.push({
      ...persisted,
      url: cleanUrl,
      caption: resolveJournalisticPhotoCaption(persisted, i, normalizedBrief?.eventName || fsData.eventName || '', genre || ''),
      altText: persisted.altText || persisted.caption || `Ảnh hoạt động ${i + 1}`,
      timelineId: persisted.timelineId || null,
      placement: persisted.placement || (persisted.isFeatured ? 'after_sapo' : 'body'),
      isFeatured: Boolean(persisted.isFeatured || persisted.placement === 'cover' || persisted.placement === 'after_sapo')
    });
  }

  const hasRealImage = activePhotos.length > 0;
  const featuredPhoto = activePhotos.find((p) => p.isFeatured) || activePhotos[0] || null;

  const querySeed = [
    normalizedBrief?.eventName || fsData.eventName || '',
    normalizedBrief?.resultsSummary || fsData.significance || '',
    genre || ''
  ].filter(Boolean).join(' ').slice(0, 280);

  const [officialSnapshot, styleExemplars, ragHits] = await Promise.all([
    getOfficialGroundTruthSnapshot(),
    getStyleExemplars({ query: querySeed, category: genre || '', limit: 3 }),
    searchKnowledgeBase(querySeed || 'Công đoàn Trường Đại học Thủ Dầu Một', { topK: 5, apiKey: activeKey }).catch(() => ({ results: [] }))
  ]);

  const ragSummary = (ragHits?.results || [])
    .map((r, i) => `[RAG-${i + 1}] ${r.citation}: ${r.snippet.slice(0, 260)}`)
    .join('\n');

  const briefSection = normalizedBrief
    ? `HỒ SƠ SỰ KIỆN & TIMELINE ĐÃ BIÊN TẬP VIÊN PHÊ DUYỆT (NGUỒN SỰ THẬT TỐI CAO — TUYỆT ĐỐI BÁM SÁT):\n${buildEditorialBriefText(normalizedBrief)}`
    : `BẢNG DỮ LIỆU SỰ THẬT ĐÃ ĐƯỢC CÁN BỘ XÁC NHẬN (VERIFIED FACT SHEET):
- Tên sự kiện: ${fsData.eventName}
- Thời gian: ${fsData.eventTime} ngày ${fsData.eventDate}
- Địa điểm: ${fsData.location}
- Đơn vị tổ chức: ${fsData.organizer}
- Đại biểu tham dự: ${fsData.delegates}
- Quy mô tham dự: ${fsData.attendeesCount}
- Kinh phí / Quà tặng: ${fsData.budgetOrGifts}
- Các hoạt động chính:
${Array.isArray(fsData.keyActivities) ? fsData.keyActivities.map((a, i) => `  ${i + 1}. ${a}`).join('\n') : fsData.keyActivities}
- Ý nghĩa / Thông điệp: ${fsData.significance}
- Phát biểu: ${fsData.quotes}`;

  const attachedFilesSummary = (Array.isArray(attachedFiles) ? attachedFiles : [])
    .map((f, i) => `[Tệp ${i + 1}: ${f.name || 'Tài liệu'}]\n${fixVietnameseFont(String(f.text || f.markdown || f.rawText || '')).slice(0, 2500)}`)
    .join('\n\n');

  const uploadedSourcesSummary = [
    briefSection,
    attachedFilesSummary ? `TRÍCH ĐOẠN TÀI LIỆU ĐÍNH KÈM:\n${attachedFilesSummary}` : '',
    sourceText ? `TƯ LIỆU BỔ SUNG:\n${fixVietnameseFont(sourceText).slice(0, 2000)}` : '',
    ragSummary ? `NGỮ CẢNH KHO TRI THỨC TDMU:\n${ragSummary}` : ''
  ].filter(Boolean).join('\n\n');

  const photosPromptList = activePhotos.map((p, idx) =>
    `- Ảnh ${idx + 1} (${p === featuredPhoto ? 'ẢNH CHÍNH / SAU SAPO' : 'ẢNH NỘI DUNG'}${p.timelineId ? ` | Gắn mốc timeline: ${p.timelineId}` : ''}${p.placement ? ` | Vị trí: ${p.placement}` : ''}):
      * URL: ${p.url}
      * Chú thích báo chí: ${p.caption}
      * Thẻ Alt: ${p.altText || p.caption}`
  ).join('\n');

  const photoRules = hasRealImage
    ? `DANH SÁCH ẢNH TƯ LIỆU THẬT ĐÃ DUYỆT ĐỂ CHÈN VÀO BÀI BÁO (BẮT BUỘC SỬ DỤNG ĐÚNG CÁC URL NÀY, TUYỆT ĐỐI KHÔNG BỊA URL KHÁC):
${photosPromptList}
- Chèn ĐÚNG định dạng HTML: <figure class="image"><img src="URL" alt="..." /><figcaption>Chú thích ảnh</figcaption></figure> vào đúng phần diễn biến/timeline tương ứng của từng ảnh.
- KHÔNG tạo thêm thẻ <p> lặp lại chú thích bên dưới <figure>.`
    : 'SỰ KIỆN NÀY KHÔNG CÓ ẢNH ĐÍNH KÈM: Tuyệt đối KHÔNG chèn thẻ <img> hay <figure> giả vào HTML.';

  const extraInstructions = [
    `Thể loại bài viết: ${genre || 'tin_hoat_dong'}.`,
    customInstructions ? `Chỉ đạo biên tập viên: ${fixVietnameseFont(customInstructions)}` : '',
    photoRules,
    'Dòng cuối cùng của contentHtml chèn chữ ký căn phải: <div style="text-align: right; margin-top: 24px;"><p><strong>BBT</strong></p></div>.',
    `YÊU CẦU ĐẦU RA DUY NHẤT 1 ĐỐI TƯỢNG JSON HỢP LỆ (không thêm text ngoài JSON):
{
  "website": {
    "title": "Tiêu đề báo chí sắc gọn (≤ 75 ký tự, không viết HOA TOÀN BỘ cả câu nhưng BẮT BUỘC giữ nguyên viết hoa tên riêng, từ viết tắt TDMU, CĐCS, BCH, UBKT, CĐBP, CBVC, LĐLĐ, TP.HCM và chữ số La Mã như lần thứ X, khóa X, Đại hội XIV)",
    "subTitle": "Tiêu đề phụ súc tích",
    "sapo": "Đoạn Sapo 35-60 chữ bổ sung thông tin mới, không lặp tít",
    "contentHtml": "Toàn văn bài viết HTML chuẩn (<h2>, <p>, <blockquote>, <figure class=\\"image\\">...)",
    "summary": "Tóm tắt ngắn gọn 40-55 từ"
  },
  "facebook": {
    "caption": "Bài đăng Facebook Fanpage 150-230 từ, tự nhiên, lịch sự, kèm hashtag #CongDoanTDMU #TDMU"
  },
  "zalo": {
    "caption": "Thông báo Zalo OA trang trọng dưới 85 từ"
  },
  "infographic": {
    "highlights": "4 gạch đầu dòng thông tin/số liệu cốt lõi đúng nguồn"
  }
}`
  ].filter(Boolean).join('\n\n');

  const systemPrompt = buildJournalismSystemPrompt({
    genre: genre || 'tin_hoat_dong',
    styleExemplars,
    officialSnapshot,
    uploadedSourcesSummary,
    extraInstructions
  });

  let rawText = '';
  let sourceEngine = '';
  let lastErr = null;

  if (activeKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: activeKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `${systemPrompt}\n\nHãy viết bài báo và bộ nội dung đa kênh bám sát tuyệt đối Hồ sơ sự kiện & Timeline đã duyệt ở trên, trả về JSON hợp lệ.`,
        config: { responseMimeType: 'application/json', temperature: 0.35 }
      });
      rawText = response?.text || '';
      sourceEngine = 'Google Gemini 2.5 Flash Fact-Grounded Generator';
    } catch (err) {
      console.warn('[generateFromFacts Gemini warning]:', err.message);
      lastErr = err;
    }
  }

  if (!rawText && activeGroq) {
    try {
      rawText = await callGroqAPI(
        'Hãy viết bài báo Website và chuyển thể Facebook/Zalo bám sát 100% Hồ sơ sự kiện & Timeline đã cung cấp. Trả về JSON duy nhất.',
        systemPrompt,
        activeGroq,
        { requireJson: true, maxTokens: 4500, temperature: 0.35 }
      );
      sourceEngine = 'Groq Neural Fact-Grounded Generator';
    } catch (err) {
      console.warn('[generateFromFacts Groq warning]:', err.message);
      lastErr = err;
    }
  }

  if (!rawText) {
    return handleAiError(lastErr || new Error('AI không tạo được bài viết'), res, 'Generate From Facts AI');
  }

  try {
    const parsed = extractJsonFromText(rawText) || {};
    const pkg = parsed.package || parsed;
    if (!pkg.website || !pkg.website.contentHtml) {
      return res.status(502).json({
        success: false,
        error: 'AI trả về thiếu nội dung website.contentHtml.'
      });
    }

    pkg.website.title = preserveVietnameseAcronymsInTitle(
      fixVietnameseFont(pkg.website.title || normalizedBrief?.eventName || fsData.eventName || '')
    );
    if (pkg.website.subTitle) {
      pkg.website.subTitle = preserveVietnameseAcronymsInTitle(fixVietnameseFont(pkg.website.subTitle));
    }
    pkg.website.sapo = fixVietnameseFont(pkg.website.sapo || '');
    let cleanedHtml = fixVietnameseFont(pkg.website.contentHtml).replace(
      /(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i,
      (_, openTag, inner, closeTag) => `${openTag}${preserveVietnameseAcronymsInTitle(inner)}${closeTag}`
    );

    if (!hasRealImage) {
      cleanedHtml = cleanedHtml
        .replace(/<figure[\s\S]*?<\/figure>/gi, '')
        .replace(/<img[^>]*>/gi, '');
    } else {
      const allowedUrls = new Set(activePhotos.map((p) => p.url));
      cleanedHtml = cleanedHtml.replace(/<figure[\s\S]*?<\/figure>/gi, (fig) => {
        const srcMatch = fig.match(/<img[^>]+src=["']([^"']+)["']/i);
        if (srcMatch && !allowedUrls.has(srcMatch[1]) && !srcMatch[1].startsWith('/uploads/')) {
          return '';
        }
        return fig;
      });
      cleanedHtml = ensureSelectedPhotosInHtml(cleanedHtml, activePhotos, normalizedBrief?.timeline || []);
    }

    pkg.website.contentHtml = normalizeArticleHtml(eliminateBulletPoints(cleanedHtml));

    const mergedSourceForAudit = [
      sourceText || '',
      normalizedBrief ? buildEditorialBriefText(normalizedBrief) : '',
      factSheet ? JSON.stringify(fsData) : ''
    ].filter(Boolean).join('\n\n');

    const factReport = await verifyArticleFacts({
      title: pkg.website.title,
      sapo: pkg.website.sapo,
      bodyHtml: pkg.website.contentHtml,
      attachedFiles: Array.isArray(attachedFiles) ? attachedFiles : [],
      sourceText: mergedSourceForAudit,
      apiKey: activeKey,
      groqApiKey: activeGroq,
      useLlm: false
    });

    return res.json({
      success: true,
      source: sourceEngine,
      package: pkg,
      factCheck: factReport,
      slopScore: factReport.slopScore,
      styleIssues: factReport.styleIssues,
      styleExemplarsUsed: styleExemplars
    });
  } catch (err) {
    return handleAiError(err, res, 'Generate From Facts AI');
  }
}

module.exports = {
  generateFromFacts
};
