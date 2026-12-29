/**
 * Pure text helpers: Vietnamese normalisation, HTML stripping, structured chunking, PDF text extraction and media-name predicates.
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { cleanAndFilterText } = require('../dichVuDocTaiLieu.service');
const { promisify } = require('util');
const { execFile } = require('child_process');

const execFileAsync = promisify(execFile);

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
    const candidateDisk = path.resolve(__dirname, '..', '..', '..', 'public', 'uploads', 'thumbs', `${baseNoExt}.jpg`);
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

module.exports = {
  SOURCE_LABELS,
  isExtractedDocumentMedia,
  normalizeVietnamese,
  stripHtmlToPlain,
  chunkStructuredText,
  extractPdfTextWithPyMuPdf,
  sleepMs,
  tokenizeNormalized,
  formatBanChapHanhBoPhan,
  MAX_LOCAL_FILE_BYTES,
  MAX_EXTRACTED_CHARS,
  sha256,
  isThumbnailDuplicateMedia,
  resolvePreferredThumbUrl,
  buildHumanMediaCaption,
  extractFolderFromObjectKey,
  isRawFilenameCaption
};
