const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { loadDB } = require('../db');
const {
  insertArticleToDb,
  getDocumentByIdFromDb,
  getDocumentsFromDb
} = require('../mssql_db');
const {
  verifyArticleFacts,
  auditPassageFactCheck
} = require('../services/factVerification.service');
const {
  parseDocumentBuffer,
  fixVietnameseFont
} = require('../services/dichVuDocTaiLieu.service');
const {
  getOfficialGroundTruthSnapshot,
  searchKnowledgeBase,
  searchMediaAssets,
  getStyleExemplars
} = require('../services/knowledgeBase.service');
const {
  buildJournalismSystemPrompt,
  preserveVietnameseAcronymsInTitle,
  scanVietnameseSlop
} = require('../services/vietnameseEditorialRules');
const { resolveSafePublicFile } = require('../utils/fileUpload.util');
const {
  GoogleGenAI,
  callGroqAPI,
  handleAiError,
  extractJsonFromText,
  inspectPhotoWithAiVision
} = require('../services/dichVuAI.service');
const {
  getValidGeminiKey,
  getValidGroqKey,
  sanitizeAndNormalizeFactSheet,
  eliminateBulletPoints,
  normalizeArticleHtml,
  persistBase64Photo,
  isMachineGeneratedCaption,
  resolveJournalisticPhotoCaption
} = require('../utils/noiDungBaoChi.util');

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function normalizeMatchTokens(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

async function lookupDocumentMetaById(rawDocumentId) {
  const id = parseInt(rawDocumentId, 10);
  if (!Number.isFinite(id)) return null;

  let doc = null;
  try {
    doc = await getDocumentByIdFromDb(id);
  } catch {
    doc = null;
  }
  if (!doc) {
    try {
      const list = await getDocumentsFromDb();
      doc = (list || []).find((d) => Number(d.id ?? d.MaVanBan) === id) || null;
    } catch {
      doc = null;
    }
  }
  if (!doc) {
    const db = loadDB();
    doc = (db.documents || []).find((d) => Number(d.id ?? d.MaVanBan) === id) || null;
  }
  if (!doc) return null;

  const rawFileUrl = doc.file_url || doc.FileUrl || doc.fileUrl || doc.DuongDanFile || '';
  return {
    id: doc.id ?? doc.MaVanBan ?? id,
    code: doc.so_hieu || doc.SoHieuVanBan || doc.SoHieu || doc.code || '',
    title: doc.tieu_de || doc.TenVanBan || doc.TieuDe || doc.title || '',
    category: doc.loai_van_ban || doc.LoaiVanBan || doc.category || '',
    issuer: doc.co_quan_ban_hanh || doc.CoQuanBanHanh || doc.issuer || '',
    issueDate: doc.ngay_ban_hanh || doc.NgayBanHanh || doc.issueDate || '',
    fileUrl: rawFileUrl
  };
}

async function loadAndExtractDocumentById(rawDocumentId) {
  const documentInfo = await lookupDocumentMetaById(rawDocumentId);
  if (!documentInfo) return null;

  const filePath = resolveSafePublicFile(documentInfo.fileUrl, 'uploads');

  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return { document: documentInfo, text: '', images: [], meta: { warnings: ['Không tìm thấy tệp gốc trên đĩa'] } };
  }

  const buffer = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);
  const parsed = await parseDocumentBuffer(buffer, fileName);
  const textOut = typeof parsed.text === 'string'
    ? parsed.text
    : (parsed.markdown || parsed.rawText || '');

  const images = (parsed.images || []).map((img) => ({
    url: img.url,
    width: img.width ?? null,
    height: img.height ?? null,
    context: img.context || '',
    sourceType: img.sourceType || '',
    pageOrSlide: img.pageOrSlide ?? null,
    sourceFile: img.sourceFile || fileName
  }));

  return {
    document: documentInfo,
    text: textOut,
    images,
    meta: parsed.meta || {
      format: parsed.fileType || '',
      pageCount: parsed.pagesCount || parsed.slidesCount || parsed.sheetsCount || null,
      imageCount: images.length,
      ocrUsed: false,
      warnings: []
    }
  };
}

function normalizeEditorialBrief(raw, loadedDoc = null) {
  const src = (raw && typeof raw === 'object') ? (raw.brief && typeof raw.brief === 'object' ? raw.brief : raw) : {};
  const cleanStr = (v, fallback = '') => {
    if (typeof v !== 'string') return fallback;
    const t = fixVietnameseFont(v.trim());
    return (!t || t.toLowerCase() === 'null' || t.toLowerCase() === 'undefined') ? fallback : t;
  };
  const cleanStrArr = (arr) => {
    if (!Array.isArray(arr)) return [];
    return arr.map((x) => cleanStr(typeof x === 'string' ? x : JSON.stringify(x))).filter(Boolean);
  };

  const defaultDocRef = loadedDoc
    ? [loadedDoc.code, loadedDoc.title].filter(Boolean).join(' — ')
    : '';

  const rawTimeline = Array.isArray(src.timeline) ? src.timeline : [];
  const timeline = rawTimeline
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const phase = cleanStr(item.phase || item.title || item.stage, `Mốc ${idx + 1}`);
      const detail = cleanStr(item.detail || item.description || item.content, '');
      if (!phase && !detail) return null;
      return {
        id: cleanStr(item.id, `T${idx + 1}`),
        time: cleanStr(item.time, ''),
        phase,
        detail,
        photoUrls: Array.isArray(item.photoUrls)
          ? item.photoUrls.map((u) => String(u || '').trim()).filter(Boolean)
          : []
      };
    })
    .filter(Boolean);

  return {
    documentRef: cleanStr(src.documentRef, defaultDocRef),
    eventName: cleanStr(src.eventName, loadedDoc?.title || '[cần bổ sung]'),
    eventDate: cleanStr(src.eventDate, '[cần bổ sung]'),
    location: cleanStr(src.location, '[cần bổ sung]'),
    organizer: cleanStr(src.organizer, loadedDoc?.issuer || 'Công đoàn Trường Đại học Thủ Dầu Một'),
    leaders: cleanStrArr(src.leaders),
    participants: cleanStr(src.participants, '[cần bổ sung]'),
    resultsSummary: cleanStr(src.resultsSummary, ''),
    keyQuotes: cleanStrArr(src.keyQuotes),
    missingFields: cleanStrArr(src.missingFields),
    timeline
  };
}

