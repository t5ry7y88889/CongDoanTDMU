const {
  GoogleGenAI,
  callGroqAPI,
  handleAiError,
  extractJsonFromText,
  normalizeAiGenerateOutput,
  normalizeAiChatOutput
} = require('../services/dichVuAI.service');
const { executeNewsroomAgent } = require('../services/tacNhanToaSoanAI.service');
const {
  getOfficialGroundTruthSnapshot,
  searchKnowledgeBase,
  getStyleExemplars
} = require('../services/knowledgeBase.service');
const { buildJournalismSystemPrompt } = require('../services/vietnameseEditorialRules');
const { verifyArticleFacts } = require('../services/factVerification.service');
const {
  generateRealAiImage,
  resolveImageProviderCredentials
} = require('../services/imageGeneration.service');
const { getValidGeminiKey, getValidGroqKey } = require('../utils/noiDungBaoChi.util');

async function getKeyStatus(_req, res) {
  try {
    const imgCreds = await resolveImageProviderCredentials();
    return res.json({
      success: true,
      geminiAvailable: Boolean(process.env.GEMINI_API_KEY || imgCreds.geminiApiKey),
      groqAvailable: Boolean(process.env.GROQ_API_KEY || imgCreds.groqApiKey),
      cloudflareImageAvailable: Boolean(imgCreds.cloudflareAccountId && imgCreds.cloudflareApiToken),
      falAvailable: Boolean(imgCreds.falApiKey),
      geminiModel: 'gemini-2.5-flash',
      groqModel: 'qwen/qwen3.8-27b'
    });
  } catch {
    return res.json({
      success: true,
      geminiAvailable: Boolean(process.env.GEMINI_API_KEY),
      groqAvailable: Boolean(process.env.GROQ_API_KEY),
      cloudflareImageAvailable: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
      falAvailable: Boolean(process.env.FAL_API_KEY || process.env.FAL_KEY),
      geminiModel: 'gemini-2.5-flash',
      groqModel: 'qwen/qwen3.8-27b'
    });
  }
}

