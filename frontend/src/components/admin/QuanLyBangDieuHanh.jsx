import React, { useState, useEffect } from 'react';

const STATUS_META = {
  published: { label: 'Đã xuất bản', color: '#15803D', bg: '#F0FDF4' },
  approved: { label: 'Đã duyệt', color: '#0B4F9C', bg: '#F7F8FA' },
  pending_review: { label: 'Chờ duyệt', color: '#92400E', bg: '#FEF3C7' },
  requires_revision: { label: 'Cần sửa', color: '#B91C1C', bg: '#FEF2F2' },
  draft: { label: 'Bản nháp', color: '#475569', bg: '#F1F5F9' }
};

const AUDIT_ACTION_LABELS = {
  created: 'Tạo mới',
  updated: 'Cập nhật',
  deleted: 'Xóa bản ghi',
  submitted_for_review: 'Gửi chờ thẩm định',
  approved: 'Phê duyệt',
  published: 'Xuất bản',
  requires_revision: 'Yêu cầu chỉnh sửa',
  rejected: 'Từ chối duyệt',
  replied: 'Phản hồi góp ý',
  login: 'Đăng nhập',
  logout: 'Đăng xuất',
  status_changed: 'Đổi trạng thái'
};

const formatAuditTime = (raw) => {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [recentArticles, setRecentArticles] = useState([]);
  const [aiTelemetry, setAiTelemetry] = useState(null);
  const [recentAiRuns, setRecentAiRuns] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const fetchDashboardData = async () => {
    try {
      const [artRes, docRes, welfRes, orgRes, fbRes, aiTelRes, aiRunsRes, auditRes] = await Promise.all([
        fetch('/api/articles?summaryOnly=1').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/documents').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/welfare').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/org-full-tree').then((r) => r.json()).catch(() => ({ data: { cadres: [], units: [] } })),
        fetch('/api/feedback').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/ai/telemetry?days=30').then((r) => r.json()).catch(() => ({ data: null })),
        fetch('/api/ai/runs?limit=6').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/audit-logs?limit=6').then((r) => r.json()).catch(() => ({ data: [] }))
      ]);

      const arts = Array.isArray(artRes.data) ? artRes.data : [];
      const feedbacks = Array.isArray(fbRes.data) ? fbRes.data : [];

      setRecentArticles(arts.slice(0, 6));
      setAiTelemetry(aiTelRes?.data || null);
      setRecentAiRuns(Array.isArray(aiRunsRes?.data) ? aiRunsRes.data : []);
      setAuditLogs(Array.isArray(auditRes?.data) ? auditRes.data : []);

      const totalViews = arts.reduce((acc, a) => acc + (parseInt(a.viewsCount || a.views_count || a.LuotXem, 10) || 0), 0);
      const publishedCount = arts.filter((a) => a.status === 'published' || !a.status).length;
      const pendingReviewCount = arts.filter((a) => a.status === 'pending_review').length;
      const revisionCount = arts.filter((a) => a.status === 'requires_revision').length;
      const fbDispatched = arts.filter((a) => Boolean(a.fbPostId)).length;
      const zaloDispatched = arts.filter((a) => Boolean(a.zaloMsgId)).length;
      const pendingFeedbackCount = feedbacks.filter((f) => !(f.reply || f.response || f.TraLoi)).length;

      setStats({
        articlesCount: arts.length,
        publishedCount,
        pendingReviewCount,
        revisionCount,
        fbDispatched,
        zaloDispatched,
        documentsCount: Array.isArray(docRes.data) ? docRes.data.length : 0,
        welfareCount: Array.isArray(welfRes.data) ? welfRes.data.length : 0,
        cadresCount: orgRes.data?.cadres?.length || 0,
        unitsCount: orgRes.data?.units?.length || 0,
        feedbackCount: feedbacks.length,
        pendingFeedbackCount,
        totalViews
      });
    } catch {
      setErrorMsg('Không thể tải số liệu tổng quan. Vui lòng thử làm mới.');
    } finally {
      setLoading(false);
    }
  };

  const loadDashboard = () => {
    setLoading(true);
    setErrorMsg('');
    fetchDashboardData();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchDashboardData(); }, 0);
    return () => clearTimeout(t);
  }, []);

  const openSection = (hash) => {
    window.location.hash = hash;
  };

  const pendingEditorial = stats.pendingReviewCount + stats.revisionCount;

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <header className="admin-gazette-header" style={{ marginBottom: 0 }}>
          <div>
            <span className="admin-domain-kicker">Điều hành tổng quan · Nhiệm kỳ 2023 – 2028</span>
            <h1 style={{ fontSize: '26px', fontWeight: '600', color: '#182230', margin: '0 0 4px 0' }}>
              Bảng điều hành Công đoàn TDMU
            </h1>
            <p style={{ fontSize: '13.5px', color: '#424750', margin: 0 }}>
              Tập trung đầu việc cần Ban Biên tập &amp; Ban Thường vụ xử lý ngay, đồng bộ tình hình xuất bản đa kênh.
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
          <div role="alert" style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#BA1A1A', padding: '12px 16px', borderRadius: '4px', fontSize: '13px', fontWeight: '600' }}>
            {errorMsg}
          </div>
        )}

        {/* Priority Decision Queue — Unified Hairline Bar */}
        <section aria-label="Đầu việc cần xử lý" className="admin-priority-grid">
          <div className="admin-priority-cell">
            <div>
              <div className="admin-priority-top">
                <span className="admin-ledger-label">Bài viết chờ thẩm định</span>
                <span className={`admin-priority-num ${pendingEditorial > 0 ? 'is-alert' : ''}`}>
                  {pendingEditorial}
                </span>
              </div>
              <div style={{ fontSize: '12.5px', color: '#5C6370', marginTop: '6px' }}>
                <span className="admin-mono-code">{stats.pendingReviewCount}</span> chờ duyệt · <span className="admin-mono-code">{stats.revisionCount}</span> cần chỉnh sửa
              </div>
            </div>
            <div>
              <button type="button" onClick={() => openSection('articles')} className="action-btn studio-btn-secondary">
                <span>Mở hàng đợi kiểm duyệt</span>
                <i className="fa-solid fa-arrow-right" style={{ fontSize: '11px' }} aria-hidden="true" />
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
              <div style={{ fontSize: '12.5px', color: '#5C6370', marginTop: '6px' }}>
                Tổng cộng <span className="admin-mono-code">{stats.feedbackCount}</span> thư đoàn viên đã tiếp nhận
              </div>
            </div>
            <div>
              <button type="button" onClick={() => openSection('feedback')} className="action-btn studio-btn-secondary">
                <span>Phản hồi đoàn viên</span>
                <i className="fa-solid fa-arrow-right" style={{ fontSize: '11px' }} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="admin-priority-cell">
            <div>
              <div className="admin-priority-top">
                <span className="admin-ledger-label">Xuất bản đa kênh</span>
                <span className="admin-priority-num">{stats.publishedCount}</span>
              </div>
              <div style={{ fontSize: '12.5px', color: '#5C6370', marginTop: '6px' }}>
                Web <span className="admin-mono-code">{stats.publishedCount}</span> · FB <span className="admin-mono-code">{stats.fbDispatched}</span> · Zalo <span className="admin-mono-code">{stats.zaloDispatched}</span>
              </div>
            </div>
            <div>
              <button type="button" onClick={() => openSection('ai-creator')} className="action-btn studio-btn-primary">
                <i className="fa-solid fa-pen-nib" style={{ fontSize: '11px' }} aria-hidden="true" />
                <span>Soạn tin bài mới</span>
              </button>
            </div>
          </div>
        </section>

        <section aria-label="Tổng quan tài nguyên" className="admin-ledger-strip" style={{ marginBottom: 0 }}>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Tổng số tin bài</span>
            <span className="admin-ledger-value">{stats.articlesCount}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Văn bản &amp; Phúc lợi ({stats.documentsCount} VB · {stats.welfareCount} PL)</span>
            <span className="admin-ledger-value">{stats.documentsCount + stats.welfareCount}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Cơ cấu ({stats.unitsCount} tổ CĐ)</span>
            <span className="admin-ledger-value">{stats.cadresCount}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Lượt xem Cổng thông tin</span>
            <span className="admin-ledger-value">{stats.totalViews.toLocaleString('vi-VN')}</span>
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
                style={{ background: 'none', border: 'none', color: '#0B4F9C', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
              >
                Xem tất cả →
              </button>
            </div>
            {recentArticles.length === 0 ? (
              <div style={{ padding: '28px 18px', textAlign: 'center', color: '#5C6370', fontSize: '13px' }}>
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
                          style={{ color: '#16191D', fontWeight: '600', fontSize: '13.5px', textDecoration: 'none', display: 'block', lineHeight: 1.4 }}
                        >
                          {art.title}
                        </a>
                        <div style={{ fontSize: '11.5px', color: '#5C6370', marginTop: '3px' }}>
                          {art.categoryName || 'Tin hoạt động'} · <span className="admin-mono-code">{(art.createdAt || '').slice(0, 10)}</span>
                        </div>
                      </div>
                      <span style={{ background: meta.bg, color: meta.color, fontSize: '11px', fontWeight: '600', padding: '3px 8px', borderRadius: '2px', whiteSpace: 'nowrap', flexShrink: 0 }}>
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
                <span className="admin-mono-code" style={{ color: aiTelemetry?.connected && aiTelemetry?.summary?.totalRuns ? '#15803D' : '#5C6370' }}>
                  {aiTelemetry?.connected && aiTelemetry?.summary?.totalRuns ? 'Đang ghi nhận' : (aiTelemetry?.connected ? 'Sẵn sàng' : 'Cục bộ')}
                </span>
              </div>
              {aiTelemetry?.connected && aiTelemetry?.summary ? (
                <div style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: recentAiRuns.length ? '12px' : 0 }}>
                    <div>
                      <div style={{ fontSize: '11.5px', color: '#5C6370' }}>Lượt chạy</div>
                      <div className="admin-mono-code" style={{ fontSize: '20px', fontWeight: '600', color: '#0B4F9C' }}>{aiTelemetry.summary.totalRuns || 0}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '11.5px', color: '#5C6370' }}>Tỉ lệ thành công</div>
                      <div className="admin-mono-code" style={{ fontSize: '20px', fontWeight: '600', color: '#15803D' }}>
                        {aiTelemetry.summary.totalRuns ? Math.round((aiTelemetry.summary.successRuns / aiTelemetry.summary.totalRuns) * 100) : 100}%
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '11.5px', color: '#5C6370' }}>Độ trễ TB</div>
                      <div className="admin-mono-code" style={{ fontSize: '20px', fontWeight: '600', color: '#16191D' }}>{Math.round(aiTelemetry.summary.avgLatencyMs || 0)}ms</div>
                    </div>
                  </div>
                  {recentAiRuns.slice(0, 3).map((r, i) => (
                    <div key={r.RunId || i} style={{ fontSize: '12px', color: '#424750', padding: '7px 0', borderTop: '1px solid #EDF2F7', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>{r.TaskType || 'Biên tập'} ({r.Provider || 'Cloud AI'})</span>
                      <span className="admin-mono-code" style={{ color: r.Status === 'success' ? '#15803D' : '#BA1A1A' }}>
                        {r.LatencyMs ? `${r.LatencyMs}ms` : r.Status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '18px', fontSize: '12.5px', color: '#5C6370', lineHeight: 1.55 }}>
                  Chưa có phiên đo hiệu năng AI được lưu. Chạy tác vụ biên tập AI để theo dõi token và thời gian phản hồi.
                </div>
              )}
            </section>

            <section className="admin-panel">
              <div className="admin-panel-head">
                <h2 className="admin-panel-title">Nhật ký tác nghiệp gần đây</h2>
                <button
                  type="button"
                  onClick={() => openSection('audits')}
                  style={{ background: 'none', border: 'none', color: '#0B4F9C', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Chi tiết →
                </button>
              </div>
              {auditLogs.length === 0 ? (
                <div style={{ padding: '18px', fontSize: '12.5px', color: '#5C6370' }}>
                  Chưa ghi nhận thao tác quản trị nào trong phiên này.
                </div>
              ) : (
                <div>
                  {auditLogs.slice(0, 4).map((log, i) => {
                    const rawAction = String(log.action || log.Action || '').trim();
                    const actionLabel = AUDIT_ACTION_LABELS[rawAction.toLowerCase()] || rawAction;
                    return (
                      <div key={log.id || i} style={{ padding: '10px 18px', borderBottom: '1px solid #EDF2F7', fontSize: '12.5px', color: '#16191D' }}>
                        <div style={{ fontWeight: '600' }}>{actionLabel}</div>
                        <div style={{ fontSize: '11.5px', color: '#5C6370', marginTop: '2px' }}>
                          {log.actorName || log.ActorName || 'Hệ thống'} · <span className="admin-mono-code">{formatAuditTime(log.createdAt || log.CreatedAt)}</span>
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