function buildEditorialBriefText(brief) {
  if (!brief || typeof brief !== 'object') return '';
  const lines = [];
  if (brief.documentRef) lines.push(`Căn cứ văn bản: ${brief.documentRef}`);
  if (brief.eventName) lines.push(`Tên sự kiện / Chủ đề: ${brief.eventName}`);
  if (brief.eventDate) lines.push(`Thời gian / Ngày: ${brief.eventDate}`);
  if (brief.location) lines.push(`Địa điểm: ${brief.location}`);
  if (brief.organizer) lines.push(`Đơn vị tổ chức: ${brief.organizer}`);
  if (Array.isArray(brief.leaders) && brief.leaders.length > 0) {
    lines.push(`Lãnh đạo / Đại biểu xác nhận:\n${brief.leaders.map((l) => `  - ${l}`).join('\n')}`);
  }
  if (brief.participants) lines.push(`Thành phần & Quy mô tham dự: ${brief.participants}`);
  if (brief.resultsSummary) lines.push(`Kết quả / Nội dung cốt lõi: ${brief.resultsSummary}`);
  if (Array.isArray(brief.keyQuotes) && brief.keyQuotes.length > 0) {
    lines.push(`Phát biểu / Trích dẫn gốc:\n${brief.keyQuotes.map((q) => `  - "${q}"`).join('\n')}`);
  }
  if (Array.isArray(brief.timeline) && brief.timeline.length > 0) {
    const tlLines = brief.timeline.map((t, idx) => {
      const idTag = t.id || `T${idx + 1}`;
      const timeTag = t.time ? ` (${t.time})` : '';
      const photoTag = Array.isArray(t.photoUrls) && t.photoUrls.length > 0
        ? ` | Ảnh gắn với mốc này: ${t.photoUrls.join(', ')}`
        : '';
      return `  [${idTag}]${timeTag} ${t.phase}: ${t.detail}${photoTag}`;
    });
    lines.push(`DIỄN BIẾN / TIMELINE SỰ KIỆN:\n${tlLines.join('\n')}`);
  }
  if (Array.isArray(brief.missingFields) && brief.missingFields.length > 0) {
    lines.push(`THÔNG TIN CÒN THIẾU (TUYỆT ĐỐI KHÔNG TỰ BỊA, GIỮ [cần bổ sung] NẾU CẦN NHẮC): ${brief.missingFields.join('; ')}`);
  }
  return lines.join('\n');
}

function buildFigureHtml(photo) {
  const safeUrl = escapeHtmlAttr(photo.url);
  const captionText = fixVietnameseFont((photo.caption || photo.altText || 'Hình ảnh hoạt động Công đoàn Trường Đại học Thủ Dầu Một').trim());
  const altText = escapeHtmlAttr(photo.altText || captionText);
  return `\n<figure class="image"><img src="${safeUrl}" alt="${altText}" /><figcaption>${escapeHtmlText(captionText)}</figcaption></figure>\n`;
}