async function generateArticle(req, res) {
  const {
    prompt,
    eventForm,
    category,
    genre,
    tone,
    lengthOption,
    targetAudience,
    documentText,
    apiKey,
    groqApiKey,
    aiEngine
  } = req.body;
  const activeGeminiKey = getValidGeminiKey(apiKey);
  const activeGroqKey = getValidGroqKey(groqApiKey);

  if (!activeGeminiKey && !activeGroqKey) {
    return res.json({
      success: false,
      error: 'Bạn chưa nhập API Key nào! Vui lòng vào Cài Đặt (⚙️) và nhập ít nhất một khóa (Google Gemini hoặc Groq).'
    });
  }

  const eventNameInput = prompt || (eventForm ? eventForm.name : 'Hoạt động Công đoàn TDMU');
  const resolvedGenre = genre || category || 'Tin Tức - Hoạt Động';

  // Grounding: lay Style Exemplars that + Hybrid RAG + Official Ground Truth song song
  const [officialSnapshot, styleExemplars, ragSearch] = await Promise.all([
    getOfficialGroundTruthSnapshot().catch(() => null),
    getStyleExemplars({ query: eventNameInput, category: category || '', limit: 3 }).catch(() => []),
    searchKnowledgeBase(eventNameInput, { topK: 5, apiKey: activeGeminiKey }).catch(() => ({ results: [] }))
  ]);

  const ragResults = ragSearch?.results || [];
  const ragBlock = ragResults.length > 0
    ? ragResults
      .map((r, i) => `[RAG-${i + 1}] ${r.citation} (Hiệu lực: ${r.effectiveStatus}): ${r.snippet}`)
      .join('\n')
    : '';

  const detailsContext = [
    `Chuyên mục / Thể loại: ${resolvedGenre}`,
    `Đơn vị tổ chức: ${req.body.issuingUnit || 'Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một'}`,
    `Tác giả / Ban biên tập: ${req.body.author || 'Ban Truyền thông Công đoàn TDMU'}`,
    `Phong cách: ${tone || 'Báo chí hiện đại, mạch lạc, trang trọng nhưng gần gũi'}`,
    `Độ dài mong muốn: ${lengthOption || 'Khoảng 400 - 600 từ'}`,
    `Đối tượng độc giả: ${targetAudience || 'Toàn thể cán bộ, giảng viên, nhân viên và người lao động TDMU'}`,
    eventForm ? `Chi tiết sự kiện: Ngày="${eventForm.date || ''}", Giờ="${eventForm.time || ''}", Địa điểm="${eventForm.location || ''}", Kinh phí="${eventForm.budget || ''}", Người tham dự="${eventForm.attendees || ''}"` : '',
    ragBlock ? `\n--- TƯ LIỆU CSDL CÔNG ĐOÀN TDMU (HYBRID RAG): ---\n${ragBlock}\n--- HẾT RAG ---` : '',
    documentText ? `\n--- DỮ LIỆU TƯ LIỆU NGUỒN (ĐÍNH KÈM TỪ FILE TÀI LIỆU): ---\n${documentText.slice(0, 5000)}\n--- HẾT TƯ LIỆU NGUỒN ---` : ''
  ].filter(Boolean).join('\n');

  const editorialBasePrompt = buildJournalismSystemPrompt({
    genre: resolvedGenre,
    styleExemplars,
    officialSnapshot,
    uploadedSourcesSummary: documentText ? documentText.slice(0, 3500) : ''
  });

  const fullSystemPrompt = `${editorialBasePrompt}

THÔNG TIN ĐẦU VÀO CẦN SOẠN THẢO:
Sự kiện / Chủ đề: "${eventNameInput}"
${detailsContext}

QUY ĐỊNH ĐẦU RA (TRẢ VỀ DUY NHẤT 1 ĐỐI TƯỢNG JSON HỢP LỆ, KHÔNG THÊM BẤT KỲ VĂN BẢN NÀO NGOÀI JSON):
{
  "titles": [
    "Tiêu đề 1 chuẩn thông tin báo chí (chủ-vị-sự kiện, ≤ 75 ký tự, không ALL CAPS)",
    "Tiêu đề 2 nhấn mạnh ý nghĩa thực tế với đoàn viên TDMU",
    "Tiêu đề 3 cô đọng, trực diện"
  ],
  "subTitle": "Một câu phụ đề ngắn gọn (dưới 25 từ) làm nổi bật điểm nhấn của bài viết",
  "summary": "Sapo báo chí chuẩn 35-60 chữ trả lời Ai/Cái gì/Khi nào/Ở đâu, không lặp lại nguyên văn tiêu đề",
  "content": "Nội dung bài viết đầy đủ định dạng HTML chuẩn (sử dụng <h2>, <p>, chỉ dùng <ul>/<table> khi liệt kê giải thưởng hoặc bảng kinh phí)"
}`;

  const runGemini = async () => {
    if (!activeGeminiKey) throw new Error('Chưa cấu hình Gemini API Key');
    const ai = new GoogleGenAI({ apiKey: activeGeminiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: fullSystemPrompt,
      config: { responseMimeType: 'application/json' }
    });
    return response.text;
  };

  const runGroq = async () => {
    if (!activeGroqKey) throw new Error('Chưa cấu hình Groq API Key');
    return await callGroqAPI('Bắt đầu sinh bài viết theo yêu cầu và quy tắc tòa soạn TDMU.', fullSystemPrompt, activeGroqKey);
  };

  let rawText = '';
  let sourceEngine = '';
  let lastError = null;
  const order = (aiEngine === 'groq') ? ['groq', 'gemini'] : ['gemini', 'groq'];

  for (const engine of order) {
    try {
      if (engine === 'gemini' && activeGeminiKey) {
        rawText = await runGemini();
        sourceEngine = sourceEngine ? 'Google Gemini 2.5 (Fallback)' : 'Google Gemini 2.5 Flash';
        break;
      } else if (engine === 'groq' && activeGroqKey) {
        rawText = await runGroq();
        sourceEngine = order[0] === 'gemini' ? '⚡ Groq Qwen 3.8 (Tự động chuyển từ Gemini)' : '⚡ Groq Qwen 3.8 Siêu Tốc';
        break;
      }
    } catch (err) {
      console.warn(`[Engine ${engine} failed]:`, err.message || err);
      lastError = err;
    }
  }

  if (!rawText) {
    return handleAiError(lastError || new Error('Không thể kết nối đến cả Gemini và Groq'), res, 'AI Engine');
  }

  try {
    rawText = rawText.trim().replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '');
    const result = extractJsonFromText(rawText);
    const normalized = normalizeAiGenerateOutput(result, prompt);

    // Chay kiem chung su that & quet AI-slop deterministic ngay sau khi sinh bai
    const factCheck = await verifyArticleFacts({
      title: normalized.titles[0] || '',
      sapo: normalized.summary || '',
      bodyHtml: normalized.content || '',
      sourceText: documentText || '',
      useLlm: false
    }).catch(() => null);

    return res.json({
      success: true,
      source: sourceEngine,
      titles: normalized.titles,
      subTitle: normalized.subTitle,
      summary: normalized.summary,
      content: normalized.content,
      factCheck,
      styleExemplarsUsed: styleExemplars.map((e) => ({ id: e.id, title: e.title, category: e.category })),
      ragCitations: ragResults.map((r) => ({ citation: r.citation, title: r.title, sourceType: r.sourceType }))
    });
  } catch (parseErr) {
    return res.json({ success: false, error: 'Lỗi giải mã cấu trúc bài viết từ AI: ' + parseErr.message });
  }
}

