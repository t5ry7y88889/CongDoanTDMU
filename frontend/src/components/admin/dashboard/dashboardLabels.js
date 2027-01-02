export const STATUS_META = {
  published: { label: 'Đã xuất bản', tone: 'success', color: '#15803D', bg: '#F0FDF4' },
  approved: { label: 'Đã duyệt', tone: 'info', color: '#0F3D6E', bg: '#EAF2FB' },
  pending_review: { label: 'Chờ duyệt', tone: 'info', color: '#154E8A', bg: '#EAF2FB' },
  requires_revision: { label: 'Cần sửa', tone: 'danger', color: '#B91C1C', bg: '#FEF2F2' },
  draft: { label: 'Bản nháp', tone: 'neutral', color: '#334155', bg: '#F1F5F9' }
};

const AUDIT_ACTION_LABELS = {
  created: 'Tạo mới',
  create: 'Tạo mới',
  updated: 'Cập nhật',
  update: 'Cập nhật',
  deleted: 'Xóa bản ghi',
  delete: 'Xóa bản ghi',
  purged: 'Xóa vĩnh viễn',
  purge: 'Xóa vĩnh viễn',
  restored: 'Khôi phục bản ghi',
  restore: 'Khôi phục bản ghi',
  archived: 'Lưu trữ',
  submitted_for_review: 'Gửi chờ thẩm định',
  approved: 'Phê duyệt',
  published: 'Xuất bản',
  scheduled: 'Lên lịch xuất bản',
  cancelled: 'Hủy lịch xuất bản',
  requires_revision: 'Yêu cầu chỉnh sửa',
  rejected: 'Từ chối duyệt',
  replied: 'Phản hồi góp ý',
  login: 'Đăng nhập',
  logout: 'Đăng xuất',
  status_changed: 'Đổi trạng thái',
  password_changed: 'Đổi mật khẩu',
  role_changed: 'Phân quyền cán bộ',
  uploaded: 'Tải lên tệp',
  exported: 'Xuất dữ liệu',
  reindexed: 'Đồng bộ kho tri thức'
};

const TASK_TYPE_LABELS = {
  draft: 'Soạn thảo',
  rewrite: 'Biên tập lại',
  summarize: 'Tóm tắt',
  chat: 'Hỏi đáp trợ lý',
  'chat-stream': 'Hỏi đáp trực tuyến',
  'agent-chat': 'Trợ lý tòa soạn',
  social: 'Chuyển thể mạng xã hội',
  'social-post': 'Bài đăng mạng xã hội',
  repurpose: 'Chuyển thể đa kênh',
  title: 'Gợi ý tiêu đề',
  proofread: 'Soát lỗi chính tả',
  review: 'Thẩm định bài viết',
  seo: 'Tối ưu hiển thị',
  generate: 'Khởi tạo bài viết',
  'generate-image': 'Tạo ảnh minh họa',
  'generate-from-facts': 'Viết bài từ dữ liệu',
  'image-prompt-generator': 'Gợi ý mô tả ảnh',
  'event-plan-generator': 'Lập kế hoạch sự kiện',
  'quality-check': 'Đánh giá chất lượng',
  'floating-command': 'Lệnh biên tập nhanh',
  'inline-edit': 'Chỉnh sửa đoạn văn',
  'knowledge/reindex': 'Đồng bộ kho tri thức',
  'knowledge/search': 'Tra cứu kho tri thức',
  'upload-and-parse': 'Đọc tài liệu tải lên',
  'extract-for-studio': 'Trích xuất tư liệu',
  'extract-facts': 'Trích xuất sự kiện',
  'editorial-plan': 'Lập dàn ý biên tập',
  'prepare-editorial-brief': 'Lập hồ sơ biên tập',
  'passage-audit': 'Kiểm chứng đoạn văn',
  'fact-check-audit': 'Kiểm chứng thông tin',
  'compliance-check': 'Kiểm tra thể loại',
  'media-match': 'Ghép ảnh minh họa',
  'media-search': 'Tìm kiếm ảnh thư viện',
  'style-exemplars': 'Mẫu văn phong chuẩn',
  'package-stream': 'Xuất bản gói đa kênh',
  'package-generator': 'Tạo gói nội dung đa kênh',
  'studio-package': 'Đóng gói bài đa kênh',
  'vision-caption': 'Mô tả ảnh tự động',
  'autopilot-generate': 'Soạn thảo tự động',
  'export/word': 'Xuất tệp Word',
  'export/pdf': 'Xuất tệp PDF'
};

const PROVIDER_LABELS = {
  system: 'Hệ thống',
  gemini: 'Google Gemini',
  groq: 'Groq AI',
  cloudflare: 'Cloudflare AI'
};

const AI_STATUS_LABELS = {
  success: 'Thành công',
  error: 'Lỗi',
  timeout: 'Quá thời gian',
  rate_limited: 'Giới hạn tần suất'
};

const ENTITY_PREFIX_LABELS = {
  article: 'Bài viết',
  document: 'Văn bản',
  template: 'Biểu mẫu',
  welfare: 'Phúc lợi',
  feedback: 'Thư góp ý',
  user: 'Tài khoản',
  banner: 'Ảnh bìa',
  category: 'Chuyên mục',
  notice: 'Thông báo',
  cadre: 'Cán bộ',
  unit: 'Tổ công đoàn',
  setting: 'Cấu hình'
};

export const formatTaskTypeLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  if (!key || key === 'unknown') return 'Tác vụ biên tập';
  return TASK_TYPE_LABELS[key] || 'Tác vụ biên tập khác';
};

export const formatProviderLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return 'Hệ thống';
  if (PROVIDER_LABELS[key]) return PROVIDER_LABELS[key];
  if (key.includes('gemini')) return PROVIDER_LABELS.gemini;
  if (key.includes('groq')) return PROVIDER_LABELS.groq;
  if (key.includes('cloudflare')) return PROVIDER_LABELS.cloudflare;
  return 'Hệ thống';
};

export const formatAiStatusLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  return AI_STATUS_LABELS[key] || 'Đang xử lý';
};

export const formatAuditActionLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return 'Thao tác quản trị';
  return AUDIT_ACTION_LABELS[key] || 'Thao tác quản trị';
};

export const formatAuditTarget = (raw) => {
  if (!raw) return '';
  const str = String(raw).trim();
  const match = str.match(/^([a-z_]+)\s*(#.*)?$/i);
  if (match) {
    const label = ENTITY_PREFIX_LABELS[match[1].toLowerCase()];
    if (label) return `${label}${match[2] ? ` ${match[2]}` : ''}`;
  }
  return str;
};

export const formatAuditTime = (raw) => {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const formatShortDate = (raw) => {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export const formatNumber = (n) => (Number(n) || 0).toLocaleString('vi-VN');

export const formatCompactViews = (n) => {
  const num = Number(n) || 0;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(num);
};

export const monoStyle = {
  fontFamily: 'var(--font-mono)',
  fontSize: '12px',
  fontVariantNumeric: 'tabular-nums'
};