function ensureSelectedPhotosInHtml(html, selectedPhotos = [], timeline = []) {
  if (!html || typeof html !== 'string') return html || '';
  const validPhotos = [];
  const seenUrls = new Set();
  for (const p of (Array.isArray(selectedPhotos) ? selectedPhotos : [])) {
    if (!p || !p.url || typeof p.url !== 'string') continue;
    const cleanUrl = p.url.trim();
    if (!cleanUrl || seenUrls.has(cleanUrl)) continue;
    seenUrls.add(cleanUrl);
    validPhotos.push({ ...p, url: cleanUrl });
  }
  if (validPhotos.length === 0) return html;

  let out = html;
  const missingPhotos = validPhotos.filter((p) => !out.includes(p.url));
  if (missingPhotos.length === 0) return out;

  // Build lookup from timelineId -> timeline item & index
  const timelineList = Array.isArray(timeline) ? timeline : [];
  const timelineById = new Map();
  timelineList.forEach((t, idx) => {
    if (t && t.id) timelineById.set(String(t.id), { item: t, idx });
  });

  // Separate signature footer so we never insert images after BBT signature
  let signatureTail = '';
  const sigMatch = out.match(/<div[^>]*text-align:\s*right[^>]*>[\s\S]*$/i);
  if (sigMatch && sigMatch.index !== undefined) {
    signatureTail = out.slice(sigMatch.index);
    out = out.slice(0, sigMatch.index);
  }

  for (let pIdx = 0; pIdx < missingPhotos.length; pIdx++) {
    const photo = missingPhotos[pIdx];
    const figHtml = buildFigureHtml(photo);

    // 1. Featured / cover / after_sapo photo -> right after Sapo or H1
    if (photo.placement === 'cover' || photo.placement === 'after_sapo' || (photo.isFeatured && pIdx === 0)) {
      const sapoMatch = out.match(/<p[^>]*class=["'][^"']*sapo[^"']*["'][^>]*>[\s\S]*?<\/p>/i);
      if (sapoMatch && sapoMatch.index !== undefined) {
        const pos = sapoMatch.index + sapoMatch[0].length;
        out = out.slice(0, pos) + figHtml + out.slice(pos);
        continue;
      }
      const firstPEnd = out.indexOf('</p>');
      if (firstPEnd !== -1) {
        out = out.slice(0, firstPEnd + 4) + figHtml + out.slice(firstPEnd + 4);
        continue;
      }
      out = figHtml + out;
      continue;
    }

    // 2. Match against timeline phase or H2 headings
    let tlEntry = photo.timelineId ? timelineById.get(String(photo.timelineId)) : null;
    if (!tlEntry) {
      const foundIdx = timelineList.findIndex((t) => Array.isArray(t?.photoUrls) && t.photoUrls.includes(photo.url));
      if (foundIdx >= 0) tlEntry = { item: timelineList[foundIdx], idx: foundIdx };
    }

    const h2Matches = [...out.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)];
    let targetInsertPos = -1;

    if (h2Matches.length > 0) {
      let bestH2Idx = -1;
      if (tlEntry) {
        const tlTokens = new Set(normalizeMatchTokens(`${tlEntry.item.phase || ''} ${tlEntry.item.detail || ''} ${photo.caption || ''}`));
        let bestOverlap = 0;
        h2Matches.forEach((m, idx) => {
          const h2Tokens = normalizeMatchTokens(m[1].replace(/<[^>]*>/g, ' '));
          const overlap = h2Tokens.filter((tk) => tlTokens.has(tk)).length;
          if (overlap > bestOverlap) {
            bestOverlap = overlap;
            bestH2Idx = idx;
          }
        });
        if (bestH2Idx === -1) {
          bestH2Idx = Math.min(h2Matches.length - 1, Math.floor((tlEntry.idx / Math.max(1, timelineList.length)) * h2Matches.length));
        }
      } else {
        bestH2Idx = Math.min(h2Matches.length - 1, pIdx % h2Matches.length);
      }

      const chosenH2 = h2Matches[bestH2Idx];
      const afterH2 = chosenH2.index + chosenH2[0].length;
      const nextPEnd = out.indexOf('</p>', afterH2);
      targetInsertPos = nextPEnd !== -1 ? nextPEnd + 4 : afterH2;
    } else {
      // Distribute across </p> boundaries
      const pEnds = [...out.matchAll(/<\/p>/gi)];
      if (pEnds.length > 0) {
        const slot = Math.min(pEnds.length - 1, Math.max(0, Math.floor(((pIdx + 1) / (missingPhotos.length + 1)) * pEnds.length)));
        targetInsertPos = pEnds[slot].index + 4;
      }
    }

    if (targetInsertPos !== -1) {
      out = out.slice(0, targetInsertPos) + figHtml + out.slice(targetInsertPos);
    } else {
      out += figHtml;
    }
  }

  return out + signatureTail;
}

const GENRE_ALIASES = {
  tin_su_kien: 'tin_hoat_dong',
  guong_dien_hinh: 'chan_dung'
};

function normalizeGenreKey(rawGenre, fallback = 'tin_hoat_dong') {
  const trimmed = String(rawGenre || '').trim();
  if (!trimmed) return fallback;
  return GENRE_ALIASES[trimmed.toLowerCase()] || trimmed;
}

const GENRE_DEFINITIONS = {
  tin_hoat_dong: {
    name: 'Tin Hoạt Động & Sự Kiện Phong Trào',
    icon: 'fa-newspaper',
    badge: '5W1H & Thời sự',
    description: 'Chú trọng cấu trúc 5W1H (Ai, làm gì, ở đâu, khi nào, kết quả), tính thời sự, số liệu người tham gia và phát biểu chính thức.',
    insights: (fs) => [
      `Đoạn Sapo đã nêu bật được chủ thể "${fs.organizer || 'Công đoàn'}" và thời gian diễn ra sự kiện.`,
      'Các thẻ <h2> phân chia rõ rệt giữa phần ý nghĩa và các hoạt động trọng tâm.',
      'Gợi ý: Có thể trích dẫn thêm cảm nghĩ ngắn của đoàn viên tham dự để bài viết thêm sinh động.'
    ]
  },
  phong_su: {
    name: 'Phóng Sự - Ghi Chép Thực Tế',
    icon: 'fa-pen-nib',
    badge: 'Hiện trường & Chiều sâu',
    description: 'Tôn vinh góc nhìn hiện trường sống động, tiếng nói người lao động, không gò bó Sapo 5W1H công thức, chú trọng chiều sâu nhân văn.',
    insights: () => [
      'Bài viết thoát khỏi lối mòn hành chính, đã đưa được hơi thở đời sống lao động vào ngòi bút.',
      'Không bị trói buộc bởi công thức 5W1H cứng nhắc; đoạn mở bài có tính dẫn dắt và gợi mở cảm xúc tốt.',
      'Gợi ý: Khai thác sâu hơn một câu chuyện cụ thể của một đoàn viên tiêu biểu để tạo điểm nhấn lay động.'
    ]
  },
  xa_luan: {
    name: 'Xã Luận - Bình Luận - Góc Nhìn Công Đoàn',
    icon: 'fa-landmark',
    badge: 'Chính luận & Định hướng',
    description: 'Thể loại chính luận sắc sảo: Lập luận chặt chẽ, bảo vệ quyền lợi người lao động, định hướng tư tưởng. Không bắt buộc ảnh hiện trường.',
    insights: () => [
      'Hệ thống luận điểm rõ ràng, mang tính định hướng tư tưởng và khẳng định vai trò Công đoàn.',
      'Không áp dụng quy tắc ảnh hiện trường sự kiện (đặc thù thể loại chính luận thuần câu chữ và lập luận).',
      'Gợi ý: Củng cố thêm căn cứ từ Bộ luật Lao động hoặc Nghị quyết Đại hội Công đoàn để tăng sức nặng pháp lý.'
    ]
  },
  chan_dung: {
    name: 'Gương Sáng Đoàn Viên & Chân Dung Nhân Vật',
    icon: 'fa-user-tie',
    badge: 'Con người & Truyền cảm hứng',
    description: 'Khắc họa phẩm chất cá nhân, quá trình nỗ lực, cống hiến thầm lặng của đoàn viên, giảng viên. Cần cảm xúc, trích dẫn tâm tư và ảnh chân dung.',
    insights: () => [
      'Câu chuyện nhân vật gần gũi, tôn vinh được tinh thần tận tụy của người lao động TDMU.',
      'Lời thoại và phát biểu thể hiện được sự khiêm nhường nhưng đầy nhiệt huyết.',
      'Gợi ý: Bổ sung một khoảnh khắc vượt khó cụ thể trong chuyên môn hoặc đời sống để người đọc thêm thấu cảm.'
    ]
  },
  phong_van: {
    name: 'Phỏng Vấn Chuyên Sâu & Đối Thoại Q&A',
    icon: 'fa-microphone',
    badge: 'Đối thoại & Trực diện',
    description: 'Cấu trúc Hỏi & Đáp mạch lạc, câu hỏi trúng vấn đề đoàn viên quan tâm, câu trả lời chuẩn thẩm quyền và định hướng hành động rõ ràng.',
    insights: () => [
      'Cấu trúc phỏng vấn gãy gọn, dẫn nhập trực diện vào chủ đề nóng.',
      'Các câu hỏi được thiết kế theo trình tự từ bối cảnh thực tế đến giải pháp cụ thể.',
      'Gợi ý: Câu hỏi kết thúc nên mở ra thông điệp cam kết đồng hành lâu dài cùng đoàn viên.'
    ]
  },
  thong_bao: {
    name: 'Thông Báo - Hướng Dẫn Chính Sách & Phúc Lợi',
    icon: 'fa-bullhorn',
    badge: 'Pháp lý & Thủ tục',
    description: 'Văn bản phổ biến chính sách: Rõ ràng mốc thời hạn, quy trình các bước, quyền lợi cụ thể, biểu mẫu và đầu mối liên hệ hỗ trợ.',
    insights: () => [
      'Thông tin về chế độ và thời hạn được trình bày mạch lạc, dễ tra cứu.',
      'Đáp ứng chuẩn mực phổ biến chính sách, không màu mè hoa mỹ.',
      'Gợi ý: Đặt phần mốc thời hạn chót (Deadline) và thông tin liên hệ ở vị trí nổi bật nhất.'
    ]
  },
  anh_bao_chi: {
    name: 'Phóng Sự Ảnh - Visual Storytelling',
    icon: 'fa-camera-retro',
    badge: 'Thị giác & Khoảnh khắc',
    description: 'Kể chuyện bằng hình ảnh: Kết hợp nhịp nhàng toàn cảnh, trung cảnh và cận cảnh, chú thích ảnh chi tiết chuẩn NĐ 30, văn bản phụ trợ tinh gọn.',
    insights: () => [
      'Bộ ảnh đã thể hiện được chiều sâu của sự kiện qua nhiều góc máy phong phú.',
      'Khuôn ảnh được căn chuẩn theo tỷ lệ báo chí hiện đại, không bị méo mó.',
      'Gợi ý: Bổ sung thêm ảnh cận cảnh gương mặt hoặc nụ cười đoàn viên để tăng sức truyền cảm.'
    ]
  }
};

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
    res.write('data: ' + JSON.stringify({ step: 'error', error: 'Chưa cấu hình Gemini hoặc Groq API Key.' }) + '\n\n');
    return res.end();
  }

  const normalizedBrief = editorialBrief ? normalizeEditorialBrief(editorialBrief) : null;
  const allFiles = [
    ...(Array.isArray(filesInfo) ? filesInfo : []),
    ...(Array.isArray(attachedFiles) ? attachedFiles : [])
  ];

  const cleanPhotos = [];
  const rawPhotos = (Array.isArray(selectedPhotos) && selectedPhotos.length > 0)
    ? selectedPhotos
    : (Array.isArray(photos) ? photos : []);

  for (let idx = 0; idx < rawPhotos.length; idx++) {
    const p = rawPhotos[idx];
    const persisted = persistBase64Photo(p, idx);
    let currentCap = (persisted.caption || persisted.title || persisted.name || persisted.fileName || '').trim();

    if (isMachineGeneratedCaption(currentCap)) {
      res.write('data: ' + JSON.stringify({
        step: 'status',
        message: `👁️ AI Vision đang quan sát bức ảnh tư liệu ${idx + 1}/${rawPhotos.length} để đặt tiêu đề báo chí...`
      }) + '\n\n');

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
          res.write('data: ' + JSON.stringify({
            step: 'status',
            message: `⚠️ AI Vision ảnh ${idx + 1}: ${visionResult.error}`
          }) + '\n\n');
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

  const GENRE_HASHTAG_MAP = {
    tin_hoat_dong: 'TinHoatDong',
    tin_tong_hop: 'TinTongHop',
    tin_nhanh: 'TinNhanh',
    thong_bao: 'ThongBao',
    phuc_loi: 'PhucLoiDoanVien',
    guong_dien_hinh: 'GuongDienHinh',
    phong_su: 'PhongSu',
    tuyen_truyen: 'TuyenTruyen'
  };
  const rawGenreKey = String(genre || '').trim();
  const genreHashtag = GENRE_HASHTAG_MAP[rawGenreKey.toLowerCase()]
    || rawGenreKey
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .split(/[\s_-]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join('')
    || 'TinHoatDong';
  const genreName = rawGenreKey || 'Tin Hoạt Động';
  const hasPhotos = Array.isArray(cleanPhotos) && cleanPhotos.length > 0;
  const fileTexts = allFiles
    .map((f, i) => `--- TÀI LIỆU ${i + 1}: ${f.name || 'Tài liệu'} ---\n${fixVietnameseFont(f.text || f.markdown || f.rawText || '')}`)
    .join('\n\n');
  const photoList = hasPhotos
    ? cleanPhotos.map((p, i) => {
      const tlTag = p.timelineId ? ` | Gắn mốc timeline: ${p.timelineId}` : '';
      const plTag = p.placement ? ` | Vị trí: ${p.placement}` : '';
      return `Ảnh ${i + 1}: ${p.caption} (URL: ${p.url}${tlTag}${plTag})`;
    }).join('\n')
    : '';

  const briefBlock = normalizedBrief
    ? `HỒ SƠ SỰ KIỆN & TIMELINE ĐÃ BIÊN TẬP VIÊN PHÊ DUYỆT (BẮT BUỘC BÁM SÁT 100%, KHÔNG TỰ BỊA):\n${buildEditorialBriefText(normalizedBrief)}`
    : '';

  try {
    res.write('data: ' + JSON.stringify({ step: 'status', message: 'Bước 1/3: Đang nạp CSDL chính thức TDMU, bài mẫu văn phong & chấp bút bài báo...' }) + '\n\n');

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

    const imageInstruction = hasPhotos
      ? `- QUY ĐỊNH CHÈN ẢNH TƯ LIỆU HIỆN TRƯỜNG CHUẨN CKEDITOR 5:
  + Không đặt ảnh cộc lốc trước Tiêu đề hoặc Sapo. Chèn ảnh tự nhiên sau Sapo hoặc vào đúng mục <h2>/mốc timeline tương ứng với timelineId/placement của từng ảnh.
  + Dùng chính xác cấu trúc:
    <figure class="image"><img src="URL_CHÍNH_XÁC" alt="Mô tả ngắn" /><figcaption>Chú thích ảnh tiếng Việt chuẩn báo chí</figcaption></figure>
  + Không lặp lại chú thích ảnh trong thẻ <p> bên dưới. Chỉ dùng URL thật trong danh sách.`
      : '- KHÔNG CÓ ẢNH ĐÍNH KÈM: Tuyệt đối KHÔNG chèn thẻ <img> hay <figure> vào HTML bài viết.';

    const htmlFormatRules = `QUY CÁCH HTML ĐẦU RA BẮT BUỘC:
- Trả về 100% HTML RAW chuẩn mực (không bọc trong markdown \`\`\`html, không lời dẫn kiểu trợ lý).
- Mở đầu bằng <h1 class="article-title">Tiêu đề báo chí sắc gọn (≤ 75 ký tự). Không viết HOA TOÀN BỘ cả câu tiêu đề, nhưng BẮT BUỘC giữ nguyên viết hoa đúng chuẩn cho tên riêng, từ viết tắt (TDMU, CĐCS, BCH, UBKT, CĐBP, CBVC, LĐLĐ, TP.HCM) và chữ số La Mã (lần thứ X, khóa X, Đại hội XIV).</h1>.
- Ngay sau là <p class="sapo"><strong>Sapo 35–60 chữ bổ sung thông tin mới cho tít, không lặp lại nguyên văn tít.</strong></p>.
- Chia thân bài bằng các thẻ <h2> sáng tạo bám sát diễn biến thực tế/timeline; triển khai văn xuôi <p> mạch lạc, chỉ dùng bảng <table> hoặc <ul><li> khi trình bày danh sách giải thưởng/kinh phí/hồ sơ.
- Kết bài tự nhiên và kết thúc bằng chữ ký xuất bản căn phải: <div style="text-align: right; margin-top: 24px;"><p><strong>BBT</strong></p></div>.
- Sử dụng 100% tiếng Việt chuẩn Unicode dựng sẵn (NFC).
${imageInstruction}`;

    const webSystemPrompt = buildJournalismSystemPrompt({
      genre: genre || genreName,
      styleExemplars,
      officialSnapshot,
      uploadedSourcesSummary: sourceBlock,
      extraInstructions: htmlFormatRules
    });

    let webContent = '';
    let streamSuccess = false;
    const step1Errors = [];
    const resetWebStream = () => {
      webContent = '';
      res.write('data: ' + JSON.stringify({ step: 'web_reset' }) + '\n\n');
    };

    if (activeKey) {
      try {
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
            webContent += textChunk;
            res.write('data: ' + JSON.stringify({ step: 'web_chunk', chunk: textChunk }) + '\n\n');
          }
        }

        if (webContent.trim().length > 50) {
          streamSuccess = true;
          console.log(`[AutoPilot Gemini Stream Success: ${webContent.length} chars]`);
        } else {
          step1Errors.push('Gemini: Nội dung trả về quá ngắn hoặc rỗng');
          resetWebStream();
        }
      } catch (geminiErr) {
        console.warn('[AutoPilot Gemini Warning]:', geminiErr.message, '-> Kích hoạt Groq Neural LLM Engine...');
        step1Errors.push(`Gemini: ${geminiErr.message?.slice(0, 180)}`);
        resetWebStream();
      }
    }

    if (!streamSuccess && activeGroq) {
      res.write('data: ' + JSON.stringify({ step: 'status', message: '⚡ Gemini không khả dụng, đang chuyển sang Groq Neural LLM...' }) + '\n\n');

      const groqModels = ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
      for (const gModel of groqModels) {
        try {
          resetWebStream();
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
            step1Errors.push(`Groq (${gModel} HTTP ${groqRes.status}): ${errTxt.slice(0, 120)}`);
            continue;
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
                    webContent += cleanDelta;
                    res.write('data: ' + JSON.stringify({ step: 'web_chunk', chunk: cleanDelta }) + '\n\n');
                  }
                } catch { /* ignore partial SSE JSON chunks */ }
              }
            }
          }

          if (webContent.trim().length > 50) {
            streamSuccess = true;
            console.log(`[AutoPilot Groq Stream Success with ${gModel}: ${webContent.length} chars]`);
            break;
          }
        } catch (gErr) {
          console.warn(`[Groq Model ${gModel} Failed]:`, gErr.message);
          step1Errors.push(`Groq (${gModel}): ${gErr.message?.slice(0, 120)}`);
        }
      }
    }

    if (!streamSuccess || webContent.trim().length < 50) {
      resetWebStream();
      throw new Error(`AI không tạo được bài viết. Chi tiết: ${step1Errors.join(' | ') || 'Chưa cấu hình khóa API hợp lệ'}`);
    }

    webContent = fixVietnameseFont(webContent);

    if (!hasPhotos) {
      webContent = webContent.replace(/<figure[\s\S]*?<\/figure>/gi, '').replace(/<img[^>]*>/gi, '');
    } else {
      const allowedUrls = new Set(cleanPhotos.map((p) => p.url));
      webContent = webContent.replace(/<figure[\s\S]*?<\/figure>/gi, (fig) => {
        const srcMatch = fig.match(/<img[^>]+src=["']([^"']+)["']/i);
        if (srcMatch && !allowedUrls.has(srcMatch[1]) && !srcMatch[1].startsWith('/uploads/')) {
          return '';
        }
        return fig;
      });
      webContent = ensureSelectedPhotosInHtml(webContent, cleanPhotos, normalizedBrief?.timeline || []);
    }

    const cleanWebContent = normalizeArticleHtml(eliminateBulletPoints(webContent)).replace(
      /(<h1\b[^>]*>)([\s\S]*?)(<\/h1>)/i,
      (_, openTag, inner, closeTag) => `${openTag}${preserveVietnameseAcronymsInTitle(inner)}${closeTag}`
    );

    res.write('data: ' + JSON.stringify({ step: 'web_done' }) + '\n\n');
    res.write('data: ' + JSON.stringify({ step: 'status', message: 'Bước 2/3: AI đang chuyển thể sang Fanpage Facebook & Zalo OA...' }) + '\n\n');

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

    const facebookContent = fixVietnameseFont(socialParsed.facebook || '');
    const zaloContent = fixVietnameseFont(socialParsed.zalo || '');
    const videoContent = fixVietnameseFont(socialParsed.video || '');

    res.write('data: ' + JSON.stringify({
      step: 'social_done',
      facebook: { caption: facebookContent, photos: (cleanPhotos || []).slice(0, 3) },
      zalo: { message: zaloContent, shareLink: '' },
      video: { script: videoContent }
    }) + '\n\n');

    res.write('data: ' + JSON.stringify({ step: 'status', message: 'Bước 3/3: Đang kiểm chứng dữ kiện thực tế & lưu bản nháp vào hệ thống...' }) + '\n\n');

    const titleMatch = cleanWebContent.match(/<h1[^>]*>(.*?)<\/h1>/i);
    const sapoMatch = cleanWebContent.match(/<p class="sapo"[^>]*>.*?<strong>(.*?)<\/strong>/i) || cleanWebContent.match(/<p class="sapo"[^>]*>(.*?)<\/p>/i);
    const extractedTitle = preserveVietnameseAcronymsInTitle(
      fixVietnameseFont(titleMatch ? titleMatch[1].replace(/<[^>]*>/g, '').trim() : (normalizedBrief?.eventName || (userPrompt ? userPrompt.slice(0, 100) : 'Bài Báo Mới')))
    );
    const extractedSummary = fixVietnameseFont(sapoMatch ? sapoMatch[1].replace(/<[^>]*>/g, '').trim() : cleanWebContent.replace(/<[^>]*>/g, '').slice(0, 200));

    const mergedSourceForAudit = [
      sourceText || '',
      userPrompt || '',
      normalizedBrief ? buildEditorialBriefText(normalizedBrief) : ''
    ].filter(Boolean).join('\n\n');

    const factReport = await verifyArticleFacts({
      title: extractedTitle,
      sapo: extractedSummary,
      bodyHtml: cleanWebContent,
      attachedFiles: allFiles,
      sourceText: mergedSourceForAudit,
      useLlm: false
    });

    const featuredPhoto = cleanPhotos.find((p) => p.isFeatured) || cleanPhotos[0];

    const newArticle = {
      title: extractedTitle,
      slug: extractedTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) + '-' + Date.now(),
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
        zalo: { message: zaloContent }
      },
      photos: cleanPhotos
    };

    const created = await insertArticleToDb(newArticle);
    const realId = created?.id || 200;

    res.write('data: ' + JSON.stringify({
      step: 'all_done',
      articleId: realId,
      title: extractedTitle,
      summary: extractedSummary,
      webContent: cleanWebContent,
      factCheck: factReport,
      slopScore: factReport.slopScore,
      styleIssues: factReport.styleIssues,
      styleExemplarsUsed: styleExemplars,
      message: 'Hoàn tất! Bài báo đã được AI sáng tác, đối chiếu sự thật và lưu vào hệ thống.'
    }) + '\n\n');

    return res.end();
  } catch (err) {
    console.error('[AutoPilot Fatal Error]:', err.message);
    res.write('data: ' + JSON.stringify({ step: 'error', error: 'Lỗi xử lý AI: ' + err.message }) + '\n\n');
    return res.end();
  }
}

