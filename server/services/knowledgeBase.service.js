/**
 * ============================================================================
 * TDMU INSTITUTIONAL KNOWLEDGE BASE & HYBRID RAG ENGINE
 * - Tang 1: Structured Truth Lookup truc tiep tu MSSQL (MEMBERS + QD 08 duties,
 *           UNION_BRANCHES 16 CDBP/TCD, DOCUMENTS, WELFARE_PROGRAMS, MEDIA_ASSETS, SITE_SETTINGS)
 * - Tang 2: Structured Chunking (Dieu/Khoan/Muc/H2) + PyMuPDF 25MB PDF text + dbo.KNOWLEDGE_CHUNKS
 * - Tang 3: Hybrid Retrieval (Lexical BM25 + Exact Code/Entity + Gemini Vector Cosine + RRF)
 *           + Real TDMU Style Exemplars + Real Photo Archive Search
 * ============================================================================
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const sql = require('mssql');
const { loadDB } = require('../db');
const {
  getMssqlPool,
  isMssqlConnected,
  getArticlesFromDb,
  getDocumentsFromDb,
  getTemplatesFromDb,
  getWelfareFromDb,
  getOrgDataFromDb,
  getSiteSettingsFromDb
} = require('../mssql_db');
const { parseDocumentBuffer, cleanAndFilterText } = require('./dichVuDocTaiLieu.service');
const { listMediaAssets } = require('./mediaAssets.service');
const { getValidGeminiKey } = require('../utils/noiDungBaoChi.util');

const execFileAsync = promisify(execFile);

const EMBEDDING_MODELS = ['gemini-embedding-001'];
const MAX_LOCAL_FILE_BYTES = 25 * 1024 * 1024; // 25MB
const MAX_EXTRACTED_CHARS = 24000;

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const SOURCE_LABELS = {
  site_setting: 'Thông tin chính thức Công đoàn TDMU',
  org_leader: 'Cơ cấu lãnh đạo / BCH',
  org_board: 'Ban chuyên môn',
  org_unit: 'Công đoàn bộ phận / Tổ Công đoàn',
  document: 'Văn bản chỉ đạo',
  template: 'Biểu mẫu nghiệp vụ',
  welfare: 'Chính sách phúc lợi',
  article: 'Tin bài đã xuất bản',
  media: 'Thư viện ảnh & tư liệu truyền thông'
};

let memoryChunksCache = [];
let cacheLoadedAt = 0;
let lastSyncStats = null;
const queryEmbeddingCache = new Map();
const QUERY_EMBED_TTL_MS = 15 * 60 * 1000;
const QUERY_EMBED_MAX_ENTRIES = 200;

function getCachedQueryEmbedding(normKey) {
  const entry = queryEmbeddingCache.get(normKey);
  if (!entry) return null;
  if (Date.now() - entry.at > QUERY_EMBED_TTL_MS) {
    queryEmbeddingCache.delete(normKey);
    return null;
  }
  return entry.value;
}

function setCachedQueryEmbedding(normKey, value) {
  if (queryEmbeddingCache.size >= QUERY_EMBED_MAX_ENTRIES) {
    const oldestKey = queryEmbeddingCache.keys().next().value;
    if (oldestKey) queryEmbeddingCache.delete(oldestKey);
  }
  queryEmbeddingCache.set(normKey, { value, at: Date.now() });
}

function normalizeVietnamese(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9/.\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlToPlain(html) {
  if (!html) return '';
  return String(html)
    .replace(/<(h[1-4]|p|div|li|tr|blockquote)[^>]*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sha256(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

function tokenizeNormalized(normText) {
  if (!normText) return [];
  const stop = new Set([
    'va', 'cua', 'cac', 'cho', 'trong', 'voi', 'la', 'duoc', 'co', 'de', 'mot',
    'nhung', 'nhieu', 've', 'nhu', 'tu', 'theo', 'tai', 'ra', 'khi', 'den', 'nay',
    'do', 'thi', 'o', 'lai', 'boi', 'da', 'se', 'dang', 'phai', 'khong', 'hay', 'nao',
    'ai', 'gi', 'dau', 'sao', 'bao', 'may', 'the'
  ]);
  return normText
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function formatBanChapHanhBoPhan(rawBch) {
  if (!rawBch) return '';
  if (typeof rawBch === 'string') {
    const trimmed = rawBch.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('[')) {
      try {
        return formatBanChapHanhBoPhan(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  if (Array.isArray(rawBch)) {
    return rawBch
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          const name = item.name || item.hoTen || item.HoTen || '';
          const role = item.role || item.chucVu || item.ChucVu || '';
          return role && name ? `${name} (${role})` : (name || role);
        }
        return '';
      })
      .filter(Boolean)
      .join(', ');
  }
  return '';
}

const EXTRACTED_DOC_MEDIA_NAME_RE = /^(scan_|pdf_|docx_|pptx_|xlsx_)/i;
const EXTRACTED_DOC_MEDIA_PATH_RE = /\/ai_extracted\/(scan_|pdf_|docx_|pptx_|xlsx_)/i;
const THUMB_MEDIA_PATH_RE = /(?:^|\/)thumbs\//i;
const RAW_MEDIA_FILENAME_RE = /^(?:art_\d+_(?:cover|body_\d+)|img_\d+|dsc_?\d+|z\d{8,}|photo_[a-f0-9]+|image_?\d+|screenshot[\s_-]?\d+)(?:\.[a-z0-9]{2,5})?$/i;

function isExtractedDocumentMedia(fileName = '', urlOrKey = '') {
  const cleanName = path.basename(String(fileName || urlOrKey || '').split('?')[0]).trim();
  const cleanKey = String(urlOrKey || '').replace(/\\/g, '/').trim();
  return EXTRACTED_DOC_MEDIA_NAME_RE.test(cleanName) || EXTRACTED_DOC_MEDIA_PATH_RE.test(cleanKey);
}

function isThumbnailDuplicateMedia(folder = '', urlOrKey = '') {
  const normFolder = String(folder || '').trim().toLowerCase();
  const normKey = String(urlOrKey || '').replace(/\\/g, '/').trim().toLowerCase();
  return normFolder === 'thumbs' || THUMB_MEDIA_PATH_RE.test(normKey);
}

function resolvePreferredThumbUrl(objectKey = '', thumbKey = '') {
  const explicitThumb = String(thumbKey || '').trim();
  if (explicitThumb) return explicitThumb;
  const cleanKey = String(objectKey || '').replace(/\\/g, '/').trim();
  if (!cleanKey || isThumbnailDuplicateMedia('', cleanKey)) return cleanKey;
  const baseNoExt = path.basename(cleanKey, path.extname(cleanKey));
  if (baseNoExt) {
    const candidateRel = `/uploads/thumbs/${baseNoExt}.jpg`;
    const candidateDisk = path.resolve(__dirname, '..', '..', 'public', 'uploads', 'thumbs', `${baseNoExt}.jpg`);
    try {
      if (fs.existsSync(candidateDisk)) return candidateRel;
    } catch {}
  }
  return cleanKey;
}

function isRawFilenameCaption(text = '') {
  const t = String(text || '').trim();
  if (!t) return true;
  if (RAW_MEDIA_FILENAME_RE.test(t)) return true;
  if (/^[a-z0-9_-]+\.(jpe?g|png|webp|gif|bmp)$/i.test(t)) return true;
  return false;
}

function buildHumanMediaCaption({ aiCaption = '', altText = '', articleTitle = '', folder = '', fileName = '' } = {}) {
  if (aiCaption && !isRawFilenameCaption(aiCaption)) return aiCaption.trim();
  if (altText && !isRawFilenameCaption(altText)) return altText.trim();
  if (articleTitle && articleTitle.trim()) {
    const bodyNumMatch = String(fileName || '').match(/^art_\d+_body_(\d+)/i);
    const isCover = /^art_\d+_cover/i.test(String(fileName || ''));
    if (isCover) return `Ảnh bìa: ${articleTitle.trim()}`;
    if (bodyNumMatch) return `${articleTitle.trim()} (ảnh tư liệu #${bodyNumMatch[1]})`;
    return `Ảnh hoạt động: ${articleTitle.trim()}`;
  }
  const cleanFolder = String(folder || '').trim().toLowerCase();
  const folderLabels = {
    ai_generated: 'Ảnh minh họa biên tập Công đoàn TDMU',
    ai_extracted: 'Ảnh trích xuất từ hồ sơ sự kiện TDMU',
    articles: 'Ảnh hoạt động Công đoàn Trường ĐH Thủ Dầu Một',
    events: 'Ảnh sự kiện Công đoàn Trường ĐH Thủ Dầu Một'
  };
  if (folderLabels[cleanFolder]) return folderLabels[cleanFolder];
  return 'Ảnh tư liệu hoạt động Công đoàn Trường ĐH Thủ Dầu Một';
}

function extractFolderFromObjectKey(objectKey) {
  const norm = String(objectKey || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = norm.split('/').filter(Boolean);
  if (parts.length >= 3 && parts[0] === 'uploads') return parts[1];
  if (parts.length >= 2) return parts[0];
  return 'root';
}

/**
 * Cat van ban theo cau truc hanh chinh Viet Nam (Chuong / Dieu / Muc I, II / doan)
 */