async function generateEventPlan(req, res) {
  const { eventName, eventDate, targetAudience, budget, documentText, apiKey, groqApiKey } = req.body;
  const activeKey = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);
  const eventTitle = eventName || 'Hoạt động phong trào Công đoàn TDMU';

  const prompt = `BẠN LÀ CHUYÊN GIA HOẠCH ĐỊNH SỰ KIỆN CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT.
Dựa vào các dữ liệu sau:
- Tên sự kiện: "${eventTitle}"
- Ngày diễn ra: "${eventDate || 'Theo kế hoạch năm học'}"
- Đối tượng tham gia: "${targetAudience || 'Toàn thể đoàn viên, cán bộ giảng viên'}"
- Ngân sách / Kinh phí dự kiến: "${budget || 'Theo phê duyệt của Ban Thường vụ'}"
${documentText ? `TƯ LIỆU NGUỒN ĐÍNH KÈM:\n${documentText}\n` : ''}

Hãy xây dựng Kế hoạch chi tiết, khả thi, chuyên nghiệp.
TRẢ VỀ DUY NHẤT MỘT ĐỐI TƯỢNG JSON HỢP LỆ VỚI CẤU TRÚC:
{
  "eventTitle": "${eventTitle}",
  "timeline": [
    { "time": "hh:mm - hh:mm", "title": "Tên nội dung hoạt động chi tiết", "leader": "Đơn vị hoặc cá nhân chủ trì" }
  ],
  "budgetBreakdown": [
    { "item": "Khoản chi chi tiết", "amount": "Số tiền dự toán VNĐ" }
  ],
  "pressReleaseDraft": "Đoạn thông cáo báo chí ngắn gọn súc tích 2-3 câu về sự kiện."
}`;

  if (activeKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: activeKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: { responseMimeType: 'application/json' }
      });
      const parsed = extractJsonFromText(response.text);
      return res.json({ success: true, source: 'Google Gemini 2.5 Flash Event Architect', ...parsed });
    } catch (err) {
      console.warn('Gemini event planner error:', err.message);
    }
  }

  if (activeGroq) {
    try {
      const raw = await callGroqAPI(prompt, 'Bạn là chuyên gia tổ chức sự kiện.', activeGroq);
      const parsed = extractJsonFromText(raw);
      return res.json({ success: true, source: 'Groq Event Architect', ...parsed });
    } catch (e) {
      console.warn('Groq event planner error:', e.message);
    }
  }

  return res.status(500).json({ success: false, error: 'Không thể kết nối đến AI để sinh kế hoạch sự kiện.' });
}