const MAX_MULTIPART_UPLOAD_BYTES = 60 * 1024 * 1024; // 60MB

function decodeMultipartFilename(dispositionHeader) {
  const starMatch = dispositionHeader.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;\r\n]+)/i);
  if (starMatch && starMatch[1]) {
    try {
      return decodeURIComponent(starMatch[1].trim().replace(/^"|"$/g, ''));
    } catch {
      return starMatch[1].trim().replace(/^"|"$/g, '');
    }
  }
  const plainMatch = dispositionHeader.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i);
  const rawName = (plainMatch && (plainMatch[1] || plainMatch[2])) ? (plainMatch[1] || plainMatch[2]).trim() : '';
  if (!rawName) return '';
  // Recover UTF-8 bytes if header was decoded as latin1
  try {
    const asUtf8 = Buffer.from(rawName, 'latin1').toString('utf8');
    if (asUtf8 && !asUtf8.includes('\uFFFD') && asUtf8 !== rawName) {
      return asUtf8;
    }
  } catch {}
  return rawName;
}

/**
 * Streaming multipart/form-data middleware up to 60MB (temp file storage, JSON 413 on overflow).
 * Passes non-multipart requests through untouched so legacy Base64 JSON payloads remain 100% compatible.
 */
function parseMultipartDocumentUpload(req, res, next) {
  const contentType = String(req.headers['content-type'] || '');
  if (!/^multipart\/form-data\b/i.test(contentType)) {
    return next();
  }

  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : '';
  if (!boundary) {
    return res.status(400).json({ success: false, error: 'Thiếu boundary trong yêu cầu multipart/form-data.' });
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_MULTIPART_UPLOAD_BYTES + 2 * 1024 * 1024) {
    return res.status(413).json({
      success: false,
      error: 'Dung lượng tệp tải lên vượt quá giới hạn tối đa 60 MB.'
    });
  }

  const rawBodyTempPath = path.join(os.tmpdir(), `tdmu_mp_raw_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.tmp`);
  const writeStream = fs.createWriteStream(rawBodyTempPath);
  let totalBytes = 0;
  let aborted = false;

  const cleanupRaw = () => {
    try {
      if (fs.existsSync(rawBodyTempPath)) fs.unlinkSync(rawBodyTempPath);
    } catch {}
  };

  req.on('data', (chunk) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_MULTIPART_UPLOAD_BYTES + 2 * 1024 * 1024) {
      aborted = true;
      writeStream.destroy();
      cleanupRaw();
      if (!res.headersSent) {
        res.status(413).json({
          success: false,
          error: 'Dung lượng tệp tải lên vượt quá giới hạn tối đa 60 MB.'
        });
      }
      req.resume();
      return;
    }
    writeStream.write(chunk);
  });

  req.on('error', (err) => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    cleanupRaw();
    if (!res.headersSent) {
      res.status(400).json({ success: false, error: 'Lỗi truyền tải tệp: ' + err.message });
    }
  });

  req.on('end', () => {
    if (aborted) return;
    writeStream.end(() => {
      try {
        const rawBuf = fs.readFileSync(rawBodyTempPath);
        cleanupRaw();

        const delimiter = Buffer.from(`--${boundary}`);
        const fields = {};
        let uploadedFile = null;

        let pos = rawBuf.indexOf(delimiter);
        while (pos !== -1) {
          pos += delimiter.length;
          // Final boundary `--boundary--`
          if (rawBuf[pos] === 0x2d && rawBuf[pos + 1] === 0x2d) break;
          if (rawBuf[pos] === 0x0d && rawBuf[pos + 1] === 0x0a) pos += 2;

          const nextPos = rawBuf.indexOf(delimiter, pos);
          if (nextPos === -1) break;

          // Strip trailing CRLF before next delimiter
          let partEnd = nextPos;
          if (partEnd >= 2 && rawBuf[partEnd - 2] === 0x0d && rawBuf[partEnd - 1] === 0x0a) {
            partEnd -= 2;
          }

          const headerEnd = rawBuf.indexOf(Buffer.from('\r\n\r\n'), pos);
          if (headerEnd !== -1 && headerEnd < partEnd) {
            const headerStr = rawBuf.subarray(pos, headerEnd).toString('latin1');
            const bodyBuf = rawBuf.subarray(headerEnd + 4, partEnd);

            const dispMatch = headerStr.match(/content-disposition:\s*([^\r\n]+)/i);
            const dispLine = dispMatch ? dispMatch[1] : '';
            const nameMatch = dispLine.match(/\bname="([^"]+)"/i);
            const fieldName = nameMatch ? nameMatch[1] : '';
            const origFileName = decodeMultipartFilename(dispLine);

            if (origFileName && !uploadedFile) {
              if (bodyBuf.length > MAX_MULTIPART_UPLOAD_BYTES) {
                return res.status(413).json({
                  success: false,
                  error: 'Dung lượng tệp tải lên vượt quá giới hạn tối đa 60 MB.'
                });
              }
              const ctMatch = headerStr.match(/content-type:\s*([^\r\n]+)/i);
              const safeExt = path.extname(origFileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
              const fileTempPath = path.join(os.tmpdir(), `tdmu_upload_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`);
              fs.writeFileSync(fileTempPath, bodyBuf);
              uploadedFile = {
                fieldName: fieldName || 'file',
                originalName: path.basename(origFileName),
                mimeType: ctMatch ? ctMatch[1].trim() : 'application/octet-stream',
                size: bodyBuf.length,
                tempPath: fileTempPath
              };
            } else if (fieldName) {
              fields[fieldName] = bodyBuf.toString('utf8');
            }
          }

          pos = nextPos;
        }

        req.body = { ...(req.body && typeof req.body === 'object' ? req.body : {}), ...fields };
        req.uploadedFile = uploadedFile;
        return next();
      } catch (parseErr) {
        cleanupRaw();
        if (!res.headersSent) {
          return res.status(400).json({ success: false, error: 'Không thể giải mã dữ liệu tải lên: ' + parseErr.message });
        }
      }
    });
  });
}

