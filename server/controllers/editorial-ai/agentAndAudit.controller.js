const {
  verifyArticleFacts,
  auditPassageFactCheck
} = require('../../services/factVerification.service');
const { scanVietnameseSlop } = require('../../services/vietnameseEditorialRules');
const { inspectPhotoWithAiVision } = require('../../services/dichVuAI.service');
const {
  getValidGeminiKey,
  getValidGroqKey,
  sanitizeAndNormalizeFactSheet
} = require('../../utils/noiDungBaoChi.util');
const { buildEditorialBriefText } = require('./helpers');
const {
  normalizeGenreKey,
  GENRE_DEFINITIONS
} = require('./genres');

async function checkGenreCompliance(req, res) {
  const {
    factSheet,
    editorialPlan,
    editorialBrief,
    mediaPackage,
    genre,
    title = '',
    sapo = '',
    bodyHtml = '',
    content = '',
    attachedFiles = [],
    sourceText = ''
  } = req.body || {};
  const fsData = sanitizeAndNormalizeFactSheet(factSheet);

  const genreKey = normalizeGenreKey(genre || editorialPlan?.genre, 'tin_hoat_dong');
  const genreDef = GENRE_DEFINITIONS[genreKey] || GENRE_DEFINITIONS.tin_hoat_dong;
  const targetHtml = bodyHtml || content || '';

  const mergedSource = [
    sourceText || '',
    editorialBrief ? buildEditorialBriefText(editorialBrief) : '',
    factSheet ? JSON.stringify(fsData) : ''
  ].filter(Boolean).join('\n\n');

  try {
    const [slopReport, factReport] = await Promise.all([
      Promise.resolve(scanVietnameseSlop(targetHtml, { title, sapo })),
      verifyArticleFacts({
        title,
        sapo,
        bodyHtml: targetHtml,
        attachedFiles: Array.isArray(attachedFiles) ? attachedFiles : [],
        sourceText: mergedSource,
        useLlm: false
      })
    ]);

    const photoCountFromPkg = (mediaPackage && Array.isArray(mediaPackage.photos))
      ? mediaPackage.photos.filter((p) => p && p.url && p.inArticle !== false).length
      : ((mediaPackage && mediaPackage.featured && mediaPackage.featured.url) ? 1 : 0);
    const htmlImgMatches = targetHtml.match(/<img\b[^>]*>/gi) || [];
    const htmlFigcapMatches = targetHtml.match(/<figcaption\b[^>]*>[\s\S]*?<\/figcaption>/gi) || [];
    const nonEmptyFigcapCount = htmlFigcapMatches.filter((f) => f.replace(/<[^>]*>/g, '').trim().length >= 5).length;
    const effectivePhotoCount = Math.max(htmlImgMatches.length, photoCountFromPkg);

    const h2Count = (targetHtml.match(/<h2\b/gi) || []).length;
    const wordCount = slopReport.metrics?.wordCount || 0;
    const hasTitle = Boolean(String(title || '').trim() || /<h1\b/i.test(targetHtml));
    const hasSapo = Boolean(String(sapo || '').trim() || /class=["'][^"']*sapo/i.test(targetHtml));
    const unresolvedPlaceholders = (`${title} ${sapo} ${targetHtml}`.match(/\[cần bổ sung[^\]]*\]/gi) || []).length;

    const checks = [];
    const blockingReasons = [];

    // 1. Fact accuracy check (REAL deterministic score from verifyArticleFacts)
    const factScore = factReport.trustScore;
    const factStatus = factReport.verdictCode === 'CHẶN'
      ? 'fail'
      : (factReport.verdictCode === 'CẦN XÁC MINH' ? 'warning' : 'pass');
    if (factReport.verdictCode === 'CHẶN') {
      blockingReasons.push(factReport.verdict || 'Phát hiện dữ kiện mâu thuẫn với CSDL Công đoàn TDMU hoặc tài liệu nguồn.');
    }
    checks.push({
      name: 'Độ xác thực dữ kiện (Đối chiếu CSDL TDMU & Hồ sơ nguồn)',
      tag: 'Bắt buộc',
      score: `${factScore}/100`,
      numericScore: factScore,
      status: factStatus,
      desc: factReport.verdict
    });

    // 2. Anti-AI-Slop & Vietnamese journalism style check (REAL score from scanVietnameseSlop)
    const slopScore = slopReport.score;
    const slopStatus = slopScore >= 80 ? 'pass' : (slopScore >= 60 ? 'warning' : 'fail');
    const topSlopIssue = slopReport.issues[0];
    checks.push({
      name: 'Chất lượng văn phong báo chí & Kiểm soát AI Slop',
      tag: 'Văn phong',
      score: `${slopScore}/100`,
      numericScore: slopScore,
      status: slopStatus,
      desc: slopReport.issues.length === 0
        ? `Văn phong tự nhiên, không phát hiện sáo ngữ AI (${wordCount} từ, TB ${slopReport.metrics?.avgSentenceWords || 0} từ/câu).`
        : `Phát hiện ${slopReport.issues.length} lỗi văn phong / dấu vết AI (ví dụ: "${topSlopIssue.phrase}" — ${topSlopIssue.suggestion}).`
    });

    // 3. Structural & completeness check (REAL measured metrics)
    let structScore = 100;
    const structNotes = [];
    if (!hasTitle) {
      structScore -= 25;
      structNotes.push('thiếu tiêu đề bài báo');
    }
    if (!hasSapo && genreKey !== 'thong_bao') {
      structScore -= 20;
      structNotes.push('thiếu đoạn Sapo mở đầu');
    }
    if (wordCount > 0 && wordCount < 120) {
      structScore -= 15;
      structNotes.push(`bài quá ngắn (${wordCount} từ)`);
    } else if (wordCount === 0) {
      structScore -= 40;
      structNotes.push('chưa có nội dung thân bài');
    }
    if (wordCount >= 250 && h2Count === 0 && genreKey !== 'thong_bao') {
      structScore -= 10;
      structNotes.push('nên chia tiểu mục <h2> để dễ đọc');
    }
    if (unresolvedPlaceholders > 0) {
      structScore -= Math.min(30, unresolvedPlaceholders * 10);
      structNotes.push(`còn ${unresolvedPlaceholders} mục [cần bổ sung] chưa điền`);
      blockingReasons.push(`Bài viết còn ${unresolvedPlaceholders} vị trí [cần bổ sung] cần biên tập viên xác nhận trước khi xuất bản.`);
    }
    structScore = Math.max(0, structScore);
    const structStatus = unresolvedPlaceholders > 0 || structScore < 60
      ? 'fail'
      : (structScore < 85 ? 'warning' : 'pass');
    checks.push({
      name: `Cấu trúc thể loại (${genreDef.badge}) & Hoàn thiện nội dung`,
      tag: 'Thể loại',
      score: `${structScore}/100`,
      numericScore: structScore,
      status: structStatus,
      desc: structNotes.length === 0
        ? `Đủ Tít, Sapo, ${h2Count} mục H2, dung lượng ${wordCount} từ, không còn trường [cần bổ sung].`
        : `Cần rà soát: ${structNotes.join('; ')}.`
    });

    // 4. Photo & caption discipline check (REAL measured counts)
    let mediaScore = 100;
    let mediaStatus = 'pass';
    let mediaDesc = '';
    const missingCaptions = Math.max(0, htmlImgMatches.length - nonEmptyFigcapCount);

    if (genreKey === 'anh_bao_chi') {
      if (effectivePhotoCount < 3) {
        mediaScore = Math.max(40, effectivePhotoCount * 28);
        mediaStatus = 'warning';
        mediaDesc = `Phóng sự ảnh hiện có ${effectivePhotoCount} ảnh (khuyến nghị từ 3 ảnh trở lên để đủ mạch truyện).`;
      } else {
        mediaDesc = `Bộ ${effectivePhotoCount} ảnh tạo thành mạch truyện thị giác hoàn chỉnh.`;
      }
    } else if (genreKey === 'xa_luan' || genreKey === 'thong_bao') {
      mediaDesc = effectivePhotoCount > 0
        ? `Có ${effectivePhotoCount} hình ảnh hỗ trợ trực quan.`
        : 'Thể loại chính luận/thông báo thuần văn bản — không bắt buộc ảnh hiện trường.';
    } else if (effectivePhotoCount === 0) {
      mediaScore = 85;
      mediaStatus = 'warning';
      mediaDesc = 'Chưa có ảnh hiện trường đính kèm — có thể bổ sung ảnh sự kiện hoặc chọn từ Kho ảnh TDMU.';
    } else {
      mediaDesc = `Đã gắn ${effectivePhotoCount} ảnh trong bài viết.`;
    }

    if (missingCaptions > 0) {
      mediaScore = Math.max(30, mediaScore - missingCaptions * 15);
      mediaStatus = mediaScore < 70 ? 'fail' : 'warning';
      mediaDesc += ` Có ${missingCaptions} ảnh chưa có chú thích <figcaption> đầy đủ.`;
    }
    checks.push({
      name: 'Quy chuẩn hình ảnh & Chú thích báo chí',
      tag: 'Đa phương tiện',
      score: `${mediaScore}/100`,
      numericScore: mediaScore,
      status: mediaStatus,
      desc: mediaDesc
    });

    const overallScore = Math.round(
      checks.reduce((acc, c) => acc + c.numericScore, 0) / checks.length
    );
    const canPublish = blockingReasons.length === 0 && factReport.verdictCode !== 'CHẶN';

    const editorialInsights = [];
    if (factReport.counts.contradicted > 0) {
      editorialInsights.push(`Bắt buộc sửa ${factReport.counts.contradicted} lỗi trái nguồn (chức danh/địa chỉ/số liệu) trước khi duyệt đăng.`);
    }
    if (factReport.counts.unsupported > 0) {
      editorialInsights.push(`Có ${factReport.counts.unsupported} chi tiết chưa có trong nguồn đính kèm — hãy kiểm tra lại văn bản gốc.`);
    }
    if (slopReport.issues.length > 0) {
      editorialInsights.push(`Biên tập lại ${slopReport.issues.length} cụm văn phong AI để bài viết tự nhiên, gọn gàng hơn.`);
    }
    if (editorialInsights.length === 0) {
      editorialInsights.push(...(genreDef.insights ? genreDef.insights(fsData) : ['Bài viết đạt chuẩn mực biên tập của Công đoàn TDMU.']));
    }

    return res.json({
      success: true,
      genreInfo: {
        key: genreKey,
        name: genreDef.name,
        badge: genreDef.badge,
        icon: genreDef.icon,
        description: genreDef.description
      },
      overallScore,
      canPublish,
      blockingReasons,
      checks: checks.map(({ numericScore: _n, ...rest }) => rest),
      editorialInsights,
      factCheck: factReport,
      slopScore: slopReport.score,
      styleIssues: slopReport.issues,
      editorialMetrics: slopReport.metrics
    });
  } catch (err) {
    console.error('[checkGenreCompliance error]:', err);
    return res.status(500).json({ success: false, error: 'Lỗi kiểm duyệt tuân thủ bài viết: ' + err.message });
  }
}

async function auditPassage(req, res) {
  const {
    passage = '',
    fullArticle = '',
    sourceText = '',
    attachedFiles = [],
    useLlm = true,
    apiKey = '',
    groqApiKey = ''
  } = req.body || {};

  if (!String(passage || '').trim()) {
    return res.status(400).json({
      success: false,
      error: 'Đoạn văn bản cần kiểm tra không được để trống!'
    });
  }

  try {
    const result = await auditPassageFactCheck({
      passage,
      fullArticle,
      sourceText,
      attachedFiles: Array.isArray(attachedFiles) ? attachedFiles : [],
      useLlm: useLlm !== false,
      apiKey,
      groqApiKey
    });

    return res.json({
      success: true,
      ...result
    });
  } catch (err) {
    console.error('[auditPassage error]:', err);
    return res.status(500).json({
      success: false,
      error: 'Lỗi kiểm chứng đoạn văn: ' + err.message
    });
  }
}

async function auditFactCheck(req, res) {
  const {
    title = '',
    sapo = '',
    content = '',
    bodyHtml = '',
    attachedFiles = [],
    sourceText = '',
    factSheet = null,
    apiKey = '',
    groqApiKey = '',
    useLlm = true
  } = req.body || {};

  const targetHtml = bodyHtml || content;
  if (!String(targetHtml || title || sapo).trim()) {
    return res.status(400).json({ success: false, error: 'Nội dung bài viết rỗng!' });
  }

  try {
    const mergedSource = [
      sourceText || '',
      factSheet ? JSON.stringify(factSheet) : ''
    ].filter(Boolean).join('\n\n');

    const report = await verifyArticleFacts({
      title,
      sapo,
      bodyHtml: targetHtml,
      attachedFiles: Array.isArray(attachedFiles) ? attachedFiles : [],
      sourceText: mergedSource,
      apiKey,
      groqApiKey,
      useLlm: useLlm !== false
    });

    return res.json({
      success: true,
      source: report.llmUsed ? 'TDMU Grounded Verification + Hybrid RAG + LLM' : 'TDMU Deterministic Grounded Verification (MSSQL)',
      data: report,
      audit: report
    });
  } catch (err) {
    console.error('Fact check audit error:', err);
    return res.status(500).json({
      success: false,
      error: 'Lỗi kiểm chứng thông tin bài viết: ' + err.message
    });
  }
}

async function captionPhotoWithVision(req, res) {
  try {
    const { imageBase64, mimeType, filePath, photoUrl, context, apiKey, groqApiKey } = req.body;
    const activeGemini = getValidGeminiKey(apiKey);
    const activeGroq = getValidGroqKey(groqApiKey);

    const rawSource = imageBase64 || photoUrl || '';
    let targetBase64 = '';
    let targetPath = filePath || '';
    if (rawSource) {
      if (typeof rawSource === 'string' && rawSource.startsWith('data:')) {
        targetBase64 = rawSource;
      } else if (typeof rawSource === 'string' && (rawSource.startsWith('/') || /^(uploads|images|Ho_So_)/i.test(rawSource))) {
        targetPath = rawSource;
      } else {
        targetBase64 = rawSource;
      }
    }

    const result = await inspectPhotoWithAiVision({
      imageBase64: targetBase64,
      mimeType,
      filePath: targetPath,
      context: context || 'Công đoàn Trường Đại học Thủ Dầu Một',
      apiKey: activeGemini,
      groqApiKey: activeGroq
    });

    if (!result || result.error || !result.caption) {
      return res.status(502).json({
        success: false,
        error: result?.error || 'AI Vision không phân tích được ảnh.',
        source: 'error'
      });
    }

    return res.json({
      success: true,
      caption: result.caption,
      source: result.source
    });
  } catch (err) {
    console.error('[Vision Caption Error]:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

module.exports = {
  checkGenreCompliance,
  auditPassage,
  auditFactCheck,
  captionPhotoWithVision
};
