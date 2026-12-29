const fs = require('fs');
const path = require('path');
const { loadDB } = require('../../db');
const {
  getDocumentByIdFromDb,
  getDocumentsFromDb
} = require('../../mssql_db');
const {
  parseDocumentBuffer,
  fixVietnameseFont
} = require('../../services/dichVuDocTaiLieu.service');
const { resolveSafePublicFile } = require('../../utils/fileUpload.util');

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

function resolveGenreHashtag(genre) {
  const rawGenreKey = String(genre || '').trim();
  return GENRE_HASHTAG_MAP[rawGenreKey.toLowerCase()]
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
}

function sseWrite(res, payload) {
  res.write('data: ' + JSON.stringify(payload) + '\n\n');
}

module.exports = {
  escapeHtmlAttr,
  escapeHtmlText,
  normalizeMatchTokens,
  lookupDocumentMetaById,
  loadAndExtractDocumentById,
  normalizeEditorialBrief,
  buildEditorialBriefText,
  buildFigureHtml,
  ensureSelectedPhotosInHtml,
  resolveGenreHashtag,
  sseWrite
};
