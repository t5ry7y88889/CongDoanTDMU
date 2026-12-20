const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fixVietnameseFont } = require('../services/dichVuDocTaiLieu.service');

/**
 * Đọc Gemini API Key hợp lệ: ưu tiên khóa client truyền vào (> 20 ký tự),
 * fallback về process.env.GEMINI_API_KEY.
 */
function getValidGeminiKey(clientKey) {
  if (clientKey && typeof clientKey === 'string') {
    const k = clientKey.trim();
    if (k.length > 20) return k;
  }
  return process.env.GEMINI_API_KEY || '';
}

/**
 * Đọc Groq API Key hợp lệ (bắt đầu bằng gsk_ và > 20 ký tự),
 * fallback về process.env.GROQ_API_KEY.
 */
function getValidGroqKey(clientKey) {
  if (clientKey && typeof clientKey === 'string') {
    const k = clientKey.trim();
    if (k.startsWith('gsk_') && k.length > 20) return k;
  }
  return process.env.GROQ_API_KEY || '';
}

function sanitizeAndNormalizeFactSheet(rawFactSheet) {
  const factObj = (rawFactSheet && typeof rawFactSheet === 'object') ? { ...rawFactSheet } : {};
  const cleanStr = (v) => (typeof v === 'string' && v.trim() && v.toLowerCase() !== 'null' && v.toLowerCase() !== 'undefined') ? v.trim() : '';
  return {
    eventName: cleanStr(factObj.eventName),
    eventDate: cleanStr(factObj.eventDate),
    eventTime: cleanStr(factObj.eventTime),
    location: cleanStr(factObj.location),
    organizer: cleanStr(factObj.organizer),
    delegates: cleanStr(factObj.delegates),
    attendeesCount: cleanStr(factObj.attendeesCount),
    budgetOrGifts: cleanStr(factObj.budgetOrGifts),
    keyActivities: Array.isArray(factObj.keyActivities)
      ? factObj.keyActivities
      : (cleanStr(factObj.keyActivities) ? [cleanStr(factObj.keyActivities)] : []),
    significance: cleanStr(factObj.significance),
    quotes: cleanStr(factObj.quotes)
  };
}

function eliminateBulletPoints(html) {
  if (!html || typeof html !== 'string') return '';
  return html.replace(/^[•\-*]\s+/gm, '');
}

/**
 * Chuẩn hóa HTML bài báo sang chuẩn CKEditor 5:
 * - Đảm bảo <figure class="image"> và <figcaption> chứa chú thích ảnh thật
 * - Khử trùng lặp chú thích ảnh bị văng ra thẻ <p> bên dưới
 * - Khử các mẫu câu AI sáo rỗng và bổ sung chữ ký xuất bản BBT
 */
