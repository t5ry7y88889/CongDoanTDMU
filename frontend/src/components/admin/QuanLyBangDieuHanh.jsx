import React from 'react';
import { formatNumber } from './dashboard/dashboardLabels';
import useDashboardData from './dashboard/useDashboardData';
import PriorityQueue from './dashboard/PriorityQueue';
import MonthlyAnalyticsChart from './dashboard/MonthlyAnalyticsChart';
import ChannelDistributionCard from './dashboard/ChannelDistributionCard';
import CategoryEffectivenessCard from './dashboard/CategoryEffectivenessCard';
import FacebookInsightsCard from './dashboard/FacebookInsightsCard';
import TopArticlesCard from './dashboard/TopArticlesCard';
import RecentArticlesCard from './dashboard/RecentArticlesCard';
import AiTelemetryCard from './dashboard/AiTelemetryCard';

export default function QuanLyBangDieuHanh() {
  const {
    stats,
    overview,
    overviewLoaded,
    fbStatus,
    loading,
    errorMsg,
    recentArticles,
    aiTelemetry,
    recentAiRuns,
    auditLogs,
    loadDashboard
  } = useDashboardData();

  const openSection = (hash) => {
    window.location.hash = hash;
  };

  const pendingEditorial = stats.pendingReviewCount + stats.revisionCount;

  const fbPillColors = fbStatus.state === 'connected'
    ? { bg: '#F0FDF4', color: '#15803D', border: '#BBF7D0', dot: '#16A34A' }
    : fbStatus.state === 'error'
      ? { bg: '#FEF2F2', color: '#B91C1C', border: '#FECACA', dot: '#DC2626' }
      : { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1', dot: '#64748B' };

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
        <PriorityQueue stats={stats} pendingEditorial={pendingEditorial} onOpenSection={openSection} />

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
            <MonthlyAnalyticsChart byMonth={overview.byMonth} />

            {/* Channel Distribution + Schedules */}
            <ChannelDistributionCard byChannel={overview.byChannel} onOpenSection={openSection} />
          </div>

          {/* Row 2: By Category (+ Real Meta Fanpage Insights) + Top 6 Articles */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', alignItems: 'stretch' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Category effectiveness */}
              <CategoryEffectivenessCard byCategory={overview.byCategory} hasFacebookInsights={Boolean(overview.facebookInsights)} />

              {/* Real Facebook Fanpage Insights (Meta Graph API) */}
              {overview.facebookInsights && <FacebookInsightsCard insights={overview.facebookInsights} />}
            </div>

            {/* Top 6 Articles */}
            <TopArticlesCard topArticles={overview.topArticles} onOpenSection={openSection} />
          </div>
        </section>

        {/* Two-column operational detail */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px', alignItems: 'start' }}>
          {/* Recent articles */}
          <RecentArticlesCard recentArticles={recentArticles} onOpenSection={openSection} />

          {/* AI Telemetry & Recent Audit Activity */}
          <AiTelemetryCard aiTelemetry={aiTelemetry} recentAiRuns={recentAiRuns} auditLogs={auditLogs} onOpenSection={openSection} />
        </div>
      </div>
    </div>
  );
}