async function uploadAndParseDocument(req, res) {
  const uploadedFile = req.uploadedFile || null;
  const body = req.body || {};
  const extractFactSheet = body.extractFactSheet === true || body.extractFactSheet === 'true' || body.extractFactSheet === '1';
  const apiKey = body.apiKey || '';

  let buffer = null;
  let safeName = 'tailieu.txt';

  try {
    if (uploadedFile && uploadedFile.tempPath) {
      buffer = fs.readFileSync(uploadedFile.tempPath);
      safeName = body.fileName || uploadedFile.originalName || 'tailieu.txt';
    } else if (body.fileBase64 && typeof body.fileBase64 === 'string') {
      const cleanBase64 = body.fileBase64.replace(/^data:.*?;base64,/, '').trim();
      buffer = Buffer.from(cleanBase64, 'base64');
      safeName = body.fileName || 'tailieu.txt';
    } else {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng gửi tệp qua multipart/form-data (trường "file") hoặc dữ liệu fileBase64.'
      });
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'Tệp tải lên rỗng hoặc không giải mã được!' });
    }
    if (buffer.length > MAX_MULTIPART_UPLOAD_BYTES) {
      return res.status(413).json({ success: false, error: 'Dung lượng tệp vượt quá giới hạn tối đa 60 MB.' });
    }

    const parsed = await parseDocumentBuffer(buffer, safeName);
    const textOut = typeof parsed.text === 'string'
      ? parsed.text
      : (parsed.markdown || parsed.rawText || '');
    let factSheet = null;

    const activeKey = getValidGeminiKey(apiKey);
    if (extractFactSheet && activeKey && textOut.trim().length > 0) {
      try {
        const ai = new GoogleGenAI({ apiKey: activeKey });
        const factPrompt = `BẠN LÀ CHUYÊN VIÊN TRÍCH XUẤT DỮ LIỆU CỦA CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT.
Dựa vào tài liệu được trích xuất sau đây:
"""
${textOut.slice(0, 5000)}
"""

Hãy bóc tách các sự thật cốt lõi thành đối tượng JSON chuẩn:
{
  "eventName": "Tên hoạt động hoặc tiêu đề tài liệu chính xác",
  "eventDate": "Ngày diễn ra hoặc ngày ban hành (dd/mm/yyyy)",
  "eventTime": "Khung giờ (nếu có)",
  "location": "Địa điểm tổ chức cụ thể",
  "organizer": "Đơn vị chủ trì hoặc ban hành",
  "attendees": "Thành phần tham gia",
  "budget": "Kinh phí hoặc phần thưởng (nếu có)",
  "keyHighlights": ["Điểm nhấn 1...", "Điểm nhấn 2..."],
  "significance": "Ý nghĩa hoặc mục tiêu chính của hoạt động"
}`;
        const factRes = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: factPrompt,
          config: { responseMimeType: 'application/json' }
        });
        factSheet = extractJsonFromText(factRes.text);
      } catch (fe) {
        console.warn('Fact sheet extraction warning:', fe.message);
      }
    }

    return res.json({
      success: true,
      fileName: parsed.fileName || safeName,
      fileExt: parsed.fileExt,
      fileType: parsed.fileType,
      fileSizeKB: parsed.fileSizeKB || Math.round(buffer.length / 1024),
      charCount: parsed.charCount ?? textOut.length,
      pagesCount: parsed.pagesCount,
      sheetsCount: parsed.sheetsCount,
      slidesCount: parsed.slidesCount,
      isScannedDoc: !!parsed.isScannedDoc,
      markdown: parsed.markdown || textOut,
      text: textOut,
      metadata: parsed.metadata || {},
      meta: parsed.meta || {
        format: parsed.fileType,
        pageCount: parsed.pagesCount || parsed.slidesCount || parsed.sheetsCount || null,
        imageCount: (parsed.images || []).length,
        ocrUsed: false,
        warnings: []
      },
      images: parsed.images || [],
      scannedPages: parsed.scannedPages || [],
      factSheet
    });
  } catch (err) {
    console.error('Error in /api/ai/upload-and-parse:', err);
    return res.status(500).json({ success: false, error: 'Lỗi bóc tách tài liệu: ' + err.message });
  } finally {
    if (uploadedFile && uploadedFile.tempPath) {
      try {
        if (fs.existsSync(uploadedFile.tempPath)) fs.unlinkSync(uploadedFile.tempPath);
      } catch {}
    }
  }
}

module.exports = {
  parseMultipartDocumentUpload,
  uploadAndParseDocument,
  streamPackage,
  inlineEditSelection,
  handlePackageGenerator,
  extractFacts,
  generateEditorialPlan,
  matchMediaPhotos,
  checkGenreCompliance,
  prepareEditorialBrief,
  auditPassage,
  searchStudioMedia,
  getStudioStyleExemplars,
  generateFromFacts,
  auditFactCheck,
  captionPhotoWithVision,
  autopilotGenerateArticle
};
