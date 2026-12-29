const {
  GoogleGenAI,
  handleAiError,
  extractJsonFromText
} = require('../../services/dichVuAI.service');
const {
  getValidGeminiKey,
  sanitizeAndNormalizeFactSheet
} = require('../../utils/noiDungBaoChi.util');
const { normalizeGenreKey } = require('./genres');

async function extractFacts(req, res) {
  const { sourceText, filesInfo, brief, apiKey } = req.body;
  const activeKey = getValidGeminiKey(apiKey);
  const combinedText = (sourceText || brief || '').trim();

  const rawEvidence = `NỘI DUNG TƯ LIỆU NGUỒN (SOURCE EVIDENCE):
${combinedText || 'Chưa có văn bản tư liệu.'}

DANH SÁCH TỆP ĐÍNH KÈM:
${(filesInfo && Array.isArray(filesInfo) && filesInfo.length > 0)
  ? filesInfo.map((f, i) => `[Tệp ${i + 1}] ${f.name || 'File'} (${f.type || 'unknown'}): ${f.summary || f.text || 'Tư liệu đính kèm'}`).join('\n')
  : 'Không có tệp đính kèm.'}
`;

  const systemPrompt = `BẠN LÀ CHUYÊN VIÊN TRÍCH XUẤT DỮ LIỆU & KIỂM CHỨNG THÔNG TIN CỦA CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Nhiệm vụ của bạn là đọc kỹ toàn bộ tư liệu nguồn, công văn, kế hoạch, số liệu được cung cấp dưới đây, và bóc tách ra:
1. BẢNG DỮ LIỆU SỰ THẬT (FACT SHEET) CHUẨN XÁC 100%.
2. DANH SÁCH DỮ LIỆU ĐÃ XÁC MINH (verifiedFacts).
3. DANH SÁCH THÔNG TIN CÒN THIẾU HOẶC CHƯA XÁC ĐỊNH ĐƯỢC (missingInfo) - Ví dụ: thiếu số tiền quà tặng, chưa rõ tên đại biểu phát biểu...

YÊU CẦU ĐẦU RA JSON DUY NHẤT:
{
  "factSheet": {
    "eventName": "Tên hoạt động / sự kiện chính thức",
    "eventDate": "Ngày diễn ra (VD: 28/08/2026)",
    "eventTime": "Khung giờ diễn ra (VD: 08h00 - 11h30)",
    "location": "Địa điểm tổ chức cụ thể (VD: Hội trường A, Trung tâm Hội nghị TDMU)",
    "organizer": "Đơn vị chủ trì / tổ chức (VD: Ban Thường Vụ Công Đoàn Trường ĐH Thủ Dầu Một)",
    "delegates": "Đại biểu, lãnh đạo, khách mời tham dự",
    "attendeesCount": "Số lượng đoàn viên / người tham gia",
    "budgetOrGifts": "Kinh phí / Phần thưởng / Số suất quà trao tặng (nếu có)",
    "keyActivities": [
      "Hoạt động trọng tâm 1...",
      "Hoạt động trọng tâm 2...",
      "Hoạt động trọng tâm 3..."
    ],
    "significance": "Ý nghĩa chính trị, tinh thần tương thân tương ái hoặc thông điệp cốt lõi",
    "quotes": "Phát biểu tiêu biểu của đại biểu hoặc lãnh đạo (nếu có)"
  },
  "verifiedFacts": [
    "Thời gian và địa điểm đã xác minh từ tư liệu",
    "Đơn vị chủ trì: Ban Thường Vụ Công Đoàn Trường",
    "Thành phần tham dự: Cán bộ, giảng viên và đoàn viên"
  ],
  "missingInfo": [
    "Chưa xác định tổng kinh phí hoặc định mức quà tặng cụ thể (nếu có)",
    "Cần bổ sung họ tên và chức danh chính xác của đại biểu phát biểu"
  ]
}`;

  if (!activeKey) {
    return res.status(400).json({
      success: false,
      error: 'Chưa cấu hình Gemini API Key để trích xuất dữ liệu sự thật từ tài liệu.'
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: activeKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: systemPrompt + '\n\n' + rawEvidence,
      config: { responseMimeType: 'application/json' }
    });

    const parsed = extractJsonFromText(response.text) || {};
    const fs = sanitizeAndNormalizeFactSheet(parsed.factSheet || parsed);

    return res.json({
      success: true,
      source: 'Google Gemini 2.5 Flash Fact Extractor',
      factSheet: fs,
      verifiedFacts: Array.isArray(parsed.verifiedFacts) ? parsed.verifiedFacts : [],
      missingInfo: Array.isArray(parsed.missingInfo) ? parsed.missingInfo : []
    });
  } catch (err) {
    return handleAiError(err, res, 'Fact Extractor AI');
  }
}