async function generateImagePrompt(req, res) {
  const { topic, apiKey } = req.body;
  const activeKey = getValidGeminiKey(apiKey);
  const t = topic || 'Hoạt động công đoàn trường Đại học Thủ Dầu Một';

  const prompt = `Bạn là chuyên gia thiết kế mỹ thuật và đạo diễn hình ảnh cho truyền thông trường Đại học Thủ Dầu Một (TDMU).
Chủ đề sự kiện: "${t}".

Hãy tạo 2 prompt tiếng Anh chuyên nghiệp, giàu chi tiết thị giác để tạo ảnh AI chất lượng cao (Midjourney, Flux, SDXL) và 1 câu slogan tiếng Việt.
Trả về DUY NHẤT một JSON:
{
  "slogan": "Câu slogan truyền thông ngắn gọn, ấn tượng bằng tiếng Việt",
  "prompts": [
    "Prompt 1 bằng tiếng Anh chi tiết, tả ánh sáng, bối cảnh giảng đường/sân trường TDMU, phong cách phóng sự chân thực, 8k, canon eos, award-winning editorial photo",
    "Prompt 2 bằng tiếng Anh cho bối cảnh hội trường trang trọng hoặc hoạt động thể thao/thi đua sôi nổi"
  ]
}`;

  if (activeKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: activeKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: { responseMimeType: 'application/json' }
      });
      const parsed = extractJsonFromText(response.text);
      return res.json({
        success: true,
        source: 'Google Gemini 2.5 Flash Visual Prompter',
        slogan: parsed.slogan || 'Công Đoàn TDMU: Đoàn Kết - Đổi Mới - Sáng Tạo',
        prompts: parsed.prompts || []
      });
    } catch (e) {
      console.warn('Image prompt generator error:', e.message);
    }
  }

  return res.status(500).json({ success: false, error: 'Chưa cấu hình API Key để sinh prompt ảnh.' });
}

