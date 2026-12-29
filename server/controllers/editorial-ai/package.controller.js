const { loadDB } = require('../../db');
const { fixVietnameseFont } = require('../../services/dichVuDocTaiLieu.service');
const {
  GoogleGenAI,
  callGroqAPI,
  handleAiError,
  extractJsonFromText
} = require('../../services/dichVuAI.service');
const {
  getValidGeminiKey,
  getValidGroqKey
} = require('../../utils/noiDungBaoChi.util');

async function streamPackage(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const { briefText, customPrompt, apiKey } = req.body;
  const activeKey = getValidGeminiKey(apiKey);

  if (!activeKey) {
    res.write('data: {"error": "Chưa cấu hình Gemini API Key"}\n\n');
    return res.end();
  }

  const ai = new GoogleGenAI({ apiKey: activeKey });

  try {
    res.write(`data: ${JSON.stringify({ step: 'status', message: 'Bước 1/3: Phân tích 5W1H và viết bài Website...' })}\n\n`);

    const webPrompt = `BẠN LÀ CÁN BỘ BIÊN TẬP TRUYỀN THÔNG CỦA CÔNG ĐOÀN ĐH THỦ DẦU MỘT.
Dựa vào tư liệu thô sau đây:
"""
${briefText}
${customPrompt}
"""
Hãy viết MỘT BÀI BÁO WEBSITE DUY NHẤT. YÊU CẦU BẮT BUỘC:
- Dùng thẻ HTML chuẩn. KHÔNG bọc trong markdown \`\`\`html. TRẢ VỀ HTML RAW.
- Đầu bài có thẻ <h1 class="article-title">Tiêu đề bài báo</h1>.
- Đoạn tiếp theo là Sapo in đậm (<p class="sapo"><strong>...</strong></p>) tóm tắt 5W1H.
- Thân bài chia các thẻ <h2> mạch lạc (Không ghi Phần 1, Phần 2).
- Văn phong báo chí chính luận tự nhiên, mượt mà, không gượng ép trích dẫn khuôn mẫu.
- Tuyệt đối KHÔNG tự bịa đường dẫn ảnh placeholder (không dùng via.placeholder.com hay URL giả). Chỉ chèn thẻ <figure> khi hồ sơ đính kèm có URL ảnh thật.
`;

    let webContent = '';
    const webStream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: webPrompt
    });

    for await (const chunk of webStream) {
      if (chunk.text) {
        const textChunk = chunk.text.replace(/```html|```/g, '');
        webContent += textChunk;
        res.write(`data: ${JSON.stringify({ step: 'web_chunk', chunk: textChunk })}\n\n`);
      }
    }
    res.write(`data: ${JSON.stringify({ step: 'web_done' })}\n\n`);

    res.write(`data: ${JSON.stringify({ step: 'status', message: 'Bước 2/3: Chuyển thể Mạng xã hội & Video...' })}\n\n`);

    const fbPrompt = `Viết 1 bài đăng Facebook Fanpage thu hút (3 dòng hook, có icon, hashtag, kêu gọi chia sẻ) TỪ BÀI BÁO SAU:\n${webContent}`;
    const zaloPrompt = `Viết tin thông báo Zalo OA ngắn gọn (dưới 80 từ) TỪ BÀI BÁO SAU:\n${webContent}`;
    const videoPrompt = `Viết kịch bản video phóng sự 60s (chia thành 4 phân cảnh: Hình ảnh - Lời bình) TỪ BÀI BÁO SAU:\n${webContent}`;
    const infoPrompt = `Trích xuất đúng 4 gạch đầu dòng (số liệu, cốt lõi nhất) từ bài báo sau để làm Infographic:\n${webContent}`;

    const [fbRes, zaloRes, videoRes, infoRes] = await Promise.all([
      ai.models.generateContent({ model: 'gemini-2.5-flash', contents: fbPrompt }),
      ai.models.generateContent({ model: 'gemini-2.5-flash', contents: zaloPrompt }),
      ai.models.generateContent({ model: 'gemini-2.5-flash', contents: videoPrompt }),
      ai.models.generateContent({ model: 'gemini-2.5-flash', contents: infoPrompt })
    ]);

    res.write(`data: ${JSON.stringify({ step: 'social_done', facebook: fbRes.text, zalo: zaloRes.text, video: videoRes.text, infographic: infoRes.text })}\n\n`);

    res.write(`data: ${JSON.stringify({ step: 'status', message: 'Bước 3/3: Sinh Prompt Nhiếp ảnh...' })}\n\n`);
    const imgPrompt = 'Viết DUY NHẤT 1 CÂU PROMPT TIẾNG ANH (dưới 30 từ) miêu tả hình ảnh chính của sự kiện trong bài báo trên để đưa cho AI vẽ ảnh (dùng từ khóa: modern photojournalism, realistic, 8k). KHÔNG GIẢI THÍCH.';
    const imgRes = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: imgPrompt });

    res.write(`data: ${JSON.stringify({ step: 'image_prompt', prompt: imgRes.text.trim() })}\n\n`);
    res.write(`data: ${JSON.stringify({ step: 'all_done', message: 'Hoàn tất xuất bản đa kênh!' })}\n\n`);
    return res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    return res.end();
  }
}

