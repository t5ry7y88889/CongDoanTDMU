const { GoogleGenAI: RawGoogleGenAI } = require('@google/genai');
const { fixVietnameseFont } = require('./dichVuDocTaiLieu.service');

const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-flash-lite-latest',
  'gemini-2.0-flash',
  'gemini-1.5-flash'
];

let geminiQuotaExhaustedUntil = 0;
function isGeminiQuotaExhausted() {
  return Date.now() < geminiQuotaExhaustedUntil;
}
function markGeminiQuotaExhausted() {
  geminiQuotaExhaustedUntil = Date.now() + 180000; // 3 phút ngưng gọi Gemini khi hết quota 429
  console.warn("⚠️ [Gemini Circuit Breaker]: Quota 429 đạt ngưỡng. Tự động chuyển thẳng sang Groq để tránh lag web!");
}

class GoogleGenAI extends RawGoogleGenAI {
  constructor(opts) {
    super(opts);
    const origModels = this.models;
    this.models = {
      ...origModels,
      async generateContent(options) {
        if (isGeminiQuotaExhausted()) {
          throw new Error("Gemini quota 429 cooldown. Chuyển sang Groq ngay lập tức.");
        }
        let lastErr = null;
        for (const m of GEMINI_MODELS) {
          try {
            return await origModels.generateContent({ ...options, model: m });
          } catch(e) {
            console.warn(`[Gemini model ${m} failed]:`, e.message?.slice(0, 100));
            lastErr = e;
            if (e.message?.includes('RESOURCE_EXHAUSTED') || (e.message?.includes('429') && e.message?.includes('quota'))) {
              markGeminiQuotaExhausted();
              throw e;
            }
            const isRetryable = e.message?.includes('503') || e.message?.includes('404') || e.message?.includes('high demand');
            if (!isRetryable) throw e;
          }
        }
        throw lastErr || new Error("Tất cả các mô hình Gemini trong nhóm dự phòng đều không phản hồi.");
      },
      async generateContentStream(options) {
        if (isGeminiQuotaExhausted()) {
          throw new Error("Gemini quota 429 cooldown. Chuyển sang Groq ngay lập tức.");
        }
        let lastErr = null;
        for (const m of GEMINI_MODELS) {
          try {
            return await origModels.generateContentStream({ ...options, model: m });
          } catch(e) {
            console.warn(`[Gemini stream model ${m} failed]:`, e.message?.slice(0, 100));
            lastErr = e;
            if (e.message?.includes('RESOURCE_EXHAUSTED') || (e.message?.includes('429') && e.message?.includes('quota'))) {
              markGeminiQuotaExhausted();
              throw e;
            }
            const isRetryable = e.message?.includes('503') || e.message?.includes('404') || e.message?.includes('high demand');
            if (!isRetryable) throw e;
          }
        }
        throw lastErr || new Error("Tất cả các mô hình Gemini trong nhóm dự phòng đều không phản hồi.");
      }
    };
  }
}


// =========================================================================
// 1. NLP ALGORITHMS (TF-IDF & SENTENCE RANKING SUMMARIZER)
// =========================================================================
function extractTfIdfKeywords(text, topN = 6) {
  if (!text) return [];
  const vietnameseStopWords = new Set([
    'và', 'của', 'các', 'cho', 'trong', 'với', 'là', 'được', 'có', 'để', 'một',
    'những', 'nhiều', 'về', 'như', 'từ', 'theo', 'tại', 'ra', 'khi', 'đến', 'này',
    'đó', 'thì', 'ở', 'lại', 'bởi', 'do', 'đã', 'sẽ', 'đang', 'phải', 'không'
  ]);
  const words = text.toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?"“”'’+–]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !vietnameseStopWords.has(w));

  const freqMap = {};
  words.forEach(w => { freqMap[w] = (freqMap[w] || 0) + 1; });

  return Object.entries(freqMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(entry => entry[0]);
}

function summarizeTextNlp(text, _targetWordLimit = 50) {
  if (!text) return "";
  const plainText = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const sentences = plainText.split(/(?<=[.!?])\s+/).filter(s => s.length > 15);
  if (sentences.length <= 2) return sentences.join(' ');

  const keywords = extractTfIdfKeywords(plainText, 10);
  const scoredSentences = sentences.map((sentence, idx) => {
    let score = 0;
    keywords.forEach(kw => {
      if (sentence.toLowerCase().includes(kw)) score += 2;
    });
    if (idx === 0) score += 5;
    if (idx === 1) score += 3;
    return { sentence, score, idx };
  });

  scoredSentences.sort((a, b) => b.score - a.score);
  const topSentences = scoredSentences.slice(0, 2).sort((a, b) => a.idx - b.idx);
  return topSentences.map(s => s.sentence).join(' ');
}

// =========================================================================
// 2. ROBUST JSON EXTRACTOR
// =========================================================================
function extractJsonFromText(text) {
  if (!text) throw new Error("Phản hồi rỗng từ AI");
  let cleaned = text.trim();
  // 1. Try stripping markdown blocks
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    // 2. Try regex extraction of first outer JSON object {...}
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (e2) {
        throw new Error("Không thể trích xuất JSON hợp lệ từ AI: " + e2.message);
      }
    }
    throw new Error("AI không trả về đúng định dạng JSON: " + e.message);
  }
}

