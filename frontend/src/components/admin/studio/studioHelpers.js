export function escHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

export const ROLE_PERMISSIONS = {
  admin: ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'organization', 'feedback', 'welfare', 'users', 'audits', 'banners', 'settings'],
  editor: ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'feedback', 'welfare', 'settings'],
  contributor: ['dashboard', 'articles', 'ai-creator', 'documents', 'templates']
};

export const navSections = [
  {
    label: 'TỔNG QUAN',
    items: [
      { id: 'dashboard', label: 'Bảng Điều Hành', icon: 'fa-solid fa-gauge-high', color: '#38BDF8' }
    ]
  },
  {
    label: 'TRUYỀN THÔNG ĐA KÊNH',
    items: [
      { id: 'articles', label: 'Quản Lý Tin Tức', icon: 'fa-solid fa-newspaper', color: '#60A5FA' },
      { id: 'ai-creator', label: 'Soạn Thảo & Biên Tập', icon: 'fa-solid fa-wand-magic-sparkles', color: '#F59E0B', badge: 'CMS' },
      { id: 'schedule', label: 'Lịch Xuất Bản', icon: 'fa-solid fa-calendar-check', color: '#C084FC' },
      { id: 'documents', label: 'Kho Văn Bản', icon: 'fa-solid fa-folder-open', color: '#34D399' },
      { id: 'templates', label: 'Kho Biểu Mẫu', icon: 'fa-solid fa-file-word', color: '#0284C7', count: '5' }
    ]
  },
  {
    label: 'NGHIỆP VỤ CÔNG ĐOÀN',
    items: [
      { id: 'organization', label: 'Cơ Cấu Tổ Chức', icon: 'fa-solid fa-sitemap', color: '#0EA5E9' },
      { id: 'feedback', label: 'Hòm Thư Góp Ý', icon: 'fa-solid fa-envelope-open-text', color: '#EC4899' },
      { id: 'welfare', label: 'Quản Lý Phúc Lợi', icon: 'fa-solid fa-hand-holding-heart', color: '#F59E0B' },
      { id: 'users', label: 'Cán Bộ & Phân Quyền', icon: 'fa-solid fa-users-gear', color: '#F87171' },
      { id: 'audits', label: 'Nhật Ký Tác Nghiệp', icon: 'fa-solid fa-clock-rotate-left', color: '#A78BFA' },
      { id: 'banners', label: 'Quản Trị Banners', icon: 'fa-solid fa-images', color: '#F43F5E', count: '2' },
      { id: 'settings', label: 'Cấu Hình & Tiện Ích', icon: 'fa-solid fa-sliders', color: '#10B981' }
    ]
  }
];

export const navTitles = {
  dashboard: 'Bảng Điều Hành & Thống Kê',
  articles: 'Quản Lý Tin Tức & Bài Viết',
  'ai-creator': 'Soạn Thảo & Biên Tập',
  schedule: 'Lịch Xuất Bản Đa Kênh',
  documents: 'Kho Văn Bản Chỉ Đạo & Điều Hành',
  templates: 'Kho Biểu Mẫu Nghiệp Vụ Công Đoàn',
  feedback: 'Hòm Thư Góp Ý & Nguyện Vọng',
  organization: 'Quản Lý Cơ Cấu Tổ Chức & Cán Bộ',
  welfare: 'Quản Lý Văn Bản & Chính Sách Phúc Lợi',
  users: 'Cán Bộ & Phân Quyền',
  audits: 'Nhật Ký Tác Nghiệp Hệ Thống',
  banners: 'Quản Trị Banners & Slider Trình Chiếu Trang Chủ',
  settings: 'Cấu Hình Hệ Thống & Tiện Ích Động (Thông Báo Ticker, Liên Kết Ngoài, Chuyên Mục, Hotline)'
};