async function inlineEditSelection(req, res) {
  const selectedText = (req.body.selectedText || req.body.text || '').trim();
  const rawInstruction = req.body.instruction || req.body.customPrompt || '';
  const action = req.body.action || '';
  const fullContext = req.body.fullContext || '';
  const preferGroq = req.body.preferGroq !== false;
  const activeGroqKey = req.body.groqApiKey || process.env.GROQ_API_KEY || process.env.GROQ_API_KEY2;
  const activeGeminiKey = getValidGeminiKey(req.body.apiKey);

  if (!selectedText) {
    return res.status(400).json({ success: false, error: 'Đoạn văn bản được chọn không được để trống!' });
  }

  let instruction = rawInstruction;
  if (!instruction) {
    if (action === 'rewrite') instruction = 'Viết lại đoạn văn bản sau sao cho mạch lạc, hấp dẫn và tự nhiên hơn. Giữ nguyên ý nghĩa gốc.';
    else if (action === 'shorten') instruction = 'Rút gọn súc tích nhưng giữ nguyên các sự thật và số liệu quan trọng.';
    else if (action === 'expand') instruction = 'Mở rộng phân tích chiều sâu, làm rõ bối cảnh và ý nghĩa hoạt động.';
    else if (action === 'formal') instruction = 'Viết lại trang trọng, chuẩn mực hành chính theo Nghị định 30/2020/NĐ-CP.';
    else if (action === 'grammar') instruction = 'Sửa toàn bộ lỗi chính tả, câu từ, diễn đạt mượt mà và gãy gọn.';
    else if (action === 'warm') instruction = 'Đổi giọng văn ấm áp, truyền cảm, nêu bật tinh thần đại đoàn kết viên chức.';
    else instruction = 'Chỉnh sửa câu từ mạch lạc, trang trọng chuẩn văn phong báo chí.';
  }

  const editPrompt = `BẠN LÀ CHUYÊN GIA BIÊN TẬP VĂN BẢN & TRUYỀN THÔNG BÁO CHÍ CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT.
Nhiệm vụ: Chỉnh sửa hoặc viết lại đoạn văn bản sau theo ĐÚNG chỉ đạo của biên tập viên.

CHỈ ĐẠO CỦA BIÊN TẬP VIÊN:
"${instruction}"

ĐOẠN VĂN BẢN GỐC CẦN SỬA:
"""
${selectedText}
"""
${fullContext ? `NGỮ CẢNH TOÀN BÀI VIẾT (ĐỂ THAM KHẢO TÍNH NHẤT QUÁN):\n"""\n${fullContext.slice(0, 1500)}\n"""` : ''}

QUY ĐỊNH BẮT BUỘC:
1. Áp dụng chính xác chỉ đạo: nếu yêu cầu rút gọn thì rút gọn, nếu yêu cầu chuẩn Nghị định 30 thì chuyển thể câu chữ hành chính trang trọng, nếu yêu cầu bổ sung số liệu/chi tiết thì mở rộng hợp lý.
2. Trả về TRỰC TIẾP đoạn văn bản đã hoàn thiện (tiếng Việt chuẩn Unicode NFC).
3. KHÔNG viết lời dẫn giải thích ("Dưới đây là...", "Đây là kết quả..."). KHÔNG bọc trong khối code markdown.
4. Chỉ trả về text thuần — KHÔNG HTML tags — để editor tự wrap.`;

  if (!activeGroqKey && !activeGeminiKey) {
    return res.status(400).json({
      success: false,
      error: 'Chưa cấu hình Groq hoặc Gemini API Key để AI sửa đoạn văn bản.'
    });
  }

  const inlineErrors = [];

  if (preferGroq && activeGroqKey) {
    try {
      const rewritten = await callGroqAPI(
        editPrompt,
        'Bạn là chuyên gia biên tập báo chí Công đoàn TDMU. Trả lời bằng tiếng Việt, chỉ text thuần, không giải thích.',
        activeGroqKey,
        { requireJson: false, maxTokens: 800, temperature: 0.3 }
      );
      const cleaned = (rewritten || '').trim()
        .replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
      if (cleaned && cleaned.length > 3) {
        const fixed = fixVietnameseFont(cleaned);
        return res.json({
          success: true,
          model: 'groq/qwen3.8-27b',
          originalText: selectedText,
          rewrittenText: fixed,
          result: fixed,
          text: fixed,
          instruction
        });
      }
      inlineErrors.push('Groq: Phản hồi rỗng');
    } catch (groqErr) {
      console.warn('[Inline Edit Groq Warning]:', groqErr.message, '-> Trying Gemini');
      inlineErrors.push(`Groq: ${groqErr.message}`);
    }
  }

  if (activeGeminiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: activeGeminiKey });
      const aiRes = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: editPrompt });
      let rewritten = (aiRes && aiRes.text) ? aiRes.text.trim() : '';
      rewritten = rewritten.replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
      rewritten = fixVietnameseFont(rewritten);
      if (rewritten && rewritten.length > 3) {
        return res.json({
          success: true,
          model: 'gemini',
          originalText: selectedText,
          rewrittenText: rewritten,
          result: rewritten,
          text: rewritten,
          instruction
        });
      }
      inlineErrors.push('Gemini: Phản hồi rỗng');
    } catch (geminiErr) {
      console.warn('[Inline Edit Gemini Warning]:', geminiErr.message);
      inlineErrors.push(`Gemini: ${geminiErr.message}`);
    }
  }

  return res.status(502).json({
    success: false,
    error: `AI sửa đoạn văn bản thất bại: ${inlineErrors.join(' | ')}`
  });
}

