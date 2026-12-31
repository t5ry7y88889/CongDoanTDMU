const {
  GoogleGenAI,
  callGroqAPI,
  extractJsonFromText,
  inspectPhotoWithAiVision
} = require('../../services/dichVuAI.service');
const { fixVietnameseFont } = require('../../services/dichVuDocTaiLieu.service');
const { preserveVietnameseAcronymsInTitle } = require('../../services/vietnameseEditorialRules');
const {
  eliminateBulletPoints,
  normalizeArticleHtml,
  persistBase64Photo,
  isMachineGeneratedCaption,
  resolveJournalisticPhotoCaption
} = require('../../utils/noiDungBaoChi.util');
const { verifyArticleFacts } = require('../../services/factVerification.service');
const { ensureSelectedPhotosInHtml, sseWrite } = require('./helpers');

const MAX_AUTO_FIX_PASSES = 1;
const BLOCKING_STATUSES = new Set(['CONTRADICTED', 'OUTDATED']);

function getBlockingFindings(factReport) {
  return (factReport?.findings || []).filter((f) => BLOCKING_STATUSES.has(String(f.status || '').toUpperCase()));
}

function buildAutoFixPrompt({ html, blockingFindings, officialSnapshot, sourceBlock }) {
  const issueLines = blockingFindings
    .map((f, idx) => `${idx + 1}. [${f.status}] Nội dung nghi sai: "${f.claim || ''}" | Căn cứ chuẩn: ${f.evidence || f.detail || f.suggestion || 'Đối chiếu tài liệu gốc & CSDL TDMU'}`)
    .join('\n');

  const officialOffice = officialSnapshot?.settings || {};
  const officialAddress = officialOffice.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh';
  const officialHotline = officialOffice.hotline || '(0274) 3.815.184';
  const officialEmail = officialOffice.email || 'congdoan@tdmu.edu.vn';

  return `Bạn là Biên tập viên kiểm chứng của Công đoàn Trường Đại học Thủ Dầu Một.
NHIỆM VỤ DUY NHẤT (vòng tự nắn sửa 1/1):
Chỉnh sửa chính xác các chi tiết sai lệch / lỗi thời liệt kê dưới đây trong bài báo HTML.
QUY TẮC BẮT BUỘC:
- CHỈ sửa đúng câu/cụm chứa sai lệch; GIỮ NGUYÊN bố cục HTML (<h1>, <p class="sapo">, <h2>, <figure class="image">, <img>, <figcaption>, chữ ký BBT), độ dài và toàn bộ ảnh.
- TUYỆT ĐỐI không bịa thêm tên người, số liệu, trích dẫn, số hiệu văn bản hay dấu "..." cắt cụt.
- Trả về 100% HTML RAW (không bọc \`\`\`html, không lời giải thích).

THÔNG TIN CHÍNH THỨC CSDL TDMU:
- Địa chỉ: ${officialAddress}
- Điện thoại văn phòng: ${officialHotline}
- Email: ${officialEmail}

DANH SÁCH CHI TIẾT CẦN SỬA (${blockingFindings.length} lỗi):
${issueLines}

${sourceBlock ? `TRÍCH ĐOẠN TƯ LIỆU GỐC (để đối chiếu):\n${String(sourceBlock).slice(0, 2800)}` : ''}

BÀI BÁO HTML CẦN NẮN SỬA:
${html}`;
}

