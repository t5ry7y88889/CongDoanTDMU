/**
 * ============================================================================
 * SECTION-INDEXED DOCUMENT MODEL & TDMU DESIGN BLOCK BUILDERS
 * - Tach HTML CKEditor thanh danh sach khoi B1..Bn de AI doc toan bai khong cat cut
 * - Ap dung patch chinh xac theo blockId (khong bao gio String.replace truot)
 * - Sinh cac khoi bo cuc bao chi chuan DESIGN.md (#002855, #D97706, #F7F8FA)
 * ============================================================================
 */

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripTags(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tach HTML bai viet thanh cac khoi top-level co ID B1, B2, ...
 */
function parseHtmlToBlocks(bodyHtml) {
  const raw = String(bodyHtml || '').trim();
  if (!raw) return [];

  const blocks = [];
  const blockTags = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'blockquote', 'figure', 'table', 'div', 'section', 'hr']);

  let i = 0;
  const len = raw.length;
  let textStart = -1;

  const pushRawBlock = (htmlStr) => {
    const trimmed = htmlStr.trim();
    if (!trimmed) return;
    const tagMatch = trimmed.match(/^<([a-z0-9]+)/i);
    const tag = tagMatch ? tagMatch[1].toLowerCase() : 'p';
    const normalizedHtml = tagMatch ? trimmed : `<p>${trimmed}</p>`;
    const plain = stripTags(normalizedHtml);
    blocks.push({
      blockId: `B${blocks.length + 1}`,
      tag,
      preview: plain.slice(0, 140),
      charCount: plain.length,
      html: normalizedHtml
    });
  };

  while (i < len) {
    if (raw[i] === '<') {
      const openMatch = raw.slice(i).match(/^<([a-z0-9]+)(?:\s[^>]*)?(\/?)>/i);
      if (openMatch && blockTags.has(openMatch[1].toLowerCase())) {
        if (textStart !== -1) {
          pushRawBlock(raw.slice(textStart, i));
          textStart = -1;
        }
        const tagName = openMatch[1].toLowerCase();
        const selfClosing = openMatch[2] === '/' || tagName === 'hr';
        if (selfClosing) {
          pushRawBlock(openMatch[0]);
          i += openMatch[0].length;
          continue;
        }

        // Tim the dong tuong ung (ho tro nested cung tag)
        let depth = 1;
        let cursor = i + openMatch[0].length;
        const tagScanRe = new RegExp(`<(\\/?)${tagName}(?:\\s[^>]*)?>`, 'gi');
        tagScanRe.lastIndex = cursor;
        let m;
        let endIdx = len;
        while ((m = tagScanRe.exec(raw)) !== null) {
          if (m[1] === '/') {
            depth--;
            if (depth === 0) {
              endIdx = m.index + m[0].length;
              break;
            }
          } else if (!m[0].endsWith('/>')) {
            depth++;
          }
        }
        pushRawBlock(raw.slice(i, endIdx));
        i = endIdx;
        continue;
      }
    }

    if (textStart === -1 && !/\s/.test(raw[i])) {
      textStart = i;
    }
    i++;
  }

  if (textStart !== -1) {
    pushRawBlock(raw.slice(textStart));
  }

  return blocks;
}

function serializeBlocksToHtml(blocks) {
  return (Array.isArray(blocks) ? blocks : [])
    .map((b) => String(b.html || '').trim())
    .filter(Boolean)
    .join('\n');
}

function summarizeDocumentOutline(bodyHtml) {
  const blocks = parseHtmlToBlocks(bodyHtml);
  if (blocks.length === 0) return '(Bài viết hiện đang trống)';
  return blocks
    .map((b) => `${b.blockId} [${b.tag.toUpperCase()}]: ${b.preview || '(khối ảnh/bảng)'}`)
    .join('\n');
}

/**
 * Ap dung danh sach patch theo blockId (khong bao gio truot chuoi)
 * patches: [{ op: 'replace'|'insert_after'|'insert_before'|'delete'|'append'|'prepend', blockId?: 'B3', html?: '...' }]
 */