// =========================================================================
// 3. GROQ NATIVE API CALLER
// =========================================================================
let cachedGroqModels = null;
let lastGroqModelFetch = 0;

async function callGroqAPI(promptContent, systemPrompt = '', groqApiKey = '', options = {}) {
  const fetch = (await import('node-fetch')).default || globalThis.fetch;
  const cleanKey = (groqApiKey || "").trim();
  const requireJson = options.requireJson ?? (options.json ?? (
    String(systemPrompt).toLowerCase().includes('json') ||
    String(promptContent).toLowerCase().includes('json')
  ));

  // 1. Cached models query (TTL 1 hour - tránh round-trip thừa làm lag web)
  let availableModels = [];
  const now = Date.now();
  if (cachedGroqModels && (now - lastGroqModelFetch < 3600000)) {
    availableModels = cachedGroqModels;
  } else {
    try {
      const listRes = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { 'Authorization': `Bearer ${cleanKey}` }
      });
      if (listRes.ok) {
        const listData = await listRes.json();
        availableModels = (listData.data || []).map(m => m.id);
        cachedGroqModels = availableModels;
        lastGroqModelFetch = now;
      }
    } catch (e) {
      console.warn("[Groq Model List Warning]:", e.message);
    }
  }

  // 2. Priority order: Groq production models (Oct 2026)
  const preferredModels = [
    'qwen/qwen3.8-27b',      // Best Vietnamese, 27B, Free
    'openai/gpt-oss-120b',   // 120B fallback
    'openai/gpt-oss-20b',    // 20B fast fallback
    'allam-2-7b'             // Last resort
  ];

  let modelsToTry = [];
  for (const p of preferredModels) {
    if (availableModels.includes(p)) modelsToTry.push(p);
  }
  for (const a of availableModels) {
    if (!modelsToTry.includes(a) && !a.includes('whisper') && !a.includes('vision') && !a.includes('guard')) {
      modelsToTry.push(a);
    }
  }
  if (modelsToTry.length === 0) modelsToTry = preferredModels;

  let lastError = null;
  const formatsToTry = requireJson ? [true, false] : [false];

  for (const model of modelsToTry) {
    for (const useJsonFormat of formatsToTry) {
      try {
        console.log(`[Calling Groq]: Model=${model}, jsonMode=${useJsonFormat}...`);
        
        const systemMsgContent = requireJson
          ? (systemPrompt + "\n\nBẠN PHẢI TRẢ VỀ DUY NHẤT MỘT ĐỐI TƯỢNG JSON HỢP LỆ THEO ĐÚNG CẤU TRÚC ĐÃ CHO.")
          : systemPrompt;

        const payload = {
          model: model,
          messages: [
            ...(systemMsgContent ? [{ role: 'system', content: systemMsgContent }] : []),
            { role: 'user', content: promptContent }
          ],
          temperature: options.temperature ?? 0.3,
          max_tokens: options.maxTokens ?? 1500
        };

        if (useJsonFormat) {
          payload.response_format = { type: "json_object" };
        }

        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${cleanKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        if (!response.ok) {
          const errData = await response.json();
          const msg = errData.error?.message || `HTTP ${response.status}`;
          if (useJsonFormat && msg.includes('Failed to validate JSON')) {
            console.warn(`[Groq ${model} JSON Mode rejected, retrying without strict json_object...]`);
            continue;
          }
          throw new Error(msg);
        }

        const data = await response.json();
        const content = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : null;
        if (content) {
          console.log(`[Groq Success with model ${model}]`);
          return content;
        }
      } catch (err) {
        console.warn(`[Groq Model ${model} (json=${useJsonFormat}) failed]:`, err.message);
        lastError = err;
        if (err.message && (err.message.includes('Invalid API Key') || err.message.includes('invalid_api_key'))) {
          throw new Error("Khóa Groq API không hợp lệ hoặc đã bị thu hồi. Vui lòng kiểm tra lại trên console.groq.com!");
        }
      }
    }
  }

  throw lastError || new Error("Không thể kết nối đến máy chủ Groq AI");
}

