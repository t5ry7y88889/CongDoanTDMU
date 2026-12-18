/**
 * Shared File Upload Validation & Safe Download Path Utilities
 * Prevents Stored XSS via fake/executable document uploads and Path Traversal on download.
 */

const path = require('path');

const ALLOWED_DOC_EXTS = new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt']);
const MAX_DOC_BYTES = 15 * 1024 * 1024; // 15MB
const PUBLIC_ROOT = path.resolve(__dirname, '../../public');

function sanitizeBaseName(fileName, ext) {
  const rawBase = path.basename(fileName || 'document', ext || path.extname(fileName || ''));
  const cleaned = rawBase.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^[._-]+|[._-]+$/g, '');
  return cleaned || 'document';
}

function matchesMagicBytes(ext, buffer) {
  if (!buffer || buffer.length === 0) return false;
  if (ext === '.pdf') {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.docx' || ext === '.xlsx' || ext === '.pptx') {
    return buffer.length >= 4
      && buffer[0] === 0x50
      && buffer[1] === 0x4b
      && buffer[2] === 0x03
      && buffer[3] === 0x04;
  }
  if (ext === '.doc' || ext === '.xls' || ext === '.ppt') {
    return buffer.length >= 4
      && buffer[0] === 0xd0
      && buffer[1] === 0xcf
      && buffer[2] === 0x11
      && buffer[3] === 0xe0;
  }
  return true;
}

/**
 * Validates base64-encoded document upload: MIME header, size limit, extension allowlist, and magic bytes.
 */
function validateAndDecodeDocumentBase64(fileBase64, fileName) {
  if (!fileBase64 || typeof fileBase64 !== 'string') {
    return { ok: false, status: 400, error: 'Dữ liệu tệp tải lên không hợp lệ.' };
  }

  const ext = path.extname(String(fileName || '')).toLowerCase();
  if (!ALLOWED_DOC_EXTS.has(ext)) {
    return {
      ok: false,
      status: 400,
      error: `Định dạng tệp không được hỗ trợ (${ext || 'không rõ'}). Chỉ chấp nhận PDF, Word, Excel, PowerPoint, TXT.`
    };
  }

  let cleanBase64 = fileBase64.trim();
  const dataUrlMatch = cleanBase64.match(/^data:([^;]+);base64,(.*)$/is);
  if (dataUrlMatch) {
    const mimeHeader = dataUrlMatch[1].toLowerCase();
    const isBlockedMime = /html|svg|javascript/.test(mimeHeader)
      || (/xml/.test(mimeHeader) && !/officedocument/.test(mimeHeader));
    if (isBlockedMime) {
      return {
        ok: false,
        status: 400,
        error: 'Loại tệp chứa nội dung script/markup không an toàn và đã bị từ chối.'
      };
    }
    cleanBase64 = dataUrlMatch[2];
  } else {
    cleanBase64 = cleanBase64.replace(/^data:.*?;base64,/, '');
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (!buffer || buffer.length === 0) {
    return { ok: false, status: 400, error: 'Nội dung tệp rỗng hoặc không giải mã được.' };
  }
  if (buffer.length > MAX_DOC_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Dung lượng tệp vượt quá giới hạn tối đa 15 MB.'
    };
  }

  if (!matchesMagicBytes(ext, buffer)) {
    return {
      ok: false,
      status: 400,
      error: `Chữ ký nhị phân của tệp không khớp với định dạng ${ext}.`
    };
  }

  return {
    ok: true,
    buffer,
    ext,
    safeBaseName: sanitizeBaseName(fileName, ext)
  };
}

/**
 * Resolves a relative file path inside public/<allowedSubdir> safely, blocking path traversal.
 */
function resolveSafePublicFile(rawRelativePath, allowedSubdir) {
  if (!rawRelativePath || typeof rawRelativePath !== 'string' || !allowedSubdir) {
    return null;
  }
  const cleaned = rawRelativePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!cleaned) return null;

  const allowedRoot = path.resolve(PUBLIC_ROOT, allowedSubdir);
  const resolved = path.resolve(PUBLIC_ROOT, cleaned);
  if (!resolved.startsWith(allowedRoot + path.sep)) {
    return null;
  }
  return resolved;
}

module.exports = {
  ALLOWED_DOC_EXTS,
  MAX_DOC_BYTES,
  validateAndDecodeDocumentBase64,
  resolveSafePublicFile
};
