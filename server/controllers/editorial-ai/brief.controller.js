const { verifyArticleFacts } = require('../../services/factVerification.service');
const { fixVietnameseFont } = require('../../services/dichVuDocTaiLieu.service');
const {
  getOfficialGroundTruthSnapshot,
  searchKnowledgeBase,
  searchMediaAssets,
  getStyleExemplars
} = require('../../services/knowledgeBase.service');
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
const {
  lookupDocumentMetaById,
  loadAndExtractDocumentById,
  normalizeEditorialBrief,
  buildEditorialBriefText
} = require('./helpers');
const { normalizeGenreKey } = require('./genres');

async function prepareEditorialBrief(req, res) {
  const {
    documentId = null,
    attachedFiles = [],
    eventPhotos = [],
    editorNotes = '',
    genre: rawGenre = 'tin_hoat_dong',
    apiKey = '',
    groqApiKey = ''
  } = req.body || {};
  const genre = normalizeGenreKey(rawGenre, 'tin_hoat_dong');

  const activeGemini = getValidGeminiKey(apiKey);
  const activeGroq = getValidGroqKey(groqApiKey);

  if (!activeGemini && !activeGroq) {
    return res.status(400).json({
      success: false,
      error: 'Chưa cấu hình Gemini hoặc Groq API Key để lập Hồ sơ sự kiện & Timeline.'
    });
  }

  try {
    const workingAttachedFiles = Array.isArray(attachedFiles)
      ? attachedFiles.map((f) => ({
        ...f,
        name: f?.name || 'Tài liệu đính kèm',
        text: fixVietnameseFont(f?.text || f?.markdown || f?.rawText || '')
      }))
      : [];

    let loadedDoc = null;
    const extractedImages = [];

    if (documentId !== null && documentId !== undefined && String(documentId).trim() !== '') {
      // Kiem tra metadata nhe tu DB truoc: neu attachedFiles da co noi dung van ban nay (>100 ky tu), tai su dung ngay de tranh Double-OCR!
      const docMeta = await lookupDocumentMetaById(documentId);
      const docIdStr = String(docMeta?.id ?? documentId).trim();
      const docCode = String(docMeta?.code || '').trim();
      const existingMatchedFile = workingAttachedFiles.find((f) => {
        if (String(f?.text || '').trim().length <= 100) return false;
        if (f.documentId !== undefined && f.documentId !== null && String(f.documentId).trim() === docIdStr) {
          return true;
        }
        if (docCode && String(f.name || '').toLowerCase().includes(docCode.toLowerCase())) {
          return true;
        }
        return false;
      });

      if (existingMatchedFile) {
        loadedDoc = docMeta || {
          id: parseInt(documentId, 10) || documentId,
          code: existingMatchedFile.code || '',
          title: existingMatchedFile.name || `Văn bản #${documentId}`,
          category: '',
          issuer: 'Công đoàn Trường Đại học Thủ Dầu Một',
          issueDate: '',
          fileUrl: existingMatchedFile.fileUrl || ''
        };
        if (Array.isArray(existingMatchedFile.images) && existingMatchedFile.images.length > 0) {
          extractedImages.push(...existingMatchedFile.images);
        }
      } else {
        const docExtracted = await loadAndExtractDocumentById(documentId);
        if (docExtracted) {
          loadedDoc = docExtracted.document;
          if (Array.isArray(docExtracted.images) && docExtracted.images.length > 0) {
            extractedImages.push(...docExtracted.images);
          }
          const alreadyIncluded = workingAttachedFiles.some((f) =>
            (f.documentId && String(f.documentId) === String(loadedDoc.id))
            || (loadedDoc.code && String(f.name || '').includes(loadedDoc.code))
            || (docExtracted.text && f.text && f.text.slice(0, 120) === docExtracted.text.slice(0, 120))
          );
          if (!alreadyIncluded) {
            workingAttachedFiles.unshift({
              documentId: loadedDoc.id,
              name: loadedDoc.code ? `${loadedDoc.code} — ${loadedDoc.title}` : (loadedDoc.title || `Văn bản #${loadedDoc.id}`),
              text: fixVietnameseFont(docExtracted.text || '')
            });
          }
        }
      }
    }

    const queryParts = [
      loadedDoc?.title || '',
      loadedDoc?.code || '',
      editorNotes || '',
      workingAttachedFiles[0]?.name || '',
      (workingAttachedFiles[0]?.text || '').slice(0, 220),
      ...(Array.isArray(eventPhotos) ? eventPhotos.slice(0, 3).map((p) => p?.backdropText || p?.caption || '') : [])
    ].filter(Boolean);
    const searchQuery = queryParts.join(' ').slice(0, 320) || 'hoạt động Công đoàn Trường Đại học Thủ Dầu Một';

    const [officialSnapshot, styleExemplars, ragHits] = await Promise.all([
      getOfficialGroundTruthSnapshot(),
      getStyleExemplars({ query: searchQuery, category: genre, limit: 3 }),
      searchKnowledgeBase(searchQuery, { topK: 5, apiKey: activeGemini }).catch(() => ({ results: [] }))
    ]);

    const officialLeadersHint = (officialSnapshot.leaders || [])
      .slice(0, 15)
      .map((l) => `- ${l.name}: ${l.role}${l.duties ? ` (${l.duties.slice(0, 110)})` : ''}`)
      .join('\n');

    const ragHint = (ragHits?.results || [])
      .map((r, idx) => `[RAG-${idx + 1}] ${r.citation} (${r.effectiveStatus}): ${r.snippet.slice(0, 260)}`)
      .join('\n');

    const photosEvidence = Array.isArray(eventPhotos) && eventPhotos.length > 0
      ? eventPhotos.map((p, idx) => [
        `Ảnh ${idx + 1}: URL=${p.url || ''}`,
        p.caption ? `Chú thích=${p.caption}` : '',
        p.scene ? `Bối cảnh=${p.scene}` : '',
        p.backdropText ? `Chữ trên phông nền=${p.backdropText}` : '',
        p.context ? `Ngữ cảnh=${p.context}` : '',
        p.suggestedSection ? `Mục gợi ý=${p.suggestedSection}` : ''
      ].filter(Boolean).join(' | ')).join('\n')
      : '(Chưa có ảnh sự kiện tải lên)';

    const filesEvidence = workingAttachedFiles.length > 0
      ? workingAttachedFiles.map((f, idx) => `[Tài liệu ${idx + 1}: ${f.name}]\n${String(f.text || '').slice(0, 6000)}`).join('\n\n')
      : '(Chưa có tài liệu văn bản đính kèm)';

    const docMetaLine = loadedDoc
      ? `VĂN BẢN CĂN CỨ ĐÃ CHỌN: Số hiệu "${loadedDoc.code || 'chưa rõ'}" | Trích yếu "${loadedDoc.title}" | Cơ quan "${loadedDoc.issuer}" | Ngày ban hành "${loadedDoc.issueDate}"`
      : '';

    const systemPrompt = `BẠN LÀ THƯ KÝ TÒA SOẠN & KIỂM CHỨNG VIÊN DỮ KIỆN CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Nhiệm vụ: Tổng hợp TẤT CẢ tư liệu nguồn (văn bản, ảnh hiện trường, ghi chú biên tập viên, CSDL chính thức TDMU) thành một BẢN TÓM LƯỢC SỰ THẬT & DIỄN BIẾN TIMELINE (Editorial Brief) để biên tập viên rà soát/chỉnh sửa TRƯỚC KHI VIẾT BÀI.

NGUYÊN TẮC TỐI THƯỢNG:
1. CHỈ TRÍCH XUẤT SỰ THẬT CÓ TRONG NGUỒN HOẶC CSDL TDMU: Tuyệt đối KHÔNG tự bịa ngày tháng, số lượng người tham gia, số tiền kinh phí, tên đại biểu hay trích dẫn phát biểu.
2. MỌI THÔNG TIN THIẾU PHẢI GHI RÕ "[cần bổ sung]" và liệt kê cụ thể vào mảng "missingFields" để biên tập viên điền trước khi viết.
3. Đối chiếu họ tên + chức vụ lãnh đạo theo CSDL Ban Chấp hành TDMU (QĐ 08) bên dưới; địa chỉ chính thức là "${officialSnapshot.siteSettings?.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'}".
4. Nếu có danh sách ảnh sự kiện (URL), hãy gắn đúng URL ảnh vào mảng "photoUrls" của mốc "timeline" tương ứng (chỉ dùng URL thật đã cung cấp).

TRẢ VỀ DUY NHẤT 1 ĐỐI TƯỢNG JSON HỢP LỆ THEO ĐÚNG CẤU TRÚC:
{
  "documentRef": "Số hiệu & tên công văn căn cứ (hoặc chuỗi rỗng nếu không có)",
  "eventName": "Tên sự kiện / chủ đề chính xác từ nguồn",
  "eventDate": "dd/mm/yyyy hoặc [cần bổ sung]",
  "location": "Địa điểm tổ chức chính xác hoặc [cần bổ sung]",
  "organizer": "Đơn vị tổ chức chính xác",
  "leaders": ["Họ tên + học vị + chức vụ khớp QĐ 08/nguồn"],
  "participants": "Thành phần & quy mô tham dự (hoặc [cần bổ sung])",
  "resultsSummary": "Tóm tắt kết quả/nội dung trọng tâm theo đúng nguồn (2-4 câu ngắn, không bịa)",
  "keyQuotes": ["Chỉ trích dẫn phát biểu có thật trong nguồn, nếu không có để mảng rỗng []"],
  "missingFields": ["Liệt kê các dữ kiện còn thiếu cần biên tập viên bổ sung"],
  "timeline": [
    {
      "id": "T1",
      "time": "07:30 (hoặc chuỗi rỗng nếu nguồn không ghi giờ)",
      "phase": "Tên giai đoạn ngắn gọn (VD: Khai mạc / Nội dung trọng tâm / Trao giải)",
      "detail": "Diễn biến chi tiết đúng nguồn",
      "photoUrls": []
    }
  ]
}`;

    const userEvidence = [
      `THỂ LOẠI DỰ KIẾN: ${genre}`,
      docMetaLine,
      editorNotes ? `GHI CHÚ TRỰC TIẾP TỪ BIÊN TẬP VIÊN:\n${fixVietnameseFont(editorNotes)}` : '',
      `TÀI LIỆU NGUỒN ĐÍNH KÈM:\n${filesEvidence}`,
      `ẢNH HIỆN TRƯỜNG ĐÃ TẢI LÊN:\n${photosEvidence}`,
      officialLeadersHint ? `DANH BẠ BAN CHẤP HÀNH CHÍNH THỨC TDMU (QĐ 08):\n${officialLeadersHint}` : '',
      ragHint ? `NGỮ CẢNH KHO TRI THỨC TDMU (HYBRID RAG):\n${ragHint}` : ''
    ].filter(Boolean).join('\n\n');

    let rawJsonText = '';
    let sourceEngine = '';
    let lastErr = null;

    if (activeGemini) {
      try {
        const ai = new GoogleGenAI({ apiKey: activeGemini });
        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: `${systemPrompt}\n\n${userEvidence}`,
          config: { responseMimeType: 'application/json', temperature: 0.15 }
        });
        rawJsonText = resp?.text || '';
        sourceEngine = 'Google Gemini 2.5 Flash Editorial Brief';
      } catch (e) {
        console.warn('[prepareEditorialBrief Gemini warning]:', e.message);
        lastErr = e;
      }
    }

    if (!rawJsonText && activeGroq) {
      try {
        rawJsonText = await callGroqAPI(userEvidence, systemPrompt, activeGroq, {
          requireJson: true,
          maxTokens: 2500,
          temperature: 0.15
        });
        sourceEngine = 'Groq Neural Editorial Brief';
      } catch (e) {
        console.warn('[prepareEditorialBrief Groq warning]:', e.message);
        lastErr = e;
      }
    }

    if (!rawJsonText) {
      return handleAiError(lastErr || new Error('Không thể tổng hợp Editorial Brief'), res, 'Editorial Brief AI');
    }

    const parsed = extractJsonFromText(rawJsonText) || {};
    const brief = normalizeEditorialBrief(parsed, loadedDoc);

    const timelineText = buildEditorialBriefText(brief);
    const sourceTextForCheck = [
      editorNotes || '',
      ...(Array.isArray(eventPhotos) ? eventPhotos.map((p) => [p?.caption, p?.scene, p?.backdropText, p?.context].filter(Boolean).join(' ')) : [])
    ].filter(Boolean).join('\n');

    const preCheckReport = await verifyArticleFacts({
      title: brief.eventName === '[cần bổ sung]' ? '' : brief.eventName,
      sapo: brief.resultsSummary || '',
      bodyHtml: timelineText,
      attachedFiles: workingAttachedFiles,
      sourceText: sourceTextForCheck,
      useLlm: false
    });

    const preWriteChecks = {
      verdictCode: preCheckReport.verdictCode,
      verdict: preCheckReport.verdict,
      trustScore: preCheckReport.trustScore,
      counts: preCheckReport.counts,
      rubricCounts: preCheckReport.rubricCounts,
      items: preCheckReport.findings || []
    };

    return res.json({
      success: true,
      source: sourceEngine,
      brief,
      preWriteChecks,
      styleExemplars,
      extractedImages,
      document: loadedDoc
    });
  } catch (err) {
    console.error('[prepareEditorialBrief fatal error]:', err);
    return handleAiError(err, res, 'Prepare Editorial Brief AI');
  }
}

async function searchStudioMedia(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const limit = parseInt(req.query.limit, 10) || 12;
    const data = await searchMediaAssets(q, limit);
    return res.json({
      success: true,
      count: data.length,
      data
    });
  } catch (err) {
    console.error('[searchStudioMedia error]:', err);
    return res.status(500).json({
      success: false,
      error: 'Lỗi tìm kiếm kho ảnh TDMU: ' + err.message
    });
  }
}

async function getStudioStyleExemplars(req, res) {
  try {
    const query = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();
    const limit = parseInt(req.query.limit, 10) || 3;
    const data = await getStyleExemplars({ query, category, limit });
    return res.json({
      success: true,
      count: data.length,
      data
    });
  } catch (err) {
    console.error('[getStudioStyleExemplars error]:', err);
    return res.status(500).json({
      success: false,
      error: 'Lỗi lấy bài mẫu văn phong TDMU: ' + err.message
    });
  }
}

module.exports = {
  prepareEditorialBrief,
  searchStudioMedia,
  getStudioStyleExemplars
};