async function runBoundedAutoFixPass({
  res,
  html,
  factReport,
  title,
  sapo,
  attachedFiles,
  sourceText,
  officialSnapshot,
  cleanPhotos,
  hasPhotos,
  timeline,
  activeKey,
  activeGroq,
  emitStatus = true
}) {
  const beforeBlocking = getBlockingFindings(factReport);
  const beforeTrustScore = Number(factReport?.trustScore ?? 100);

  if (beforeBlocking.length === 0 || (!activeKey && !activeGroq)) {
    return {
      html,
      factReport,
      autoFix: {
        attempted: false,
        passes: 0,
        maxPasses: MAX_AUTO_FIX_PASSES,
        accepted: false,
        beforeBlockingCount: beforeBlocking.length,
        afterBlockingCount: beforeBlocking.length,
        beforeTrustScore,
        afterTrustScore: beforeTrustScore,
        provider: null,
        fixedSummary: []
      }
    };
  }

  if (emitStatus && res) {
    sseWrite(res, {
      step: 'status',
      message: `🔍 Phát hiện ${beforeBlocking.length} chi tiết sai lệch — đang tự nắn sửa có kiểm soát (vòng 1/${MAX_AUTO_FIX_PASSES})...`
    });
  }

  const prompt = buildAutoFixPrompt({
    html,
    blockingFindings: beforeBlocking,
    officialSnapshot,
    sourceBlock: sourceText
  });

  let candidateRaw = '';
  let usedProvider = null;

  if (activeKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: activeKey });
      const resp = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: { temperature: 0.15 }
      });
      if (resp?.text && resp.text.trim().length > 100) {
        candidateRaw = resp.text.replace(/```html|```/gi, '').trim();
        usedProvider = 'gemini';
      }
    } catch (e) {
      console.warn('[AutoFix Gemini warning]:', e.message);
    }
  }

  if (!candidateRaw && activeGroq) {
    try {
      const groqResp = await callGroqAPI(
        prompt,
        'Bạn là biên tập viên kiểm chứng HTML chính xác. Trả về đúng HTML RAW đã sửa lỗi, không thêm bớt nội dung khác.',
        activeGroq,
        { requireJson: false }
      );
      if (groqResp && groqResp.trim().length > 100) {
        candidateRaw = groqResp.replace(/```html|```/gi, '').trim();
        usedProvider = 'groq';
      }
    } catch (ge) {
      console.warn('[AutoFix Groq warning]:', ge.message);
    }
  }

  if (!candidateRaw) {
    return {
      html,
      factReport,
      autoFix: {
        attempted: true,
        passes: 1,
        maxPasses: MAX_AUTO_FIX_PASSES,
        accepted: false,
        reason: 'llm_unavailable',
        beforeBlockingCount: beforeBlocking.length,
        afterBlockingCount: beforeBlocking.length,
        beforeTrustScore,
        afterTrustScore: beforeTrustScore,
        provider: null,
        fixedSummary: []
      }
    };
  }

  const candidateHtml = finalizeWebContent({
    webContent: fixVietnameseFont(candidateRaw),
    cleanPhotos: cleanPhotos || [],
    hasPhotos: Boolean(hasPhotos),
    timeline: timeline || []
  });

  const origPlainLen = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().length;
  const candPlainLen = candidateHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().length;
  const isLengthSafe = origPlainLen === 0 || candPlainLen >= Math.floor(origPlainLen * 0.65);

  const candTitleMatch = candidateHtml.match(/<h1[^>]*>(.*?)<\/h1>/i);
  const candSapoMatch = candidateHtml.match(/<p class="sapo"[^>]*>.*?<strong>(.*?)<\/strong>/i) || candidateHtml.match(/<p class="sapo"[^>]*>(.*?)<\/p>/i);
  const candTitle = candTitleMatch ? candTitleMatch[1].replace(/<[^>]*>/g, '').trim() : title;
  const candSapo = candSapoMatch ? candSapoMatch[1].replace(/<[^>]*>/g, '').trim() : sapo;

  const afterReport = await verifyArticleFacts({
    title: candTitle,
    sapo: candSapo,
    bodyHtml: candidateHtml,
    attachedFiles: attachedFiles || [],
    sourceText: sourceText || '',
    useLlm: false
  });

  const afterBlocking = getBlockingFindings(afterReport);
  const afterTrustScore = Number(afterReport?.trustScore ?? beforeTrustScore);
  const improved = afterBlocking.length < beforeBlocking.length ||
    (afterBlocking.length === beforeBlocking.length && afterTrustScore > beforeTrustScore);
  const accepted = isLengthSafe && improved;

  return {
    html: accepted ? candidateHtml : html,
    factReport: accepted ? afterReport : factReport,
    autoFix: {
      attempted: true,
      passes: 1,
      maxPasses: MAX_AUTO_FIX_PASSES,
      accepted,
      reason: accepted ? 'improved' : (!isLengthSafe ? 'length_shrink_guard' : 'no_improvement'),
      provider: usedProvider,
      beforeBlockingCount: beforeBlocking.length,
      afterBlockingCount: accepted ? afterBlocking.length : beforeBlocking.length,
      candidateBlockingCount: afterBlocking.length,
      beforeTrustScore,
      afterTrustScore: accepted ? afterTrustScore : beforeTrustScore,
      fixedSummary: accepted ? beforeBlocking.map((f) => String(f.claim || '').slice(0, 120)).filter(Boolean) : []
    }
  };
}