async function checkArticleQuality(req, res) {
  const { title, content, apiKey, groqApiKey } = req.body;
  const cleanContent = (content || '').replace(/<[^>]*>/g, '').trim();
  const activeKey = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);

  if (!cleanContent || cleanContent.length < 20) {
    return res.status(400).json({ success: false, error: 'Nội dung bài viết quá ngắn hoặc trống để AI thẩm định.' });
  }
  if (!activeKey && !activeGroq) {
    return res.status(400).json({ success: false, error: 'Chưa cấu hình Gemini hoặc Groq API Key để kiểm tra chất lượng.' });
  }

  const prompt = `Bạn là biên tập viên cao cấp. Hãy đánh giá chất lượng bài báo truyền thông công đoàn sau:
TIÊU ĐỀ: "${title || ''}"
NỘI DUNG:
"${cleanContent.slice(0, 2000)}"

Trả về DUY NHẤT một đối tượng JSON:
{
  "overallScore": 85,
  "checks": [
    { "name": "Tiêu đề hấp dẫn & Đúng trọng tâm", "score": "22/25 điểm", "status": "pass" },
    { "name": "Độ dài & Tính mạch lạc thông tin", "score": "20/25 điểm", "status": "pass" },
    { "name": "Văn phong báo chí & Tinh thần đoàn thể", "score": "23/25 điểm", "status": "pass" },
    { "name": "Tính đầy đủ & Rõ ràng thời gian/địa điểm", "score": "20/25 điểm", "status": "pass" }
  ],
  "warnings": [
    "Nhận xét góp ý cụ thể để bài viết hay hơn"
  ]
}`;

  const errs = [];
  if (activeKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: activeKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: { responseMimeType: 'application/json' }
      });
      const parsed = extractJsonFromText(response.text);
      return res.json({
        success: true,
        source: 'Google Gemini 2.5 Flash Quality Auditor',
        overallScore: parsed.overallScore,
        checks: parsed.checks || [],
        warnings: parsed.warnings || []
      });
    } catch (e) {
      errs.push('Gemini: ' + e.message);
    }
  }

  if (activeGroq) {
    try {
      const raw = await callGroqAPI(prompt, 'Bạn là biên tập viên báo chí Công đoàn TDMU.', activeGroq, { requireJson: true });
      const parsed = extractJsonFromText(raw);
      return res.json({
        success: true,
        source: 'Groq AI Quality Auditor',
        overallScore: parsed.overallScore,
        checks: parsed.checks || [],
        warnings: parsed.warnings || []
      });
    } catch (ge) {
      errs.push('Groq: ' + ge.message);
    }
  }

  return res.status(502).json({
    success: false,
    error: 'AI thẩm định chất lượng bài viết thất bại: ' + errs.join(' | ')
  });
}