// =========================================================================
// 4. ERROR HANDLER & NORMALIZERS
// =========================================================================
function handleAiError(err, res, engineName) {
  console.error(engineName + " Error:", err.message || err);
  let errorMsg = err.message || "Lỗi không xác định";
  let statusCode = 502;
  if (err.status === 429 || errorMsg.includes('quota') || errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED')) {
    statusCode = 429;
    errorMsg = "Khóa API của bạn đã hết lượt dùng miễn phí (Rate Limit / Quota 429). Vui lòng đợi hoặc kiểm tra lại hạn mức!";
  } else if (err.status === 401 || err.status === 403 || errorMsg.includes('API key not valid') || errorMsg.includes('Invalid API Key') || errorMsg.includes('PERMISSION_DENIED')) {
    statusCode = 401;
    errorMsg = "Khóa API không hợp lệ hoặc đã bị thu hồi. Vui lòng kiểm tra lại cấu hình API Key (.env hoặc Cài đặt)!";
  } else {
    errorMsg = `Lỗi kết nối ${engineName}: ` + errorMsg;
  }
  return res.status(statusCode).json({ success: false, error: errorMsg });
}

function normalizeAiGenerateOutput(parsed, defaultPrompt) {
  let target = parsed;
  if (target && typeof target === 'object') {
    if (target.article && typeof target.article === 'object') target = target.article;
    else if (target.data && typeof target.data === 'object') target = target.data;
    else if (target.response && typeof target.response === 'object') target = target.response;
  } else {
    target = {};
  }

  let titles = [];
  if (Array.isArray(target.titles) && target.titles.length > 0) {
    titles = target.titles;
  } else if (typeof target.titles === 'string') {
    titles = [target.titles];
  } else if (target.title) {
    titles = Array.isArray(target.title) ? target.title : [target.title];
  } else {
    titles = [defaultPrompt || "Thông Báo Hoạt Động Công Đoàn TDMU"];
  }

  titles = titles.map(t => typeof t === 'string' ? fixVietnameseFont(t.replace(/^Tiêu đề \d+:\s*/i, '').replace(/^Tiêu đề chính:\s*/i, '').replace(/^Title:\s*/i, '').replace(/^"|"$/g, '').trim()) : String(t));

  const subTitle = fixVietnameseFont(target.subTitle || target.subtitle || target.sub_title || "");
  const summary = fixVietnameseFont(target.summary || target.tom_tat || target.description || "");
  let content = fixVietnameseFont(target.content || target.body || target.html || target.text || target.noi_dung || target.article || "");

  if (typeof content === 'string' && content.length > 0 && !content.includes('<p>') && !content.includes('<h2>')) {
    content = content.split(/\n\n+/).map(p => `<p>${p.trim()}</p>`).join('\n');
  }

  // Đảm bảo chữ ký xuất bản truyền thống BBT của Công đoàn TDMU luôn hiện diện ở cuối bài báo
  if (typeof content === 'string' && content.length > 50) {
    if (!content.includes('BBT') && !content.includes('Ban Biên tập') && !content.includes('Ban Truyền thông')) {
      content += '\n<div style="text-align: right; margin-top: 24px;"><p><strong>BBT</strong></p></div>';
    }
  }

  return { titles, subTitle, summary, content };
}

function normalizeAiChatOutput(parsed) {
  let target = parsed;
  if (target && typeof target === 'object') {
    if (target.data && typeof target.data === 'object') target = target.data;
    else if (target.response && typeof target.response === 'object') target = target.response;
  } else {
    target = {};
  }

  const reply = fixVietnameseFont(target.reply || target.message || target.answer || target.text || "");
  let editAction = target.editAction || target.action || target.edit_action || "NONE";
  let editContent = fixVietnameseFont(target.editContent || target.content || target.edit_content || target.html || "");

  if (typeof editContent === 'string' && editContent.length > 0 && !editContent.includes('<p>') && !editContent.includes('<h2>') && !editContent.includes('<ul>')) {
    editContent = editContent.split(/\n\n+/).map(p => `<p>${p.trim()}</p>`).join('\n');
  }

  return { reply, editAction, editContent };
}

