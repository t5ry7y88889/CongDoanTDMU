const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { PDFParse } = require('pdf-parse');
const JSZip = require('jszip');
const mammoth = require('mammoth');
const xlsx = require('xlsx');
const officeParser = require('officeparser');
const { convertBufferWithMarkItDown } = require('./markitdownService');

/**
 * =============================================================================
 * MULTI-FORMAT DOCUMENT INGESTION & FILTERING ENGINE FOR LLM / RAG PIPELINE
 * Supports: PDF, DOCX, XLSX, XLS, PPTX, ZIP, CSV, TXT, MD, Images
 * =============================================================================
 */

const MAX_OCR_PAGES = 8;
const MAX_ZIP_FILES_FALLBACK = 25;
const MAX_ZIP_BYTES_FALLBACK = 50 * 1024 * 1024;
const PYTHON_SCRIPT_PATH = path.join(__dirname, '..', 'python', 'convert_to_markdown.py');

function getPythonExecutable() {
  const candidate = 'Z:\\python\\python.exe';
  if (fs.existsSync(candidate)) {
    return candidate;
  }
  return 'python';
}

// 1. VIETNAMESE FONT REPAIR & NORMALIZATION ENGINE (UNICODE NFC)
const acuteMap = {
  'a': 'á', 'A': 'Á', 'ă': 'ắ', 'Ă': 'Ắ', 'â': 'ấ', 'Â': 'Ấ',
  'e': 'é', 'E': 'É', 'ê': 'ế', 'Ê': 'Ế',
  'i': 'í', 'I': 'Í',
  'o': 'ó', 'O': 'Ó', 'ô': 'ố', 'Ô': 'Ố', 'ơ': 'ớ', 'Ơ': 'Ớ',
  'u': 'ú', 'U': 'Ú', 'ư': 'ứ', 'Ư': 'Ứ',
  'y': 'ý', 'Y': 'Ý'
};

const graveMap = {
  'a': 'à', 'A': 'À', 'ă': 'ằ', 'Ă': 'Ằ', 'â': 'ầ', 'Â': 'Ầ',
  'e': 'è', 'E': 'È', 'ê': 'ề', 'Ê': 'Ề',
  'i': 'ì', 'I': 'Ì',
  'o': 'ò', 'O': 'Ò', 'ô': 'ồ', 'Ô': 'Ồ', 'ơ': 'ờ', 'Ơ': 'Ờ',
  'u': 'ù', 'U': 'Ù', 'ư': 'ừ', 'Ư': 'Ừ',
  'y': 'ỳ', 'Y': 'Ỳ'
};

const tildeMap = {
  'a': 'ã', 'A': 'Ã', 'ă': 'ẵ', 'Ă': 'Ẵ', 'â': 'ẫ', 'Â': 'Ẫ',
  'e': 'ẽ', 'E': 'Ẽ', 'ê': 'ễ', 'Ê': 'Ễ',
  'i': 'ĩ', 'I': 'Ĩ',
  'o': 'õ', 'O': 'Õ', 'ô': 'ỗ', 'Ô': 'Ỗ', 'ơ': 'ỡ', 'Ơ': 'Ỡ',
  'u': 'ũ', 'U': 'Ũ', 'ư': 'ữ', 'Ư': 'Ữ',
  'y': 'ỹ', 'Y': 'Ỹ'
};

const hookMap = {
  'a': 'ả', 'A': 'Ả', 'ă': 'ẳ', 'Ă': 'Ẳ', 'â': 'ẩ', 'Â': 'Ẩ',
  'e': 'ẻ', 'E': 'Ẻ', 'ê': 'ể', 'Ê': 'Ể',
  'i': 'ỉ', 'I': 'Ỉ',
  'o': 'ỏ', 'O': 'Ỏ', 'ô': 'ổ', 'Ô': 'Ổ', 'ơ': 'ở', 'Ơ': 'Ở',
  'u': 'ủ', 'U': 'Ủ', 'ư': 'ử', 'Ư': 'Ử',
  'y': 'ỷ', 'Y': 'Ỷ'
};

const dotMap = {
  'a': 'ạ', 'A': 'Ạ', 'ă': 'ặ', 'Ă': 'Ặ', 'â': 'ậ', 'Â': 'Ậ',
  'e': 'ẹ', 'E': 'Ẹ', 'ê': 'ệ', 'Ê': 'Ệ',
  'i': 'ị', 'I': 'Ị',
  'o': 'ọ', 'O': 'Ọ', 'ô': 'ộ', 'Ô': 'Ộ', 'ơ': 'ợ', 'Ơ': 'Ợ',
  'u': 'ụ', 'U': 'Ụ', 'ư': 'ự', 'Ư': 'Ự',
  'y': 'ỵ', 'Y': 'Ỵ'
};

const circumflexMap = {
  'a': 'â', 'A': 'Â',
  'e': 'ê', 'E': 'Ê',
  'o': 'ô', 'O': 'Ô'
};

function fixVietnameseFont(str) {
  if (!str || typeof str !== 'string') return '';
  let s = str.normalize('NFC');

  // Acute: ´ (U+00B4), ˊ (U+02CA)
  s = s.replace(/([aAăĂâÂeEêÊiIoOôÔơƠuUưƯyY])[´\u02CA]/g, (m, c) => acuteMap[c] || m);
  // Grave: ` (U+0060), ˋ (U+02CB)
  s = s.replace(/([aAăĂâÂeEêÊiIoOôÔơƠuUưƯyY])[`\u02CB]/g, (m, c) => graveMap[c] || m);
  // Tilde: ~ (U+007E), ˜ (U+02DC)
  s = s.replace(/([aAăĂâÂeEêÊiIoOôÔơƠuUưƯyY])[~\u02DC]/g, (m, c) => tildeMap[c] || m);
  // Hook: ˀ (U+02C0), ̉ (U+0309)
  s = s.replace(/([aAăĂâÂeEêÊiIoOôÔơƠuUưƯyY])(?:\u02C0|\u0309)/g, (m, c) => hookMap[c] || m);
  // Dot: ̣ (U+0323)
  s = s.replace(/([aAăĂâÂeEêÊiIoOôÔơƠuUưƯyY])\u0323/g, (m, c) => dotMap[c] || m);
  // Circumflex: ^, ˆ (U+02C6)
  s = s.replace(/([aeoAEO])[\^ˆ]/g, (m, c) => circumflexMap[c] || m);

  // Clean stray accent marks immediately following letters
  s = s.replace(/([a-zA-ZÀ-ỹ])[´`\u02CA\u02CB]/g, '$1');

  return s.normalize('NFC');
}

// 2. DATA CLEANING & FILTERING UTILITIES
function cleanAndFilterText(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  let text = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  // Strip null bytes and non-printable control characters (except tabs and newlines)
  text = [...text].filter((ch) => {
    const code = ch.charCodeAt(0);
    return (code >= 32 && code !== 127) || code === 9 || code === 10;
  }).join('');

  // Strip common repetitive page headers / footers / page numbering
  text = text.replace(/(?:^|\n)\s*(?:Trang|Page)\s+\d+(?:\s*(?:\/|of|-)\s*\d+)?\s*(?=\n|$)/gi, '\n');
  text = text.replace(/(?:^|\n)\s*-\s*\d+\s*-\s*(?=\n|$)/g, '\n');

  // Remove trailing whitespace from lines
  text = text.split('\n').map(line => line.trimEnd()).join('\n');

  // Collapse 3+ consecutive newlines into 2
  text = text.replace(/\n{3,}/g, '\n\n');

  // Fix words hyphenated across line breaks (e.g. "hoạt-\nđộng" -> "hoạt động")
  text = text.replace(/(\p{L}+)-\n(\p{L}+)/gu, '$1$2');

  // Fix decomposed / corrupt Vietnamese fonts across all ingested text
  text = fixVietnameseFont(text);

  // Bảo vệ thông tin cá nhân (PII Masking): Tự động che SĐT và CCCD trước khi chuyển qua AI
  text = text.replace(/(?:\+84|0)(?:3|5|7|8|9)\d{8}\b/g, '[SĐT_ĐÃ_ẨN]');
  text = text.replace(/\b\d{12}\b/g, '[CCCD_ĐÃ_ẨN]');

  return text.trim();
}

