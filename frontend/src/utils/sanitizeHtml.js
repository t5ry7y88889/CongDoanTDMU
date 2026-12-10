import DOMPurify from 'dompurify';

const ALLOWED_URI_REGEXP = /^(?:(?:https?|mailto|tel):|\/|#|data:image\/(?:png|jpe?g|gif|webp);base64,)/i;

export function sanitizeHtml(dirtyHtml) {
  if (!dirtyHtml) return '';
  return DOMPurify.sanitize(String(dirtyHtml), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'srcdoc'],
    ALLOWED_URI_REGEXP
  });
}

export default sanitizeHtml;
