export function escHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let messageSeq = 0;
// Monotonic id for chat messages; lives outside components so render stays pure.
export function createMessageId() {
  messageSeq += 1;
  return Date.now() * 1000 + (messageSeq % 1000);
}

export function nowTimeLabel() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Imperative bridge to CKEditor (setData) with a plain-DOM fallback.
export function setEditorContent(editor, html) {
  if (!editor) return;
  if (typeof editor.setHTML === 'function') editor.setHTML(html);
  else if (typeof editor.setData === 'function') editor.setData(html);
  else editor.innerHTML = html;
}

export function getEditorContent(editor, fallback = '') {
  if (!editor) return fallback;
  if (typeof editor.getData === 'function') return editor.getData();
  return editor.innerHTML || fallback;
}

export function autoResizeTextarea(el, minHeight) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
}

// Reads a text/event-stream body and calls onEvent for every parsed `data:` JSON line.
export async function readSseStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: !done });
    else if (done) buffer += decoder.decode();
    const lines = buffer.split('\n');
    buffer = done ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      let ev;
      try { ev = JSON.parse(line.slice(6)); } catch { continue; }
      try { onEvent(ev); } catch (err) { console.warn('[SSE] handler error:', err); }
    }
    if (done) break;
  }
}

export async function readAsDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = e => res(e.target.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export async function requestVisionCaption({ imageUrl, fileName, context }) {
  const isDataUri = typeof imageUrl === 'string' && imageUrl.startsWith('data:');
  const res = await fetch('/api/ai/vision-caption', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: isDataUri ? imageUrl : '',
      photoUrl: isDataUri ? '' : imageUrl,
      fileName,
      context: context || 'Công đoàn Trường Đại học Thủ Dầu Một',
      apiKey: localStorage.getItem('gemini_custom_api_key') || '',
      groqApiKey: localStorage.getItem('groq_custom_api_key') || ''
    })
  });
  let data = {};
  try {
    data = await res.json();
  } catch { /* ignore non-JSON body */ }
  if (!res.ok || !data.success || !data.caption) {
    throw new Error(data.error || `AI Vision lỗi HTTP ${res.status}`);
  }
  return data.caption;
}

export async function getFilesFromDataTransferItems(items) {
  const fileList = [];
  const queue = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.webkitGetAsEntry) {
      const entry = item.webkitGetAsEntry();
      if (entry) queue.push(entry);
    } else if (item.kind === 'file') {
      const f = item.getAsFile();
      if (f) fileList.push(f);
    }
  }
  async function traverse(entry) {
    if (!entry) return;
    if (entry.isFile) {
      try {
        const file = await new Promise((res, rej) => entry.file(res, rej));
        if (!file.name.startsWith('.') && !file.name.startsWith('~$') && file.name !== 'Thumbs.db') fileList.push(file);
      } catch { /* skip unreadable file */ }
    } else if (entry.isDirectory) {
      const dr = entry.createReader();
      const readE = () => new Promise((res, rej) => dr.readEntries(res, rej));
      try {
        let es = await readE();
        while (es && es.length > 0) {
          for (const ch of es) await traverse(ch);
          es = await readE();
        }
      } catch { /* skip unreadable folder */ }
    }
  }
  for (const e of queue) await traverse(e);
  return fileList;
}

export const ROLE_LABELS = {
  admin: 'Quản trị viên',
  editor: 'Biên tập viên',
  moderator: 'Kiểm duyệt viên',
  branch_leader: 'Tổ trưởng Công đoàn',
  contributor: 'Cộng tác viên'
};

export function getRoleLabel(role, fallback = 'Cộng tác viên') {
  const key = String(role || '').trim().toLowerCase();
  return ROLE_LABELS[key] || fallback;
}

export const ROLE_PERMISSIONS = {
  admin: ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'organization', 'feedback', 'welfare', 'users', 'audits', 'banners', 'settings'],
  editor: ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'feedback', 'welfare', 'settings'],
  moderator: ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'feedback', 'welfare'],
  branch_leader: ['dashboard', 'articles', 'ai-creator', 'documents', 'templates', 'feedback', 'welfare'],
  contributor: ['dashboard', 'articles', 'ai-creator', 'documents', 'templates']
};

export const navSections = [
  {
    label: 'Tổng quan',
    items: [
      { id: 'dashboard', label: 'Bảng điều hành', icon: 'fa-solid fa-gauge-high' }
    ]
  },
  {
    label: 'Truyền thông & Nội dung',
    items: [
      { id: 'articles', label: 'Tin tức & lịch đăng', icon: 'fa-solid fa-newspaper' },
      { id: 'ai-creator', label: 'Soạn thảo & biên tập', icon: 'fa-solid fa-pen-nib' },
      { id: 'documents', label: 'Văn bản & biểu mẫu', icon: 'fa-solid fa-folder-open' }
    ]
  },
  {
    label: 'Nghiệp vụ Công đoàn',
    items: [
      { id: 'organization', label: 'Cơ cấu tổ chức', icon: 'fa-solid fa-sitemap' },
      { id: 'feedback', label: 'Hòm thư góp ý', icon: 'fa-solid fa-envelope-open-text' },
      { id: 'welfare', label: 'Phúc lợi đoàn viên', icon: 'fa-solid fa-hand-holding-heart' }
    ]
  },
  {
    label: 'Quản trị hệ thống',
    items: [
      { id: 'settings', label: 'Trang chủ & cấu hình', icon: 'fa-solid fa-sliders' },
      { id: 'users', label: 'Tài khoản & nhật ký', icon: 'fa-solid fa-users-gear' }
    ]
  }
];

export const navTitles = {
  dashboard: 'Bảng điều hành',
  articles: 'Tin tức & lịch xuất bản',
  'ai-creator': 'Soạn thảo & biên tập',
  schedule: 'Tin tức & lịch xuất bản',
  documents: 'Văn bản & biểu mẫu',
  templates: 'Văn bản & biểu mẫu',
  feedback: 'Hòm thư góp ý',
  organization: 'Cơ cấu tổ chức',
  welfare: 'Phúc lợi đoàn viên',
  users: 'Tài khoản & nhật ký',
  audits: 'Tài khoản & nhật ký',
  banners: 'Trang chủ & cấu hình',
  settings: 'Trang chủ & cấu hình'
};
