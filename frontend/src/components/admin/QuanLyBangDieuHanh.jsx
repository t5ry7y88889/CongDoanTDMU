import React, { useState, useEffect, useCallback } from 'react';

const STATUS_META = {
  published: { label: 'Đã xuất bản', color: '#15803D', bg: '#F0FDF4' },
  approved: { label: 'Đã duyệt', color: '#0D3B6E', bg: '#F1F5F9' },
  pending_review: { label: 'Chờ duyệt', color: '#165699', bg: '#EDF4FC' },
  requires_revision: { label: 'Cần sửa', color: '#B91C1C', bg: '#FEF2F2' },
  draft: { label: 'Bản nháp', color: '#475569', bg: '#F1F5F9' }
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

const formatTaskTypeLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  if (!key || key === 'unknown') return 'Tác vụ biên tập';
  return TASK_TYPE_LABELS[key] || 'Tác vụ biên tập khác';
};

const formatProviderLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return 'Hệ thống';
  if (PROVIDER_LABELS[key]) return PROVIDER_LABELS[key];
  if (key.includes('gemini')) return PROVIDER_LABELS.gemini;
  if (key.includes('groq')) return PROVIDER_LABELS.groq;
  if (key.includes('cloudflare')) return PROVIDER_LABELS.cloudflare;
  return 'Hệ thống';
};

const formatAiStatusLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  return AI_STATUS_LABELS[key] || 'Đang xử lý';
};

const formatAuditActionLabel = (raw) => {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return 'Thao tác quản trị';
  return AUDIT_ACTION_LABELS[key] || 'Thao tác quản trị';
};