async function generateEditorialPlan(req, res) {
  const { factSheet, genre: rawGenre, audience, apiKey } = req.body;
  const genre = normalizeGenreKey(rawGenre, 'tin_hoat_dong');
  const activeKey = getValidGeminiKey(apiKey);
  const fs = sanitizeAndNormalizeFactSheet(factSheet);

  if (!activeKey) {
    return res.status(400).json({
      success: false,
      error: 'Chưa cấu hình Gemini API Key để lập kế hoạch bài viết.'
    });
  }

  const systemPrompt = `BẠN LÀ TRƯỞNG BAN BIÊN TẬP BÁO CHÍ CỦA CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT.
Dựa vào Bảng dữ liệu sự thật (Fact Sheet), hãy xây dựng KẾ HOẠCH BÀI VIẾT (EDITORIAL PLAN) mang tính định hướng chiến lược.
Định dạng JSON duy nhất:
{
  "genre": "${genre || 'tin_hoat_dong'}",
  "genreTitle": "Thể loại bài viết",
  "audience": "${audience || 'Toàn thể Đoàn viên, Cán bộ Giảng viên TDMU'}",
  "angle": "Góc tiếp cận bài viết bám sát tư liệu",
  "tone": "Trang trọng, chuẩn mực báo chí đại học",
  "structure": [
    { "section": "1. Sapo 5W1H", "focus": "Tóm lược cốt lõi từ tư liệu" }
  ],
  "keyMessages": ["Thông điệp trọng tâm"]
}`;

  try {
    const ai = new GoogleGenAI({ apiKey: activeKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: systemPrompt + '\n\nFACT SHEET:\n' + JSON.stringify(fs, null, 2),
      config: { responseMimeType: 'application/json' }
    });
    const parsed = extractJsonFromText(response.text) || {};
    const plan = parsed.plan || parsed;
    return res.json({ success: true, source: 'Google Gemini 2.5 Flash Editorial Planner', plan });
  } catch (err) {
    return handleAiError(err, res, 'Editorial Planner AI');
  }
}

function matchMediaPhotos(req, res) {
  const { factSheet, uploadedFiles } = req.body;
  const fs = sanitizeAndNormalizeFactSheet(factSheet);

  const imageFiles = (uploadedFiles || []).filter(f => {
    if (!f) return false;
    if (f.type && f.type.startsWith('image/')) return true;
    if (f.dataUrl && f.dataUrl.startsWith('data:image/')) return true;
    const name = (f.name || f.url || '').toLowerCase();
    return /\.(jpg|jpeg|png|gif|webp|bmp|svg)(\?.*)?$/i.test(name);
  });

  if (imageFiles.length === 0) {
    return res.json({
      success: true,
      hasMedia: false,
      source: 'Enterprise Multi-Media Allocation Engine',
      mediaPackage: { hasMedia: false, featured: null, inBody: [], photos: [] }
    });
  }

  const photos = imageFiles.map((img, idx) => {
    const url = img.dataUrl || img.url;
    const name = img.name || `Ảnh sự kiện ${idx + 1}`;
    let defaultCaption = '';
    let defaultAlt = '';

    if (idx === 0) {
      defaultCaption = `Ảnh: Toàn cảnh chương trình "${fs.eventName}" diễn ra trang trọng tại ${fs.location}.`;
      defaultAlt = `Toàn cảnh ${fs.eventName} tại ${fs.location}`;
    } else if (idx === 1) {
      defaultCaption = `Ảnh: Hoạt động trọng tâm của chương trình "${fs.eventName}".`;
      defaultAlt = `Hoạt động sự kiện ${fs.eventName}`;
    } else if (idx === 2) {
      defaultCaption = `Ảnh: Đại biểu và các đoàn viên tham dự chương trình "${fs.eventName}" tại ${fs.location}.`;
      defaultAlt = `Đại biểu tham gia ${fs.eventName}`;
    } else if (idx === 3) {
      defaultCaption = 'Ảnh: Nghi thức trao quà, khen thưởng và tuyên dương tại chương trình.';
      defaultAlt = `Khen thưởng và trao quà ${fs.eventName}`;
    } else {
      defaultCaption = `Ảnh: Khoảnh khắc ấn tượng của đoàn viên, cán bộ giảng viên tại "${fs.eventName}".`;
      defaultAlt = `Khoảnh khắc sự kiện ${fs.eventName}`;
    }

    return {
      id: 'photo_' + (idx + 1) + '_' + Date.now().toString().slice(-4),
      url,
      fileName: name,
      caption: img.caption || defaultCaption,
      altText: img.altText || defaultAlt,
      isFeatured: idx === 0,
      inArticle: true,
      aspectRatio: img.aspectRatio || '16/9',
      fitMode: img.fitMode || 'cover'
    };
  });

  return res.json({
    success: true,
    hasMedia: true,
    source: 'Enterprise Multi-Media Allocation Engine',
    mediaPackage: { hasMedia: true, featured: photos[0], inBody: photos.slice(1), photos }
  });
}

module.exports = {
  extractFacts,
  generateEditorialPlan,
  matchMediaPhotos
};