// 2. METADATA & ENTITY EXTRACTION HEURISTICS
function extractMetadataAndFacts(text) {
  const metadata = {
    dates: [],
    locations: [],
    budgets: [],
    organizations: [],
    signers: []
  };

  if (!text) return metadata;

  const dateRegex = /\b(?:\d{1,2}[/\-.]\d{1,2}[/\-.]\d{4}|\d{1,2}\s+tháng\s+\d{1,2}(?:\s+năm\s+\d{4})?)\b/gi;
  const foundDates = text.match(dateRegex) || [];
  metadata.dates = [...new Set(foundDates)].slice(0, 5);

  const locRegex = /(?:tại|ở|địa điểm:?)\s+([A-ZÀ-Ỹ0-9][^,.\n;()]{3,60})/gi;
  let match;
  while ((match = locRegex.exec(text)) !== null) {
    const loc = match[1].trim();
    if (loc && !metadata.locations.includes(loc)) {
      metadata.locations.push(loc);
    }
  }
  metadata.locations = metadata.locations.slice(0, 5);

  const budgetRegex = /\b(?:\d{1,3}(?:[.,]\d{3})*(?:\s*(?:VNĐ|đồng|nghìn|triệu|tỷ))|\d+\s*(?:VNĐ|đồng|triệu))\b/gi;
  const foundBudgets = text.match(budgetRegex) || [];
  metadata.budgets = [...new Set(foundBudgets)].slice(0, 5);

  const orgRegex = /(?:Công đoàn\s+[A-ZÀ-Ỹ0-9\s]+|Đảng ủy\s+[A-ZÀ-Ỹ0-9\s]+|Ban Giám hiệu|Ban Thường vụ|Tổ Công đoàn\s+[A-ZÀ-Ỹ0-9\s]+)/g;
  const foundOrgs = text.match(orgRegex) || [];
  metadata.organizations = [...new Set(foundOrgs.map(o => o.trim()))].slice(0, 6);

  const signerRegex = /(?:TS\.|ThS\.|PGS\.|GS\.|Đ\/c|Đồng chí)\s+([A-ZÀ-Ỹ][a-zà-ỹ]+(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]+){1,4})/g;
  let signerMatch;
  while ((signerMatch = signerRegex.exec(text)) !== null) {
    const s = signerMatch[0].trim();
    if (!metadata.signers.includes(s)) metadata.signers.push(s);
  }
  metadata.signers = metadata.signers.slice(0, 4);

  return metadata;
}

// 3. IMAGE DETECTION, DIMENSIONS & FILE PERSISTENCE HELPERS
function detectImageTypeFromBuffer(buf) {
  if (!buf || !Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
    return { ext: 'png', mimeType: 'image/png' };
  }
  // JPEG
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }
  // GIF
  const header6 = buf.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { ext: 'gif', mimeType: 'image/gif' };
  }
  // WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: 'webp', mimeType: 'image/webp' };
  }
  return null;
}

function getImageDimensions(buf) {
  if (!buf || !Buffer.isBuffer(buf) || buf.length < 16) return null;
  // PNG: bytes 16-19 width, 20-23 height
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // GIF: bytes 6-7 width LE, 8-9 height LE
  const header6 = buf.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  // WEBP
  if (buf.length >= 30 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    const chunk = buf.subarray(12, 16).toString('ascii');
    if (chunk === 'VP8X') {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { width: w, height: h };
    }
    if (chunk === 'VP8 ' && buf[23] === 0x9D && buf[24] === 0x01 && buf[25] === 0x2A) {
      return { width: buf.readUInt16LE(26) & 0x3FFF, height: buf.readUInt16LE(28) & 0x3FFF };
    }
    if (chunk === 'VP8L' && buf[20] === 0x2F) {
      const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
      const w = 1 + (((b1 & 0x3F) << 8) | b0);
      const h = 1 + (((b3 & 0x0F) << 10) | (b2 << 2) | ((b1 & 0xC0) >> 6));
      return { width: w, height: h };
    }
  }
  // JPEG: scan SOF markers
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xFF) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xC0 || marker === 0xC1 || marker === 0xC2 || marker === 0xC3) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      if (marker === 0xD9 || marker === 0xDA) break;
      const segLen = buf.readUInt16BE(i + 2);
      if (segLen < 2) break;
      i += 2 + segLen;
    }
  }
  return null;
}