function chunkStructuredText(rawText, { maxChars = 950, minChars = 80 } = {}) {
  const text = String(rawText || '').trim();
  if (!text) return [];
  if (text.length <= maxChars) {
    return [{ sectionHeader: '', contentText: text }];
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const headingRegex = /^(Chương\s+[IVXLC0-9]+|Điều\s+\d+|Mục\s+[IVXLC0-9]+|[IVX]+\.\s+|\d+\.\s+[A-ZÀ-Ỹ])/i;
  const chunks = [];
  let currentHeader = '';
  let buffer = [];
  let bufferLen = 0;

  const flush = () => {
    const joined = buffer.join('\n').trim();
    if (joined.length >= minChars || (joined.length > 0 && chunks.length === 0)) {
      chunks.push({ sectionHeader: currentHeader, contentText: joined });
    } else if (joined.length > 0 && chunks.length > 0) {
      chunks[chunks.length - 1].contentText += '\n' + joined;
    }
    buffer = [];
    bufferLen = 0;
  };

  for (const line of lines) {
    if (headingRegex.test(line) && line.length <= 160) {
      if (bufferLen >= minChars) flush();
      currentHeader = line;
      buffer.push(line);
      bufferLen += line.length + 1;
      continue;
    }

    if (bufferLen + line.length + 1 > maxChars && buffer.length > 0) {
      flush();
    }
    buffer.push(line);
    bufferLen += line.length + 1;
  }
  flush();

  return chunks;
}

function l2Normalize(vec) {
  if (!Array.isArray(vec) || vec.length === 0) return null;
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (!norm) return null;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

async function embedSingleText(text, apiKey) {
  const activeKey = getValidGeminiKey(apiKey);
  if (!activeKey || !text) return null;

  for (const model of EMBEDDING_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(activeKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: { parts: [{ text: String(text).slice(0, 3500) }] }
        }),
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) continue;
      const data = await res.json();
      const values = data?.embedding?.values;
      if (Array.isArray(values) && values.length > 0) {
        return { model, vector: l2Normalize(values) };
      }
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Trich xuat text layer PDF cuc nhanh bang Python PyMuPDF (ho tro file toi 25MB, khong loi font)
 */
async function extractPdfTextWithPyMuPdf(pdfPath, maxChars = MAX_EXTRACTED_CHARS) {
  const pyCode = [
    'import sys, fitz',
    'p = sys.argv[1]',
    'lim = int(sys.argv[2])',
    'doc = fitz.open(p)',
    'parts = []',
    'total = 0',
    'for page in doc:',
    '    t = (page.get_text("text") or "").strip()',
    '    if t:',
    '        parts.append(t)',
    '        total += len(t) + 2',
    '        if total >= lim:',
    '            break',
    'doc.close()',
    'sys.stdout.write("\\n\\n".join(parts)[:lim])'
  ].join('\n');

  const pythonBins = process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];
  for (const bin of pythonBins) {
    try {
      const { stdout } = await execFileAsync(bin, ['-c', pyCode, pdfPath, String(maxChars)], {
        timeout: 15000,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
      });
      return {
        ran: true,
        text: stdout && stdout.trim().length > 20 ? cleanAndFilterText(stdout).slice(0, maxChars) : ''
      };
    } catch {
      continue;
    }
  }
  return { ran: false, text: '' };
}

async function tryReadLocalUploadedFile(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return '';
  if (/^https?:\/\//i.test(fileUrl)) return '';
  const cleanRel = fileUrl.split('?')[0].replace(/^\/+/, '');
  if (!cleanRel) return '';
  const baseDir = path.resolve(__dirname, '..', '..');
  const candidates = [
    path.join(baseDir, 'public', cleanRel),
    path.join(baseDir, cleanRel)
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        if (!['.docx', '.pdf', '.txt', '.md', '.xlsx', '.xls'].includes(ext)) continue;

        const stat = fs.statSync(candidate);
        if (stat.size > MAX_LOCAL_FILE_BYTES) continue;

        if (ext === '.pdf') {
          const pymupdfRes = await extractPdfTextWithPyMuPdf(candidate, MAX_EXTRACTED_CHARS);
          if (pymupdfRes.ran) {
            return pymupdfRes.text;
          }
          // Only fall back to parseDocumentBuffer when Python/PyMuPDF is unavailable
          if (stat.size <= 10 * 1024 * 1024) {
            const buf = fs.readFileSync(candidate);
            const parsed = await parseDocumentBuffer(buf, path.basename(candidate));
            const fallbackText = parsed?.markdown || parsed?.rawText || '';
            if (fallbackText && !fallbackText.startsWith('[Tài Liệu Scan]')) {
              return fallbackText.slice(0, MAX_EXTRACTED_CHARS);
            }
          }
          return '';
        }

        const buf = fs.readFileSync(candidate);
        const parsed = await parseDocumentBuffer(buf, path.basename(candidate));
        return (parsed?.markdown || parsed?.rawText || '').slice(0, MAX_EXTRACTED_CHARS);
      }
    } catch {
      return '';
    }
  }
  return '';
}

async function fetchAllMediaAssetsForKnowledge() {
  const pool = getMssqlPool();
  if (isMssqlConnected() && pool) {
    try {
      const res = await pool.request().query(`
        SELECT TOP 500
          AssetId, StorageProvider, FileName, ObjectKey, ThumbKey,
          MimeType, SizeBytes, Sha256Hash, AltText, AiCaption, UploadedBy, CreatedAt
        FROM dbo.MEDIA_ASSETS
        ORDER BY CreatedAt DESC, AssetId DESC
      `);
      return res.recordset || [];
    } catch {
      return await listMediaAssets(200, '').catch(() => []);
    }
  }
  return await listMediaAssets(200, '').catch(() => []);
}

/**
 * Lay Structured Ground Truth truc tiep tu MSSQL (fallback JSON neu mat ket noi)
 */
async function getOfficialGroundTruthSnapshot() {
  let siteSettings = null;
  let orgData = null;
  let documents = [];
  let templates = [];
  let welfare = [];
  let articles = [];
  let mediaAssets = [];

  try {
    const [s, o, d, t, w, a, m] = await Promise.all([
      getSiteSettingsFromDb().catch(() => null),
      getOrgDataFromDb().catch(() => null),
      getDocumentsFromDb().catch(() => []),
      getTemplatesFromDb().catch(() => []),
      getWelfareFromDb().catch(() => []),
      getArticlesFromDb('all', 'published').catch(() => []),
      fetchAllMediaAssetsForKnowledge().catch(() => [])
    ]);
    siteSettings = s;
    orgData = o;
    documents = Array.isArray(d) ? d : [];
    templates = Array.isArray(t) ? t : [];
    welfare = Array.isArray(w) ? w : [];
    articles = Array.isArray(a) ? a : [];
    mediaAssets = Array.isArray(m) ? m : [];
  } catch {}

  const fallback = loadDB();
  if (!siteSettings) {
    siteSettings = fallback.siteSettings || fallback.site_settings || {
      siteName: 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT',
      hotline: '(0274) 3.815.184',
      email: 'congdoan@tdmu.edu.vn',
      address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'
    };
  }

  const leaders = [];
  const seenLeaderIds = new Set();
  const pushLeader = (item, groupLabel) => {
    if (!item) return;
    const id = String(item.id || item.MaCanBo || item.code || item.name || item.HoTen || '');
    if (!id || seenLeaderIds.has(id)) return;
    seenLeaderIds.add(id);
    leaders.push({
      id,
      code: item.code || item.MaCanBo || id,
      name: (item.name || item.HoTen || item.HoVaTen || '').trim(),
      degree: (item.degree || item.HocVi || item.HocHamHocVi || '').trim(),
      role: (item.role || item.position || item.ChucVuCongDoan || item.ChucVu || '').trim(),
      department: (item.department || item.unit || item.DonViChuyenMon || item.ChucVuChuyenMon || '').trim(),
      duties: (item.duties || item.NhiemVuPhanCong || '').trim(),
      email: (item.email || item.Email || '').trim(),
      boards: Array.isArray(item.boards) ? item.boards : [],
      group: groupLabel
    });
  };

  const boardAssignMap = new Map();
  for (const mb of (orgData?.memberBoards || [])) {
    const key = String(mb.memberId || '');
    if (!key) continue;
    const list = boardAssignMap.get(key) || [];
    list.push(`${mb.boardName}${mb.boardRole ? ` (${mb.boardRole})` : ''}`);
    boardAssignMap.set(key, list);
  }

  if (orgData) {
    (orgData.cadres || []).forEach((x) => {
      const extraBoards = boardAssignMap.get(String(x.id || '')) || [];
      pushLeader(
        { ...x, department: x.unit || x.department || '', extraBoards },
        extraBoards.length ? extraBoards.join('; ') : 'Ban Chấp hành Công đoàn'
      );
    });
    (orgData.standingCommittee || orgData.banThuongVu || []).forEach((x) => pushLeader(x, 'Ban Thường vụ'));
    (orgData.executiveCommittee || orgData.banChapHanh || []).forEach((x) => pushLeader(x, 'Ban Chấp hành'));
    (orgData.inspectionCommittee || orgData.uyBanKiemTra || []).forEach((x) => pushLeader(x, 'Ủy ban Kiểm tra'));
    (orgData.allLeaders || orgData.leaders || []).forEach((x) => pushLeader(x, 'Cán bộ Công đoàn'));
  }

  const boards = (orgData?.specializedBoards || orgData?.boards || []).map((b, idx) => ({
    id: String(b.id || b.MaBan || b.MaToChuc || idx + 1),
    name: (b.name || b.TenBan || b.TenToChuc || '').trim(),
    head: (b.head || b.TruongBan || '').trim(),
    tenure: (b.tenure || b.NhiemKy || '').trim(),
    description: (b.description || b.NhiemVu || b.MoTaChucNang || '').trim()
  }));

  const units = (orgData?.unionBranches || orgData?.units || orgData?.toCongDoan || fallback.union_branches || []).map((u, idx) => ({
    id: String(u.id || u.MaToCongDoan || idx + 1),
    code: (u.code || u.MaDinhDanh || '').trim(),
    name: (u.name || u.TenToCongDoan || '').trim(),
    loaiTo: (u.LoaiTo || u.loaiTo || 'TCD').trim(),
    khoiTrucThuoc: (u.KhoiTrucThuoc || u.khoiTrucThuoc || '').trim(),
    leader: (u.leader || u.ToTruong || '').trim(),
    deputy: (u.ToPho || u.deputy || u.toPho || '').trim(),
    banChapHanhBoPhan: u.BanChapHanhBoPhan || u.banChapHanhBoPhan || null,
    banChapHanhText: formatBanChapHanhBoPhan(u.BanChapHanhBoPhan || u.banChapHanhBoPhan),
    units: (u.units || u.DonViThanhPhan || u.KhoiTrucThuoc || '').trim(),
    email: (u.email || u.EmailLienHe || '').trim(),
    phone: (u.phone || u.SoDienThoai || '').trim()
  }));

  return {
    siteSettings,
    leaders,
    boards,
    units,
    documents,
    templates,
    welfare,
    articles,
    mediaAssets
  };
}

/**
 * Tra cuu chinh xac Structured Truth theo tu khoa (dung cho Tool & Fact-Check)
 */
