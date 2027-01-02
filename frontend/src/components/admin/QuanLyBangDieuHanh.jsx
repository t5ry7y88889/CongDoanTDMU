import React from 'react';
import {
  AdminPageHeader,
  AdminLoadingState,
  AdminErrorState
} from './common';
import { formatNumber } from './dashboard/dashboardLabels';
import useDashboardData from './dashboard/useDashboardData';
import PriorityQueue from './dashboard/PriorityQueue';
import MonthlyAnalyticsChart from './dashboard/MonthlyAnalyticsChart';
import ChannelDistributionCard from './dashboard/ChannelDistributionCard';
import CategoryEffectivenessCard from './dashboard/CategoryEffectivenessCard';
import TopArticlesCard from './dashboard/TopArticlesCard';
import RecentArticlesCard from './dashboard/RecentArticlesCard';

export default function QuanLyBangDieuHanh() {
  const {
    stats,
    overview,
    overviewLoaded,
    loading,
    errorMsg,
    hasFatalError,
    recentArticles,
    pendingArticles,
    refresh
  } = useDashboardData();

  const openSection = (target) => {
    const clean = String(target || 'dashboard').replace(/^#/, '');
    const [rawTab, rawQuery] = clean.split('?');
    const baseTab = rawTab || 'dashboard';
    try {
      const url = new URL(window.location.href);
      if (rawQuery) {
        const nextParams = new URLSearchParams(rawQuery);
        url.search = nextParams.toString();
      } else {
        url.searchParams.delete('status');
        url.searchParams.delete('sub');
      }
      window.history.replaceState(null, '', `${url.pathname}${url.search}${window.location.hash}`);
    } catch {
      // ignore URL update failures
    }
    window.location.hash = baseTab;
  };

  return (
    <div className="admin-page">
      <style>{`
        .admin-dash-band1 {
          display: grid;
          grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
          gap: 16px;
          align-items: stretch;
        }
        .admin-dash-band2 {
          display: grid;
          grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
          gap: 16px;
          align-items: start;
        }
        .admin-dash-band3 {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
          gap: 16px;
          align-items: stretch;
        }
        @media (max-width: 960px) {
          .admin-dash-band1,
          .admin-dash-band2 {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>

      <div style={{ maxWidth: '1260px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <AdminPageHeader
          title="Bảng điều hành Ban Biên tập"
          subtitle={
            overviewLoaded
              ? `Tổng quan ${formatNumber(stats.articlesCount)} tin bài, ${formatNumber(overview.totals.totalViews)} lượt xem và hàng đợi xử lý đa kênh.`
              : 'Tập trung đầu việc Ban Biên tập cần xử lý và theo dõi hiệu quả truyền thông đa kênh.'
          }
          actions={(
            <>
              <button
                type="button"
                onClick={refresh}
                disabled={loading}
                className="admin-btn admin-btn--secondary"
              >
                <i className={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
                <span>{loading ? 'Đang cập nhật...' : 'Cập nhật số liệu'}</span>
              </button>
              <button
                type="button"
                onClick={() => openSection('ai-creator')}
                className="admin-btn admin-btn--primary"
              >
                <i className="fa-solid fa-pen-nib" aria-hidden="true" />
                <span>Soạn bài mới</span>
              </button>
            </>
          )}
        />

        {loading && !overviewLoaded && recentArticles.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <AdminLoadingState message="Đang tải dữ liệu bảng điều hành..." rows={4} />
            <div className="admin-dash-band3">
              <AdminLoadingState message="Đang tải biểu đồ tiếp cận..." rows={3} />
              <AdminLoadingState message="Đang tải thống kê phân kênh..." rows={3} />
            </div>
          </div>
        ) : hasFatalError ? (
          <AdminErrorState
            title="Không thể tải dữ liệu bảng điều hành"
            message={errorMsg}
            onRetry={refresh}
            retryLabel="Thử lại"
          />
        ) : (
          <>
            {errorMsg && (
              <div
                role="alert"
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap'
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-circle-exclamation" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </span>
                <button
                  type="button"
                  onClick={refresh}
                  className="admin-btn admin-btn--secondary admin-btn--sm"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* Band 1: Top Focus - Actionable Queue */}
            <PriorityQueue
              stats={stats}
              pendingArticles={pendingArticles}
              onOpenSection={openSection}
            />

            {/* Band 2: Asymmetric 7:5 - Media Performance */}
            <section aria-label="Hiệu quả truyền thông" className="admin-dash-band2">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <MonthlyAnalyticsChart byMonth={overview.byMonth} />
                <CategoryEffectivenessCard byCategory={overview.byCategory} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <ChannelDistributionCard byChannel={overview.byChannel} onOpenSection={openSection} />
                <TopArticlesCard topArticles={overview.topArticles} onOpenSection={openSection} />
              </div>
            </section>

            {/* Band 3: Quiet Footer */}
            <section aria-label="Cập nhật tin bài gần đây">
              <RecentArticlesCard recentArticles={recentArticles} onOpenSection={openSection} />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