function isGarbledOcrText(text) {
  if (!text || typeof text !== 'string') return false;
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/^\|.*\|$/gm, (line) => line.replace(/\|/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 30) return false;

  // 1. High-precision signatures of corrupted Vietnamese OCR layers
  let signatureHits = 0;
  const corruptedSignatures = [
    /\bC[O0]G\s+H[O0]A\s+X[A4]\s+H[Q0O][I1L]\b/i,
    /\bC[O0]NG\s+H[O0]A\s+X[A4]\s+H[Q0][I1L]\b/i,
    /\bH(?:ph|nh)\s+ph(?:tic|t[i1]c|uc)\b/i,
    /\[[A-Z]{2,}[A-Za-z0-9]*/,
    /\b(?:D[o0]c\s+l[a4]p|T[u1]\s+d[o0])\s*[-–—]\s*H[a-z]{1,3}\s+ph/i,
    /\uFFFD/
  ];
  for (const re of corruptedSignatures) {
    if (re.test(cleaned)) signatureHits++;
  }
  if (signatureHits >= 2) return true;

  // 2. Token-level statistical corruption checks
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const wordTokens = rawTokens
    .map((t) => t.replace(/^[.,;:!?()"'“”‘’–—\-/•*#]+|[.,;:!?()"'“”‘’–—\-/•*#]+$/g, ''))
    .filter((t) => t.length >= 2 && /\p{L}/u.test(t));

  if (wordTokens.length < 4) return signatureHits >= 1;

  const vowelRe = /[aeiouyàáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/iu;
  const weirdSymbolRe = /[[\]{}|\\~^`¦§«»¬°£¥¢¤©®™]/;
  const allowedAcronymRe = /^\p{Lu}{2,8}$/u;
  const allowedCodeRe = /^\d{1,4}\/[\p{L}\d-]+$/u;
  const allowedMixedCaseRe = /^(?:iPhone|iPad|eOffice|eGov|mBanking|ThS|PGS|CKEditor|MarkItDown|JavaScript|PowerPoint|YouTube|OneDrive|ChatGPT|LinkedIn|GitHub|PhD|McDonald)$/i;

  let suspiciousCount = 0;
  let weirdSymbolChars = 0;

  for (const ch of cleaned) {
    if (weirdSymbolRe.test(ch)) weirdSymbolChars++;
  }

  for (const tok of wordTokens) {
    if (allowedCodeRe.test(tok)) continue;

    let isSuspicious = false;

    // Bracket / stray OCR symbol glued to letters (e.g. "[WONG", "ph|uc", "H{I")
    if (weirdSymbolRe.test(tok)) {
      isSuspicious = true;
    }

    // Corrupted Vietnamese uppercase-lowercase mixtures (e.g. "cOg", "tRuong", "nGhia")
    if (
      !isSuspicious &&
      !allowedMixedCaseRe.test(tok) &&
      (/^\p{Ll}+\p{Lu}+\p{Ll}*$/u.test(tok) || /^\p{Lu}+\p{Ll}+\p{Lu}+/u.test(tok))
    ) {
      isSuspicious = true;
    }

    // 'q' followed by non-'u' letter inside a Vietnamese word (classic Ộ/Ơ -> Q OCR error, e.g., "HQI", "qia")
    if (!isSuspicious && !/^(?:SQL|FAQ|IQ|QR|QĐ|QĐ-CĐ)$/i.test(tok) && /q(?!u)\p{L}/iu.test(tok)) {
      isSuspicious = true;
    }

    // Non-acronym token of length >= 3 with zero vowels (e.g. "Hph", "trng", "nhg")
    if (
      !isSuspicious &&
      tok.length >= 3 &&
      !allowedAcronymRe.test(tok) &&
      !allowedMixedCaseRe.test(tok) &&
      !/\d/.test(tok) &&
      !vowelRe.test(tok)
    ) {
      isSuspicious = true;
    }

    // Impossible Vietnamese/English consonant cluster like "pht" inside a single word ("phtic")
    if (!isSuspicious && !allowedAcronymRe.test(tok) && /(?:pht|thtr|cgh|ngtr|qtr)/i.test(tok)) {
      isSuspicious = true;
    }

    // Digit embedded inside letters (e.g. "H0A", "V1ET", "ng4y"), excluding normal unit/version codes like 5W1H, B1, A4, Q1, K12
    if (!isSuspicious && /\p{L}{2,}\d+\p{L}+/u.test(tok)) {
      isSuspicious = true;
    }

    if (isSuspicious) suspiciousCount++;
  }

  const suspiciousRatio = suspiciousCount / wordTokens.length;
  const noiseCharRatio = weirdSymbolChars / cleaned.length;

  if (wordTokens.length < 15) {
    return signatureHits >= 1 || suspiciousRatio >= 0.3 || noiseCharRatio >= 0.06;
  }

  return (
    suspiciousRatio >= 0.14 ||
    (signatureHits >= 1 && suspiciousRatio >= 0.07) ||
    noiseCharRatio >= 0.05
  );
}

function isScannedDocumentImage({
  fileName = '',
  prefix = '',
  sourceType = '',
  width = null,
  height = null,
  isPortraitScan = false
} = {}) {
  const lowerFile = String(fileName || '').toLowerCase();
  const lowerPrefix = String(prefix || '').toLowerCase();
  const lowerSource = String(sourceType || '').toLowerCase();
  if (lowerFile.startsWith('scan_') || lowerPrefix.startsWith('scan') || lowerSource === 'pdf_scan') {
    return true;
  }
  if (isPortraitScan) {
    return true;
  }
  if (width && height && width > 800 && height > 1000 && height > width * 1.15) {
    return true;
  }
  return false;
}

function saveExtractedImage(imageBuffer, ext = 'png', prefix = 'doc', options = {}) {
  try {
    if (!imageBuffer || !Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
      return null;
    }
    const subDir = (options.subDir || 'ai_extracted').replace(/[^a-zA-Z0-9_-]/g, '') || 'ai_extracted';
    const uploadsDir = path.join(__dirname, '../../public/uploads', subDir);
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

    const detected = detectImageTypeFromBuffer(imageBuffer);
    const cleanExt = detected?.ext || (ext || 'png').replace(/^\./, '').toLowerCase();
    const safePrefix = String(prefix || 'doc').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'doc';
    const sha256 = crypto.createHash('sha256').update(imageBuffer).digest('hex');
    const fileName = `${safePrefix}_${sha256.slice(0, 16)}.${cleanExt}`;
    const targetFile = path.join(uploadsDir, fileName);

    if (!fs.existsSync(targetFile)) {
      fs.writeFileSync(targetFile, imageBuffer);
    }

    const url = `/uploads/${subDir}/${fileName}`;
    const dim = getImageDimensions(imageBuffer);
    const mimeMap = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
    const mimeType = detected?.mimeType || mimeMap[cleanExt] || 'image/png';

    const looksLikeScannedPage = isScannedDocumentImage({
      fileName,
      prefix: safePrefix,
      sourceType: options.sourceType || '',
      width: options.width || dim?.width || null,
      height: options.height || dim?.height || null,
      isPortraitScan: Boolean(options.isPortraitScan)
    });
    const shouldRegisterInMediaLibrary = options.registerInMediaLibrary !== undefined
      ? Boolean(options.registerInMediaLibrary) && !looksLikeScannedPage
      : !looksLikeScannedPage;

    // Register real extracted photos into dbo.MEDIA_ASSETS (NEVER register scanned PDF pages)
    if (shouldRegisterInMediaLibrary) {
      try {
        const { registerMediaAsset } = require('./mediaAssets.service');
        registerMediaAsset({
          fileName,
          objectKey: url,
          mimeType,
          sizeBytes: imageBuffer.length,
          sha256Hash: sha256,
          altText: options.context ? String(options.context).slice(0, 500) : null,
          uploadedBy: options.uploadedBy || null
        }).catch(() => {});
      } catch {}
    }

    return {
      url,
      fileName,
      sha256,
      width: dim ? dim.width : null,
      height: dim ? dim.height : null,
      sizeBytes: imageBuffer.length,
      mimeType,
      registeredInMediaLibrary: shouldRegisterInMediaLibrary
    };
  } catch (err) {
    console.warn('[Save Extracted Image Warning]:', err.message);
    return null;
  }
}

// 4. PYTHON UNIVERSAL EXTRACTOR BRIDGE
async function runPythonUniversalExtractor(buffer, originalFilename = 'document.pdf', options = {}) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    return { success: false, error: 'Invalid buffer' };
  }

  const timeoutMs = options.timeoutMs || 60000;
  const maxImages = options.maxImages || 20;
  const ext = path.extname(originalFilename || '').toLowerCase() || '.bin';
  const baseName = path.basename(originalFilename || 'document');

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdmu_uni_'));
  const tempInputFile = path.join(workDir, `input${ext}`);
  const tempImgDir = path.join(workDir, 'images');
  fs.mkdirSync(tempImgDir, { recursive: true });

  try {
    fs.writeFileSync(tempInputFile, buffer);

    const pythonExec = getPythonExecutable();
    const rawResult = await new Promise((resolve) => {
      let stdoutData = '';
      let stderrData = '';
      let isResolved = false;

      const args = [
        PYTHON_SCRIPT_PATH,
        tempInputFile,
        '--extract-images',
        tempImgDir,
        '--max-images',
        String(maxImages),
        '--original-name',
        baseName
      ];

      const child = spawn(pythonExec, args, {
        windowsHide: true,
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8'
        }
      });

      const timer = setTimeout(() => {
        if (!isResolved) {
          isResolved = true;
          try { child.kill(); } catch {}
          resolve({ success: false, error: `Python universal extractor timed out after ${timeoutMs}ms` });
        }
      }, timeoutMs);

      child.stdout.on('data', (chunk) => {
        stdoutData += chunk.toString('utf-8');
      });
      child.stderr.on('data', (chunk) => {
        stderrData += chunk.toString('utf-8');
      });

      child.on('error', (err) => {
        if (!isResolved) {
          isResolved = true;
          clearTimeout(timer);
          resolve({ success: false, error: `Failed to spawn Python: ${err.message}` });
        }
      });

      child.on('close', (code) => {
        if (!isResolved) {
          isResolved = true;
          clearTimeout(timer);
          const trimmed = stdoutData.trim();
          if (code !== 0 && !trimmed) {
            return resolve({
              success: false,
              error: `Python exited with code ${code}: ${stderrData.trim() || 'Unknown error'}`
            });
          }

          let parsed = null;
          try {
            parsed = JSON.parse(trimmed);
          } catch {
            // Try parsing the last JSON line if any library printed stray warnings
            const lines = trimmed.split(/\r?\n/).reverse();
            for (const line of lines) {
              if (line.trim().startsWith('{')) {
                try {
                  parsed = JSON.parse(line.trim());
                  break;
                } catch {}
              }
            }
          }

          if (!parsed || !parsed.success) {
            return resolve({
              success: false,
              error: parsed?.error || `Invalid Python JSON output: ${trimmed.slice(0, 200)}`
            });
          }
          resolve(parsed);
        }
      });
    });

    if (!rawResult || !rawResult.success) {
      return { success: false, error: rawResult?.error || 'Python extractor failed' };
    }

    // Persist extracted images to public/uploads/ai_extracted/ + dbo.MEDIA_ASSETS
    const persistedImages = [];
    const rawImages = Array.isArray(rawResult.images) ? rawResult.images : [];
    for (let i = 0; i < rawImages.length; i++) {
      const img = rawImages[i];
      if (!img?.filePath || !fs.existsSync(img.filePath)) continue;
      try {
        const imgBuf = fs.readFileSync(img.filePath);
        const imgExt = path.extname(img.filename || img.filePath).replace(/^\./, '') || 'png';
        const prefix = (img.sourceType || ext.replace('.', '') || 'doc').replace(/[^a-zA-Z0-9_-]/g, '');
        const imgIsDocScan = isScannedDocumentImage({
          fileName: img.filename || '',
          prefix,
          sourceType: img.sourceType || '',
          width: img.width || null,
          height: img.height || null,
          isPortraitScan: !!img.isPortraitScan
        });
        const saved = saveExtractedImage(imgBuf, imgExt, prefix, {
          context: img.context || '',
          sourceType: imgIsDocScan ? 'pdf_scan' : (img.sourceType || ext.replace('.', '') || 'doc'),
          width: img.width || null,
          height: img.height || null,
          isPortraitScan: !!img.isPortraitScan,
          registerInMediaLibrary: !imgIsDocScan
        });
        if (saved) {
          const ctxClean = fixVietnameseFont(img.context || '');
          const srcFile = img.sourceFile || baseName;
          persistedImages.push({
            url: saved.url,
            fileName: saved.fileName,
            caption: ctxClean
              ? `Ảnh ${persistedImages.length + 1} trích xuất từ ${srcFile}`
              : `Ảnh ${persistedImages.length + 1} trích xuất từ tài liệu: ${srcFile}`,
            width: img.width || saved.width || null,
            height: img.height || saved.height || null,
            context: ctxClean,
            sourceType: img.sourceType || ext.replace('.', '') || 'doc',
            pageOrSlide: img.pageOrSlide ?? null,
            sourceFile: srcFile,
            sha256: saved.sha256,
            isPortraitScan: !!img.isPortraitScan
          });
        }
      } catch (readErr) {
        console.warn('[Persist Extracted Image Warning]:', readErr.message);
      }
    }

    // Persist rendered scanned pages (for OCR on scanned PDFs)
    const persistedScannedPages = [];
    const rawScanned = Array.isArray(rawResult.scannedPageFiles) ? rawResult.scannedPageFiles : [];
    for (let i = 0; i < rawScanned.length; i++) {
      const sp = rawScanned[i];
      if (!sp?.filePath || !fs.existsSync(sp.filePath)) continue;
      try {
        const spBuf = fs.readFileSync(sp.filePath);
        const saved = saveExtractedImage(spBuf, 'png', 'scan', {
          context: `Trang scan ${sp.pageOrSlide || (i + 1)}: ${sp.sourceFile || baseName}`,
          sourceType: 'pdf_scan',
          width: sp.width || null,
          height: sp.height || null,
          isPortraitScan: true,
          registerInMediaLibrary: false
        });
        if (saved) {
          persistedScannedPages.push({
            url: saved.url,
            fileName: saved.fileName,
            pageOrSlide: sp.pageOrSlide || (i + 1),
            width: sp.width || saved.width || null,
            height: sp.height || saved.height || null,
            caption: `Trang scan ${sp.pageOrSlide || (i + 1)}: ${sp.sourceFile || baseName}`
          });
        }
      } catch {}
    }

    return {
      success: true,
      text: rawResult.text || rawResult.markdown || '',
      images: persistedImages,
      scannedPages: persistedScannedPages,
      metadata: rawResult.metadata || {}
    };
  } catch (err) {
    return { success: false, error: err.message };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {}
  }
}

// 5. LEGACY / FALLBACK PDF RAW IMAGE EXTRACTOR
async function extractImagesFromPdfBuffer(buffer, originalFilename = 'document.pdf', maxImages = 12) {
  const images = [];
  const seenHashes = new Set();
  const baseName = path.basename(originalFilename);

  // Strategy A: Direct scan for embedded JPEG streams (/Filter /DCTDecode)
  try {
    let offset = 0;
    while (offset < buffer.length - 4 && images.length < maxImages) {
      const soi = buffer.indexOf(Buffer.from([0xFF, 0xD8, 0xFF]), offset);
      if (soi === -1) break;

      let eoi = buffer.indexOf(Buffer.from([0xFF, 0xD9]), soi + 3);
      if (eoi === -1) {
        offset = soi + 3;
        continue;
      }
      eoi += 2;

      const imgBuf = buffer.slice(soi, eoi);
      if (imgBuf.length >= 2048 && imgBuf.length <= 30 * 1024 * 1024) {
        const dim = getImageDimensions(imgBuf);

        if (dim && (dim.width < 180 || dim.height < 140 || Math.max(dim.width / dim.height, dim.height / dim.width) > 6)) {
          offset = eoi;
          continue;
        }

        const hash = crypto.createHash('sha256').update(imgBuf).digest('hex');
        if (!seenHashes.has(hash)) {
          seenHashes.add(hash);
          const isPortraitScan = dim
            ? ((dim.height / dim.width >= 1.25 && dim.width >= 650 && dim.height >= 900) || (dim.width > 800 && dim.height > 1000 && dim.height > dim.width * 1.15))
            : false;
          const saved = saveExtractedImage(imgBuf, 'jpg', 'pdf', {
            sourceType: isPortraitScan ? 'pdf_scan' : 'pdf',
            width: dim ? dim.width : null,
            height: dim ? dim.height : null,
            isPortraitScan,
            registerInMediaLibrary: !isPortraitScan
          });
          if (saved) {
            images.push({
              url: saved.url,
              caption: `Ảnh ${images.length + 1} trích xuất từ tài liệu PDF: ${baseName}`,
              fileName: saved.fileName,
              width: dim ? dim.width : null,
              height: dim ? dim.height : null,
              context: `Tài liệu PDF: ${baseName}`,
              sourceType: isPortraitScan ? 'pdf_scan' : 'pdf',
              pageOrSlide: null,
              sourceFile: baseName,
              sha256: saved.sha256,
              isPortraitScan
            });
          }
        }
      }
      offset = eoi;
    }
  } catch (scanErr) {
    console.warn('[PDF Raw Scan Notice]:', scanErr.message);
  }

  // Strategy B: Use PDFParse.prototype.getImage if no raw JPEGs found
  if (images.length === 0) {
    try {
      const parser = new PDFParse({ data: buffer });
      await parser.load();
      const res = await parser.getImage({ imageBuffer: true, imageDataUrl: true });
      if (res && res.pages) {
        for (let pIdx = 0; pIdx < res.pages.length; pIdx++) {
          const page = res.pages[pIdx];
          if (page.images && page.images.length > 0) {
            for (const img of page.images) {
              if (images.length >= maxImages) break;
              let imgBuf = null;
              if (img.data && img.data.length > 2048) {
                imgBuf = Buffer.from(img.data);
              } else if (img.dataUrl && img.dataUrl.length > 500) {
                const b64 = img.dataUrl.replace(/^data:image\/\w+;base64,/, '');
                imgBuf = Buffer.from(b64, 'base64');
              }
              if (imgBuf) {
                const dim = getImageDimensions(imgBuf);
                if (dim && (dim.width < 180 || dim.height < 140 || Math.max(dim.width / dim.height, dim.height / dim.width) > 6)) {
                  continue;
                }
                const isPortraitScan = dim
                  ? ((dim.height / dim.width >= 1.25 && dim.width >= 650 && dim.height >= 900) || (dim.width > 800 && dim.height > 1000 && dim.height > dim.width * 1.15))
                  : false;
                const saved = saveExtractedImage(imgBuf, 'png', 'pdf', {
                  sourceType: isPortraitScan ? 'pdf_scan' : 'pdf',
                  width: dim ? dim.width : null,
                  height: dim ? dim.height : null,
                  isPortraitScan,
                  registerInMediaLibrary: !isPortraitScan
                });
                if (saved) {
                  images.push({
                    url: saved.url,
                    caption: `Ảnh ${images.length + 1} trích xuất từ tài liệu PDF: ${baseName}`,
                    fileName: saved.fileName,
                    width: dim ? dim.width : null,
                    height: dim ? dim.height : null,
                    context: `Trang ${pIdx + 1} tài liệu PDF: ${baseName}`,
                    sourceType: isPortraitScan ? 'pdf_scan' : 'pdf',
                    pageOrSlide: pIdx + 1,
                    sourceFile: baseName,
                    sha256: saved.sha256,
                    isPortraitScan
                  });
                }
              }
            }
          }
        }
      }
    } catch (parseErr) {
      console.warn('[PDFParse getImage Notice]:', parseErr.message);
    }
  }

  return images;
}

// Helper: Run AI Vision OCR on scanned pages (up to MAX_OCR_PAGES = 8)
async function runScannedPagesOcr(scannedPages, warnings = []) {
  const ocrTexts = [];
  if (!Array.isArray(scannedPages) || scannedPages.length === 0) {
    return { ocrUsed: false, text: '' };
  }
  if (!process.env.GEMINI_API_KEY && !process.env.GROQ_API_KEY) {
    return { ocrUsed: false, text: '' };
  }

  try {
    const { ocrImageWithGeminiVision } = require('./dichVuAI.service');
    const limit = Math.min(scannedPages.length, MAX_OCR_PAGES);
    for (let i = 0; i < limit; i++) {
      const ocrRes = await ocrImageWithGeminiVision({
        filePath: scannedPages[i].url,
        apiKey: process.env.GEMINI_API_KEY,
        groqApiKey: process.env.GROQ_API_KEY
      });
      if (ocrRes?.success && ocrRes.text) {
        ocrTexts.push(`### Trang scan ${scannedPages[i].pageOrSlide || (i + 1)}\n${ocrRes.text}`);
      } else if (ocrRes?.error) {
        warnings.push(`OCR trang ${i + 1}: ${ocrRes.error}`);
      }
    }
  } catch (ocrErr) {
    console.warn('[PDF Scan OCR Warning]:', ocrErr.message);
    warnings.push(`OCR warning: ${ocrErr.message}`);
  }

  return {
    ocrUsed: ocrTexts.length > 0,
    text: ocrTexts.length > 0 ? cleanAndFilterText(ocrTexts.join('\n\n')) : ''
  };
}

// 6. SPECIALIZED FORMAT PARSERS (Python Universal First + Clean Node Fallbacks)

// 6.1 PDF Parser
async function parsePdf(buffer, originalFilename = 'document.pdf') {
  const warnings = [];
  const baseName = path.basename(originalFilename);
  let text = '';
  let pagesCount = 1;
  let extractedImages = [];
  let renderedScannedPages = [];
  let usedEngine = 'python-universal';

  // 1. Try upgraded Python Universal Extractor (PyMuPDF fitz + PIL) FIRST
  const pyRes = await runPythonUniversalExtractor(buffer, originalFilename);
  if (pyRes.success) {
    text = pyRes.text || '';
    pagesCount = pyRes.metadata?.pageCount || 1;
    extractedImages = pyRes.images || [];
    renderedScannedPages = pyRes.scannedPages || [];
    if (Array.isArray(pyRes.metadata?.warnings)) {
      warnings.push(...pyRes.metadata.warnings);
    }
  } else {
    warnings.push(`Python PDF extractor fallback: ${pyRes.error}`);
    usedEngine = 'node-fallback';

    // Node fallback 1: MarkItDown
    try {
      const midRes = await convertBufferWithMarkItDown(buffer, originalFilename);
      if (midRes && midRes.success && midRes.markdown && midRes.markdown.trim().length > 30) {
        text = midRes.markdown;
        usedEngine = 'Microsoft MarkItDown';
      }
    } catch (midErr) {
      warnings.push(`MarkItDown PDF fallback: ${midErr.message}`);
    }

    // Node fallback 2: PDFParse / officeParser
    if (!text) {
      try {
        const parser = new PDFParse({ data: buffer });
        await parser.load();
        const textData = await parser.getText();
        const info = await parser.getInfo().catch(() => ({ total: 1 }));
        text = textData.text || '';
        pagesCount = textData.total || (textData.pages ? textData.pages.length : info.total || 1);
        usedEngine = 'pdf-parse';
      } catch (err) {
        console.warn('[PDFParse Text Notice]:', err.message, '-> Trying officeParser fallback');
        try {
          if (typeof officeParser.parseOffice === 'function') {
            const fallbackText = await officeParser.parseOffice(buffer, { fileType: 'pdf' });
            text = fallbackText || '';
            usedEngine = 'officeparser';
          }
        } catch (officeErr) {
          warnings.push(`officeParser PDF fallback failed: ${officeErr.message}`);
        }
      }
    }

    extractedImages = await extractImagesFromPdfBuffer(buffer, originalFilename);
  }

  let clean = cleanAndFilterText(text || '');

  // Detect Scanned Document (image-based PDF with little to no text layer OR garbled embedded OCR text layer)
  const garbledTextLayer = isGarbledOcrText(clean);
  const allPortraitScans = extractedImages.length > 0 && extractedImages.every(
    img => img.isPortraitScan || (img.height && img.width && img.height > img.width)
  );
  const isScannedDoc = (
    garbledTextLayer ||
    (
      clean.length < 250 &&
      (allPortraitScans || (extractedImages.length === 0 && renderedScannedPages.length > 0))
    )
  );
  if (garbledTextLayer) {
    warnings.push('Phát hiện lớp văn bản OCR lỗi phông/nhiễu ký tự trong PDF; tự động chuyển sang AI Vision OCR.');
  }

  let finalImages = [];
  let scannedPages = [];
  let ocrUsed = false;

  if (isScannedDoc) {
    scannedPages = renderedScannedPages.length > 0
      ? renderedScannedPages
      : extractedImages.map((img, idx) => ({
          url: img.url,
          fileName: img.fileName,
          pageOrSlide: img.pageOrSlide || (idx + 1),
          width: img.width || null,
          height: img.height || null,
          caption: `Trang scan ${idx + 1}: ${baseName}`
        }));

    const ocrResult = await runScannedPagesOcr(scannedPages, warnings);
    ocrUsed = ocrResult.ocrUsed;
    if (ocrResult.ocrUsed && ocrResult.text) {
      clean = ocrResult.text;
    } else if (!clean || clean.length < 50) {
      clean = `[Tài Liệu Scan]: Văn bản scan gồm ${Math.max(pagesCount, scannedPages.length)} trang giấy từ tệp "${baseName}". Chưa trích xuất được chữ tự động (kiểm tra GEMINI_API_KEY hoặc chất lượng ảnh scan).`;
    }
    // Do NOT treat B&W scanned paper pages as event photos
    finalImages = [];
  } else {
    // Do NOT emit full-page portrait document scans as article photos even when text layer is valid
    finalImages = extractedImages
      .filter((img) => !isScannedDocumentImage({
        fileName: img.fileName,
        sourceType: img.sourceType,
        width: img.width,
        height: img.height,
        isPortraitScan: img.isPortraitScan
      }))
      .map(img => ({
        url: img.url,
        fileName: img.fileName,
        caption: img.caption,
        width: img.width ?? null,
        height: img.height ?? null,
        context: img.context || '',
        sourceType: img.sourceType || 'pdf',
        pageOrSlide: img.pageOrSlide ?? null,
        sourceFile: img.sourceFile || baseName
      }));
  }

  return {
    fileType: 'pdf',
    engine: usedEngine,
    pagesCount: isScannedDoc ? Math.max(pagesCount, scannedPages.length) : pagesCount,
    isScannedDoc,
    ocrUsed,
    warnings,
    markdown: clean,
    rawText: clean,
    images: finalImages,
    scannedPages
  };
}

// 6.2 Word (.docx) Parser
async function parseDocx(buffer, originalFilename = 'document.docx') {
  const warnings = [];
  const baseName = path.basename(originalFilename);
  const ext = path.extname(originalFilename || '').toLowerCase();

  // 1. Try Python Universal Extractor FIRST for .docx
  if (ext === '.docx') {
    const pyRes = await runPythonUniversalExtractor(buffer, originalFilename);
    if (pyRes.success) {
      const clean = cleanAndFilterText(pyRes.text || '');
      if (Array.isArray(pyRes.metadata?.warnings)) {
        warnings.push(...pyRes.metadata.warnings);
      }
      return {
        fileType: 'docx',
        engine: 'python-universal',
        warnings,
        markdown: clean,
        rawText: clean,
        images: (pyRes.images || []).map(img => ({
          url: img.url,
          fileName: img.fileName,
          caption: img.caption,
          width: img.width ?? null,
          height: img.height ?? null,
          context: img.context || '',
          sourceType: img.sourceType || 'docx',
          pageOrSlide: img.pageOrSlide ?? null,
          sourceFile: img.sourceFile || baseName
        }))
      };
    }
    warnings.push(`Python DOCX extractor fallback: ${pyRes.error}`);
  }

  // 2. Node fallback (MarkItDown + mammoth + JSZip + officeParser)
  let markdown = '';
  let rawText = '';
  const images = [];
  let usedEngine = 'mammoth';

  try {
    const midRes = await convertBufferWithMarkItDown(buffer, originalFilename);
    if (midRes && midRes.success && midRes.markdown && midRes.markdown.trim().length > 10) {
      markdown = cleanAndFilterText(midRes.markdown);
      rawText = markdown;
      usedEngine = 'Microsoft MarkItDown';
    }
  } catch (midErr) {
    warnings.push(`MarkItDown DOCX notice: ${midErr.message}`);
  }

  try {
    const options = {
      convertImage: mammoth.images.imgElement(async (image) => {
        const imageBuffer = await image.read('base64');
        const imgBuf = Buffer.from(imageBuffer, 'base64');
        const imgExt = (image.contentType || 'image/png').split('/')[1] || 'png';
        if (['emf', 'wmf', 'svg+xml', 'svg'].includes(imgExt.toLowerCase())) {
          return { src: '' };
        }
        const dim = getImageDimensions(imgBuf);
        if (dim && (dim.width < 180 || dim.height < 140)) {
          return { src: '' };
        }
        const saved = saveExtractedImage(imgBuf, imgExt, 'docx', { context: baseName });
        if (saved) {
          images.push({
            url: saved.url,
            caption: `Ảnh ${images.length + 1} trích xuất từ tài liệu Word: ${baseName}`,
            fileName: saved.fileName,
            width: saved.width,
            height: saved.height,
            context: `Tài liệu Word: ${baseName}`,
            sourceType: 'docx',
            pageOrSlide: null,
            sourceFile: baseName
          });
          return { src: saved.url };
        }
        return { src: '' };
      })
    };

    const htmlResult = await mammoth.convertToHtml({ buffer }, options);
    const rawResult = await mammoth.extractRawText({ buffer });
    if (!rawText) rawText = cleanAndFilterText(rawResult.value || '');

    if (!markdown) {
      let md = htmlResult.value || '';
      md = md.replace(/<h1>(.*?)<\/h1>/gi, '# $1\n\n')
             .replace(/<h2>(.*?)<\/h2>/gi, '## $1\n\n')
             .replace(/<h3>(.*?)<\/h3>/gi, '### $1\n\n')
             .replace(/<h4>(.*?)<\/h4>/gi, '#### $1\n\n')
             .replace(/<strong>(.*?)<\/strong>/gi, '**$1**')
             .replace(/<em>(.*?)<\/em>/gi, '*$1*')
             .replace(/<li>(.*?)<\/li>/gi, '- $1\n')
             .replace(/<\/ul>|<\/ol>/gi, '\n')
             .replace(/<p>(.*?)<\/p>/gi, '$1\n\n')
             .replace(/<table.*?>/gi, '\n')
             .replace(/<\/table>/gi, '\n')
             .replace(/<tr>/gi, '|')
             .replace(/<\/tr>/gi, '|\n')
             .replace(/<t[hd].*?>(.*?)<\/t[hd]>/gi, ' $1 |')
             .replace(/<[^>]*>/g, '');

      markdown = cleanAndFilterText(md);
    }
  } catch {
    if (!markdown) {
      try {
        if (typeof officeParser.parseOffice === 'function') {
          const parsed = await officeParser.parseOffice(buffer, { fileType: 'docx' });
          rawText = cleanAndFilterText(parsed || '');
          markdown = rawText;
          usedEngine = 'officeparser';
        }
      } catch (oErr) {
        warnings.push(`officeParser DOCX fallback: ${oErr.message}`);
      }
    }
  }

  if (images.length === 0) {
    try {
      const zip = await JSZip.loadAsync(buffer);
      const mediaKeys = Object.keys(zip.files).filter(k => k.startsWith('word/media/'));
      for (const k of mediaKeys.slice(0, 20)) {
        const file = zip.files[k];
        const buf = await file.async('nodebuffer');
        const imgExt = path.extname(k).slice(1).toLowerCase() || 'png';
        if (['emf', 'wmf', 'svg'].includes(imgExt)) continue;
        const dim = getImageDimensions(buf);
        if (dim && (dim.width < 180 || dim.height < 140)) continue;
        if (buf.length > 2048) {
          const saved = saveExtractedImage(buf, imgExt, 'docx', { context: baseName });
          if (saved) {
            images.push({
              url: saved.url,
              caption: `Ảnh ${images.length + 1} trích xuất từ tài liệu Word: ${baseName}`,
              fileName: saved.fileName,
              width: saved.width,
              height: saved.height,
              context: `Tài liệu Word: ${baseName}`,
              sourceType: 'docx',
              pageOrSlide: null,
              sourceFile: baseName
            });
          }
        }
      }
    } catch {}
  }

  return {
    fileType: 'docx',
    engine: usedEngine,
    warnings,
    markdown: markdown || rawText,
    rawText,
    images
  };
}

// 6.3 Excel (.xlsx, .xls, .csv) Parser
async function parseExcel(buffer, originalFilename = 'document.xlsx') {
  const warnings = [];
  const baseName = path.basename(originalFilename);
  const ext = path.extname(originalFilename || '').toLowerCase();

  // 1. Try Python Universal Extractor FIRST for .xlsx
  if (ext === '.xlsx') {
    const pyRes = await runPythonUniversalExtractor(buffer, originalFilename);
    if (pyRes.success) {
      const clean = cleanAndFilterText(pyRes.text || '');
      if (Array.isArray(pyRes.metadata?.warnings)) {
        warnings.push(...pyRes.metadata.warnings);
      }
      return {
        fileType: 'xlsx',
        engine: 'python-universal',
        sheetsCount: pyRes.metadata?.sheetCount || 1,
        warnings,
        markdown: clean,
        rawText: clean,
        images: (pyRes.images || []).map(img => ({
          url: img.url,
          fileName: img.fileName,
          caption: img.caption,
          width: img.width ?? null,
          height: img.height ?? null,
          context: img.context || '',
          sourceType: img.sourceType || 'xlsx',
          pageOrSlide: img.pageOrSlide ?? null,
          sourceFile: img.sourceFile || baseName
        }))
      };
    }
    warnings.push(`Python XLSX extractor fallback: ${pyRes.error}`);
  }

  // 2. Node fallback (xlsx + JSZip for xl/media/*)
  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const sheetNames = workbook.SheetNames || [];
  let fullMarkdown = '';
  let fullRawText = '';
  const sheetsDetail = [];
  const images = [];
  let usedEngine = 'xlsx';

  try {
    const midRes = await convertBufferWithMarkItDown(buffer, originalFilename);
    if (midRes && midRes.success && midRes.markdown && midRes.markdown.trim().length > 10) {
      fullMarkdown = cleanAndFilterText(midRes.markdown);
      fullRawText = fullMarkdown;
      usedEngine = 'Microsoft MarkItDown';
    }
  } catch (midErr) {
    warnings.push(`MarkItDown Excel notice: ${midErr.message}`);
  }

  for (const sheetName of sheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    const rows = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
    if (!rows || rows.length === 0) continue;

    const nonEmptyRows = rows.filter(r => Array.isArray(r) && r.some(cell => cell !== null && cell !== ''));
    if (nonEmptyRows.length === 0) continue;

    sheetsDetail.push({
      name: sheetName,
      rowCount: nonEmptyRows.length,
      colCount: nonEmptyRows[0] ? nonEmptyRows[0].length : 0
    });

    if (!fullMarkdown) {
      fullMarkdown += `## Sheet: ${sheetName}\n\n`;

      const previewRows = nonEmptyRows.slice(0, 300);
      if (previewRows.length > 0) {
        const headerRow = previewRows[0].map(cell => String(cell).replace(/\|/g, '\\|').trim() || '-');
        fullMarkdown += `| ${headerRow.join(' | ')} |\n`;
        fullMarkdown += `| ${headerRow.map(() => '---').join(' | ')} |\n`;

        for (let i = 1; i < previewRows.length; i++) {
          const rowCells = previewRows[i].map(cell => String(cell).replace(/\|/g, '\\|').trim());
          while (rowCells.length < headerRow.length) rowCells.push('');
          fullMarkdown += `| ${rowCells.slice(0, headerRow.length).join(' | ')} |\n`;
          fullRawText += rowCells.join(' ') + '\n';
        }
        fullMarkdown += '\n';
        if (nonEmptyRows.length > 300) {
          fullMarkdown += `*(Đã hiển thị 300/${nonEmptyRows.length} dòng dữ liệu của bảng)*\n\n`;
        }
      }
    }
  }

  if (ext === '.xlsx') {
    try {
      const zip = await JSZip.loadAsync(buffer);
      const mediaKeys = Object.keys(zip.files).filter(k => k.toLowerCase().startsWith('xl/media/'));
      for (const k of mediaKeys.slice(0, 20)) {
        const buf = await zip.files[k].async('nodebuffer');
        const imgExt = path.extname(k).slice(1).toLowerCase() || 'png';
        if (['emf', 'wmf', 'svg'].includes(imgExt)) continue;
        const dim = getImageDimensions(buf);
        if (dim && (dim.width < 180 || dim.height < 140)) continue;
        const saved = saveExtractedImage(buf, imgExt, 'xlsx', { context: baseName });
        if (saved) {
          images.push({
            url: saved.url,
            fileName: saved.fileName,
            caption: `Ảnh ${images.length + 1} trích xuất từ bảng tính: ${baseName}`,
            width: saved.width,
            height: saved.height,
            context: `Bảng tính ${baseName}`,
            sourceType: 'xlsx',
            pageOrSlide: null,
            sourceFile: baseName
          });
        }
      }
    } catch {}
  }

  return {
    fileType: 'xlsx',
    engine: usedEngine,
    sheetsCount: sheetNames.length,
    sheetsDetail,
    warnings,
    markdown: cleanAndFilterText(fullMarkdown),
    rawText: cleanAndFilterText(fullRawText || fullMarkdown),
    images
  };
}

// 6.4 PowerPoint (.pptx) Parser
async function parsePptx(buffer, originalFilename = 'document.pptx') {
  const warnings = [];
  const baseName = path.basename(originalFilename);
  const ext = path.extname(originalFilename || '').toLowerCase();

  // 1. Try Python Universal Extractor FIRST for .pptx
  if (ext === '.pptx') {
    const pyRes = await runPythonUniversalExtractor(buffer, originalFilename);
    if (pyRes.success) {
      const clean = cleanAndFilterText(pyRes.text || '');
      if (Array.isArray(pyRes.metadata?.warnings)) {
        warnings.push(...pyRes.metadata.warnings);
      }
      return {
        fileType: 'pptx',
        engine: 'python-universal',
        slidesCount: pyRes.metadata?.slideCount || 1,
        warnings,
        markdown: clean,
        rawText: clean,
        images: (pyRes.images || []).map(img => ({
          url: img.url,
          fileName: img.fileName,
          caption: img.caption,
          width: img.width ?? null,
          height: img.height ?? null,
          context: img.context || '',
          sourceType: img.sourceType || 'pptx',
          pageOrSlide: img.pageOrSlide ?? null,
          sourceFile: img.sourceFile || baseName
        }))
      };
    }
    warnings.push(`Python PPTX extractor fallback: ${pyRes.error}`);
  }

  // 2. Node fallback (MarkItDown + JSZip + officeParser)
  let slideMarkdown = '';
  let slidesCount = 1;
  const images = [];
  let usedEngine = 'jszip';

  try {
    const midRes = await convertBufferWithMarkItDown(buffer, originalFilename);
    if (midRes && midRes.success && midRes.markdown && midRes.markdown.trim().length > 10) {
      slideMarkdown = cleanAndFilterText(midRes.markdown);
      usedEngine = 'Microsoft MarkItDown';
    }
  } catch (midErr) {
    warnings.push(`MarkItDown PPTX notice: ${midErr.message}`);
  }

  try {
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter(k => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));

    slidesCount = Math.max(1, slideFiles.length);

    if (!slideMarkdown) {
      let slideIdx = 1;
      for (const sf of slideFiles) {
        const xml = await zip.files[sf].async('string');
        const matches = xml.match(/<a:t[^>]*>(.*?)<\/a:t>/gi) || [];
        const texts = matches.map(m => m.replace(/<[^>]*>/g, '').trim()).filter(Boolean);
        if (texts.length > 0) {
          slideMarkdown += `## Slide ${slideIdx}: ${texts[0].slice(0, 100)}\n` + texts.join(' ') + '\n\n';
        }
        slideIdx++;
      }
    }

    const mediaFiles = Object.keys(zip.files).filter(k => k.toLowerCase().startsWith('ppt/media/'));
    for (const k of mediaFiles.slice(0, 20)) {
      const file = zip.files[k];
      const buf = await file.async('nodebuffer');
      const imgExt = path.extname(k).slice(1).toLowerCase() || 'png';
      if (['emf', 'wmf', 'svg'].includes(imgExt)) continue;
      const dim = getImageDimensions(buf);
      if (dim && (dim.width < 180 || dim.height < 140)) continue;
      if (buf.length > 2048) {
        const saved = saveExtractedImage(buf, imgExt, 'pptx', { context: baseName });
        if (saved) {
          images.push({
            url: saved.url,
            caption: `Ảnh ${images.length + 1} trích xuất từ slide thuyết trình: ${baseName}`,
            fileName: saved.fileName,
            width: saved.width,
            height: saved.height,
            context: `Slide thuyết trình: ${baseName}`,
            sourceType: 'pptx',
            pageOrSlide: null,
            sourceFile: baseName
          });
        }
      }
    }
  } catch (zipErr) {
    warnings.push(`JSZip PPTX notice: ${zipErr.message}`);
    if (!slideMarkdown) {
      try {
        if (typeof officeParser.parseOffice === 'function') {
          const parsedText = await officeParser.parseOffice(buffer, { fileType: 'pptx' });
          slideMarkdown = cleanAndFilterText(parsedText || '');
          usedEngine = 'officeparser';
        }
      } catch (oErr) {
        warnings.push(`officeParser PPTX fallback failed: ${oErr.message}`);
      }
    }
  }

  const clean = cleanAndFilterText(slideMarkdown || '');

  return {
    fileType: 'pptx',
    engine: usedEngine,
    slidesCount,
    warnings,
    markdown: clean,
    rawText: clean,
    images
  };
}

// 6.5 ZIP Archive Parser (Python Universal First + Safe JSZip Fallback)
async function parseZip(buffer, originalFilename = 'archive.zip') {
  const warnings = [];
  const baseName = path.basename(originalFilename);

  // 1. Try Python Universal Extractor FIRST
  const pyRes = await runPythonUniversalExtractor(buffer, originalFilename);
  if (pyRes.success) {
    let clean = cleanAndFilterText(pyRes.text || '');
    if (Array.isArray(pyRes.metadata?.warnings)) {
      warnings.push(...pyRes.metadata.warnings);
    }

    let ocrUsed = false;
    const scannedPages = pyRes.scannedPages || [];
    if (scannedPages.length > 0 && clean.length < 250) {
      const ocrRes = await runScannedPagesOcr(scannedPages, warnings);
      ocrUsed = ocrRes.ocrUsed;
      if (ocrRes.ocrUsed && ocrRes.text) {
        clean = clean ? `${clean}\n\n${ocrRes.text}` : ocrRes.text;
      }
    }

    return {
      fileType: 'zip',
      engine: 'python-universal',
      pagesCount: pyRes.metadata?.pageCount || null,
      ocrUsed,
      warnings,
      markdown: clean,
      rawText: clean,
      images: (pyRes.images || []).map(img => ({
        url: img.url,
        fileName: img.fileName,
        caption: img.caption,
        width: img.width ?? null,
        height: img.height ?? null,
        context: img.context || `Gói ZIP: ${baseName}`,
        sourceType: img.sourceType || 'zip_image',
        pageOrSlide: img.pageOrSlide ?? null,
        sourceFile: img.sourceFile || baseName
      })),
      scannedPages
    };
  }

  warnings.push(`Python ZIP extractor fallback: ${pyRes.error}`);

  // 2. Safe Node JSZip fallback (NEVER decode binary zip as UTF-8)
  const sections = [];
  const images = [];
  let totalBytes = 0;
  let processedFiles = 0;

  try {
    const zip = await JSZip.loadAsync(buffer);
    const entryNames = Object.keys(zip.files).sort();

    for (const rawName of entryNames) {
      const entry = zip.files[rawName];
      if (!entry || entry.dir) continue;

      const norm = rawName.replace(/\\/g, '/');
      const parts = norm.split('/').filter(Boolean);
      if (parts.length === 0) continue;
      if (parts.some(p => p === '..' || p === '__MACOSX' || p.startsWith('._')) || path.isAbsolute(norm)) {
        warnings.push(`Bỏ qua đường dẫn không an toàn trong ZIP: ${rawName}`);
        continue;
      }
      if (processedFiles >= MAX_ZIP_FILES_FALLBACK) {
        warnings.push(`Gói ZIP vượt quá giới hạn ${MAX_ZIP_FILES_FALLBACK} tệp.`);
        break;
      }

      const entryBuf = await entry.async('nodebuffer');
      if (totalBytes + entryBuf.length > MAX_ZIP_BYTES_FALLBACK) {
        warnings.push(`Dừng giải nén '${norm}' do vượt giới hạn 50MB.`);
        break;
      }
      totalBytes += entryBuf.length;
      processedFiles++;

      const nestedExt = path.extname(norm).toLowerCase();
      if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(nestedExt)) {
        const dim = getImageDimensions(entryBuf);
        if (dim && (dim.width < 180 || dim.height < 140)) continue;
        const saved = saveExtractedImage(entryBuf, nestedExt.slice(1), 'zip', { context: norm });
        if (saved) {
          images.push({
            url: saved.url,
            fileName: saved.fileName,
            caption: `Ảnh ${images.length + 1} trong gói ZIP: ${norm}`,
            width: saved.width,
            height: saved.height,
            context: `Ảnh trong gói ZIP: ${norm}`,
            sourceType: 'zip_image',
            pageOrSlide: null,
            sourceFile: norm
          });
        }
      } else if (['.txt', '.md', '.csv'].includes(nestedExt)) {
        const txt = cleanAndFilterText(entryBuf.toString('utf-8'));
        if (txt) {
          sections.push(`## Tệp trong gói ZIP: ${norm}\n\n${txt}`);
        }
      } else if (['.pdf', '.docx', '.pptx', '.xlsx'].includes(nestedExt)) {
        try {
          const nested = await parseDocumentBuffer(entryBuf, norm);
          if (nested.text) {
            sections.push(`## Tệp trong gói ZIP: ${norm}\n\n${nested.text}`);
          }
          if (Array.isArray(nested.images)) {
            for (const nImg of nested.images) {
              if (images.length >= 20) break;
              images.push({
                ...nImg,
                sourceType: `zip_${nestedExt.slice(1)}`,
                sourceFile: norm,
                context: `[${norm}] ${nImg.context || ''}`.trim()
              });
            }
          }
        } catch (nestedErr) {
          warnings.push(`Lỗi đọc tệp con ${norm}: ${nestedErr.message}`);
        }
      }
    }
  } catch (zipErr) {
    warnings.push(`Không thể giải nén tệp ZIP: ${zipErr.message}`);
  }

  const clean = cleanAndFilterText(sections.join('\n\n'));
  return {
    fileType: 'zip',
    engine: 'jszip-fallback',
    pagesCount: processedFiles,
    ocrUsed: false,
    warnings,
    markdown: clean,
    rawText: clean,
    images: images.slice(0, 20),
    scannedPages: []
  };
}

// 7. MAIN INGESTION DISPATCHER
async function parseDocumentBuffer(buffer, originalFilename = 'document.txt') {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error('Dữ liệu tệp không hợp lệ hoặc rỗng!');
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  const baseName = path.basename(originalFilename || 'document.txt');
  let result;

  if (ext === '.pdf') {
    result = await parsePdf(buffer, originalFilename);
  } else if (ext === '.docx' || ext === '.doc') {
    result = await parseDocx(buffer, originalFilename);
  } else if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
    result = await parseExcel(buffer, originalFilename);
  } else if (ext === '.pptx' || ext === '.ppt') {
    result = await parsePptx(buffer, originalFilename);
  } else if (ext === '.zip') {
    result = await parseZip(buffer, originalFilename);
  } else if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) {
    const saved = saveExtractedImage(buffer, ext.slice(1), 'photo', { context: baseName });
    result = {
      fileType: ext.slice(1),
      engine: 'image-persist',
      warnings: [],
      markdown: '',
      rawText: '',
      images: saved
        ? [{
            url: saved.url,
            fileName: saved.fileName,
            caption: `Ảnh tư liệu: ${baseName}`,
            width: saved.width,
            height: saved.height,
            context: `Ảnh tư liệu: ${baseName}`,
            sourceType: 'image',
            pageOrSlide: 1,
            sourceFile: baseName
          }]
        : []
    };
  } else {
    const text = cleanAndFilterText(buffer.toString('utf-8'));
    result = {
      fileType: ext ? ext.slice(1) : 'txt',
      engine: 'native',
      warnings: [],
      markdown: text,
      rawText: text,
      images: []
    };
  }

  const finalText = result.markdown || result.rawText || '';
  const finalImages = Array.isArray(result.images) ? result.images : [];
  const metadata = extractMetadataAndFacts(finalText);
  const warnings = Array.isArray(result.warnings) ? result.warnings : [];

  const meta = {
    format: result.fileType || (ext ? ext.slice(1) : 'txt'),
    pageCount: result.pagesCount || result.slidesCount || result.sheetsCount || null,
    imageCount: finalImages.length,
    ocrUsed: !!result.ocrUsed,
    warnings
  };

  return {
    success: true,
    fileName: baseName,
    fileExt: ext,
    fileType: result.fileType,
    engine: result.engine || 'native',
    fileSizeKB: (buffer.length / 1024).toFixed(1),
    charCount: finalText.length,
    pagesCount: result.pagesCount || null,
    sheetsCount: result.sheetsCount || null,
    slidesCount: result.slidesCount || null,
    isScannedDoc: !!result.isScannedDoc,
    text: finalText,
    markdown: finalText,
    rawText: result.rawText || finalText,
    images: finalImages,
    scannedPages: result.scannedPages || [],
    metadata,
    meta
  };
}

module.exports = {
  fixVietnameseFont,
  cleanAndFilterText,
  extractMetadataAndFacts,
  isGarbledOcrText,
  isScannedDocumentImage,
  detectImageTypeFromBuffer,
  getImageDimensions,
  saveExtractedImage,
  runPythonUniversalExtractor,
  extractImagesFromPdfBuffer,
  parseDocumentBuffer,
  parsePdf,
  parseDocx,
  parseExcel,
  parsePptx,
  parseZip
};