const formatAuditTarget = (raw) => {
  if (!raw) return '';
  const str = String(raw).trim();
  const match = str.match(/^([a-z_]+)\s*(#.*)?$/i);
  if (match) {
    const label = ENTITY_PREFIX_LABELS[match[1].toLowerCase()];
    if (label) return `${label}${match[2] ? ` ${match[2]}` : ''}`;
  }
  return str;
};

const EMPTY_OVERVIEW = {
  totals: {
    totalArticles: 0,
    published: 0,
    pendingReview: 0,
    requiresRevision: 0,
    draft: 0,
    totalViews: 0,
    totalLikes: 0,
    totalClaps: 0,
    fbPosts: 0,
    zaloPosts: 0
  },
  byMonth: [],
  byCategory: [],
  byChannel: {
    web: 0,
    facebook: 0,
    zalo: 0,
    scheduledPending: 0,
    scheduledPublished: 0,
    scheduledFailed: 0,
    scheduledCancelled: 0
  },
  topArticles: [],
  facebookInsights: null,
  aiTelemetry: null
};

const formatAuditTime = (raw) => {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatNumber = (n) => (Number(n) || 0).toLocaleString('vi-VN');

const formatCompactViews = (n) => {
  const num = Number(n) || 0;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(num);
};

function normalizeOverview(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const payload = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) && (raw.data.totals || raw.data.byMonth)
    ? raw.data
    : raw;
  if (!payload.totals && !Array.isArray(payload.byMonth) && !payload.byChannel) return null;
  return {
    source: payload.source || raw.source || '',
    totals: { ...EMPTY_OVERVIEW.totals, ...(payload.totals || {}) },
    byMonth: Array.isArray(payload.byMonth) ? payload.byMonth : [],
    byCategory: Array.isArray(payload.byCategory) ? payload.byCategory : [],
    byChannel: { ...EMPTY_OVERVIEW.byChannel, ...(payload.byChannel || {}) },
    topArticles: Array.isArray(payload.topArticles) ? payload.topArticles : [],
    facebookInsights: payload.facebookInsights && typeof payload.facebookInsights === 'object' ? payload.facebookInsights : null,
    aiTelemetry: payload.aiTelemetry || null
  };
}

function normalizeAiTelemetry(overviewAi, fallbackRes) {
  const fromFallback = fallbackRes?.data && typeof fallbackRes.data === 'object' ? fallbackRes.data : null;
  const candidate = overviewAi || fromFallback;
  if (!candidate || typeof candidate !== 'object') return null;

  const totals = candidate.totals && typeof candidate.totals === 'object'
    ? candidate.totals
    : candidate.summary && typeof candidate.summary === 'object'
      ? candidate.summary
      : candidate;

  const totalRuns = Number(totals.totalRuns) || 0;
  const successRuns = Number(totals.successRuns) || 0;
  const errorRuns = Number(totals.errorRuns) || Math.max(0, totalRuns - successRuns);
  const avgLatencyMs = Math.round(Number(totals.avgLatencyMs) || 0);
  const totalTokens = Number(totals.totalTokens) || 0;
  const successRate = typeof totals.successRate === 'number'
    ? totals.successRate
    : (totalRuns > 0 ? Math.round((successRuns / totalRuns) * 1000) / 10 : null);

  const byTaskType = Array.isArray(candidate.byTaskType)
    ? candidate.byTaskType
    : (Array.isArray(fromFallback?.byTaskType) ? fromFallback.byTaskType : []);

  const connected = candidate.connected !== undefined
    ? Boolean(candidate.connected)
    : Boolean(fromFallback?.connected ?? totalRuns > 0);

  return {
    connected,
    totalRuns,
    successRuns,
    errorRuns,
    successRate,
    avgLatencyMs,
    totalTokens,
    byTaskType
  };
}

const monoStyle = {
  fontFamily: 'var(--font-mono)',
  fontSize: '12px',
  fontVariantNumeric: 'tabular-nums'
};

export default function QuanLyBangDieuHanh() {
  const [stats, setStats] = useState({
    articlesCount: 0,
    publishedCount: 0,
    pendingReviewCount: 0,
    revisionCount: 0,
    fbDispatched: 0,
    zaloDispatched: 0,
    documentsCount: 0,
    welfareCount: 0,
    cadresCount: 0,
    unitsCount: 0,
    feedbackCount: 0,
    pendingFeedbackCount: 0,
    totalViews: 0
  });
  const [overview, setOverview] = useState(EMPTY_OVERVIEW);
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [chartMetric, setChartMetric] = useState('views');
  const [hoveredMonth, setHoveredMonth] = useState(null);
  const [fbStatus, setFbStatus] = useState({ state: 'checking', label: 'Đang kiểm tra...', pageName: 'Công đoàn', detail: '' });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [recentArticles, setRecentArticles] = useState([]);
  const [aiTelemetry, setAiTelemetry] = useState(null);
  const [recentAiRuns, setRecentAiRuns] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const checkFacebookStatus = useCallback(async () => {
    setFbStatus((prev) => ({ ...prev, state: 'checking', label: 'Đang kiểm tra...' }));
    try {
      const accRes = await fetch('/api/publish/accounts').then((r) => r.json());
      const fbList = Array.isArray(accRes?.data?.facebook) ? accRes.data.facebook : [];
      const defaultFb = fbList.find((a) => a.isDefault) || fbList[0] || null;

      if (!defaultFb) {
        setFbStatus({ state: 'idle', label: 'Chưa cấu hình Fanpage', pageName: '', detail: 'Chưa có tài khoản Facebook trong hệ thống.' });
        return;
      }

      const displayName = defaultFb.pageName || defaultFb.name || 'Công đoàn';
      if (!defaultFb.hasToken) {
        setFbStatus({ state: 'idle', label: `Fanpage "${displayName}": Chưa lưu token`, pageName: displayName, detail: 'Vào Phòng biên tập để cấu hình Page Access Token.' });
        return;
      }

      const testRes = await fetch('/api/publish/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'facebook', accountId: defaultFb.id, useStoredCredentials: true })
      }).then((r) => r.json()).catch(() => ({ success: false }));

      if (testRes?.success) {
        const liveName = testRes.pageName || testRes.data?.name || displayName;
        setFbStatus({ state: 'connected', label: `Fanpage "${liveName}": Đã kết nối`, pageName: liveName, detail: testRes.message || 'Kết nối Meta Graph API hoạt động.' });
      } else {
        setFbStatus({ state: 'error', label: `Fanpage "${displayName}": Lỗi kết nối`, pageName: displayName, detail: testRes?.message || testRes?.error || 'Không thể xác thực kết nối Fanpage.' });
      }
    } catch {
      setFbStatus({ state: 'error', label: 'Fanpage: Không kiểm tra được', pageName: '', detail: 'Lỗi kết nối máy chủ nội bộ.' });
    }
  }, []);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [overviewRes, artRes, docRes, welfRes, orgRes, fbRes, aiTelRes, aiRunsRes, auditRes] = await Promise.all([
        fetch('/api/analytics/overview').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/articles?summaryOnly=1').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/documents').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/welfare').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/org-full-tree').then((r) => r.json()).catch(() => ({ data: { cadres: [], units: [] } })),
        fetch('/api/feedback').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/ai/telemetry?days=30').then((r) => r.json()).catch(() => ({ data: null })),
        fetch('/api/ai/runs?limit=6').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/audit-logs?limit=6').then((r) => r.json()).catch(() => ({ data: [] }))
      ]);

      const arts = Array.isArray(artRes?.data) ? artRes.data : [];
      const feedbacks = Array.isArray(fbRes?.data) ? fbRes.data : [];
      const parsedOverview = normalizeOverview(overviewRes);

      if (parsedOverview) {
        setOverview(parsedOverview);
        setOverviewLoaded(true);
      } else {
        setOverview(EMPTY_OVERVIEW);
        setOverviewLoaded(false);
      }

      setRecentArticles(arts.slice(0, 6));
      setAiTelemetry(normalizeAiTelemetry(parsedOverview?.aiTelemetry, aiTelRes));
      setRecentAiRuns(Array.isArray(aiRunsRes?.data) ? aiRunsRes.data : []);
      setAuditLogs(Array.isArray(auditRes?.data) ? auditRes.data : []);

      const fallbackViews = arts.reduce((acc, a) => acc + (parseInt(a.viewsCount || a.views_count || a.LuotXem, 10) || 0), 0);
      const fallbackPublished = arts.filter((a) => a.status === 'published' || !a.status).length;
      const fallbackPending = arts.filter((a) => a.status === 'pending_review').length;
      const fallbackRevision = arts.filter((a) => a.status === 'requires_revision').length;
      const fallbackFb = arts.filter((a) => Boolean(a.fbPostId)).length;
      const fallbackZalo = arts.filter((a) => Boolean(a.zaloMsgId)).length;
      const pendingFeedbackCount = feedbacks.filter((f) => !(f.reply || f.response || f.TraLoi)).length;

      const t = parsedOverview?.totals;
      setStats({
        articlesCount: t ? Number(t.totalArticles) || 0 : arts.length,
        publishedCount: t ? Number(t.published) || 0 : fallbackPublished,
        pendingReviewCount: t ? Number(t.pendingReview) || 0 : fallbackPending,
        revisionCount: t ? Number(t.requiresRevision) || 0 : fallbackRevision,
        fbDispatched: t ? Number(t.fbPosts) || 0 : fallbackFb,
        zaloDispatched: t ? Number(t.zaloPosts) || 0 : fallbackZalo,
        documentsCount: Array.isArray(docRes?.data) ? docRes.data.length : 0,
        welfareCount: Array.isArray(welfRes?.data) ? welfRes.data.length : 0,
        cadresCount: orgRes?.data?.cadres?.length || 0,
        unitsCount: orgRes?.data?.units?.length || 0,
        feedbackCount: feedbacks.length,
        pendingFeedbackCount,
        totalViews: t ? Number(t.totalViews) || 0 : fallbackViews
      });
    } catch {
      setErrorMsg('Không thể tải số liệu tổng quan. Vui lòng thử làm mới.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDashboard = () => {
    setLoading(true);
    setErrorMsg('');
    fetchDashboardData();
    checkFacebookStatus();
  };

  useEffect(() => {
    const t = setTimeout(() => {
      fetchDashboardData();
      checkFacebookStatus();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchDashboardData, checkFacebookStatus]);

  const openSection = (hash) => {
    window.location.hash = hash;
  };

  const pendingEditorial = stats.pendingReviewCount + stats.revisionCount;
  const maxMonthValue = overview.byMonth.reduce(
    (m, item) => Math.max(m, Number(chartMetric === 'articles' ? item.articles : item.views) || 0),
    0
  );
  const maxCategoryViews = overview.byCategory.reduce(
    (m, item) => Math.max(m, Number(item.views) || 0),
    0
  );
  const maxCategoryArticles = overview.byCategory.reduce(
    (m, item) => Math.max(m, Number(item.articles) || 0),
    0
  );
  const maxChannelCount = Math.max(
    Number(overview.byChannel.web) || 0,
    Number(overview.byChannel.facebook) || 0,
    Number(overview.byChannel.zalo) || 0,
    1
  );
  const totalSchedules =
    (Number(overview.byChannel.scheduledPending) || 0) +
    (Number(overview.byChannel.scheduledPublished) || 0) +
    (Number(overview.byChannel.scheduledFailed) || 0) +
    (Number(overview.byChannel.scheduledCancelled) || 0);

  const fbPillColors = fbStatus.state === 'connected'
    ? { bg: '#F0FDF4', color: '#15803D', border: '#BBF7D0', dot: '#16A34A' }
    : fbStatus.state === 'error'
      ? { bg: '#FEF2F2', color: '#B91C1C', border: '#FECACA', dot: '#DC2626' }
      : { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1', dot: '#64748B' };

  const activeMonthData = hoveredMonth
    ? overview.byMonth.find((m) => m.month === hoveredMonth)
    : null;

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <header className="admin-gazette-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 style={{ fontSize: '26px', fontWeight: '700', color: '#182230', margin: '0 0 4px 0' }}>
              Bảng điều hành &amp; Thống kê hiệu quả truyền thông
            </h1>
            <p style={{ fontSize: '13.5px', color: '#475569', margin: 0 }}>
              Tập trung đầu việc Ban Biên tập cần xử lý ngay, kết hợp số liệu truyền thông thực tế từ CSDL đa kênh.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="action-btn studio-btn-secondary"
          >
            <i className={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
            <span>{loading ? 'Đang cập nhật...' : 'Cập nhật số liệu'}</span>
          </button>
        </header>

        {errorMsg && (
          <div role="alert" style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', padding: '12px 16px', borderRadius: '4px', fontSize: '13px', fontWeight: '600' }}>
            {errorMsg}
          </div>
        )}

        {/* Priority Decision Queue - Unified Hairline Bar */}
        <section aria-label="Đầu việc cần xử lý" className="admin-priority-grid">
          <div className="admin-priority-cell">
            <div>
              <div className="admin-priority-top">
                <span className="admin-ledger-label">Bài viết chờ thẩm định</span>
                <span className={`admin-priority-num ${pendingEditorial > 0 ? 'is-alert' : ''}`}>
                  {pendingEditorial}
                </span>
              </div>
              <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '6px' }}>
                <span style={monoStyle}>{stats.pendingReviewCount}</span> chờ duyệt · <span style={monoStyle}>{stats.revisionCount}</span> cần chỉnh sửa
              </div>
            </div>
            <div>
              <button type="button" onClick={() => openSection('articles')} className="action-btn studio-btn-secondary">
                <span>Mở hàng đợi kiểm duyệt</span>
                <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px' }} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="admin-priority-cell">
            <div>
              <div className="admin-priority-top">
                <span className="admin-ledger-label">Thư góp ý chưa phản hồi</span>
                <span className={`admin-priority-num ${stats.pendingFeedbackCount > 0 ? 'is-alert' : ''}`}>
                  {stats.pendingFeedbackCount}
                </span>
              </div>
              <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '6px' }}>
                Tổng cộng <span style={monoStyle}>{stats.feedbackCount}</span> thư đoàn viên đã tiếp nhận
              </div>
            </div>
            <div>
              <button type="button" onClick={() => openSection('feedback')} className="action-btn studio-btn-secondary">
                <span>Phản hồi đoàn viên</span>
                <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px' }} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="admin-priority-cell">
            <div>
              <div className="admin-priority-top">
                <span className="admin-ledger-label">Xuất bản đa kênh</span>
                <span className="admin-priority-num">{stats.publishedCount}</span>
              </div>
              <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '6px' }}>
                Web <span style={monoStyle}>{stats.publishedCount}</span> · FB <span style={monoStyle}>{stats.fbDispatched}</span> · Zalo <span style={monoStyle}>{stats.zaloDispatched}</span>
              </div>
            </div>
            <div>
              <button type="button" onClick={() => openSection('ai-creator')} className="action-btn studio-btn-primary">
                <i className="fa-solid fa-pen-nib" style={{ fontSize: '12px' }} aria-hidden="true" />
                <span>Soạn tin bài mới</span>
              </button>
            </div>
          </div>
        </section>

        {/* 4-cell resource strip */}
        <section aria-label="Tổng quan tài nguyên" className="admin-ledger-strip" style={{ marginBottom: 0 }}>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Tổng số tin bài</span>
            <span className="admin-ledger-value">{formatNumber(stats.articlesCount)}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Văn bản &amp; Phúc lợi ({stats.documentsCount} VB · {stats.welfareCount} PL)</span>
            <span className="admin-ledger-value">{formatNumber(stats.documentsCount + stats.welfareCount)}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Cơ cấu ({stats.unitsCount} tổ CĐ)</span>
            <span className="admin-ledger-value">{formatNumber(stats.cadresCount)}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Lượt xem Cổng thông tin</span>
            <span className="admin-ledger-value">{formatNumber(stats.totalViews)}</span>
          </div>
        </section>

        {/* Communications Effectiveness Analytics (Real DB Data) */}
        <section aria-label="Hiệu quả truyền thông" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingBottom: '2px' }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#182230', margin: '0 0 2px 0' }}>
                Hiệu quả truyền thông (dữ liệu thật CSDL)
              </h2>
              <p style={{ fontSize: '12.5px', color: '#475569', margin: 0, fontVariantNumeric: 'tabular-nums' }}>
                {overviewLoaded ? (
                  <>
                    <strong style={{ color: '#0D3B6E', fontWeight: '600' }}>{formatNumber(overview.totals.totalViews)}</strong> lượt xem ·{' '}
                    <strong style={{ color: '#0D3B6E', fontWeight: '600' }}>{formatNumber(overview.totals.totalLikes)}</strong> lượt thích ·{' '}
                    <strong style={{ color: '#0D3B6E', fontWeight: '600' }}>{formatNumber(overview.totals.totalClaps)}</strong> lượt vỗ tay
                    {overview.source ? ` · Nguồn: ${overview.source === 'mssql' ? 'SQL Server' : overview.source === 'json_fallback' ? 'CSDL cục bộ' : overview.source}` : ''}
                  </>
                ) : (
                  'Đang đồng bộ số liệu tổng hợp từ máy chủ.'
                )}
              </p>
            </div>
            <span
              title={fbStatus.detail}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '5px 12px',
                borderRadius: '9999px',
                fontSize: '12px',
                fontWeight: '600',
                background: fbPillColors.bg,
                color: fbPillColors.color,
                border: `1px solid ${fbPillColors.border}`
              }}
            >
              <span style={{ width: '8px', height: '8px', borderRadius: '9999px', background: fbPillColors.dot, flexShrink: 0 }} aria-hidden="true" />
              <i className="fa-brands fa-facebook" style={{ fontSize: '12.5px' }} aria-hidden="true" />
              <span>{fbStatus.label}</span>
            </span>
          </div>

          {/* Row 1: Monthly column chart + Channel distribution */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', alignItems: 'stretch' }}>
            <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="admin-panel-head" style={{ flexWrap: 'wrap' }}>
                <div>
                  <h3 className="admin-panel-title">Số bài &amp; lượt xem theo tháng</h3>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px', minHeight: '18px', fontVariantNumeric: 'tabular-nums' }}>
                    <span>12 tháng gần nhất</span>
                    {' · '}
                    {activeMonthData
                      ? `Tháng ${activeMonthData.label}: ${formatNumber(activeMonthData.articles)} bài · ${formatNumber(activeMonthData.views)} lượt xem · ${formatNumber(activeMonthData.likes)} thích`
                      : 'Rê chuột vào cột để xem chi tiết từng tháng'}
                  </div>
                </div>
                <div role="tablist" aria-label="Chỉ số biểu đồ" style={{ display: 'inline-flex', background: '#F1F5F9', padding: '3px', borderRadius: '6px', border: '1px solid #E2E8F0', gap: '2px' }}>
                  {[
                    { id: 'views', label: 'Lượt xem' },
                    { id: 'articles', label: 'Số bài' }
                  ].map((opt) => {
                    const active = chartMetric === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setChartMetric(opt.id)}
                        style={{
                          padding: '4px 10px',
                          fontSize: '12px',
                          fontWeight: '600',
                          borderRadius: '4px',
                          border: 'none',
                          background: active ? '#0D3B6E' : 'transparent',
                          color: active ? '#FFFFFF' : '#475569',
                          cursor: 'pointer'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div style={{ padding: '18px 18px 14px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                {overview.byMonth.length === 0 ? (
                  <div style={{ padding: '36px 12px', textAlign: 'center', fontSize: '13px', color: '#475569', background: '#F8FAFC', borderRadius: '6px', border: '1px dashed #CBD5E1' }}>
                    Chưa có dữ liệu bài xuất bản theo tháng trong CSDL.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto', paddingBottom: '4px' }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${overview.byMonth.length}, minmax(44px, 1fr))`,
                        gap: '10px',
                        alignItems: 'end',
                        minHeight: '200px',
                        paddingTop: '24px',
                        borderBottom: '1px solid #CBD5E1'
                      }}
                    >
                      {overview.byMonth.map((m) => {
                        const value = Number(chartMetric === 'articles' ? m.articles : m.views) || 0;
                        const pct = maxMonthValue > 0 ? Math.round((value / maxMonthValue) * 100) : 0;
                        const barHeight = value > 0 ? Math.max(8, Math.round((pct / 100) * 148)) : 0;
                        const isHovered = hoveredMonth === m.month;
                        const barColor = chartMetric === 'articles' ? '#165699' : '#0D3B6E';
                        return (
                          <button
                            key={m.month}
                            type="button"
                            onMouseEnter={() => setHoveredMonth(m.month)}
                            onMouseLeave={() => setHoveredMonth(null)}
                            onFocus={() => setHoveredMonth(m.month)}
                            onBlur={() => setHoveredMonth(null)}
                            aria-label={`Tháng ${m.label}: ${formatNumber(m.articles)} bài, ${formatNumber(m.views)} lượt xem, ${formatNumber(m.likes)} lượt thích`}
                            style={{
                              background: isHovered ? '#F8FAFC' : 'transparent',
                              border: 'none',
                              padding: '4px 4px 0',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'flex-end',
                              gap: '6px',
                              height: '100%',
                              borderRadius: '4px 4px 0 0'
                            }}
                          >
                            <span style={{ fontSize: '12px', fontWeight: '600', color: isHovered ? '#0D3B6E' : '#475569', fontVariantNumeric: 'tabular-nums' }}>
                              {chartMetric === 'articles' ? formatNumber(value) : formatCompactViews(value)}
                            </span>
                            <div
                              style={{
                                width: '100%',
                                maxWidth: '42px',
                                height: `${barHeight}px`,
                                background: isHovered ? '#165699' : barColor,
                                borderRadius: '4px 4px 0 0',
                                transition: 'height 0.25s ease, background-color 0.15s ease'
                              }}
                            />
                            <span style={{ fontSize: '12px', fontWeight: isHovered ? '700' : '500', color: isHovered ? '#182230' : '#475569', padding: '6px 0 8px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                              {m.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Channel Distribution + Schedules */}
            <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="admin-panel-head">
                <h3 className="admin-panel-title">Phân kênh xuất bản</h3>
                <button
                  type="button"
                  onClick={() => openSection('schedule')}
                  style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Lịch đăng →
                </button>
              </div>
              <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {[
                    { key: 'web', label: 'Website (Cổng thông tin)', icon: 'fa-solid fa-globe', value: Number(overview.byChannel.web) || 0, color: '#0D3B6E' },
                    { key: 'facebook', label: 'Facebook Fanpage', icon: 'fa-brands fa-facebook', value: Number(overview.byChannel.facebook) || 0, color: '#165699' },
                    { key: 'zalo', label: 'Zalo', icon: 'fa-solid fa-comment-dots', value: Number(overview.byChannel.zalo) || 0, color: '#3B82F6' }
                  ].map((ch) => {
                    const widthPct = ch.value > 0 ? Math.max(4, Math.round((ch.value / maxChannelCount) * 100)) : 0;
                    const sharePct = overview.byChannel.web > 0 && ch.key !== 'web'
                      ? Math.round((ch.value / overview.byChannel.web) * 100)
                      : null;
                    return (
                      <div key={ch.key}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', marginBottom: '5px', gap: '8px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: '#182230', fontWeight: '600' }}>
                            <i className={ch.icon} style={{ color: ch.color, fontSize: '13px', width: '16px', textAlign: 'center' }} aria-hidden="true" />
                            <span>{ch.label}</span>
                          </span>
                          <span style={{ fontVariantNumeric: 'tabular-nums', color: '#182230', fontWeight: '600', fontSize: '12.5px' }}>
                            {formatNumber(ch.value)} bài
                            {sharePct !== null && (
                              <span style={{ color: '#475569', fontWeight: '500', marginLeft: '6px' }}>({sharePct}%)</span>
                            )}
                          </span>
                        </div>
                        <div style={{ height: '8px', background: '#E2E8F0', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${widthPct}%`, background: ch.color, borderRadius: '4px', transition: 'width 0.25s ease' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ marginTop: 'auto', borderTop: '1px solid #E2E8F0', paddingTop: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#475569' }}>Hàng đợi lịch đăng đa kênh</span>
                    <span style={{ fontSize: '12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                      Tổng: {formatNumber(totalSchedules)}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
                    {[
                      { label: 'Chờ đăng', value: overview.byChannel.scheduledPending, color: '#165699', bg: '#EDF4FC' },
                      { label: 'Đã đăng', value: overview.byChannel.scheduledPublished, color: '#15803D', bg: '#F0FDF4' },
                      { label: 'Lỗi', value: overview.byChannel.scheduledFailed, color: '#B91C1C', bg: '#FEF2F2' },
                      { label: 'Đã hủy', value: overview.byChannel.scheduledCancelled, color: '#475569', bg: '#F1F5F9' }
                    ].map((s) => (
                      <div key={s.label} style={{ background: s.bg, borderRadius: '6px', padding: '8px 6px', textAlign: 'center', border: '1px solid #E2E8F0' }}>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: s.color, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
                          {formatNumber(s.value)}
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569', fontWeight: '500', marginTop: '2px' }}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: By Category (+ Real Meta Fanpage Insights) + Top 6 Articles */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', alignItems: 'stretch' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Category effectiveness */}
              <div className="admin-panel" style={{ flex: overview.facebookInsights ? '0 0 auto' : 1, display: 'flex', flexDirection: 'column' }}>
                <div className="admin-panel-head">
                  <h3 className="admin-panel-title">Hiệu quả theo chuyên mục</h3>
                  <span style={{ fontSize: '12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                    {overview.byCategory.length} chuyên mục
                  </span>
                </div>
                {overview.byCategory.length === 0 ? (
                  <div style={{ padding: '28px 18px', textAlign: 'center', fontSize: '13px', color: '#475569' }}>
                    Chưa có dữ liệu thống kê theo chuyên mục.
                  </div>
                ) : (
                  <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
                    {[...overview.byCategory]
                      .sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0) || (Number(b.articles) || 0) - (Number(a.articles) || 0))
                      .map((cat) => {
                        const baseMax = maxCategoryViews > 0 ? maxCategoryViews : maxCategoryArticles;
                        const currentVal = maxCategoryViews > 0 ? (Number(cat.views) || 0) : (Number(cat.articles) || 0);
                        const pct = baseMax > 0 && currentVal > 0 ? Math.max(4, Math.round((currentVal / baseMax) * 100)) : 0;
                        return (
                          <div key={cat.id || cat.name}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px', marginBottom: '4px' }}>
                              <span style={{ fontSize: '13px', fontWeight: '600', color: '#182230', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {cat.name || 'Chưa phân loại'}
                              </span>
                              <span style={{ fontSize: '12px', color: '#475569', whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                                <strong style={{ color: '#0D3B6E', fontWeight: '600' }}>{formatNumber(cat.views)}</strong> xem · {formatNumber(cat.articles)} bài · {formatNumber(cat.likes)} thích
                              </span>
                            </div>
                            <div style={{ height: '7px', background: '#E2E8F0', borderRadius: '4px', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${pct}%`, background: '#0D3B6E', borderRadius: '4px', transition: 'width 0.25s ease' }} />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Real Facebook Fanpage Insights (Meta Graph API) */}
              {overview.facebookInsights && (
                <div className="admin-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div className="admin-panel-head">
                    <h3 className="admin-panel-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                      <i className="fa-brands fa-facebook" style={{ color: '#165699', fontSize: '14px' }} aria-hidden="true" />
                      <span>Tương tác Fanpage Facebook (Meta Graph API)</span>
                    </h3>
                    <span style={{ fontSize: '12px', color: overview.facebookInsights.available ? '#15803D' : '#475569', fontWeight: '600', fontVariantNumeric: 'tabular-nums' }}>
                      {overview.facebookInsights.available
                        ? `${formatNumber(overview.facebookInsights.fetchedPosts)} bài có dữ liệu`
                        : 'Đọc trực tiếp từ Meta'}
                    </span>
                  </div>
                  <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
                    {overview.facebookInsights.available ? (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
                          {[
                            { label: 'Lượt cảm xúc', value: overview.facebookInsights.totalReactions, color: '#0D3B6E', bg: '#EDF4FC' },
                            { label: 'Bình luận', value: overview.facebookInsights.totalComments, color: '#165699', bg: '#F8FAFC' },
                            { label: 'Chia sẻ', value: overview.facebookInsights.totalShares, color: '#15803D', bg: '#F0FDF4' }
                          ].map((metric) => (
                            <div key={metric.label} style={{ background: metric.bg, border: '1px solid #E2E8F0', borderRadius: '6px', padding: '10px 8px', textAlign: 'center' }}>
                              <div style={{ fontSize: '19px', fontWeight: '700', color: metric.color, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
                                {formatNumber(metric.value)}
                              </div>
                              <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px', fontWeight: '500' }}>
                                {metric.label}
                              </div>
                            </div>
                          ))}
                        </div>
                        {Array.isArray(overview.facebookInsights.posts) && overview.facebookInsights.posts.length > 0 && (
                          <div style={{ borderTop: '1px solid #EDF2F7', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {overview.facebookInsights.posts.slice(0, 3).map((post) => (
                              <div key={post.fbPostId || post.articleId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
                                <a
                                  href={post.permalinkUrl || `/bai-viet?id=${post.articleId}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: '#182230', fontWeight: '600', textDecoration: 'none', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                >
                                  {post.title}
                                </a>
                                <span style={{ color: '#475569', whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                                  {formatNumber(post.reactions)} cảm xúc · {formatNumber(post.comments)} bình luận · {formatNumber(post.shares)} chia sẻ
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: '#475569', lineHeight: 1.55 }}>
                        {overview.facebookInsights.pageSummary && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                            <div style={{ background: '#EDF4FC', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                              <div style={{ fontSize: '16px', fontWeight: '700', color: '#0D3B6E', fontVariantNumeric: 'tabular-nums' }}>
                                {formatNumber(overview.facebookInsights.pageSummary.followersCount)}
                              </div>
                              <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>Người theo dõi</div>
                            </div>
                            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                              <div style={{ fontSize: '16px', fontWeight: '700', color: '#165699', fontVariantNumeric: 'tabular-nums' }}>
                                {formatNumber(overview.facebookInsights.pageSummary.fanCount)}
                              </div>
                              <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>Lượt thích Trang</div>
                            </div>
                            <div style={{ background: '#F0FDF4', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '8px', textAlign: 'center' }}>
                              <div style={{ fontSize: '16px', fontWeight: '700', color: '#15803D', fontVariantNumeric: 'tabular-nums' }}>
                                {formatNumber(overview.facebookInsights.totalPosts)}
                              </div>
                              <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>Bài đã đăng FB</div>
                            </div>
                          </div>
                        )}
                        {Array.isArray(overview.facebookInsights.publishedPosts) && overview.facebookInsights.publishedPosts.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {overview.facebookInsights.publishedPosts.slice(0, 2).map((post) => (
                              <a
                                key={post.fbPostId || post.articleId}
                                href={post.permalinkUrl}
                                target="_blank"
                                rel="noreferrer"
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', color: '#0D3B6E', fontWeight: '600', textDecoration: 'none', fontSize: '12px', padding: '6px 8px', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '5px' }}
                              >
                                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{post.title}</span>
                                <span style={{ whiteSpace: 'nowrap', flexShrink: 0, color: '#165699' }}>Xem trên FB ↗</span>
                              </a>
                            ))}
                          </div>
                        )}
                        <div>
                          {overview.facebookInsights.missingPermission === 'pages_read_user_content'
                            ? 'Fanpage đã kết nối thành công. Để đọc chi tiết cảm xúc/bình luận từng bài viết, cần bổ sung quyền pages_read_user_content cho Page Token trên Meta Developer.'
                            : overview.facebookInsights.configured
                              ? (overview.facebookInsights.totalPosts > 0
                                ? 'Chưa lấy được số liệu tương tác chi tiết từng bài từ Meta Graph API.'
                                : 'Chưa có bài viết nào được gắn mã bài đăng Fanpage Facebook để đo tương tác.')
                              : 'Chưa cấu hình mã truy cập Fanpage Facebook để đồng bộ lượt cảm xúc, bình luận và chia sẻ.'}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Top 6 Articles */}
            <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="admin-panel-head">
                <h3 className="admin-panel-title">Top 6 bài viết nổi bật</h3>
                <button
                  type="button"
                  onClick={() => openSection('articles')}
                  style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Quản lý bài →
                </button>
              </div>
              {overview.topArticles.length === 0 ? (
                <div style={{ padding: '28px 18px', textAlign: 'center', fontSize: '13px', color: '#475569' }}>
                  Chưa có bài viết xuất bản để xếp hạng.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                    <thead>
                      <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569' }}>
                        <th style={{ textAlign: 'left', padding: '10px 14px', fontWeight: '600' }}>Tiêu đề</th>
                        <th style={{ textAlign: 'right', padding: '10px 10px', fontWeight: '600', whiteSpace: 'nowrap' }}>Xem</th>
                        <th style={{ textAlign: 'right', padding: '10px 10px', fontWeight: '600', whiteSpace: 'nowrap' }}>Thích</th>
                        <th style={{ textAlign: 'center', padding: '10px 12px', fontWeight: '600', whiteSpace: 'nowrap' }}>Kênh</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.topArticles.slice(0, 6).map((art) => (
                        <tr key={art.id} style={{ borderBottom: '1px solid #EDF2F7' }}>
                          <td style={{ padding: '10px 14px', maxWidth: '280px' }}>
                            <a
                              href={`/bai-viet?id=${art.id}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#182230', fontWeight: '600', textDecoration: 'none', display: 'block', lineHeight: 1.35 }}
                            >
                              {art.title}
                            </a>
                            <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                              {art.category || 'Tin hoạt động'}
                              {art.publishedAt ? ` · ${String(art.publishedAt).slice(0, 10)}` : ''}
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', padding: '10px 10px', fontWeight: '700', color: '#0D3B6E', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            {formatNumber(art.views)}
                          </td>
                          <td style={{ textAlign: 'right', padding: '10px 10px', color: '#475569', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            {formatNumber(art.likes)}
                          </td>
                          <td style={{ textAlign: 'center', padding: '10px 12px', whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                              {art.hasFacebook && (
                                <span title="Đã đăng Facebook" style={{ background: '#EDF4FC', color: '#165699', border: '1px solid #BFDBFE', borderRadius: '4px', padding: '2px 6px', fontSize: '12px', fontWeight: '600' }}>
                                  FB
                                </span>
                              )}
                              {art.hasZalo && (
                                <span title="Đã đăng Zalo" style={{ background: '#F0F9FF', color: '#0369A1', border: '1px solid #BAE6FD', borderRadius: '4px', padding: '2px 6px', fontSize: '12px', fontWeight: '600' }}>
                                  Zalo
                                </span>
                              )}
                              {!art.hasFacebook && !art.hasZalo && (
                                <span title="Chỉ đăng Website" style={{ background: '#F1F5F9', color: '#475569', borderRadius: '4px', padding: '2px 6px', fontSize: '12px', fontWeight: '600' }}>
                                  Web
                                </span>
                              )}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Two-column operational detail */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px', alignItems: 'start' }}>
          {/* Recent articles */}
          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2 className="admin-panel-title">Tin bài cập nhật gần đây</h2>
              <button
                type="button"
                onClick={() => openSection('articles')}
                style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
              >
                Xem tất cả →
              </button>
            </div>
            {recentArticles.length === 0 ? (
              <div style={{ padding: '28px 18px', textAlign: 'center', color: '#475569', fontSize: '13px' }}>
                Chưa có bài viết nào. Bấm &quot;Soạn tin bài mới&quot; để khởi tạo.
              </div>
            ) : (
              <div>
                {recentArticles.map((art) => {
                  const meta = STATUS_META[art.status] || STATUS_META.published;
                  return (
                    <div key={art.id} style={{ padding: '12px 18px', borderBottom: '1px solid #EDF2F7', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                      <div style={{ minWidth: 0 }}>
                        <a
                          href={`/bai-viet?id=${art.id}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: '#182230', fontWeight: '600', fontSize: '13.5px', textDecoration: 'none', display: 'block', lineHeight: 1.4 }}
                        >
                          {art.title}
                        </a>
                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px' }}>
                          {art.categoryName || 'Tin hoạt động'} · <span style={monoStyle}>{(art.createdAt || '').slice(0, 10)}</span>
                        </div>
                      </div>
                      <span style={{ background: meta.bg, color: meta.color, fontSize: '12px', fontWeight: '600', padding: '3px 8px', borderRadius: '3px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                        {meta.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* AI Telemetry & Recent Audit Activity */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <section className="admin-panel">
              <div className="admin-panel-head">
                <h2 className="admin-panel-title">Hiệu năng Trợ lý AI (30 ngày)</h2>
                <span style={{ ...monoStyle, fontWeight: '600', color: aiTelemetry?.totalRuns > 0 ? '#15803D' : '#475569' }}>
                  {aiTelemetry?.totalRuns > 0 ? 'Đang ghi nhận' : (aiTelemetry?.connected ? 'Sẵn sàng' : 'Chưa kết nối')}
                </span>
              </div>
              {aiTelemetry && (aiTelemetry.connected || aiTelemetry.totalRuns > 0) ? (
                <div style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', marginBottom: (aiTelemetry.byTaskType.length || recentAiRuns.length) ? '14px' : 0 }}>
                    <div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>Lượt chạy</div>
                      <div style={{ ...monoStyle, fontSize: '20px', fontWeight: '700', color: '#0D3B6E', marginTop: '2px' }}>
                        {formatNumber(aiTelemetry.totalRuns)}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>Tỉ lệ thành công</div>
                      <div style={{ ...monoStyle, fontSize: '20px', fontWeight: '700', color: aiTelemetry.totalRuns > 0 ? '#15803D' : '#475569', marginTop: '2px' }}>
                        {aiTelemetry.totalRuns > 0 && aiTelemetry.successRate !== null ? `${aiTelemetry.successRate}%` : '0%'}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>Độ trễ TB</div>
                      <div style={{ ...monoStyle, fontSize: '20px', fontWeight: '700', color: '#182230', marginTop: '2px' }}>
                        {formatNumber(aiTelemetry.avgLatencyMs)}ms
                      </div>
                    </div>
                  </div>

                  {aiTelemetry.byTaskType.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '10px', borderTop: '1px solid #EDF2F7', marginBottom: recentAiRuns.length ? '10px' : 0 }}>
                      {aiTelemetry.byTaskType.slice(0, 5).map((item) => {
                        const key = String(item.taskType || '').trim();
                        const label = formatTaskTypeLabel(key);
                        return (
                          <span
                            key={key}
                            style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', color: '#182230', fontSize: '12px', padding: '3px 8px', borderRadius: '4px', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {label}: <strong style={{ color: '#0D3B6E', fontWeight: '600' }}>{formatNumber(item.runs)}</strong>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {recentAiRuns.slice(0, 3).map((r, i) => (
                    <div key={r.RunId || i} style={{ fontSize: '12px', color: '#475569', padding: '7px 0', borderTop: '1px solid #EDF2F7', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>{formatTaskTypeLabel(r.TaskType)} ({formatProviderLabel(r.Provider)})</span>
                      <span style={{ ...monoStyle, color: r.Status === 'success' ? '#15803D' : '#B91C1C', fontWeight: '600' }}>
                        {r.LatencyMs ? `${formatNumber(r.LatencyMs)}ms` : formatAiStatusLabel(r.Status)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '18px', fontSize: '12.5px', color: '#475569', lineHeight: 1.55 }}>
                  Chưa có phiên đo hiệu năng trợ lý AI. Chạy tác vụ biên tập AI để theo dõi lượt chạy, tỉ lệ thành công và độ trễ.
                </div>
              )}
            </section>

            <section className="admin-panel">
              <div className="admin-panel-head">
                <h2 className="admin-panel-title">Nhật ký tác nghiệp gần đây</h2>
                <button
                  type="button"
                  onClick={() => openSection('audits')}
                  style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Chi tiết →
                </button>
              </div>
              {auditLogs.length === 0 ? (
                <div style={{ padding: '18px', fontSize: '12.5px', color: '#475569' }}>
                  Chưa ghi nhận thao tác quản trị nào trong phiên này.
                </div>
              ) : (
                <div>
                  {auditLogs.slice(0, 4).map((log, i) => {
                    const rawAction = String(log.action || log.Action || '').trim();
                    const actionLabel = formatAuditActionLabel(rawAction);
                    const targetLabel = formatAuditTarget(log.target);
                    const actor = log.user_name || log.actorName || log.ActorName || 'Hệ thống';
                    const timestamp = log.created_at || log.createdAt || log.CreatedAt;
                    return (
                      <div key={log.id || i} style={{ padding: '10px 18px', borderBottom: '1px solid #EDF2F7', fontSize: '12.5px', color: '#182230' }}>
                        <div style={{ fontWeight: '600' }}>
                          {actionLabel}
                          {targetLabel ? `: ${targetLabel}` : ''}
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                          {actor} · <span style={monoStyle}>{formatAuditTime(timestamp)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