async function lookupOfficialEntities(query, entityType = 'all') {
  const snap = await getOfficialGroundTruthSnapshot();
  const qNorm = normalizeVietnamese(query || '');
  const tokens = tokenizeNormalized(qNorm);

  const matchScore = (text) => {
    if (!qNorm) return 1;
    const norm = normalizeVietnamese(text);
    if (norm.includes(qNorm)) return 10;
    let hits = 0;
    for (const tk of tokens) {
      if (norm.includes(tk)) hits++;
    }
    return tokens.length ? (hits / tokens.length) * 6 : 0;
  };

  const out = {};

  if (entityType === 'all' || entityType === 'site') {
    out.siteSettings = snap.siteSettings;
  }

  if (entityType === 'all' || entityType === 'leaders') {
    out.leaders = snap.leaders
      .map((l) => ({
        ...l,
        _score: matchScore(`${l.name} ${l.degree} ${l.role} ${l.department} ${l.duties} ${l.group} ${l.code}`)
      }))
      .filter((l) => !qNorm || l._score >= 2.2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 12)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'units') {
    out.units = snap.units
      .map((u) => ({
        ...u,
        _score: matchScore(`${u.code} ${u.name} ${u.loaiTo} ${u.khoiTrucThuoc} ${u.leader} ${u.deputy} ${u.banChapHanhText} ${u.units} ${u.email} ${u.phone}`)
      }))
      .filter((u) => !qNorm || u._score >= 2.2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 16)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'boards') {
    out.boards = snap.boards
      .map((b) => ({ ...b, _score: matchScore(`${b.name} ${b.head} ${b.description}`) }))
      .filter((b) => !qNorm || b._score >= 2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 10)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'documents') {
    out.documents = snap.documents
      .map((d) => ({
        id: d.id,
        code: d.code || d.so_hieu || d.SoHieu || d.SoHieuVanBan || '',
        title: d.title || d.tieu_de || d.TieuDe || d.TenVanBan || '',
        type: d.type || d.loai_van_ban || d.LoaiVanBan || '',
        issuer: d.issuer || d.co_quan_ban_hanh || d.CoQuanBanHanh || '',
        issueDate: d.issueDate || d.ngay_ban_hanh || d.NgayBanHanh || '',
        status: d.status || (d.hieu_luc === 'het_hieu_luc' ? 'expired' : 'active'),
        fileUrl: d.fileUrl || d.file_url || d.DuongDanFile || d.TepDinhKem || '',
        _score: matchScore(`${d.code || d.so_hieu || d.SoHieu || ''} ${d.title || d.tieu_de || d.TieuDe || ''} ${d.summary || d.ghi_chu || d.TrichYeu || ''} ${d.issuer || d.co_quan_ban_hanh || ''}`)
      }))
      .filter((d) => !qNorm || d._score >= 2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 10)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'welfare') {
    out.welfare = snap.welfare
      .map((w) => {
        const targetAudience = w.DoiTuongHuong || w.target_audience || w.target || w.targetGroup || w.DoiTuong || '';
        const amount = w.MucHoTro || w.amount || w.budget_range || '';
        const contentText = stripHtmlToPlain(w.NoiDung || w.content || w.description || w.MoTa || '');
        const fileUrl = w.file_url || w.FilePdfUrl || w.fileUrl || '';
        return {
          id: w.id,
          code: w.code || w.MaPhucLoi || w.SoHieu || '',
          title: w.title || w.TieuDe || '',
          category: w.category_name || w.category || '',
          targetAudience,
          amount,
          issuer: w.issuer || w.DonViBanHanh || '',
          date: w.date || w.NgayBanHanh || '',
          deadline: w.deadline || w.HanDangKy || '',
          fileUrl,
          content: contentText.slice(0, 600),
          _score: matchScore(`${w.code || ''} ${w.title || ''} ${targetAudience} ${amount} ${contentText}`)
        };
      })
      .filter((w) => !qNorm || w._score >= 2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 9)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  return out;
}

/**
 * Xay dung toan bo danh sach chunks tu nguon du lieu that cua he thong
 */
async function buildAllKnowledgeChunks() {
  const snap = await getOfficialGroundTruthSnapshot();
  const chunks = [];

  // 1. Site settings
  const ss = snap.siteSettings || {};
  const siteText = [
    `Cơ quan: ${ss.siteName || ss.brandTitle || 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT'}`,
    `Địa chỉ chính thức: ${ss.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'}`,
    `Điện thoại / Hotline: ${ss.hotline || '(0274) 3.815.184'}`,
    `Email chính thức: ${ss.email || 'congdoan@tdmu.edu.vn'}`,
    ss.slogan ? `Phương châm: ${ss.slogan}` : ''
  ].filter(Boolean).join('\n');
  chunks.push({
    sourceType: 'site_setting',
    sourceId: 'official_contact',
    chunkIndex: 0,
    title: 'Thông tin liên hệ chính thức Công đoàn TDMU',
    sectionHeader: 'Thông tin hành chính',
    contentText: siteText,
    effectiveStatus: 'active',
    publishedDate: '',
    metadata: { canonical: true }
  });

  // 2. Leaders (bao gom NhiemVuPhanCong / QD 08)
  for (const l of snap.leaders) {
    const text = [
      `Cán bộ: ${l.name} (Mã: ${l.code}).`,
      `Học vị: ${l.degree || 'Chưa ghi'}.`,
      `Chức vụ Công đoàn: ${l.role || 'Ủy viên'}.`,
      `Đơn vị chuyên môn: ${l.department || 'Trường ĐH Thủ Dầu Một'}.`,
      `Ban / Khối: ${l.group}.`,
      l.duties ? `Nhiệm vụ phân công: ${l.duties}` : '',
      l.email ? `Email: ${l.email}.` : ''
    ].filter(Boolean).join(' ');
    chunks.push({
      sourceType: 'org_leader',
      sourceId: l.code || l.id,
      chunkIndex: 0,
      title: `${l.name} — ${l.role || 'Cán bộ Công đoàn'}`,
      sectionHeader: l.group,
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: '',
      metadata: { name: l.name, degree: l.degree, role: l.role, department: l.department, duties: l.duties }
    });
  }

  // 3. Boards (bo qua ban rac co ten <= 2 ky tu va khong mo ta)
  for (const b of snap.boards) {
    const cleanName = String(b.name || '').trim();
    const cleanDesc = String(b.description || '').trim();
    if (!cleanName || (cleanName.length <= 2 && !cleanDesc)) continue;
    const text = `Ban chuyên môn: ${cleanName}.${b.tenure ? ` Nhiệm kỳ: ${b.tenure}.` : ''} Trưởng ban / phụ trách: ${b.head || 'Ban Thường vụ phân công'}. Nhiệm vụ: ${cleanDesc || 'Thực hiện chức năng theo Điều lệ Công đoàn.'}`;
    chunks.push({
      sourceType: 'org_board',
      sourceId: b.id,
      chunkIndex: 0,
      title: cleanName,
      sectionHeader: 'Ban chuyên môn',
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: '',
      metadata: { head: b.head, tenure: b.tenure }
    });
  }

  // 4. 16 Union Branches (CĐBP / Tổ CĐ voi LoaiTo, KhoiTrucThuoc, ToPho, BanChapHanhBoPhan, SoDienThoai)
  for (const u of snap.units) {
    const loaiLabel = u.loaiTo === 'CĐBP' ? 'Công đoàn bộ phận (CĐBP)' : 'Tổ Công đoàn (TCD)';
    const text = [
      `${loaiLabel}: ${u.name}${u.code ? ` (${u.code})` : ''}.`,
      u.khoiTrucThuoc ? `Khối trực thuộc: ${u.khoiTrucThuoc}.` : '',
      `Tổ trưởng / Chủ tịch CĐBP: ${u.leader || 'Đang kiện toàn'}.`,
      u.deputy ? `Tổ phó / Phó Chủ tịch: ${u.deputy}.` : '',
      u.banChapHanhText ? `Ban Chấp hành bộ phận: ${u.banChapHanhText}.` : '',
      `Đơn vị thành phần: ${u.units || 'Trường ĐH Thủ Dầu Một'}.`,
      u.email ? `Email: ${u.email}.` : '',
      u.phone ? `Điện thoại: ${u.phone}.` : ''
    ].filter(Boolean).join(' ');
    chunks.push({
      sourceType: 'org_unit',
      sourceId: u.code || u.id,
      chunkIndex: 0,
      title: `${u.name} (${u.loaiTo || 'TCD'})`,
      sectionHeader: u.khoiTrucThuoc || 'Mạng lưới Công đoàn bộ phận / Tổ Công đoàn',
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: '',
      metadata: {
        code: u.code,
        loaiTo: u.loaiTo,
        khoiTrucThuoc: u.khoiTrucThuoc,
        leader: u.leader,
        deputy: u.deputy,
        banChapHanhText: u.banChapHanhText,
        phone: u.phone,
        units: u.units
      }
    });
  }

  // 5. Documents (bao gom doc file PDF/DOCX toi 25MB qua PyMuPDF)
  for (const d of snap.documents) {
    const code = d.code || d.so_hieu || d.SoHieu || d.SoHieuVanBan || '';
    const title = d.title || d.tieu_de || d.TieuDe || d.TenVanBan || 'Văn bản Công đoàn';
    const summary = d.summary || d.ghi_chu || d.TrichYeu || d.description || '';
    const issuer = d.issuer || d.co_quan_ban_hanh || d.CoQuanBanHanh || 'Công đoàn Trường ĐH Thủ Dầu Một';
    const signer = d.nguoi_ky || d.NguoiKy || '';
    const issueDate = String(d.issueDate || d.ngay_ban_hanh || d.NgayBanHanh || '').slice(0, 10);
    const fileUrl = d.fileUrl || d.file_url || d.DuongDanFile || d.TepDinhKem || '';
    const fileText = await tryReadLocalUploadedFile(fileUrl);
    const docStatus = (d.status === 'expired' || d.status === 'superseded' || d.hieu_luc === 'het_hieu_luc') ? 'expired' : 'active';
    const headerPrefix = `[Văn bản ${code || '#' + d.id} | Ban hành: ${issueDate || 'N/A'} | Cơ quan: ${issuer}${signer ? ` | Người ký: ${signer}` : ''}] ${title}`;
    const fullBody = [headerPrefix, summary, fileText].filter(Boolean).join('\n');
    const subChunks = chunkStructuredText(fullBody, { maxChars: 1000 });
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'document',
        sourceId: String(d.id || code),
        chunkIndex: idx,
        title: code ? `${code}: ${title}` : title,
        sectionHeader: sc.sectionHeader || (code || 'Nội dung văn bản'),
        contentText: idx === 0 ? sc.contentText : `${headerPrefix}\n${sc.contentText}`,
        effectiveStatus: docStatus,
        publishedDate: issueDate,
        metadata: { code, issuer, signer, fileUrl, hasPdfBody: fileText.length > 50 }
      });
    });
  }

  // 6. Templates (bao gom doc noi dung file PDF/DOCX dinh kem)
  for (const t of snap.templates) {
    const title = t.title || t.TenBieuMau || 'Biểu mẫu Công đoàn';
    const fileUrl = t.fileUrl || t.file_url || t.DuongDanFile || '';
    const code = t.code || t.MaHieu || '';
    const cat = t.categoryName || t.category || t.NhomBieuMau || 'Hành chính';
    const desc = t.description || t.MoTa || '';
    const fileText = await tryReadLocalUploadedFile(fileUrl);
    const headerPrefix = `[Biểu mẫu${code ? ` ${code}` : ''} | Nhóm: ${cat}] ${title}`;
    const fullBody = [
      headerPrefix,
      desc ? `Mô tả: ${desc}` : '',
      fileUrl ? `Tệp tải: ${fileUrl}` : '',
      fileText
    ].filter(Boolean).join('\n');
    const subChunks = chunkStructuredText(fullBody, { maxChars: 1000 });
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'template',
        sourceId: String(t.id),
        chunkIndex: idx,
        title,
        sectionHeader: sc.sectionHeader || cat,
        contentText: idx === 0 ? sc.contentText : `${headerPrefix}\n${sc.contentText}`,
        effectiveStatus: 'active',
        publishedDate: String(t.updatedAt || t.createdAt || t.created_at || '').slice(0, 10),
        metadata: { code, fileUrl, hasPdfBody: fileText.length > 50 }
      });
    });
  }

  // 7. Welfare programs (fix key NoiDung/content, DoiTuongHuong/target_audience, MucHoTro/amount + doc PDF dinh kem)
  const nowTs = Date.now();
  for (const w of snap.welfare) {
    const code = w.code || w.MaPhucLoi || w.SoHieu || '';
    const title = w.title || w.TieuDe || 'Chính sách phúc lợi';
    const targetAudience = w.DoiTuongHuong || w.target_audience || w.target || w.targetGroup || w.DoiTuong || '';
    const amount = w.MucHoTro || w.amount || w.budget_range || '';
    const fileUrl = w.file_url || w.FilePdfUrl || w.fileUrl || '';
    const issueDate = String(w.date || w.NgayBanHanh || w.issueDate || w.created_at || w.createdAt || '').slice(0, 10);
    const deadline = String(w.deadline || w.HanDangKy || '').slice(0, 10);
    let eff = 'active';
    if (deadline) {
      const dlTs = Date.parse(deadline);
      if (!Number.isNaN(dlTs) && dlTs < nowTs - 86400000) eff = 'expired';
    }
    const bodyText = stripHtmlToPlain(w.NoiDung || w.content || '');
    const descText = stripHtmlToPlain(w.description || w.MoTa || '');
    const mergedDesc = bodyText && descText && !bodyText.includes(descText)
      ? `${descText}\n${bodyText}`
      : (bodyText || descText);
    const pdfText = await tryReadLocalUploadedFile(fileUrl);

    const headerPrefix = `[Phúc lợi${code ? ` ${code}` : ''} | Ban hành: ${issueDate || 'N/A'}] ${title}`;
    const fullText = [
      headerPrefix,
      w.category_name ? `Nhóm chính sách: ${w.category_name}` : '',
      targetAudience ? `Đối tượng thụ hưởng: ${targetAudience}` : '',
      amount ? `Mức hỗ trợ / Quyền lợi: ${amount}` : '',
      deadline ? `Thời hạn đăng ký: ${deadline}` : '',
      w.issuer || w.DonViBanHanh ? `Đơn vị ban hành: ${w.issuer || w.DonViBanHanh}` : '',
      mergedDesc,
      pdfText
    ].filter(Boolean).join('\n');

    const subChunks = chunkStructuredText(fullText, { maxChars: 1000 });
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'welfare',
        sourceId: String(w.id),
        chunkIndex: idx,
        title: code ? `${code}: ${title}` : title,
        sectionHeader: sc.sectionHeader || w.category_name || 'Chính sách phúc lợi',
        contentText: idx === 0 ? sc.contentText : `${headerPrefix}\n${sc.contentText}`,
        effectiveStatus: eff,
        publishedDate: issueDate,
        metadata: { code, targetAudience, amount, fileUrl, deadline, hasPdfBody: pdfText.length > 50 }
      });
    });
  }

  // 8. Published Articles only (KHONG dua ban nhap vao kho chan ly)
  for (const a of snap.articles.slice(0, 80)) {
    if (a.status && a.status !== 'published') continue;
    const title = a.title || a.TieuDe || '';
    const summary = a.summary || a.TomTat || '';
    const plainBody = stripHtmlToPlain(a.content_web || a.content || a.NoiDung || '');
    const pubDate = String(a.publishedAt || a.createdAt || '').slice(0, 10);
    const header = `[Tin đã xuất bản #${a.id} | Ngày: ${pubDate || 'N/A'}] ${title}`;
    const full = [header, summary, plainBody].filter(Boolean).join('\n');
    const subChunks = chunkStructuredText(full, { maxChars: 1000 }).slice(0, 4);
    subChunks.forEach((sc, idx) => {
      chunks.push({
        sourceType: 'article',
        sourceId: String(a.id),
        chunkIndex: idx,
        title,
        sectionHeader: sc.sectionHeader || 'Tin bài đã xuất bản',
        contentText: idx === 0 ? sc.contentText : `${header}\n${sc.contentText}`,
        effectiveStatus: 'active',
        publishedDate: pubDate,
        metadata: { articleId: a.id, category: a.categoryName || '' }
      });
    });
  }

  // 9. Media Assets (174+ tu lieu hinh anh trong dbo.MEDIA_ASSETS + lien ket bai viet)
  const articleLookupList = (snap.articles || []).map((a) => ({
    id: a.id,
    title: a.title || '',
    category: a.categoryName || '',
    image: String(a.image || ''),
    content: String(a.content || '')
  }));

  const articleByIdMap = new Map(articleLookupList.map((art) => [String(art.id), art]));

  for (const m of snap.mediaAssets || []) {
    const objectKey = String(m.ObjectKey || '').trim();
    const fileName = String(m.FileName || path.basename(objectKey || 'media')).trim();
    const folder = extractFolderFromObjectKey(objectKey);
    // Loai bo trang scan PDF / anh trich tu tai lieu van phong va ban sao thumbs khoi RAG media index
    if (isExtractedDocumentMedia(fileName, objectKey)) continue;
    if (isThumbnailDuplicateMedia(folder, objectKey)) continue;
    const aiCaption = String(m.AiCaption || '').trim();
    const altText = String(m.AltText || '').trim();
    const mimeType = String(m.MimeType || '').trim();

    let linkedArticle = null;
    if (objectKey) {
      linkedArticle = articleLookupList.find(
        (art) => art.image.includes(objectKey) || art.content.includes(objectKey)
      ) || null;
    }
    if (!linkedArticle) {
      const artIdMatch = fileName.match(/^art_(\d+)_/i);
      if (artIdMatch && articleByIdMap.has(artIdMatch[1])) {
        linkedArticle = articleByIdMap.get(artIdMatch[1]);
      }
    }

    const humanCaption = buildHumanMediaCaption({
      aiCaption,
      altText,
      articleTitle: linkedArticle ? linkedArticle.title : '',
      folder,
      fileName
    });
    const thumbKey = resolvePreferredThumbUrl(objectKey, m.ThumbKey || '');

    const readableName = fileName.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim();
    const text = [
      `Tư liệu ảnh: ${humanCaption} (Tệp: ${fileName}, Thư mục: ${folder}).`,
      readableName ? `Tên gợi nhớ: ${readableName}.` : '',
      aiCaption ? `Mô tả AI: ${aiCaption}.` : '',
      altText ? `Chú thích ảnh: ${altText}.` : '',
      linkedArticle ? `Sử dụng trong tin bài #${linkedArticle.id}: "${linkedArticle.title}" (${linkedArticle.category}).` : '',
      objectKey ? `Đường dẫn: ${objectKey}.` : ''
    ].filter(Boolean).join(' ');

    chunks.push({
      sourceType: 'media',
      sourceId: String(m.AssetId),
      chunkIndex: 0,
      title: humanCaption.slice(0, 160),
      sectionHeader: `Kho ảnh · ${folder}`,
      contentText: text,
      effectiveStatus: 'active',
      publishedDate: m.CreatedAt ? new Date(m.CreatedAt).toISOString().slice(0, 10) : '',
      metadata: {
        assetId: m.AssetId,
        fileName,
        objectKey,
        thumbKey: thumbKey || null,
        folder,
        mimeType,
        aiCaption,
        altText: altText || humanCaption,
        caption: humanCaption,
        articleId: linkedArticle ? linkedArticle.id : null,
        articleTitle: linkedArticle ? linkedArticle.title : null
      }
    });
  }

  return chunks.map((c) => {
    const normalizedText = normalizeVietnamese(`${c.title} ${c.sectionHeader} ${c.contentText}`);
    return {
      ...c,
      normalizedText,
      contentHash: sha256(`${c.effectiveStatus}|${c.title}|${c.sectionHeader}|${c.contentText}`)
    };
  });
}

