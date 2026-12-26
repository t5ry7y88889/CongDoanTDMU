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

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D"'.,:;!?()[\]\-\u2013\u2014]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNearDuplicate(blockText, referenceText) {
  const a = normalizeText(blockText);
  const b = normalizeText(referenceText);
  if (!a || !b || a.length < 18 || b.length < 18) return false;
  if (a === b || a.startsWith(b.slice(0, 60)) || b.startsWith(a.slice(0, 60))) return true;
  const wordsA = a.split(' ');
  const wordsB = new Set(b.split(' '));
  let overlap = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) overlap++;
  }
  return overlap / Math.max(wordsA.length, 1) >= 0.78 && Math.abs(a.length - b.length) / Math.max(a.length, b.length) < 0.35;
}

/**
 * Strips redundant leading H1/H2/H3 matching the article title and leading paragraph matching the summary/sapo
 * so neither the public article view nor the Studio editor shows doubled headlines or doubled leads.
 */
export function stripDuplicateLeadAndTitle(dirtyHtml, title = '', summary = '') {
  const clean = sanitizeHtml(dirtyHtml);
  if (!clean || typeof document === 'undefined') return clean;

  const container = document.createElement('div');
  container.innerHTML = clean;

  let removedHeading = false;
  let removedLead = false;

  for (let i = 0; i < 4; i++) {
    const first = container.firstElementChild;
    if (!first) break;
    const tag = first.tagName.toUpperCase();
    const text = (first.textContent || '').trim();

    if (!text && !first.querySelector('img, figure, table')) {
      first.remove();
      continue;
    }

    if (!removedHeading && ['H1', 'H2', 'H3'].includes(tag) && isNearDuplicate(text, title)) {
      first.remove();
      removedHeading = true;
      continue;
    }

    if (!removedLead && ['P', 'DIV', 'BLOCKQUOTE'].includes(tag) && !first.querySelector('img, figure') && isNearDuplicate(text, summary)) {
      first.remove();
      removedLead = true;
      continue;
    }

    break;
  }

  // Guarantee single semantic H1 on public article pages by demoting any remaining body H1 to H2
  container.querySelectorAll('h1').forEach((h1) => {
    const h2 = document.createElement('h2');
    for (const attr of h1.attributes) {
      h2.setAttribute(attr.name, attr.value);
    }
    h2.innerHTML = h1.innerHTML;
    h1.replaceWith(h2);
  });

  return container.innerHTML;
}

export default sanitizeHtml;
