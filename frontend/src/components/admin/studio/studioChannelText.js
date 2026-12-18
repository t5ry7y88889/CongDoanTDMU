// Pure text builders for Facebook / Zalo channel content. No React, no side effects.

export function getPublicArticleUrl(articleId) {
  const origin = window.location.origin;
  return articleId ? `${origin}/bai-viet?id=${articleId}` : `${origin}/tin-tuc`;
}

function toAbsoluteUrl(url) {
  if (!url) return '';
  if (url.startsWith('http') || url.startsWith('data:')) return url;
  return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function getDocumentFiles(attachedFiles) {
  return (attachedFiles || []).filter((f) => f.type !== 'image');
}

export function buildDocLinkList(attachedFiles) {
  return getDocumentFiles(attachedFiles)
    .map((f) => {
      const fileUrl = f.url || `/api/documents/download/${f.id || encodeURIComponent(f.name)}`;
      return `• ${f.name}: ${toAbsoluteUrl(fileUrl)}`;
    })
    .join('\n');
}

export function buildArticleLinkSnippet(target, articleId) {
  const url = getPublicArticleUrl(articleId);
  return target === 'fb'
    ? `\n\nĐọc toàn văn bài viết tại: ${url}`
    : `\n\n*Đọc toàn văn bài viết tại:*\n${url}`;
}

export function buildDocLinksSnippet(target, attachedFiles) {
  const links = buildDocLinkList(attachedFiles);
  if (!links) return '';
  return target === 'fb'
    ? `\n\nTÀI LIỆU / VĂN BẢN ĐÍNH KÈM:\n${links}`
    : `\n\n*TÀI LIỆU HƯỚNG DẪN / BIỂU MẪU ĐÍNH KÈM:*\n${links}`;
}

export function buildPhotoLinksSnippet(eventPhotos, limit = 5) {
  const links = (eventPhotos || [])
    .slice(0, limit)
    .map((p, i) => `Ảnh ${i + 1}${p.caption ? ` (${p.caption})` : ''}: ${toAbsoluteUrl(p.url)}`)
    .join('\n');
  return links ? `\n\nALBUM HÌNH ẢNH SỰ KIỆN:\n${links}` : '';
}

function summarize({ sapo, bodyHtml }, maxLen) {
  if (sapo && sapo.trim()) return sapo.trim();
  if (!bodyHtml) return '';
  return bodyHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildFacebookPost({ title, sapo, bodyHtml, articleId, attachedFiles, eventPhotos }) {
  const cleanTitle = (title || 'Bản tin hoạt động Công đoàn TDMU').toUpperCase();
  const summary = summarize({ sapo, bodyHtml }, 240);
  const links = buildDocLinkList(attachedFiles);
  const docSection = links ? `\n\nTÀI LIỆU ĐÍNH KÈM:\n${links}` : '';
  const photoCount = (eventPhotos || []).length;
  const photoNotice = photoCount > 0 ? `\n\n(Album ${Math.min(photoCount, 4)} ảnh hoạt động đính kèm bên dưới)` : '';
  return `[TIN HOẠT ĐỘNG CÔNG ĐOÀN TDMU]\n\n${cleanTitle}\n\n${summary}\n\nKính mời quý Thầy/Cô và Đoàn viên xem toàn văn tại:\n${getPublicArticleUrl(articleId)}${docSection}${photoNotice}\n\n#CongDoanTDMU #HoatDongDoanVien`;
}

export function buildZaloMessage({ title, sapo, bodyHtml, articleId, attachedFiles }) {
  const cleanTitle = title || 'Thông báo hoạt động Công đoàn';
  const summary = summarize({ sapo, bodyHtml }, 200);
  const links = buildDocLinkList(attachedFiles);
  const docSection = links ? `\n\n*TÀI LIỆU HƯỚNG DẪN / BIỂU MẪU:*\n${links}` : '';
  return `*THÔNG BÁO TỪ CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT*\n\nVề việc: *${cleanTitle}*\n\n${summary}\n\n*Đọc toàn văn bài viết tại Cổng thông tin:*\n${getPublicArticleUrl(articleId)}${docSection}\n\nTrân trọng thông báo.\nBan Thường vụ Công đoàn Trường`;
}