const GROQ_STREAM_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'];

async function prepareAutopilotPhotos({ res, rawPhotos, normalizedBrief, userPrompt, genre, activeKey, activeGroq }) {
  const cleanPhotos = [];

  for (let idx = 0; idx < rawPhotos.length; idx++) {
    const p = rawPhotos[idx];
    const persisted = persistBase64Photo(p, idx);
    let currentCap = (persisted.caption || persisted.title || persisted.name || persisted.fileName || '').trim();

    if (isMachineGeneratedCaption(currentCap)) {
      sseWrite(res, {
        step: 'status',
        message: `👁️ AI Vision đang quan sát bức ảnh tư liệu ${idx + 1}/${rawPhotos.length} để đặt tiêu đề báo chí...`
      });

      try {
        const visionResult = await inspectPhotoWithAiVision({
          imageBase64: (typeof p.url === 'string' && p.url.startsWith('data:image/')) ? p.url : null,
          filePath: (typeof persisted.url === 'string' && persisted.url.startsWith('/uploads/')) ? persisted.url : null,
          context: normalizedBrief?.eventName || userPrompt || genre || 'Công đoàn Trường Đại học Thủ Dầu Một',
          apiKey: activeKey,
          groqApiKey: activeGroq
        });
        if (visionResult?.success && visionResult?.caption) {
          currentCap = visionResult.caption;
        } else if (visionResult?.error) {
          sseWrite(res, {
            step: 'status',
            message: `⚠️ AI Vision ảnh ${idx + 1}: ${visionResult.error}`
          });
        }
      } catch (ve) {
        console.warn(`[AI Vision on photo ${idx + 1} warning]:`, ve.message);
      }
    }

    cleanPhotos.push({
      ...persisted,
      caption: resolveJournalisticPhotoCaption(
        { ...persisted, caption: currentCap },
        idx,
        normalizedBrief?.eventName || userPrompt || '',
        genre || ''
      ),
      timelineId: persisted.timelineId || null,
      placement: persisted.placement || (persisted.isFeatured ? 'after_sapo' : 'body'),
      isFeatured: Boolean(persisted.isFeatured || persisted.placement === 'cover' || persisted.placement === 'after_sapo')
    });
  }

  return cleanPhotos;
}

function buildHtmlFormatRules(hasPhotos) {
  const imageInstruction = hasPhotos
    ? `- QUY ĐỊNH CHÈN ẢNH TƯ LIỆU HIỆN TRƯỜNG CHUẨN CKEDITOR 5:
  + Không đặt ảnh cộc lốc trước Tiêu đề hoặc Sapo. Chèn ảnh tự nhiên sau Sapo hoặc vào đúng mục <h2>/mốc timeline tương ứng với timelineId/placement của từng ảnh.
  + Dùng chính xác cấu trúc:
    <figure class="image"><img src="URL_CHÍNH_XÁC" alt="Mô tả ngắn" /><figcaption>Chú thích ảnh tiếng Việt chuẩn báo chí</figcaption></figure>
  + Không lặp lại chú thích ảnh trong thẻ <p> bên dưới. Chỉ dùng URL thật trong danh sách.`
    : '- KHÔNG CÓ ẢNH ĐÍNH KÈM: Tuyệt đối KHÔNG chèn thẻ <img> hay <figure> vào HTML bài viết.';

  return `QUY CÁCH HTML ĐẦU RA BẮT BUỘC:
- Trả về 100% HTML RAW chuẩn mực (không bọc trong markdown \`\`\`html, không lời dẫn kiểu trợ lý).
- Mở đầu bằng <h1 class="article-title">Tiêu đề báo chí sắc gọn (≤ 75 ký tự). Không viết HOA TOÀN BỘ cả câu tiêu đề, nhưng BẮT BUỘC giữ nguyên viết hoa đúng chuẩn cho tên riêng, từ viết tắt (TDMU, CĐCS, BCH, UBKT, CĐBP, CBVC, LĐLĐ, TP.HCM) và chữ số La Mã (lần thứ X, khóa X, Đại hội XIV).</h1>.
- Ngay sau là <p class="sapo"><strong>Sapo 35–60 chữ bổ sung thông tin mới cho tít, không lặp lại nguyên văn tít.</strong></p>.
- Chia thân bài bằng các thẻ <h2> sáng tạo bám sát diễn biến thực tế/timeline; triển khai văn xuôi <p> mạch lạc, chỉ dùng bảng <table> hoặc <ul><li> khi trình bày danh sách giải thưởng/kinh phí/hồ sơ.
- Kết bài tự nhiên và kết thúc bằng chữ ký xuất bản căn phải: <div style="text-align: right; margin-top: 24px;"><p><strong>BBT</strong></p></div>.
- Sử dụng 100% tiếng Việt chuẩn Unicode dựng sẵn (NFC).
${imageInstruction}`;
}