async function chatCopilot(req, res) {
  const { message, articleTitle, articleContent, selectedText, apiKey, groqApiKey, aiEngine } = req.body;
  if (!message) return res.json({ success: false, error: 'Message là bắt buộc' });

  const activeGeminiKey = getValidGeminiKey(apiKey);
  const activeGroqKey = getValidGroqKey(groqApiKey);

  if (!activeGeminiKey && !activeGroqKey) {
    return res.json({
      success: false,
      error: 'Chưa cấu hình API Key cho Copilot AI. Vui lòng kiểm tra lại thiết lập khóa Gemini hoặc Groq.',
      reply: 'Dạ, hiện hệ thống chưa nhận được API Key hợp lệ để kết nối máy chủ AI. Thầy/Cô vui lòng kiểm tra thiết lập tại biểu tượng Bánh răng (⚙️).',
      editAction: 'NONE',
      editContent: ''
    });
  }

  const systemPrompt = `BẠN LÀ MANUS AI COPILOT - TRỢ LÝ TRUYỀN THÔNG CÔNG ĐOÀN TDMU.
Bạn có quyền năng CHỈNH SỬA TRỰC TIẾP tài liệu của người dùng, không chỉ chat suông.
Ngữ cảnh hiện tại:
- Tiêu đề: "${articleTitle || 'Trống'}"
- Đoạn văn bản NGƯỜI DÙNG ĐANG BÔI ĐEN (Nếu có): "${selectedText || 'Không có đoạn nào được bôi đen'}"
- Toàn bộ nội dung bài viết: "${(articleContent || '').replace(/<[^>]*>/g, ' ').slice(0, 1500)}..."

NHIỆM VỤ CỦA BẠN: Phân tích yêu cầu của người dùng ("${message}") và trả về ĐÚNG định dạng JSON Schema sau:
{
  "reply": "Câu trả lời ngắn gọn, thân thiện (VD: Dạ, em đã sửa lại đoạn bôi đen cho trang trọng hơn rồi ạ!)",
  "editAction": "REPLACE_SELECTION" | "REPLACE_ALL" | "APPEND" | "NONE",
  "editContent": "Nội dung HTML mới (Sử dụng <h2>, <p>, <ul>...) để áp dụng vào tài liệu. Nếu editAction là NONE thì để rỗng."
}

QUY TẮC SỐNG CÒN VỀ ĐỊNH VỊ VÀ LOGIC BÀI VIẾT:
1. NẾU bôi đen và yêu cầu sửa: BẠN PHẢI dùng "REPLACE_SELECTION". Thuộc tính 'editContent' CHỈ ĐƯỢC CHỨA ĐOẠN VĂN ĐÃ SỬA, tuyệt đối không chép lại cả bài.
2. Nếu yêu cầu chèn thêm: Dùng "APPEND". 'editContent' chỉ chứa phần mới chèn.
3. Nếu yêu cầu làm mới toàn bộ bài: Dùng "REPLACE_ALL".
4. Trò chuyện không sửa đổi: Dùng "NONE" và 'editContent' bằng "".`;

  const runGeminiChat = async () => {
    if (!activeGeminiKey) throw new Error('Chưa cấu hình Gemini API Key');
    const ai = new GoogleGenAI({ apiKey: activeGeminiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: systemPrompt + '\n\nYÊU CẦU CỦA NGƯỜI DÙNG: ' + message,
      config: { responseMimeType: 'application/json' }
    });
    return response.text;
  };

  const runGroqChat = async () => {
    if (!activeGroqKey) throw new Error('Chưa cấu hình Groq API Key');
    return await callGroqAPI(message, systemPrompt, activeGroqKey);
  };

  let rawText = '';
  let sourceEngine = '';
  let lastError = null;
  const order = (aiEngine === 'groq') ? ['groq', 'gemini'] : ['gemini', 'groq'];

  for (const engine of order) {
    try {
      if (engine === 'gemini' && activeGeminiKey) {
        rawText = await runGeminiChat();
        sourceEngine = sourceEngine ? 'Google Gemini 2.5 Copilot (Fallback)' : 'Google Gemini 2.5 Flash Copilot';
        break;
      } else if (engine === 'groq' && activeGroqKey) {
        rawText = await runGroqChat();
        sourceEngine = order[0] === 'gemini' ? '⚡ Groq Qwen 3.8 Copilot (Tự động chuyển từ Gemini)' : '⚡ Groq Qwen 3.8 Copilot';
        break;
      }
    } catch (err) {
      console.warn(`[Copilot Engine ${engine} failed]:`, err.message || err);
      lastError = err;
    }
  }

  if (!rawText) {
    return handleAiError(lastError || new Error('Không thể kết nối đến cả Gemini và Groq'), res, 'Copilot AI');
  }

  try {
    rawText = rawText.trim().replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '');
    const result = extractJsonFromText(rawText);
    const normalizedChat = normalizeAiChatOutput(result);

    return res.json({
      success: true,
      source: sourceEngine,
      reply: normalizedChat.reply,
      editAction: normalizedChat.editAction,
      editContent: normalizedChat.editContent
    });
  } catch (parseErr) {
    return res.json({ success: false, error: 'Lỗi định dạng dữ liệu từ Copilot: ' + parseErr.message });
  }
}

async function chatCopilotStream(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const { message, selectedText, apiKey } = req.body;
  const activeKey = getValidGeminiKey(apiKey);

  if (!activeKey) {
    res.write('data: {"error": "Chưa cấu hình Gemini API Key"}\n\n');
    return res.end();
  }

  const ai = new GoogleGenAI({ apiKey: activeKey });
  const systemPrompt = `BẠN LÀ MANUS AI COPILOT - TRỢ LÝ TRUYỀN THÔNG CÔNG ĐOÀN TDMU.
Chỉ trả về trực tiếp đoạn văn bản kết quả đã chỉnh sửa để đưa thẳng vào giao diện (raw HTML/text, không dùng markdown \`\`\`html).
ĐOẠN VĂN GỐC ĐỂ CHỈNH SỬA:\n"""\n${selectedText || ''}\n"""
YÊU CẦU TỪ NGƯỜI DÙNG: ${message}`;

  try {
    const stream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: systemPrompt
    });

    for await (const chunk of stream) {
      if (chunk.text) {
        const textChunk = chunk.text.replace(/```html|```/g, '');
        res.write(`data: ${JSON.stringify({ chunk: textChunk })}\n\n`);
      }
    }
    res.write('data: {"done": true}\n\n');
    return res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    return res.end();
  }
}

