const fs = require('fs');
const path = require('path');

const PUBLIC_ROOT = path.join(__dirname, '../../public');

/**
 * Trả về đường dẫn ảnh thu nhỏ (/uploads/thumbs/*.jpg hoặc /images/thumbs/*.jpg)
 * nếu đã được tạo sẵn trên đĩa; fallback an toàn về URL gốc nếu chưa có.
 */
function resolveThumbUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  if (/^(https?:|data:|blob:)/i.test(rawUrl)) return rawUrl;

  const clean = rawUrl.split('?')[0].replace(/\\/g, '/');
  const normalized = clean.startsWith('/') ? clean : '/' + clean;

  if (normalized.startsWith('/uploads/') && !normalized.startsWith('/uploads/thumbs/')) {
    const file = path.basename(normalized);
    const stem = file.replace(/\.[^.]+$/, '');
    const thumbAbs = path.join(PUBLIC_ROOT, 'uploads', 'thumbs', `${stem}.jpg`);
    if (fs.existsSync(thumbAbs)) {
      return `/uploads/thumbs/${stem}.jpg`;
    }
  }

  if (normalized.startsWith('/images/') && !normalized.startsWith('/images/thumbs/')) {
    const file = path.basename(normalized);
    const stem = file.replace(/\.[^.]+$/, '');
    const thumbAbs = path.join(PUBLIC_ROOT, 'images', 'thumbs', `${stem}.jpg`);
    if (fs.existsSync(thumbAbs)) {
      return `/images/thumbs/${stem}.jpg`;
    }
  }

  return rawUrl;
}

module.exports = { resolveThumbUrl };
