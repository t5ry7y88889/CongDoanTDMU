import { escHtml } from '../studioHelpers';

export const EMPTY_EDITORIAL_BRIEF = {
  documentId: null,
  documentRef: '',
  eventName: '',
  eventDate: '',
  location: '',
  organizer: '',
  leaders: '',
  participants: '',
  resultsSummary: '',
  missingFields: [],
  timeline: [],
  preWriteChecks: null,
  styleExemplars: [],
  genre: 'tin_hoat_dong',
  editorNotes: ''
};

export function shouldRouteToFullAutopilot(prompt, currentHtml, capturedSelected, activeChannel) {
  if (activeChannel !== 'web' || capturedSelected) return false;
  const text = String(prompt || '').trim();
  if (!text) return false;

  // Never hijack surgical edits, partial additions, audits, or questions
  const hasSurgicalIntent = /(đoạn|câu|chỗ\s*này|phần\s*này|mở\s*bài|kết\s*bài|sapo|tiêu\s*đề|viết\s*lại|viết\s*thêm|bổ\s*sung|chỉnh|sửa|rút\s*gọn|ngắn\s*gọn|mở\s*rộng|kiểm\s*tra|kiểm\s*chứng|soát|có\s*sao\s*không|đúng\s*không|sai\s*không|gợi\s*ý|chèn|đổi\s*ảnh|thay\s*ảnh|xóa)/i.test(text);
  if (hasSurgicalIntent) return false;

  const plainBody = String(currentHtml || '').replace(/<[^>]*>/g, ' ').trim();
  const isBodyEmpty = plainBody.length < 20;

  if (isBodyEmpty) {
    return /^(viết|lập|tạo|bắt\s*đầu\s*viết|chấp\s*bút|tổng\s*hợp|soạn|generate|write)/i.test(text);
  }

  return /^(viết\s+(một\s+)?(toàn\s*bộ\s+)?(bài\s*(báo|viết|tin)|tin\s*bài)\s*(mới|hoàn\s*chỉnh|từ\s*đầu|từ\s*hồ\s*sơ)?|tạo\s+(một\s+)?bài\s*(báo|viết|tin)\s*(mới|hoàn\s*chỉnh)?|lập\s+bài\s*(báo|viết)|bắt\s*đầu\s*viết\s*(toàn\s*bài|bài\s*mới)|chấp\s*bút\s*(toàn\s*bài|bài\s*(báo|viết)\s*mới)|viết\s*toàn\s*bài)/i.test(text);
}

export function applyPhotoPlacementToHtml(currentHtml, { mode, blockId, imageUrl, caption }) {
  const safeCaption = caption || 'Hình ảnh hoạt động Công đoàn Trường Đại học Thủ Dầu Một';
  const figureHtml = `<figure class="image"><img src="${escHtml(imageUrl)}" alt="${escHtml(safeCaption)}" /><figcaption>${escHtml(safeCaption)}</figcaption></figure>`;
  if (typeof window === 'undefined' || !window.DOMParser) {
    return `${currentHtml || ''}\n${figureHtml}`;
  }
  const parser = new window.DOMParser();
  const doc = parser.parseFromString(currentHtml || '', 'text/html');
  const children = Array.from(doc.body.children);
  const parseBlockIndex = (rawId) => {
    if (!rawId) return -1;
    const match = String(rawId).match(/(\d+)/);
    return match ? Math.max(0, Number(match[1]) - 1) : -1;
  };
  const targetIdx = parseBlockIndex(blockId);

  const wrapper = doc.createElement('div');
  wrapper.innerHTML = figureHtml;
  const newFigure = wrapper.firstElementChild;

  if (mode === 'swap_block') {
    let targetEl = (targetIdx >= 0 && children[targetIdx]) ? children[targetIdx] : null;
    if (!targetEl) {
      targetEl = doc.body.querySelector('figure, img');
    }
    if (targetEl) {
      if (targetEl.tagName === 'IMG' && targetEl.parentElement?.tagName === 'FIGURE') {
        targetEl.parentElement.replaceWith(newFigure);
      } else {
        targetEl.replaceWith(newFigure);
      }
      return doc.body.innerHTML;
    }
    doc.body.appendChild(newFigure);
    return doc.body.innerHTML;
  }

  // insert_after
  if (targetIdx >= 0 && children[targetIdx]) {
    children[targetIdx].insertAdjacentElement('afterend', newFigure);
    return doc.body.innerHTML;
  }
  doc.body.appendChild(newFigure);
  return doc.body.innerHTML;
}

export function normalizeNavTab(raw) {
  const clean = String(raw || '').replace(/^#/, '').trim();
  return clean === 'schedules' ? 'schedule' : clean;
}