async function runFloatingCommand(req, res) {
  const { action, text } = req.body;
  if (!text) return res.json({ success: false, error: 'Text là bắt buộc' });

  const apiKey = getValidGeminiKey(req.body.apiKey);
  if (!apiKey) {
    return res.status(400).json({ success: false, error: 'Chưa cấu hình API Key cho Floating AI' });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    let instruction = '';
    if (action === 'rewrite') instruction = 'Viết lại đoạn văn sau sao cho tự nhiên, mượt mà và thu hút hơn nhưng giữ nguyên ý nghĩa:';
    else if (action === 'shorten') instruction = 'Tóm lược đoạn văn sau thành 1-2 câu ngắn gọn, súc tích nhất:';
    else if (action === 'expand') instruction = 'Mở rộng đoạn văn sau với các chi tiết bối cảnh, ý nghĩa phong trào Công đoàn:';
    else if (action === 'formal') instruction = 'Viết lại theo văn phong báo chí hành chính trang nhã, chuẩn mực:';
    else if (action === 'to_quote') instruction = 'Chuyển ý của đoạn văn thành một câu phát biểu trích dẫn trực tiếp đặt trong thẻ <blockquote>“...”<cite>– Đại diện Ban Thường vụ Công đoàn TDMU</cite></blockquote>:';
    else instruction = 'Sửa triệt để các lỗi chính tả, dấu câu và ngữ pháp trong đoạn văn:';

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `${instruction}\n\n"${text}"\n\nChỉ trả về đoạn văn đã sửa, không thêm lời chào giải thích.`
    });

    const cleanedResult = response.text.trim().replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '');
    return res.json({ success: true, source: 'Google Gemini 2.5 Flash Transformer', result: cleanedResult });
  } catch (e) {
    console.error('Gemini Floating AI Error:', e.message);
    return res.status(500).json({ success: false, error: 'Lỗi xử lý AI: ' + e.message });
  }
}

async function repurposeContent(req, res) {
  const { platform, title, content, apiKey } = req.body;
  const activeKey = getValidGeminiKey(apiKey);
  const clean = (content || '').replace(/<[^>]*>/g, '').trim();

  if (!activeKey) {
    return res.status(400).json({ success: false, error: 'Chưa cấu hình Gemini API Key!' });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: activeKey });
    const prompt = `BẠN LÀ CHUYÊN VIÊN TRUYỀN THÔNG ĐA NỀN TẢNG CÔNG ĐOÀN ĐH THỦ DẦU MỘT.
Nhiệm vụ: Chuyển thể bài báo sau sang nền tảng: "${platform || 'Facebook'}" (Facebook Fanpage, Zalo OA, Email Thông báo, hoặc Kịch bản Video 60s).

YÊU CẦU THEO KÊNH:
- Nếu là "Facebook": Viết 1 bài đăng Fanpage có 2-3 câu hook đầu bài lôi cuốn, chia đoạn ngắn thoáng mắt, có emoji lịch sự phù hợp, hashtag #CongDoanTDMU #TDMU, kêu gọi chia sẻ.
- Nếu là "Zalo": Viết tin nhắn thông báo Zalo OA ngắn gọn dưới 90 từ, nêu bật Thời gian, Địa điểm, Đối tượng và kêu gọi tham gia.
- Nếu là "Video" hoặc "Kịch bản Video": Viết kịch bản ngắn 60 giây gồm 3-4 phân cảnh (Cảnh 1, Cảnh 2...) với mô tả Hình ảnh và Lời bình (Voiceover).
- Kênh khác / Email: Viết thư thông báo trang trọng gửi đến Cán bộ Giảng viên đoàn viên.

BÀI BÁO GỐC:
Tiêu đề: "${title || 'Thông báo hoạt động'}"
Nội dung:
"${clean.slice(0, 2500)}"

CHỈ TRẢ VỀ NỘI DUNG VĂN BẢN KẾT QUẢ ĐÃ CHUYỂN THỂ (không thêm lời giới thiệu ngoài lề).`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt
    });

    return res.json({ success: true, platform, source: 'Google Gemini 2.5 Flash Multi-Channel Adapter', result: response.text.trim() });
  } catch (err) {
    console.error('Repurpose error:', err);
    return res.status(500).json({ success: false, error: 'Lỗi chuyển thể đa kênh: ' + err.message });
  }
}