async function streamFromGemini({ res, activeKey, webSystemPrompt, state }) {
  console.log('[AutoPilot]: Attempting Gemini Stream...');
  const ai = new GoogleGenAI({ apiKey: activeKey });
  const webStream = await ai.models.generateContentStream({
    model: 'gemini-2.5-flash',
    contents: `${webSystemPrompt}\n\nHãy viết bài báo HTML hoàn chỉnh cho Website Công đoàn TDMU dựa đúng trên tư liệu nguồn đã cung cấp.`
  });

  for await (const chunk of webStream) {
    if (chunk.text) {
      let textChunk = chunk.text.replace(/```html|```/g, '');
      textChunk = fixVietnameseFont(textChunk);
      state.content += textChunk;
      sseWrite(res, { step: 'web_chunk', chunk: textChunk });
    }
  }
}

async function streamFromGroqModel({ res, activeGroq, gModel, webSystemPrompt, state }) {
  console.log(`[AutoPilot Groq Stream Attempt]: Model=${gModel}...`);
  const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${activeGroq}`,
      'Content-Type': 'application/json'
    },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model: gModel,
      messages: [
        { role: 'system', content: webSystemPrompt },
        { role: 'user', content: 'Hãy đọc kỹ hồ sơ tư liệu và timeline đã duyệt, trực tiếp chấp bút bài báo HTML hoàn chỉnh cho Website Công đoàn TDMU.' }
      ],
      stream: true,
      temperature: 0.45,
      max_tokens: 6000,
      reasoning_effort: gModel.startsWith('qwen/') ? 'none' : 'low'
    })
  });

  if (!groqRes.ok) {
    const errTxt = await groqRes.text();
    console.warn(`[Groq ${gModel} Error ${groqRes.status}]:`, errTxt.slice(0, 200));
    state.errors.push(`Groq (${gModel} HTTP ${groqRes.status}): ${errTxt.slice(0, 120)}`);
    return;
  }

  const reader = groqRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('data: ') && trimmed !== 'data: [DONE]') {
        try {
          const j = JSON.parse(trimmed.slice(6));
          const delta = j.choices?.[0]?.delta?.content || '';
          if (delta) {
            const cleanDelta = delta.replace(/```html|```/g, '');
            state.content += cleanDelta;
            sseWrite(res, { step: 'web_chunk', chunk: cleanDelta });
          }
        } catch { /* ignore partial SSE JSON chunks */ }
      }
    }
  }
}

async function streamWebArticle({ res, activeKey, activeGroq, webSystemPrompt }) {
  const state = { content: '', errors: [] };
  let streamSuccess = false;
  const resetWebStream = () => {
    state.content = '';
    sseWrite(res, { step: 'web_reset' });
  };

  if (activeKey) {
    try {
      await streamFromGemini({ res, activeKey, webSystemPrompt, state });
      if (state.content.trim().length > 50) {
        streamSuccess = true;
        console.log(`[AutoPilot Gemini Stream Success: ${state.content.length} chars]`);
      } else {
        state.errors.push('Gemini: Nội dung trả về quá ngắn hoặc rỗng');
        resetWebStream();
      }
    } catch (geminiErr) {
      console.warn('[AutoPilot Gemini Warning]:', geminiErr.message, '-> Kích hoạt Groq Neural LLM Engine...');
      state.errors.push(`Gemini: ${geminiErr.message?.slice(0, 180)}`);
      resetWebStream();
    }
  }

  if (!streamSuccess && activeGroq) {
    sseWrite(res, { step: 'status', message: '⚡ Gemini không khả dụng, đang chuyển sang Groq Neural LLM...' });

    for (const gModel of GROQ_STREAM_MODELS) {
      try {
        resetWebStream();
        await streamFromGroqModel({ res, activeGroq, gModel, webSystemPrompt, state });
        if (state.content.trim().length > 50) {
          streamSuccess = true;
          console.log(`[AutoPilot Groq Stream Success with ${gModel}: ${state.content.length} chars]`);
          break;
        }
      } catch (gErr) {
        console.warn(`[Groq Model ${gModel} Failed]:`, gErr.message);
        state.errors.push(`Groq (${gModel}): ${gErr.message?.slice(0, 120)}`);
      }
    }
  }

  if (!streamSuccess || state.content.trim().length < 50) {
    resetWebStream();
    throw new Error(`AI không tạo được bài viết. Chi tiết: ${state.errors.join(' | ') || 'Chưa cấu hình khóa API hợp lệ'}`);
  }

  return fixVietnameseFont(state.content);
}

function finalizeWebContent({ webContent, cleanPhotos, hasPhotos, timeline }) {
  let content = webContent;

  if (!hasPhotos) {
    content = content.replace(/<figure[\s\S]*?<\/figure>/gi, '').replace(/<img[^>]*>/gi, '');
  } else {
    const allowedUrls = new Set(cleanPhotos.map((p) => p.url));
    content = content.replace(/<figure[\s\S]*?<\/figure>/gi, (fig) => {
      const srcMatch = fig.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (srcMatch && !allowedUrls.has(srcMatch[1]) && !srcMatch[1].startsWith('/uploads/')) {
        return '';
      }
      return fig;
    });
    content = ensureSelectedPhotosInHtml(content, cleanPhotos, timeline || []);
  }

  return normalizeArticleHtml(eliminateBulletPoints(content)).replace(
    /(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i,
    (_, openTag, inner, closeTag) => `${openTag}${preserveVietnameseAcronymsInTitle(inner)}${closeTag}`
  );
}

async function adaptSocialContent({ cleanWebContent, genreHashtag, activeKey, activeGroq }) {
  const cleanPlainText = cleanWebContent.replace(/<[^>]*>/g, ' ').slice(0, 2500);
  const socialPrompt = `Dựa vào bài báo sau đây, hãy tạo nội dung cho các kênh truyền thông Công đoàn TDMU (không bịa thêm số liệu ngoài bài). Trả về đúng định dạng JSON:
{
  "facebook": "Bài đăng Facebook Fanpage 150-230 từ, tự nhiên, lịch sự, hashtag #CongDoanTDMU #TDMU #${genreHashtag}",
  "zalo": "Tin nhắn Zalo OA ngắn gọn dưới 90 từ, thông tin cô đọng, trang trọng"
}

BÀI BÁO GỐC:
${cleanPlainText}`;

  let socialParsed = null;
  const socialErrors = [];
  if (activeKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: activeKey });
      const socialRes = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: socialPrompt,
        config: { responseMimeType: 'application/json' }
      });
      socialParsed = extractJsonFromText(socialRes.text);
    } catch (e) {
      console.warn('[Social Gemini Notice]:', e.message);
      socialErrors.push(`Gemini: ${e.message?.slice(0, 140)}`);
    }
  }

  if (!socialParsed && activeGroq) {
    try {
      const groqSocial = await callGroqAPI(socialPrompt, 'Bạn là chuyên viên truyền thông đa kênh Công đoàn TDMU.', activeGroq, { requireJson: true });
      socialParsed = extractJsonFromText(groqSocial);
    } catch (ge) {
      console.warn('[Social Groq Notice]:', ge.message);
      socialErrors.push(`Groq: ${ge.message?.slice(0, 140)}`);
    }
  }

  if (!socialParsed) {
    throw new Error(`AI không chuyển thể được nội dung đa kênh (Facebook/Zalo): ${socialErrors.join(' | ') || 'Không có phản hồi hợp lệ'}`);
  }

  return socialParsed;
}

module.exports = {
  MAX_AUTO_FIX_PASSES,
  prepareAutopilotPhotos,
  buildHtmlFormatRules,
  streamWebArticle,
  finalizeWebContent,
  runBoundedAutoFixPass,
  adaptSocialContent
};