function normalizeArticleHtml(html) {
  if (!html || typeof html !== 'string') return '';
  let res = html;

  res = res.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '');
  res = res.replace(/<figure[^>]*class=["'][^"']*journalism-figure[^"']*["'][^>]*>/gi, '<figure class="image">');
  res = res.replace(/<figure(?![^>]*class=)[^>]*>/gi, '<figure class="image">');

  res = res.replace(
    /<figure([^>]*)>([\s\S]*?)<img([^>]+)>([\s\S]*?)(?:<figcaption>([\s\S]*?)<\/figcaption>)?([\s\S]*?)<\/figure>\s*(?:<p[^>]*>(?:<em>)?(Toàn cảnh[\s\S]*?|Hình ảnh[\s\S]*?|Ảnh:?[\s\S]*?|Quang cảnh[\s\S]*?|Tọa đàm[\s\S]*?|Buổi[\s\S]*?|Đồng chí[\s\S]*?)(?:<\/em>)?<\/p>)/gi,
    (match, _figAttrs, preImg, imgAttrs, _postImg, existingCaption, _postCap, pCaption) => {
      const finalCaption = (existingCaption && existingCaption.trim().length > 3)
        ? existingCaption.trim()
        : (pCaption ? pCaption.replace(/<[^>]*>/g, '').trim() : '');
      const altMatch = imgAttrs.match(/alt=["']([^"']*)["']/i);
      const altText = altMatch ? altMatch[1] : finalCaption;
      const cleanImgAttrs = imgAttrs.replace(/alt=["'][^"']*["']/i, '').trim();
      return `<figure class="image">${preImg}<img ${cleanImgAttrs} alt="${altText}" />${finalCaption ? `<figcaption>${finalCaption}</figcaption>` : ''}</figure>`;
    }
  );

  res = res.replace(
    /(<figure class="image">[\s\S]*?<figcaption>([\s\S]*?)<\/figcaption><\/figure>)\s*<p[^>]*>([\s\S]*?)<\/p>/gi,
    (match, figureHtml, capText, pText) => {
      const cleanCap = capText.replace(/<[^>]*>/g, '').trim().toLowerCase();
      const cleanP = pText.replace(/<[^>]*>/g, '').trim().toLowerCase();
      if (cleanCap && (cleanP === cleanCap || cleanP.includes(cleanCap) || cleanCap.includes(cleanP))) {
        return figureHtml;
      }
      return match;
    }
  );

  res = res.replace(/<blockquote>\s*<p>\s*["“]?Tổ chức Công đoàn Trường Đại học Thủ Dầu Một cam kết[\s\S]*?<\/blockquote>/gi, '');
  res = res.replace(/<p>\s*(?:Trong không khí (?:trang trọng|hân hoan|sôi nổi|ấm áp|phấn khởi)[^.,;:]{0,60}[,;:]\s*)+/gi, '<p>');
  res = res.replace(/<p>\s*(?:Không chỉ dừng lại ở đó|Có thể khẳng định rằng|Có thể nói rằng|Là minh chứng rõ nét cho|Hứa hẹn sẽ mang lại|Bước tiến vượt bậc|Đánh dấu bước ngoặt quan trọng)[,:]?\s*/gi, '<p>');
  res = res.replace(/<p>\s*(?:Tóm lại|Nhìn chung|Có thể thấy|Tựu trung lại)[,:]?\s*/gi, '<p>');

  if (!res.includes('BBT') && !res.includes('Ban Biên tập') && !res.includes('Ban Truyền thông')) {
    res += '\n<div style="text-align: right; margin-top: 24px;"><p><strong>BBT</strong></p></div>';
  }

  return res;
}

function persistBase64Photo(p) {
  if (!p || !p.url) return { url: '', caption: 'Hình ảnh sự kiện' };
  if (typeof p.url === 'string' && p.url.startsWith('data:image/')) {
    try {
      const matches = p.url.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
      const ext = matches ? (matches[1] === 'jpeg' ? 'jpg' : matches[1]) : 'png';
      const base64Data = matches ? matches[2] : p.url.replace(/^data:.*?;base64,/, '');
      const buf = Buffer.from(base64Data, 'base64');
      const hash = crypto.createHash('md5').update(buf).digest('hex').slice(0, 16);
      const filename = `studio_photo_${hash}.${ext}`;

      const uploadDir = path.join(__dirname, '../../public/uploads');
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
      const target = path.join(uploadDir, filename);
      if (!fs.existsSync(target)) {
        fs.writeFileSync(target, buf);
      }

      // Register persisted photo into dbo.MEDIA_ASSETS (fire-and-forget safe)
      try {
        const { registerMediaAsset, computeSha256 } = require('../services/mediaAssets.service');
        const mimeMap = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
        registerMediaAsset({
          fileName: filename,
          objectKey: `/uploads/${filename}`,
          mimeType: mimeMap[ext] || 'image/jpeg',
          sizeBytes: buf.length,
          sha256Hash: computeSha256(buf)
        }).catch(() => {});
      } catch {}

      return { ...p, url: `/uploads/${filename}` };
    } catch (e) {
      console.warn('[Photo Persist Error]:', e.message);
      return p;
    }
  }
  return p;
}

function isMachineGeneratedCaption(cap) {
  if (!cap) return true;
  const s = String(cap).trim().replace(/\.[a-zA-Z0-9]{2,5}$/, '');
  if (s.length < 4) return true;
  if (/^[0-9_a-fA-F-]{8,}$/.test(s)) return true;
  if (/^\d{8,}/.test(s)) return true;
  if (/^(img|dsc|photo|image|pic|screenshot|zalo|fb|facebook|capture|media|file|unnamed)[\d_-]/i.test(s)) return true;
  if (/^\d+_[a-zA-Z0-9_]+$/.test(s)) return true;
  if (s.includes('1789')) return true;
  if (!/[a-zA-Z\u00C0-\u1EF9]/.test(s)) return true;
  return false;
}

function resolveJournalisticPhotoCaption(photo, _index = 0, eventTitle = '', genre = '') {
  let cap = (typeof photo === 'string'
    ? photo
    : (photo?.caption || photo?.title || photo?.name || photo?.fileName || '')).trim();
  cap = cap.replace(/\.[a-zA-Z0-9]{2,5}$/, '').trim();

  if (!isMachineGeneratedCaption(cap) && cap.length >= 6) {
    return fixVietnameseFont(cap);
  }

  const cleanContext = (eventTitle || genre || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (cleanContext) {
    return fixVietnameseFont(`Hình ảnh hoạt động ghi nhận tại ${cleanContext.slice(0, 80)}`);
  }
  return 'Hình ảnh hoạt động Công đoàn Trường Đại học Thủ Dầu Một';
}

module.exports = {
  getValidGeminiKey,
  getValidGroqKey,
  sanitizeAndNormalizeFactSheet,
  eliminateBulletPoints,
  normalizeArticleHtml,
  persistBase64Photo,
  isMachineGeneratedCaption,
  resolveJournalisticPhotoCaption
};