function applyBlockPatches(bodyHtml, patches = []) {
  const blocks = parseHtmlToBlocks(bodyHtml);
  const working = blocks.map((b) => ({ ...b }));
  const changes = [];

  for (const p of Array.isArray(patches) ? patches : []) {
    const op = String(p?.op || 'replace').toLowerCase();
    const targetId = String(p?.blockId || '').trim().toUpperCase();
    const newHtml = String(p?.html || '').trim();

    if (op === 'append' && newHtml) {
      working.push({ blockId: `NEW_${working.length + 1}`, tag: 'div', html: newHtml, preview: stripTags(newHtml).slice(0, 120) });
      changes.push({ blockId: 'END', op: 'append', beforePreview: '', afterPreview: stripTags(newHtml).slice(0, 120) });
      continue;
    }

    if (op === 'prepend' && newHtml) {
      working.unshift({ blockId: `NEW_0`, tag: 'div', html: newHtml, preview: stripTags(newHtml).slice(0, 120) });
      changes.push({ blockId: 'START', op: 'prepend', beforePreview: '', afterPreview: stripTags(newHtml).slice(0, 120) });
      continue;
    }

    const idx = working.findIndex((b) => b.blockId.toUpperCase() === targetId);
    if (idx === -1) continue;

    if (op === 'replace' && newHtml) {
      const beforePreview = working[idx].preview;
      working[idx] = { ...working[idx], html: newHtml, preview: stripTags(newHtml).slice(0, 120) };
      changes.push({ blockId: targetId, op: 'replace', beforePreview, afterPreview: stripTags(newHtml).slice(0, 120) });
    } else if (op === 'insert_after' && newHtml) {
      working.splice(idx + 1, 0, { blockId: `${targetId}_AFTER`, tag: 'div', html: newHtml, preview: stripTags(newHtml).slice(0, 120) });
      changes.push({ blockId: targetId, op: 'insert_after', beforePreview: working[idx].preview, afterPreview: stripTags(newHtml).slice(0, 120) });
    } else if (op === 'insert_before' && newHtml) {
      working.splice(idx, 0, { blockId: `${targetId}_BEFORE`, tag: 'div', html: newHtml, preview: stripTags(newHtml).slice(0, 120) });
      changes.push({ blockId: targetId, op: 'insert_before', beforePreview: working[idx + 1]?.preview || '', afterPreview: stripTags(newHtml).slice(0, 120) });
    } else if (op === 'delete') {
      const removed = working.splice(idx, 1)[0];
      changes.push({ blockId: targetId, op: 'delete', beforePreview: removed.preview, afterPreview: '' });
    }
  }

  return {
    nextHtml: serializeBlocksToHtml(working),
    appliedCount: changes.length,
    changes
  };
}

// ============================================================================
// 4 KHOI THIET KE BAO CHI CHUAN TDMU DESIGN.md
// ============================================================================

function buildQuoteBoxHtml({ speaker = '', role = '', quote = '' } = {}) {
  const cleanQuote = escapeHtml(quote);
  const attribution = [speaker, role].filter(Boolean).map(escapeHtml).join(' - ');
  return `<blockquote><p>“${cleanQuote}”</p>${attribution ? `<p><strong>${attribution}</strong></p>` : ''}</blockquote>`;
}

function buildPolicyBoxHtml({ title = 'Thông tin chính sách cần lưu ý', deadline = '', target = '', contact = '', steps = [] } = {}) {
  const items = [];
  if (target) items.push(`<li><strong>Đối tượng áp dụng:</strong> ${escapeHtml(target)}</li>`);
  if (deadline) items.push(`<li><strong>Thời hạn thực hiện:</strong> ${escapeHtml(deadline)}</li>`);
  if (Array.isArray(steps) && steps.length > 0) {
    steps.forEach((st, i) => {
      items.push(`<li><strong>Bước ${i + 1}:</strong> ${escapeHtml(st)}</li>`);
    });
  }
  if (contact) items.push(`<li><strong>Đầu mối liên hệ:</strong> ${escapeHtml(contact)}</li>`);
  return `<section class="tdmu-policy-box"><h3>${escapeHtml(title)}</h3><ul>${items.join('')}</ul></section>`;
}

function buildDataTableHtml({ caption = '', headers = [], rows = [] } = {}) {
  const headHtml = (headers || []).map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyHtml = (rows || [])
    .map((r) => `<tr>${(Array.isArray(r) ? r : []).map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');
  return `<figure class="table"><table>${caption ? `<caption>${escapeHtml(caption)}</caption>` : ''}${headHtml ? `<thead><tr>${headHtml}</tr></thead>` : ''}<tbody>${bodyHtml}</tbody></table></figure>`;
}

function buildPhotoPairHtml({ photos = [] } = {}) {
  const safePhotos = (Array.isArray(photos) ? photos : []).filter((p) => p && p.url).slice(0, 2);
  if (safePhotos.length === 0) return '';
  return safePhotos
    .map((p) => `<figure class="image"><img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.caption || 'Ảnh hoạt động Công đoàn TDMU')}" /><figcaption>${escapeHtml(p.caption || 'Hoạt động của Công đoàn Trường Đại học Thủ Dầu Một')}</figcaption></figure>`)
    .join('\n');
}

module.exports = {
  parseHtmlToBlocks,
  serializeBlocksToHtml,
  summarizeDocumentOutline,
  applyBlockPatches,
  buildQuoteBoxHtml,
  buildPolicyBoxHtml,
  buildDataTableHtml,
  buildPhotoPairHtml
};