async function generateImage(req, res) {
  try {
    const {
      prompt,
      style = 'photojournalism',
      aspectRatio = '16:9',
      width = null,
      height = null,
      cloudflareAccountId = '',
      cloudflareApiToken = '',
      geminiApiKey = '',
      apiKey = '',
      groqApiKey = '',
      falApiKey = ''
    } = req.body || {};

    if (!prompt || !String(prompt).trim()) {
      return res.status(400).json({ success: false, code: 'INVALID_PROMPT', error: 'Thiếu mô tả ảnh (prompt)' });
    }

    const result = await generateRealAiImage({
      prompt,
      style,
      aspectRatio,
      width,
      height,
      cloudflareAccountId,
      cloudflareApiToken,
      geminiApiKey: geminiApiKey || apiKey,
      groqApiKey,
      falApiKey,
      uploadedBy: req.user?.id || req.user?.userId || null
    });

    if (!result.success) {
      const httpStatus = result.code === 'INVALID_PROMPT' ? 400 : (result.code === 'IMAGE_PROVIDER_NOT_CONFIGURED' ? 422 : 502);
      return res.status(httpStatus).json(result);
    }

    return res.json({
      success: true,
      provider: result.provider,
      url: result.url,
      imageUrl: result.url,
      fileName: result.fileName,
      assetId: result.assetId,
      caption: result.caption,
      prompt: result.promptUsed,
      promptUsed: result.promptUsed
    });
  } catch (err) {
    console.error('Lỗi sinh ảnh AI:', err);
    return res.status(500).json({ success: false, code: 'IMAGE_GENERATION_ERROR', error: err.message });
  }
}

async function runAgentChat(req, res) {
  const {
    messages,
    message,
    context = {},
    apiKey,
    groqApiKey,
    cloudflareAccountId,
    cloudflareApiToken,
    falApiKey
  } = req.body || {};
  const resolvedMessages = Array.isArray(messages) && messages.length > 0
    ? messages
    : (message ? [{ sender: 'user', text: String(message) }] : []);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    await executeNewsroomAgent({
      messages: resolvedMessages,
      context,
      apiKey: getValidGeminiKey(apiKey),
      groqApiKey: getValidGroqKey(groqApiKey),
      cloudflareAccountId: cloudflareAccountId || context?.cloudflareAccountId || '',
      cloudflareApiToken: cloudflareApiToken || context?.cloudflareApiToken || '',
      falApiKey: falApiKey || context?.falApiKey || '',
      uploadedBy: req.user?.id || req.user?.userId || context?.uploadedBy || null,
      onEvent: (event) => {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    });
  } catch (err) {
    console.error('Lỗi thực thi Agent Server:', err);
    res.write(`data: ${JSON.stringify({ type: 'error', error: err.message })}\n\n`);
  } finally {
    res.end();
  }
}

module.exports = {
  getKeyStatus,
  generateArticle,
  generateEventPlan,
  generateImagePrompt,
  checkArticleQuality,
  chatCopilot,
  chatCopilotStream,
  runFloatingCommand,
  repurposeContent,
  generateImage,
  runAgentChat
};