async function inspectPhotoWithAiVision({ imageBase64, mimeType, filePath, context = '', apiKey = '', groqApiKey: _groqApiKey = '', bypassCache = false }) {
  const fs = require('fs');
  const path = require('path');
  const { computeSha256, getMediaAssetByHash, saveMediaAssetAiCaption } = require('./mediaAssets.service');
  let finalBase64 = '';
  let finalBuffer = null;
  let finalMime = mimeType || 'image/jpeg';
  let diskFileName = '';

  // 1. Extract base64 and mimeType (treat path strings as filePath instead of raw base64)
  const isPathLike = (s) => typeof s === 'string' && !s.startsWith('data:') && (
    s.startsWith('/') ||
    /^(uploads|images|Ho_So_)/i.test(s) ||
    /\.(jpe?g|png|webp|gif)$/i.test(s.trim())
  );
  const resolvedPath = filePath || (isPathLike(imageBase64) ? imageBase64 : '');
  const rawBase64 = isPathLike(imageBase64) ? '' : imageBase64;

  if (rawBase64) {
    if (typeof rawBase64 === 'string' && rawBase64.startsWith('data:image/')) {
      const match = rawBase64.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
      if (match) {
        finalMime = `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`;
        finalBase64 = match[2];
      } else {
        finalBase64 = rawBase64.replace(/^data:.*?;base64,/, '');
      }
    } else {
      finalBase64 = rawBase64;
    }
    try {
      finalBuffer = Buffer.from(finalBase64, 'base64');
    } catch {}
  } else if (resolvedPath) {
    const cleanRel = resolvedPath.replace(/^\/+/, '');
    const candidates = path.isAbsolute(resolvedPath) && fs.existsSync(resolvedPath)
      ? [resolvedPath]
      : [
          path.join(__dirname, '../../public', cleanRel),
          path.join(__dirname, '../..', cleanRel)
        ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        try {
          finalBuffer = fs.readFileSync(c);
          finalBase64 = finalBuffer.toString('base64');
          diskFileName = path.basename(c);
          const ext = path.extname(c).toLowerCase().replace('.', '');
          finalMime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
          break;
        } catch {}
      }
    }
  }

  if (!finalBase64 || finalBase64.length < 20) {
    return {
      success: false,
      caption: '',
      error: 'Không tìm thấy hoặc không đọc được tệp ảnh để AI Vision phân tích.',
      source: 'error'
    };
  }

  // 2. Check dbo.MEDIA_ASSETS AiCaption cache by SHA-256 (instant, saves Vision quota)
  const imgHash = finalBuffer ? computeSha256(finalBuffer) : null;
  if (!bypassCache && imgHash) {
    const cached = await getMediaAssetByHash(imgHash);
    if (cached?.AiCaption && cached.AiCaption.trim().length > 8) {
      return {
        success: true,
        caption: cached.AiCaption.trim(),
        source: 'MEDIA_ASSETS Cache',
        cached: true
      };
    }
  }

  const activeGemini = apiKey || process.env.GEMINI_API_KEY;
  let lastVisionError = '';

  const visionPrompt = `BẠN LÀ PHÓNG VIÊN ẢNH VÀ BIÊN TẬP VIÊN BÁO CHÍ CHUYÊN NGHIỆP CỦA BÁO CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Nhiệm vụ: Hãy quan sát tỉ mỉ bức ảnh tư liệu thực tế này:
- Đọc các chữ trên phông nền (backdrop), băng rôn, slide máy chiếu hoặc tài liệu (nếu có).
- Nhận diện bối cảnh (hội trường, phòng họp, lớp học, sân thể thao, bàn làm việc...).
- Nhận diện nhân vật và hành động thực tế (báo cáo viên thuyết trình, chủ tọa phát biểu, đoàn viên biểu quyết/thảo luận, trao đổi học thuật, thi đấu thể thao...).
${context ? `Ngữ cảnh sự kiện tham khảo: "${context}"` : ''}

QUY ĐỊNH BẮT BUỘC:
- Viết DUY NHẤT 1 CÂU TIÊU ĐỀ / CHÚ THÍCH BÁO CHÍ (Photo Caption) hoàn chỉnh từ 15 đến 25 từ bằng tiếng Việt trang trọng.
- Phản ánh trung thực, chính xác những gì bạn nhìn thấy trong ảnh.
- TUYỆT ĐỐI KHÔNG thêm lời dẫn giải ("Đây là ảnh...", "Bức ảnh chụp..."), KHÔNG đặt trong dấu ngoặc kép. Chỉ trả về một câu chú thích duy nhất.`;

  if (!activeGemini) {
    return {
      success: false,
      caption: '',
      error: 'Chưa cấu hình Gemini API Key để chạy AI Vision phân tích ảnh.',
      source: 'error'
    };
  }

  // Try Gemini Vision (multi-model fallback inside GoogleGenAI wrapper)
  try {
    const ai = new GoogleGenAI({ apiKey: activeGemini });
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          inlineData: {
            mimeType: finalMime,
            data: finalBase64
          }
        },
        visionPrompt
      ]
    });
    let text = (res.text || '').trim();
    text = text.replace(/^["'“](.*)["'”]$/, '$1').trim();
    text = fixVietnameseFont(text);
    if (text.length > 8) {
      // Persist Vision caption into dbo.MEDIA_ASSETS for reuse
      await saveMediaAssetAiCaption({
        sha256Hash: imgHash,
        objectKey: resolvedPath ? (resolvedPath.startsWith('/') ? resolvedPath : '/' + resolvedPath) : null,
        fileName: diskFileName || (imgHash ? `photo_${imgHash.slice(0, 12)}.jpg` : 'photo.jpg'),
        mimeType: finalMime,
        sizeBytes: finalBuffer ? finalBuffer.length : 0,
        aiCaption: text
      }).catch(() => {});

      return { success: true, caption: text, source: 'Gemini Vision', cached: false };
    }
    lastVisionError = 'AI Vision trả về chú thích quá ngắn hoặc rỗng.';
  } catch (gErr) {
    console.warn('[Gemini Vision Error]:', gErr.message?.slice(0, 160));
    lastVisionError = gErr.message || 'Lỗi kết nối Gemini Vision';
  }

  return {
    success: false,
    caption: '',
    error: `AI Vision không phân tích được ảnh: ${lastVisionError}`,
    source: 'error'
  };
}