async function handlePackageGenerator(req, res) {
  const { dossierId, assetIds, briefText, customPrompt, apiKey, groqApiKey, aiEngine } = req.body;
  const db = loadDB();

  const dossier = (db.dossiers || []).find(d => d.id === dossierId) || {
    title: 'Hoạt động Công đoàn TDMU',
    category: 'Thông Báo Chỉ Đạo',
    description: ''
  };
  const allAssets = db.assets || [];
  const selectedAssets = (assetIds && Array.isArray(assetIds) && assetIds.length > 0)
    ? allAssets.filter(a => assetIds.includes(a.id))
    : allAssets.filter(a => a.dossierId === dossierId);

  let evidenceText = `CHỦ ĐỀ CHÍNH: "${dossier.title}" (${dossier.category})\nMô tả: ${dossier.description || 'Không có'}\n\n`;
  if (briefText) {
    evidenceText += `NỘI DUNG TÓM TẮT/YÊU CẦU TRỰC TIẾP TỪ CÁN BỘ:\n${briefText}\n\n`;
  }
  evidenceText += 'TƯ LIỆU NGUỒN ĐÍNH KÈM (GROUNDING EVIDENCE):\n';
  if (selectedAssets.length > 0) {
    selectedAssets.forEach((a, i) => {
      evidenceText += `[Tư liệu ${i + 1}] "${a.title}" (Loại: ${a.fileType}, Nguồn: ${a.source}, Đơn vị: ${a.unit})\nNội dung tóm tắt: ${a.summary}\n\n`;
    });
  } else {
    evidenceText += 'Không có file đính kèm.\n';
  }

  const systemPrompt = `BẠN LÀ CÁN BỘ PHỤ TRÁCH TRUYỀN THÔNG CỦA CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Nhiệm vụ của bạn là nhận Tư liệu nguồn thực tế, sau đó sản xuất trọn gói 1 "BỘ BÁO CHÍ & TRUYỀN THÔNG ĐA KÊNH" ĐẠT CHUẨN BÁO ĐIỆN TỬ VIỆT NAM CAO CẤP.
YÊU CẦU ĐẦU RA: Trả về DUY NHẤT 1 đối tượng JSON hợp lệ:
{
  "website": { "title": "...", "sapo": "...", "content": "...", "suggestedTags": [], "imagePrompt": "...", "imageCaption": "..." },
  "facebook": { "caption": "...", "hashtags": "...", "callToAction": "..." },
  "zalo": { "headline": "...", "broadcastBody": "...", "actionLink": "..." },
  "video": { "title": "...", "scenes": [] },
  "infographic": { "headline": "...", "highlights": [] },
  "banner": { "headline": "...", "subText": "...", "suggestedPalette": "..." }
}`;

  const promptContent = `${evidenceText}\nYÊU CẦU BỔ SUNG CỦA BIÊN TẬP VIÊN: ${customPrompt || 'Tạo trọn gói Content Package truyền thông chuẩn mực cho các kênh đã chọn.'}`;
  const activeGeminiKey = getValidGeminiKey(apiKey);
  const activeGroqKey = getValidGroqKey(groqApiKey);

  if (!activeGeminiKey && !activeGroqKey) {
    return res.status(400).json({
      success: false,
      error: 'Chưa cấu hình Gemini hoặc Groq API Key để tạo Content Package.'
    });
  }

  const runGeminiPackage = async () => {
    if (!activeGeminiKey) throw new Error('Chưa cấu hình Gemini Key');
    const ai = new GoogleGenAI({ apiKey: activeGeminiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: systemPrompt + '\n\n' + promptContent,
      config: { responseMimeType: 'application/json' }
    });
    return response.text;
  };

  const runGroqPackage = async () => {
    if (!activeGroqKey) throw new Error('Chưa cấu hình Groq Key');
    return await callGroqAPI(promptContent, systemPrompt, activeGroqKey);
  };

  let rawText = '';
  let sourceEngine = '';
  let lastError = null;
  const order = (aiEngine === 'groq') ? ['groq', 'gemini'] : ['gemini', 'groq'];

  for (const engine of order) {
    try {
      if (engine === 'gemini' && activeGeminiKey) {
        rawText = await runGeminiPackage();
        sourceEngine = 'Google Gemini 2.5 Flash Package Engine';
        break;
      } else if (engine === 'groq' && activeGroqKey) {
        rawText = await runGroqPackage();
        sourceEngine = 'Groq AI Multi-Channel Package Engine';
        break;
      }
    } catch (e) {
      console.warn(`[Package Generator Engine ${engine} failed]:`, e.message);
      lastError = e;
    }
  }

  if (!rawText) {
    return handleAiError(lastError || new Error('Không thể tạo Content Package'), res, 'Package Engine');
  }

  try {
    const pkg = extractJsonFromText(rawText);
    return res.json({
      success: true,
      source: sourceEngine,
      dossierId,
      dossierTitle: dossier.title,
      groundedAssetsCount: selectedAssets.length,
      package: pkg
    });
  } catch (err) {
    return res.json({ success: false, error: 'Lỗi giải mã JSON Content Package: ' + err.message });
  }
}

module.exports = {
  streamPackage,
  inlineEditSelection,
  handlePackageGenerator
};