async function loadChunksFromMssql() {
  const pool = getMssqlPool();
  if (!isMssqlConnected() || !pool) return null;
  try {
    const res = await pool.request().query(`
      SELECT ChunkId, SourceType, SourceId, ChunkIndex, Title, SectionHeader,
             ContentText, NormalizedText, EffectiveStatus, PublishedDate,
             MetadataJson, ContentHash, EmbeddingModel, EmbeddingJson, UpdatedAt
      FROM dbo.KNOWLEDGE_CHUNKS
    `);
    const rows = (res.recordset || []).map((r) => {
      let embedding = null;
      if (r.EmbeddingJson) {
        try {
          embedding = JSON.parse(r.EmbeddingJson);
        } catch {}
      }
      let metadata = {};
      if (r.MetadataJson) {
        try {
          metadata = JSON.parse(r.MetadataJson);
        } catch {}
      }
      return {
        chunkId: r.ChunkId,
        sourceType: r.SourceType,
        sourceId: r.SourceId,
        chunkIndex: r.ChunkIndex,
        title: r.Title,
        sectionHeader: r.SectionHeader || '',
        contentText: r.ContentText,
        normalizedText: r.NormalizedText,
        effectiveStatus: r.EffectiveStatus || 'active',
        publishedDate: r.PublishedDate || '',
        metadata,
        contentHash: r.ContentHash,
        embeddingModel: r.EmbeddingModel || null,
        embedding,
        updatedAt: r.UpdatedAt
      };
    });
    memoryChunksCache = rows;
    cacheLoadedAt = Date.now();
    return rows;
  } catch (err) {
    console.warn('[KnowledgeBase] Cannot read dbo.KNOWLEDGE_CHUNKS:', err.message);
    return null;
  }
}