/**
 * OCR van ban hanh chinh / PDF scan tieng Viet bang Gemini Vision
 */
async function ocrImageWithGeminiVision({ filePath, imageBase64, mimeType = 'image/jpeg', apiKey = '' }) {
  const fs = require('fs');
  const path = require('path');
  const activeGemini = apiKey || process.env.GEMINI_API_KEY;
  if (!activeGemini) {
    return { success: false, text: '', error: 'Chưa cấu hình GEMINI_API_KEY để chạy OCR.' };
  }

  let finalBase64 = '';
  let finalMime = mimeType;
  if (imageBase64) {
    finalBase64 = String(imageBase64).replace(/^data:.*?;base64,/, '');
  } else if (filePath) {
    const cleanRel = String(filePath).replace(/^\/+/, '');
    const candidates = path.isAbsolute(filePath) && fs.existsSync(filePath)
      ? [filePath]
      : [path.join(__dirname, '../../public', cleanRel), path.join(__dirname, '../..', cleanRel)];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        finalBase64 = fs.readFileSync(c).toString('base64');
        const ext = path.extname(c).toLowerCase().replace('.', '');
        finalMime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
        break;
      }
    }
  }

  if (!finalBase64 || finalBase64.length < 20) {
    return { success: false, text: '', error: 'Không đọc được ảnh trang scan.' };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: activeGemini });
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        { inlineData: { mimeType: finalMime, data: finalBase64 } },
        'Trích xuất TOÀN BỘ văn bản tiếng Việt trong trang tài liệu scan này chính xác từng chữ. Giữ nguyên số hiệu văn bản, ngày tháng, tên riêng, chữ ký, và chuyển bảng biểu (nếu có) thành bảng Markdown. KHÔNG bình luận thêm, KHÔNG bịa chữ bị mờ (ghi [mờ] nếu không đọc được).'
      ]
    });
    const text = fixVietnameseFont((res.text || '').trim());
    return { success: text.length > 0, text, source: 'Gemini Vision OCR' };
  } catch (err) {
    return { success: false, text: '', error: err.message || 'Lỗi OCR Gemini Vision' };
  }
}

module.exports = {
  GoogleGenAI,
  isGeminiQuotaExhausted,
  extractTfIdfKeywords,
  summarizeTextNlp,
  extractJsonFromText,
  callGroqAPI,
  handleAiError,
  normalizeAiGenerateOutput,
  normalizeAiChatOutput,
  inspectPhotoWithAiVision,
  ocrImageWithGeminiVision,
  GEMINI_MODELS
};