async function batchEmbedTexts(texts, apiKey, { maxRetries = 4 } = {}) {
  const activeKey = getValidGeminiKey(apiKey);
  if (!activeKey || !Array.isArray(texts) || texts.length === 0) return null;

  for (const model of EMBEDDING_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${encodeURIComponent(activeKey)}`;
    const requests = texts.map((t) => ({
      model: `models/${model}`,
      content: { parts: [{ text: String(t || '').slice(0, 3000) }] }
    }));

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests }),
          signal: AbortSignal.timeout(25000)
        });
        if (res.status === 429 || res.status === 503) {
          const waitMs = Math.min(20000, 3000 * Math.pow(2, attempt));
          await sleepMs(waitMs);
          continue;
        }
        if (!res.ok) break;
        const data = await res.json();
        if (Array.isArray(data?.embeddings) && data.embeddings.length === texts.length) {
          return {
            model,
            vectors: data.embeddings.map((e) => l2Normalize(e?.values))
          };
        }
        break;
      } catch {
        if (attempt < maxRetries) {
          await sleepMs(1500 * (attempt + 1));
          continue;
        }
        break;
      }
    }
  }
  return null;
}

/**
 * Backfill Gemini vector embeddings cho cac chunk dang NULL EmbeddingJson trong dbo.KNOWLEDGE_CHUNKS
 */
async function backfillMissingEmbeddings({ apiKey = '', batchSize = 20, delayMs = 350, maxChunks = 1000 } = {}) {
  const activeKey = getValidGeminiKey(apiKey);
  const pool = getMssqlPool();
  if (!activeKey) {
    return { ok: false, error: 'Chưa cấu hình GEMINI_API_KEY hợp lệ.', embedded: 0 };
  }
  if (!isMssqlConnected() || !pool) {
    return { ok: false, error: 'MSSQL chưa kết nối.', embedded: 0 };
  }

  const missingRes = await pool.request().query(`
    SELECT TOP (${Math.max(1, Math.min(2000, Number(maxChunks) || 1000))})
      ChunkId, SourceType, Title, ContentText
    FROM dbo.KNOWLEDGE_CHUNKS
    WHERE EmbeddingJson IS NULL OR LEN(EmbeddingJson) < 20
    ORDER BY
      CASE SourceType
        WHEN 'site_setting' THEN 1
        WHEN 'org_leader' THEN 2
        WHEN 'org_unit' THEN 3
        WHEN 'org_board' THEN 4
        WHEN 'welfare' THEN 5
        WHEN 'document' THEN 6
        WHEN 'template' THEN 7
        WHEN 'article' THEN 8
        ELSE 9
      END,
      ChunkId ASC
  `);

  const rows = missingRes.recordset || [];
  let embedded = 0;
  let failedBatches = 0;
  const safeBatch = Math.max(1, Math.min(50, Number(batchSize) || 20));

  for (let i = 0; i < rows.length; i += safeBatch) {
    const batch = rows.slice(i, i + safeBatch);
    const texts = batch.map((r) => `${r.Title || ''}\n${r.ContentText || ''}`.trim());
    const batchRes = await batchEmbedTexts(texts, activeKey);
    if (batchRes?.vectors) {
      for (let j = 0; j < batch.length; j++) {
        const vec = batchRes.vectors[j];
        if (!vec) continue;
        await pool.request()
          .input('ChunkId', sql.Int, batch[j].ChunkId)
          .input('EmbeddingModel', sql.NVarChar(80), batchRes.model)
          .input('EmbeddingJson', sql.NVarChar(sql.MAX), JSON.stringify(vec))
          .query(`
            UPDATE dbo.KNOWLEDGE_CHUNKS
            SET EmbeddingModel = @EmbeddingModel,
                EmbeddingJson = @EmbeddingJson,
                UpdatedAt = SYSUTCDATETIME()
            WHERE ChunkId = @ChunkId
          `);
        embedded++;
      }
    } else {
      failedBatches++;
    }
    if (i + safeBatch < rows.length && delayMs > 0) {
      await sleepMs(delayMs);
    }
  }

  await loadChunksFromMssql();
  const status = await getKnowledgeBaseStatus();
  return {
    ok: true,
    attempted: rows.length,
    embedded,
    failedBatches,
    totalChunks: status.totalChunks,
    withVector: status.withVector,
    coverage: status.totalChunks > 0 ? Number((status.withVector / status.totalChunks).toFixed(4)) : 0
  };
}

/**
 * Dong bo kho tri thuc vao MSSQL dbo.KNOWLEDGE_CHUNKS (chi re-embed khi doi contentHash)
 */
async function syncKnowledgeBaseFromDb({ apiKey = '', withEmbeddings = true, maxNewEmbeddings = 1000 } = {}) {
  const startedAt = Date.now();
  const builtChunks = await buildAllKnowledgeChunks();
  const pool = getMssqlPool();

  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  let removed = 0;
  let embeddedCount = 0;
  const activeKey = withEmbeddings ? getValidGeminiKey(apiKey) : '';

  if (isMssqlConnected() && pool) {
    const existingRes = await pool.request().query(`
      SELECT ChunkId, SourceType, SourceId, ChunkIndex, ContentHash, EmbeddingModel, EmbeddingJson
      FROM dbo.KNOWLEDGE_CHUNKS
    `);
    const existingMap = new Map();
    for (const row of existingRes.recordset || []) {
      existingMap.set(`${row.SourceType}|${row.SourceId}|${row.ChunkIndex}`, row);
    }

    // Batch-embed cac chunk moi hoac bi thay doi contentHash hoac chua co vector (lo 20 chunk/request)
    const pendingEmbedKeys = [];
    for (const c of builtChunks) {
      const key = `${c.sourceType}|${c.sourceId}|${c.chunkIndex}`;
      const prev = existingMap.get(key);
      const hashChanged = !prev || prev.ContentHash !== c.contentHash;
      if ((hashChanged || !prev?.EmbeddingJson) && activeKey && pendingEmbedKeys.length < maxNewEmbeddings) {
        pendingEmbedKeys.push({ key, text: `${c.title}\n${c.contentText}` });
      }
    }

    const newlyEmbeddedMap = new Map();
    const BATCH_SIZE = 20;
    for (let i = 0; i < pendingEmbedKeys.length; i += BATCH_SIZE) {
      const batch = pendingEmbedKeys.slice(i, i + BATCH_SIZE);
      const batchRes = await batchEmbedTexts(batch.map((b) => b.text), activeKey);
      if (batchRes?.vectors) {
        batch.forEach((b, idx) => {
          if (batchRes.vectors[idx]) {
            newlyEmbeddedMap.set(b.key, {
              model: batchRes.model,
              json: JSON.stringify(batchRes.vectors[idx])
            });
            embeddedCount++;
          }
        });
      }
      if (i + BATCH_SIZE < pendingEmbedKeys.length) {
        await sleepMs(300);
      }
    }

    const activeKeys = new Set();

    for (const c of builtChunks) {
      const key = `${c.sourceType}|${c.sourceId}|${c.chunkIndex}`;
      activeKeys.add(key);
      const prev = existingMap.get(key);

      let embeddingModel = prev?.EmbeddingModel || null;
      let embeddingJson = prev?.EmbeddingJson || null;
      const hashChanged = !prev || prev.ContentHash !== c.contentHash;
      const freshEmb = newlyEmbeddedMap.get(key);
      if (freshEmb) {
        embeddingModel = freshEmb.model;
        embeddingJson = freshEmb.json;
      }

      if (!prev) {
        await pool.request()
          .input('SourceType', sql.NVarChar(40), c.sourceType)
          .input('SourceId', sql.NVarChar(80), c.sourceId)
          .input('ChunkIndex', sql.Int, c.chunkIndex)
          .input('Title', sql.NVarChar(500), c.title.slice(0, 500))
          .input('SectionHeader', sql.NVarChar(400), (c.sectionHeader || '').slice(0, 400))
          .input('ContentText', sql.NVarChar(sql.MAX), c.contentText)
          .input('NormalizedText', sql.NVarChar(sql.MAX), c.normalizedText)
          .input('EffectiveStatus', sql.NVarChar(20), c.effectiveStatus)
          .input('PublishedDate', sql.NVarChar(40), c.publishedDate || null)
          .input('MetadataJson', sql.NVarChar(sql.MAX), JSON.stringify(c.metadata || {}))
          .input('ContentHash', sql.VarChar(64), c.contentHash)
          .input('EmbeddingModel', sql.NVarChar(80), embeddingModel)
          .input('EmbeddingJson', sql.NVarChar(sql.MAX), embeddingJson)
          .query(`
            INSERT INTO dbo.KNOWLEDGE_CHUNKS
              (SourceType, SourceId, ChunkIndex, Title, SectionHeader, ContentText, NormalizedText,
               EffectiveStatus, PublishedDate, MetadataJson, ContentHash, EmbeddingModel, EmbeddingJson, UpdatedAt)
            VALUES
              (@SourceType, @SourceId, @ChunkIndex, @Title, @SectionHeader, @ContentText, @NormalizedText,
               @EffectiveStatus, @PublishedDate, @MetadataJson, @ContentHash, @EmbeddingModel, @EmbeddingJson, SYSUTCDATETIME())
          `);
        inserted++;
      } else if (hashChanged || (embeddingJson && !prev.EmbeddingJson)) {
        await pool.request()
          .input('ChunkId', sql.Int, prev.ChunkId)
          .input('Title', sql.NVarChar(500), c.title.slice(0, 500))
          .input('SectionHeader', sql.NVarChar(400), (c.sectionHeader || '').slice(0, 400))
          .input('ContentText', sql.NVarChar(sql.MAX), c.contentText)
          .input('NormalizedText', sql.NVarChar(sql.MAX), c.normalizedText)
          .input('EffectiveStatus', sql.NVarChar(20), c.effectiveStatus)
          .input('PublishedDate', sql.NVarChar(40), c.publishedDate || null)
          .input('MetadataJson', sql.NVarChar(sql.MAX), JSON.stringify(c.metadata || {}))
          .input('ContentHash', sql.VarChar(64), c.contentHash)
          .input('EmbeddingModel', sql.NVarChar(80), embeddingModel)
          .input('EmbeddingJson', sql.NVarChar(sql.MAX), embeddingJson)
          .query(`
            UPDATE dbo.KNOWLEDGE_CHUNKS
            SET Title = @Title,
                SectionHeader = @SectionHeader,
                ContentText = @ContentText,
                NormalizedText = @NormalizedText,
                EffectiveStatus = @EffectiveStatus,
                PublishedDate = @PublishedDate,
                MetadataJson = @MetadataJson,
                ContentHash = @ContentHash,
                EmbeddingModel = @EmbeddingModel,
                EmbeddingJson = @EmbeddingJson,
                UpdatedAt = SYSUTCDATETIME()
            WHERE ChunkId = @ChunkId
          `);
        updated++;
      } else {
        unchanged++;
      }
    }

    // Xoa chunk mo coi
    for (const [key, row] of existingMap.entries()) {
      if (!activeKeys.has(key)) {
        await pool.request()
          .input('ChunkId', sql.Int, row.ChunkId)
          .query('DELETE FROM dbo.KNOWLEDGE_CHUNKS WHERE ChunkId = @ChunkId');
        removed++;
      }
    }

    await loadChunksFromMssql();
  } else {
    memoryChunksCache = builtChunks.map((c, idx) => ({ ...c, chunkId: idx + 1, embedding: null }));
    cacheLoadedAt = Date.now();
    inserted = builtChunks.length;
  }

  const bySource = {};
  for (const c of memoryChunksCache) {
    bySource[c.sourceType] = (bySource[c.sourceType] || 0) + 1;
  }

  lastSyncStats = {
    totalChunks: memoryChunksCache.length,
    bySource,
    inserted,
    updated,
    unchanged,
    removed,
    embeddedCount,
    mssqlPersisted: Boolean(isMssqlConnected() && pool),
    durationMs: Date.now() - startedAt,
    syncedAt: new Date().toISOString()
  };

  return lastSyncStats;
}

/**
 * Hybrid Search: Lexical BM25/Exact + Cosine Vector + RRF + Lifecycle Penalty
 */
async function searchKnowledgeBase(query, { topK = 6, sourceTypes = null, includeInactive = false, apiKey = '', useVector = true } = {}) {
  if (!memoryChunksCache.length || Date.now() - cacheLoadedAt > 5 * 60 * 1000) {
    const loaded = await loadChunksFromMssql();
    if (!loaded || loaded.length === 0) {
      await syncKnowledgeBaseFromDb({ apiKey, withEmbeddings: false });
    }
  }

  const qRaw = String(query || '').trim();
  const qNorm = normalizeVietnamese(qRaw);
  const qTokens = tokenizeNormalized(qNorm);

  const asksMedia = /\b(anh|hinh anh|photo|media|thu vien anh|backdrop|banner)\b/.test(qNorm);
  let poolChunks = memoryChunksCache;
  if (Array.isArray(sourceTypes) && sourceTypes.length > 0) {
    const allowed = new Set(sourceTypes);
    poolChunks = poolChunks.filter((c) => allowed.has(c.sourceType));
  } else if (!asksMedia) {
    // Keep general RAG crisp by excluding pure media index unless requested
    poolChunks = poolChunks.filter((c) => c.sourceType !== 'media');
  }

  if (!includeInactive) {
    poolChunks = poolChunks.filter((c) => c.effectiveStatus !== 'draft');
  }

  if (!qNorm || poolChunks.length === 0) {
    return { query: qRaw, totalIndexed: memoryChunksCache.length, retrievalMode: 'empty', results: [] };
  }

  // 1. Lexical BM25-like + Word-Boundary + Exact Phrase + Document Code Boost
  const hasWord = (paddedText, token) => paddedText.includes(` ${token} `);
  const paddedChunks = poolChunks.map((c) => ({
    chunk: c,
    paddedText: ` ${c.normalizedText} `,
    paddedTitle: ` ${normalizeVietnamese(c.title)} `
  }));

  const docFreq = new Map();
  for (const tk of qTokens) {
    let df = 0;
    for (const pc of paddedChunks) {
      if (hasWord(pc.paddedText, tk)) df++;
    }
    docFreq.set(tk, df);
  }
  const N = poolChunks.length;

  const asksPresidentOnly = /\bchu tich\b/.test(qNorm) && !/\bpho\s+chu\s+tich\b/.test(qNorm);
  const asksVicePresident = /\bpho\s+chu\s+tich\b/.test(qNorm);

  // Build Vietnamese consecutive bigrams for phrase precision ("ho tro", "hoan canh", "kho khan", "doan vien"...)
  const qBigrams = [];
  for (let i = 0; i < qTokens.length - 1; i++) {
    qBigrams.push(`${qTokens[i]} ${qTokens[i + 1]}`);
  }

  const lexicalScored = paddedChunks.map(({ chunk: c, paddedText, paddedTitle }) => {
    let score = 0;

    if (paddedText.includes(` ${qNorm} `)) score += 12;
    if (paddedTitle.includes(` ${qNorm} `)) score += 10;

    let matchedTokenCount = 0;
    for (const tk of qTokens) {
      const df = docFreq.get(tk) || 0;
      const idf = Math.log((N + 1) / (df + 0.5)) + 1;
      if (hasWord(paddedText, tk)) {
        matchedTokenCount++;
        score += idf * 1.8;
        if (hasWord(paddedTitle, tk)) score += idf * 1.4;
      }
    }

    for (const bg of qBigrams) {
      if (paddedText.includes(` ${bg} `)) {
        score += 3.5;
        if (paddedTitle.includes(` ${bg} `)) score += 2.5;
      }
    }

    const tokenOverlap = qTokens.length > 0 ? matchedTokenCount / qTokens.length : 0;
    if (score > 0 && tokenOverlap > 0) {
      score *= (1 + tokenOverlap * 0.55);
    }

    if (asksPresidentOnly && c.sourceType === 'org_leader' && paddedTitle.includes(' chu tich ') && !paddedTitle.includes(' pho chu tich ')) {
      score += 22;
    } else if (asksVicePresident && c.sourceType === 'org_leader' && paddedTitle.includes(' pho chu tich ')) {
      score += 18;
    }

    const codeTokens = qNorm.match(/\b\d+\/[a-z0-9-]+\b/g) || [];
    for (const ct of codeTokens) {
      if (c.normalizedText.includes(ct)) score += 18;
    }

    return { chunk: c, lexScore: score, tokenOverlap };
  }).filter((x) => x.lexScore > 0)
    .sort((a, b) => b.lexScore - a.lexScore);

  // 2. Dense Vector Cosine — CHI kich hoat RRF vector khi vectorCoverage >= 0.85 de tranh lech xep hang
  const totalActiveChunks = poolChunks.length;
  const chunksWithVector = poolChunks.filter((c) => Array.isArray(c.embedding) && c.embedding.length > 0).length;
  const vectorCoverage = totalActiveChunks > 0 ? chunksWithVector / totalActiveChunks : 0;
  const canUseVectorRrf = Boolean(useVector && vectorCoverage >= 0.85 && getValidGeminiKey(apiKey));

  let vectorRanked = [];
  let retrievalMode = 'lexical_bm25_weighted';

  if (canUseVectorRrf) {
    let qEmb = getCachedQueryEmbedding(qNorm);
    if (!qEmb) {
      qEmb = await embedSingleText(qRaw, apiKey);
      if (qEmb?.vector) setCachedQueryEmbedding(qNorm, qEmb);
    }
    if (qEmb?.vector) {
      retrievalMode = 'hybrid_bm25_vector_rrf';
      vectorRanked = poolChunks
        .filter((c) => Array.isArray(c.embedding) && c.embedding.length === qEmb.vector.length)
        .map((c) => ({ chunk: c, vecScore: cosineSimilarity(qEmb.vector, c.embedding) }))
        .filter((x) => x.vecScore >= 0.35)
        .sort((a, b) => b.vecScore - a.vecScore);
    }
  }

  // 3. Scoring: RRF khi vectorCoverage >= 0.85; BM25 + token overlap + authority/lifecycle khi < 0.85
  const lifecycleMultiplier = (status) => {
    if (status === 'superseded') return 0.45;
    if (status === 'expired') return 0.7;
    return 1.0;
  };

  const isLeaderIntent = /\b(chu tich|pho chu tich|chu nhiem|ubkt|ban thuong vu|ban chap hanh|uy vien|lanh dao|la ai|phu trach|nhiem vu|qd 08)\b/.test(qNorm);
  const isContactIntent = /\b(dia chi|hotline|so dien thoai|dien thoai|email|lien he|van phong)\b/.test(qNorm);
  const isUnitIntent = /\b(cdbp|to cong doan|cong doan bo phan|to truong|to pho|khoi)\b/.test(qNorm);
  const isWelfareIntent = /\b(phuc loi|ho tro|kho khan|hoan canh|tham hoi|tro cap|om dau|hiem ngheo|mai am cong doan|qua tet|chinh sach ho tro|che do|bao hiem|thai san)\b/.test(qNorm);
  const isDocumentIntent = /\b(quyet dinh|ke hoach|thong bao|cong van|nghi quyet|quy che|van ban|huong dan|so hieu)\b/.test(qNorm);

  const authorityMultiplier = (chunk) => {
    if (isLeaderIntent) {
      if (chunk.sourceType === 'org_leader') {
        const titleNorm = normalizeVietnamese(chunk.title);
        if (asksPresidentOnly && /\bchu tich\b/.test(titleNorm) && !/\bpho\s+chu\s+tich\b/.test(titleNorm)) {
          return 1.55;
        }
        return 1.3;
      }
      if (chunk.sourceType === 'org_board') return 1.15;
    }
    if (isUnitIntent && chunk.sourceType === 'org_unit') return 1.35;
    if (isContactIntent && chunk.sourceType === 'site_setting') return 1.4;
    if (isWelfareIntent) {
      if (chunk.sourceType === 'welfare') return 1.5;
      if (chunk.sourceType === 'document') return 1.15;
    }
    if (isDocumentIntent && chunk.sourceType === 'document') return 1.25;
    return 1.0;
  };

  const scoreMap = new Map();

  if (retrievalMode === 'hybrid_bm25_vector_rrf' && vectorRanked.length > 0) {
    const rrfK = 40;
    lexicalScored.slice(0, 30).forEach((item, rank) => {
      const id = `${item.chunk.sourceType}|${item.chunk.sourceId}|${item.chunk.chunkIndex}`;
      const entry = scoreMap.get(id) || { chunk: item.chunk, baseScore: 0, lexScore: item.lexScore, vecScore: 0 };
      entry.baseScore += 1 / (rrfK + rank + 1);
      entry.lexScore = item.lexScore;
      scoreMap.set(id, entry);
    });

    vectorRanked.slice(0, 30).forEach((item, rank) => {
      const id = `${item.chunk.sourceType}|${item.chunk.sourceId}|${item.chunk.chunkIndex}`;
      const entry = scoreMap.get(id) || { chunk: item.chunk, baseScore: 0, lexScore: 0, vecScore: item.vecScore };
      entry.baseScore += 1 / (rrfK + rank + 1);
      entry.vecScore = item.vecScore;
      scoreMap.set(id, entry);
    });
  } else {
    lexicalScored.slice(0, 40).forEach((item) => {
      const id = `${item.chunk.sourceType}|${item.chunk.sourceId}|${item.chunk.chunkIndex}`;
      scoreMap.set(id, {
        chunk: item.chunk,
        baseScore: item.lexScore,
        lexScore: item.lexScore,
        vecScore: 0
      });
    });
  }

  const results = [...scoreMap.values()]
    .map((entry) => {
      const finalScore = entry.baseScore * lifecycleMultiplier(entry.chunk.effectiveStatus) * authorityMultiplier(entry.chunk);
      const label = SOURCE_LABELS[entry.chunk.sourceType] || entry.chunk.sourceType;
      return {
        chunkId: entry.chunk.chunkId,
        sourceType: entry.chunk.sourceType,
        sourceLabel: label,
        sourceId: entry.chunk.sourceId,
        citation: `[Nguồn: ${label} — ${entry.chunk.title}]`,
        title: entry.chunk.title,
        sectionHeader: entry.chunk.sectionHeader,
        snippet: entry.chunk.contentText.slice(0, 600),
        effectiveStatus: entry.chunk.effectiveStatus,
        publishedDate: entry.chunk.publishedDate,
        metadata: entry.chunk.metadata || {},
        score: Number(finalScore.toFixed(4)),
        lexicalScore: Number(entry.lexScore.toFixed(2)),
        vectorScore: Number(entry.vecScore.toFixed(4))
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(20, Number(topK) || 6)));

  return {
    query: qRaw,
    totalIndexed: memoryChunksCache.length,
    retrievalMode,
    vectorCoverage: Number(vectorCoverage.toFixed(4)),
    results
  };
}

/**
 * Tim kiem thu vien anh that cua Cong doan TDMU (dbo.MEDIA_ASSETS + lien ket bai viet)
 * - Loai bo ban sao folder='thumbs' / '/uploads/thumbs/' va trang scan tai lieu
 * - Uu tien ThumbUrl de hien thi card nhe, gan caption/tieu de tieng Viet doc duoc tu bai viet lien ket
 * - Xep hang uu tien cum tu chinh xac & nhieu tu khoa hon tu khoa don chung chung (VD: "hoi")
 * @param {string} query
 * @param {number} [limit=12]
 */
const GENERIC_MEDIA_TOKENS = new Set([
  'hoi', 'ngay', 'truong', 'dai', 'hoc', 'cong', 'doan', 'nam', 'tdmu',
  'anh', 'hinh', 'hoat', 'dong', 'chuong', 'trinh', 'tai', 'cua', 'cho', 'tu', 'lieu'
]);

async function searchMediaAssets(query = '', limit = 12) {
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 12));
  if (!memoryChunksCache.length || Date.now() - cacheLoadedAt > 5 * 60 * 1000) {
    const loaded = await loadChunksFromMssql();
    if (!loaded || loaded.length === 0) {
      await syncKnowledgeBaseFromDb({ withEmbeddings: false });
    }
  }

  // Build quick article title lookup by id & also collect published article photos not yet in MEDIA_ASSETS
  const articleTitleById = new Map();
  let publishedArticles = [];
  try {
    const arts = await getArticlesFromDb('all', 'published');
    if (Array.isArray(arts)) publishedArticles = arts;
  } catch {}
  for (const a of publishedArticles) {
    if (a?.id && a?.title) articleTitleById.set(String(a.id), String(a.title).trim());
  }
  for (const c of memoryChunksCache) {
    if (c.sourceType === 'article' && c.sourceId && c.title && !articleTitleById.has(String(c.sourceId))) {
      articleTitleById.set(String(c.sourceId), c.title);
    }
  }

  let mediaChunks = memoryChunksCache.filter((c) => c.sourceType === 'media');
  if (mediaChunks.length === 0) {
    const rawMedia = await fetchAllMediaAssetsForKnowledge();
    mediaChunks = rawMedia.map((m) => {
      const objectKey = String(m.ObjectKey || '').trim();
      const fileName = String(m.FileName || path.basename(objectKey || 'media')).trim();
      const folder = extractFolderFromObjectKey(objectKey);
      const artIdMatch = fileName.match(/^art_(\d+)_/i);
      const linkedTitle = artIdMatch ? (articleTitleById.get(artIdMatch[1]) || null) : null;
      const caption = buildHumanMediaCaption({
        aiCaption: m.AiCaption || '',
        altText: m.AltText || '',
        articleTitle: linkedTitle || '',
        folder,
        fileName
      });
      const text = `${caption} ${linkedTitle || ''} ${fileName} ${folder} ${m.AiCaption || ''} ${m.AltText || ''}`;
      return {
        sourceId: String(m.AssetId),
        title: caption,
        contentText: text,
        normalizedText: normalizeVietnamese(text),
        publishedDate: m.CreatedAt ? new Date(m.CreatedAt).toISOString().slice(0, 10) : '',
        metadata: {
          assetId: m.AssetId,
          fileName,
          objectKey,
          thumbKey: resolvePreferredThumbUrl(objectKey, m.ThumbKey || ''),
          folder,
          mimeType: m.MimeType || '',
          aiCaption: m.AiCaption || '',
          altText: m.AltText || caption,
          caption,
          articleId: artIdMatch ? Number(artIdMatch[1]) : null,
          articleTitle: linkedTitle
        }
      };
    });
  }

  // Only genuine event/article photographs (exclude scanned PDF/office pages & thumbs duplicates)
  const seenObjectKeys = new Set();
  const imageChunks = [];
  for (const c of mediaChunks) {
    const meta = c.metadata || {};
    const mime = String(meta.mimeType || '').toLowerCase();
    const fileName = String(meta.fileName || '').trim();
    const key = String(meta.objectKey || fileName || '').trim();
    const folder = String(meta.folder || extractFolderFromObjectKey(key)).trim();

    if (isExtractedDocumentMedia(fileName, key)) continue;
    if (isThumbnailDuplicateMedia(folder, key)) continue;
    if (!(mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg)$/i.test(key.toLowerCase()))) continue;

    const dedupKey = key.toLowerCase();
    if (seenObjectKeys.has(dedupKey)) continue;
    seenObjectKeys.add(dedupKey);

    // Enrich missing articleTitle from art_<id>_... pattern
    let articleId = meta.articleId || null;
    let articleTitle = meta.articleTitle || null;
    if (!articleTitle) {
      const artIdMatch = fileName.match(/^art_(\d+)_/i);
      if (artIdMatch && articleTitleById.has(artIdMatch[1])) {
        articleId = articleId || Number(artIdMatch[1]);
        articleTitle = articleTitleById.get(artIdMatch[1]);
      }
    }

    const humanCaption = buildHumanMediaCaption({
      aiCaption: meta.aiCaption || '',
      altText: meta.altText || '',
      articleTitle: articleTitle || '',
      folder,
      fileName
    });
    const resolvedThumb = resolvePreferredThumbUrl(key, meta.thumbKey || '');
    const enrichedNorm = normalizeVietnamese(`${c.normalizedText || ''} ${articleTitle || ''} ${humanCaption}`);

    imageChunks.push({
      chunk: c,
      enrichedNorm,
      meta: {
        ...meta,
        folder,
        articleId,
        articleTitle,
        caption: humanCaption,
        thumbKey: resolvedThumb
      }
    });
  }

  // Augment with genuine published article cover/inline photos so conference/event covers (e.g. art_5_cover.jpg) are always searchable
  for (const a of publishedArticles) {
    const artTitle = String(a.title || a.TieuDe || '').trim();
    const artSummary = stripHtmlToPlain(a.summary || a.TomTat || '');
    const artDate = String(a.publishedAt || a.createdAt || '').slice(0, 10);
    if (!artTitle) continue;

    const imgCandidates = [];
    const coverUrl = String(a.image || a.HinhAnhDaiDien || '').trim();
    if (coverUrl && coverUrl.startsWith('/uploads/')) {
      imgCandidates.push({ url: coverUrl, isCover: true, idx: 0 });
    }
    const contentHtml = String(a.content || a.NoiDung || '');
    let imgMatch;
    const inlineRe = /<img[^>]+src=["'](\/uploads\/[^"']+)["'][^>]*>/gi;
    let bodyIdx = 0;
    while ((imgMatch = inlineRe.exec(contentHtml)) !== null) {
      bodyIdx++;
      imgCandidates.push({ url: imgMatch[1].trim(), isCover: false, idx: bodyIdx });
    }

    for (const cand of imgCandidates) {
      const key = cand.url.split('?')[0].trim();
      const fileName = path.basename(key);
      const folder = extractFolderFromObjectKey(key);
      if (isExtractedDocumentMedia(fileName, key)) continue;
      if (isThumbnailDuplicateMedia(folder, key)) continue;
      if (!/\.(jpe?g|png|webp|gif)$/i.test(key)) continue;

      const dedupKey = key.toLowerCase();
      if (seenObjectKeys.has(dedupKey)) continue;
      seenObjectKeys.add(dedupKey);

      const humanCaption = cand.isCover
        ? `Ảnh bìa: ${artTitle}`
        : `${artTitle} (ảnh tư liệu #${cand.idx})`;
      const resolvedThumb = resolvePreferredThumbUrl(key, '');
      const enrichedNorm = normalizeVietnamese(`${artTitle} ${artSummary.slice(0, 260)} ${humanCaption} ${fileName}`);

      imageChunks.push({
        chunk: {
          sourceId: `art_${a.id}_${cand.isCover ? 'cover' : cand.idx}`,
          publishedDate: artDate
        },
        enrichedNorm,
        meta: {
          assetId: `art_${a.id}_${cand.isCover ? 'cover' : cand.idx}`,
          fileName,
          objectKey: key,
          thumbKey: resolvedThumb,
          folder,
          mimeType: key.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
          aiCaption: '',
          altText: humanCaption,
          caption: humanCaption,
          articleId: a.id,
          articleTitle: artTitle
        }
      });
    }
  }

  const qNorm = normalizeVietnamese(query || '');
  const qTokens = tokenizeNormalized(qNorm);
  const qBigrams = [];
  for (let i = 0; i < qTokens.length - 1; i++) {
    qBigrams.push(`${qTokens[i]} ${qTokens[i + 1]}`);
  }

  const scored = imageChunks.map(({ chunk: c, enrichedNorm, meta }) => {
    let score = 0;
    let matchedDistinctTokens = 0;
    let matchedSpecificTokens = 0;
    let exactPhraseHit = false;
    let bigramHits = 0;

    if (!qNorm) {
      score = (meta.aiCaption ? 3 : 1) + (meta.articleId ? 2 : 0) + (meta.thumbKey && meta.thumbKey !== meta.objectKey ? 1 : 0);
    } else {
      const hay = ` ${enrichedNorm} `;
      const captionHay = ` ${normalizeVietnamese(`${meta.aiCaption || ''} ${meta.articleTitle || ''} ${meta.caption || ''}`)} `;

      if (hay.includes(` ${qNorm} `)) {
        exactPhraseHit = true;
        score += 36;
        if (captionHay.includes(` ${qNorm} `)) score += 14;
      }

      for (const bg of qBigrams) {
        if (hay.includes(` ${bg} `)) {
          bigramHits++;
          score += 18;
          if (captionHay.includes(` ${bg} `)) score += 8;
        }
      }

      for (const tk of qTokens) {
        const isGeneric = GENERIC_MEDIA_TOKENS.has(tk);
        if (hay.includes(` ${tk} `)) {
          matchedDistinctTokens++;
          if (!isGeneric) matchedSpecificTokens++;
          score += isGeneric ? 1.2 : 6.5;
          if (captionHay.includes(` ${tk} `)) score += isGeneric ? 0.6 : 3;
        }
      }

      if (qTokens.length >= 2 && matchedDistinctTokens === qTokens.length) {
        score += 22;
      }
      if (meta.aiCaption && score > 0) score += 2;
      if (meta.articleId && score > 0) score += 1.5;
    }

    const isStrongMatch = !qNorm
      || exactPhraseHit
      || bigramHits > 0
      || (qTokens.length >= 2 && matchedDistinctTokens >= Math.min(2, qTokens.length))
      || (qTokens.length === 1 && matchedDistinctTokens === 1);

    return { chunk: c, meta, score, isStrongMatch, matchedSpecificTokens };
  });

  let picked;
  if (!qNorm) {
    picked = scored.sort((a, b) => b.score - a.score).slice(0, safeLimit);
  } else {
    const strongMatches = scored
      .filter((x) => x.isStrongMatch && x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (strongMatches.length > 0) {
      picked = strongMatches.slice(0, safeLimit);
    } else {
      const specificMatches = scored
        .filter((x) => x.matchedSpecificTokens > 0 && x.score > 0)
        .sort((a, b) => b.score - a.score);
      if (specificMatches.length > 0) {
        picked = specificMatches.slice(0, safeLimit);
      } else {
        const weakMatches = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
        picked = (weakMatches.length > 0 ? weakMatches : scored.sort((a, b) => b.score - a.score)).slice(0, safeLimit);
      }
    }
  }

  return picked.map(({ chunk, meta, score }) => {
    const cleanCaption = meta.caption || buildHumanMediaCaption({
      aiCaption: meta.aiCaption,
      altText: meta.altText,
      articleTitle: meta.articleTitle,
      folder: meta.folder,
      fileName: meta.fileName
    });
    return {
      assetId: meta.assetId || Number(chunk.sourceId) || chunk.sourceId,
      fileName: meta.fileName || '',
      title: cleanCaption,
      caption: cleanCaption,
      url: meta.objectKey || '',
      thumbUrl: meta.thumbKey || meta.objectKey || '',
      folder: meta.folder || 'root',
      mimeType: meta.mimeType || 'image/jpeg',
      aiCaption: meta.aiCaption || '',
      altText: (!isRawFilenameCaption(meta.altText) ? meta.altText : cleanCaption),
      articleId: meta.articleId || null,
      articleTitle: meta.articleTitle || null,
      publishedDate: chunk.publishedDate || '',
      score: Number(score.toFixed(2))
    };
  });
}

/**
 * Lay 2-3 bai bao da xuat ban that cua Cong doan TDMU lam mau van phong (Style Exemplars)
 * Loai bo tieu de ALL-CAPS va loi mo bai sao mon ("Hoa chung trong khong khi"...)
 * @param {{ query?: string, category?: string, limit?: number }} [options]
 */
const CLICHE_EXEMPLAR_OPENING_RE = /(?:^|[\s"“‘'(])h[oò][aà]\s+(?:chung\s+)?(?:trong\s+)?không\s+khí\b/i;

function isAllCapsHeadline(title = '') {
  const letters = String(title || '').match(/\p{L}/gu) || [];
  if (letters.length < 12) return false;
  const upperLetters = letters.filter((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase());
  return (upperLetters.length / letters.length) >= 0.8;
}

async function getStyleExemplars({ query = '', category = '', limit = 3 } = {}) {
  const safeLimit = Math.max(1, Math.min(6, Number(limit) || 3));
  let articles = [];
  try {
    const fromDb = await getArticlesFromDb('all', 'published');
    if (Array.isArray(fromDb) && fromDb.length > 0) {
      articles = fromDb;
    }
  } catch {}

  if (!articles.length) {
    const fallback = loadDB();
    articles = (fallback.articles || fallback.tin_tuc || []).filter(
      (a) => !a.deletedAt && !a.DeletedAt && (a.status === 'published' || a.TrangThai === 'published')
    );
  }

  const qNorm = normalizeVietnamese(query || '');
  const qTokens = tokenizeNormalized(qNorm);
  const catNorm = normalizeVietnamese(category || '');

  const candidates = articles
    .map((a) => {
      const title = String(a.title || a.TieuDe || '').trim();
      const summary = stripHtmlToPlain(a.summary || a.TomTat || '');
      const plainBody = stripHtmlToPlain(a.content_web || a.content || a.NoiDung || '');
      const wordCount = plainBody.split(/\s+/).filter(Boolean).length;
      const catName = String(a.categoryName || a.ChuyenMuc || 'Hoạt động & Phong trào').trim();
      const publishedAt = String(a.publishedAt || a.createdAt || '').slice(0, 10);

      if (!title || wordCount < 45) return null;
      // Filter out ALL-CAPS headlines, ALL-CAPS openings/sapos and cliché openings so AI never learns bad style exemplars
      if (isAllCapsHeadline(title)) return null;
      if (isAllCapsHeadline(summary.slice(0, 120)) || isAllCapsHeadline(plainBody.slice(0, 120))) return null;
      if (CLICHE_EXEMPLAR_OPENING_RE.test(summary.slice(0, 140)) || CLICHE_EXEMPLAR_OPENING_RE.test(plainBody.slice(0, 220))) {
        return null;
      }

      let score = 1;
      const hay = normalizeVietnamese(`${title} ${summary} ${plainBody.slice(0, 800)}`);
      const catHay = normalizeVietnamese(catName);

      if (catNorm && (catHay.includes(catNorm) || catNorm.includes(catHay))) {
        score += 8;
      }
      if (qNorm && hay.includes(qNorm)) {
        score += 10;
      }
      for (const tk of qTokens) {
        if (hay.includes(tk)) score += 2.2;
      }
      // Prefer authentic editorial articles with solid length (180-1200 words)
      if (wordCount >= 180 && wordCount <= 1200) score += 2;
      if (summary.length >= 60) score += 1;

      const excerpt = plainBody.slice(0, 520).replace(/\s+\S*$/, '').trim();
      return {
        id: a.id,
        title,
        category: catName,
        summary: summary.slice(0, 260),
        excerpt,
        wordCount,
        publishedAt,
        _score: score
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (b._score !== a._score) return b._score - a._score;
      return String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''));
    });

  return candidates.slice(0, safeLimit).map((item) => {
    const copy = { ...item };
    delete copy._score;
    return copy;
  });
}

async function getKnowledgeBaseStatus() {
  if (!memoryChunksCache.length) {
    await loadChunksFromMssql();
  }
  const bySource = {};
  let withVector = 0;
  let activeCount = 0;
  let expiredCount = 0;
  let latestUpdated = null;

  for (const c of memoryChunksCache) {
    bySource[c.sourceType] = (bySource[c.sourceType] || 0) + 1;
    if (Array.isArray(c.embedding) && c.embedding.length > 0) withVector++;
    if (c.effectiveStatus === 'active') activeCount++;
    else expiredCount++;
    if (c.updatedAt && (!latestUpdated || new Date(c.updatedAt) > new Date(latestUpdated))) {
      latestUpdated = c.updatedAt;
    }
  }

  return {
    totalChunks: memoryChunksCache.length,
    withVector,
    activeCount,
    expiredCount,
    bySource,
    sourceLabels: SOURCE_LABELS,
    mssqlConnected: isMssqlConnected(),
    lastUpdatedAt: latestUpdated,
    lastSyncStats
  };
}

module.exports = {
  SOURCE_LABELS,
  isExtractedDocumentMedia,
  normalizeVietnamese,
  stripHtmlToPlain,
  chunkStructuredText,
  extractPdfTextWithPyMuPdf,
  getOfficialGroundTruthSnapshot,
  lookupOfficialEntities,
  syncKnowledgeBaseFromDb,
  backfillMissingEmbeddings,
  searchKnowledgeBase,
  searchMediaAssets,
  getStyleExemplars,
  getKnowledgeBaseStatus
};
