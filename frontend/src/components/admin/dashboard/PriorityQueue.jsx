import React from 'react';
import { AdminStatusBadge } from '../common';
import { formatNumber, formatShortDate, monoStyle } from './dashboardLabels';

export default function PriorityQueue({ stats, pendingArticles = [], onOpenSection }) {
  const pendingCount = Number(stats.pendingReviewCount) || 0;
  const revisionCount = Number(stats.revisionCount) || 0;
  const scheduledPending = Number(stats.scheduledPendingCount) || 0;
  const scheduledFailed = Number(stats.scheduledFailedCount) || 0;
  const pendingFeedback = Number(stats.pendingFeedbackCount) || 0;

  return (
    <section aria-label="Hàng đợi cần xử lý" className="admin-dash-band1">
      {/* Main actionable panel: Pending-review articles */}
      <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="admin-panel-head" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h2 className="admin-panel-title" style={{ margin: 0 }}>
              Bài viết chờ thẩm định
            </h2>
            <AdminStatusBadge tone={pendingCount > 0 ? 'info' : 'neutral'}>
              {formatNumber(pendingCount)} chờ duyệt
            </AdminStatusBadge>
            {revisionCount > 0 && (
              <AdminStatusBadge tone="danger">
                {formatNumber(revisionCount)} yêu cầu sửa
              </AdminStatusBadge>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenSection('articles?status=pending_review')}
            className="admin-btn admin-btn--secondary admin-btn--sm"
          >
            <i className="fa-solid fa-list-check" aria-hidden="true" />
            <span>Mở hàng đợi duyệt</span>
          </button>
        </div>

        {pendingArticles.length === 0 ? (
          <div style={{ padding: '24px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#475569', fontSize: '13.5px' }}>
              <i className="fa-solid fa-circle-check" style={{ color: '#15803D', fontSize: '16px' }} aria-hidden="true" />
              <span>Hiện không có bài viết nào đang chờ thẩm định.</span>
            </div>
            <button
              type="button"
              onClick={() => onOpenSection('articles')}
              className="admin-btn admin-btn--ghost admin-btn--sm"
            >
              Xem danh sách tin bài
            </button>
          </div>
        ) : (
          <div>
            {pendingArticles.slice(0, 5).map((art, index) => {
              const dateText = formatShortDate(art.updatedAt || art.createdAt);
              const isLast = index === Math.min(pendingArticles.length, 5) - 1;
              return (
                <div
                  key={art.id}
                  style={{
                    padding: '12px 18px',
                    borderBottom: isLast ? 'none' : '1px solid #DCE6F2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                    <div
                      style={{
                        color: '#1E293B',
                        fontWeight: '600',
                        fontSize: '13.5px',
                        lineHeight: 1.4,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                      title={art.title || 'Bài viết chưa đặt tên'}
                    >
                      {art.title || 'Bài viết chưa đặt tên'}
                    </div>
                    <div style={{ fontSize: '12px', color: '#526277', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span>{art.author || 'Cán bộ cơ sở'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{art.categoryName || 'Tin hoạt động'}</span>
                      {dateText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span style={monoStyle}>{dateText}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenSection('articles?status=pending_review')}
                    className="admin-btn admin-btn--primary admin-btn--sm"
                  >
                    Thẩm định
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact operational side cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div
          className="admin-panel"
          style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px', flex: 1 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                Thư góp ý chưa phản hồi
              </div>
              <div style={{ fontSize: '12px', color: '#526277', marginTop: '4px' }}>
                Tổng cộng <span style={monoStyle}>{formatNumber(stats.feedbackCount)}</span> thư đoàn viên đã tiếp nhận
              </div>
            </div>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '26px',
                fontWeight: '700',
                lineHeight: 1,
                color: pendingFeedback > 0 ? '#154E8A' : '#1E293B',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              {formatNumber(pendingFeedback)}
            </span>
          </div>
          <div>
            <button
              type="button"
              onClick={() => onOpenSection('feedback')}
              className="admin-btn admin-btn--secondary admin-btn--sm"
            >
              <i className="fa-regular fa-envelope" aria-hidden="true" />
              <span>Mở hòm thư góp ý</span>
            </button>
          </div>
        </div>

        <div
          className="admin-panel"
          style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px', flex: 1 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                Lịch hẹn &amp; tác vụ phát hành
              </div>
              <div style={{ fontSize: '12px', color: '#526277', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>
                  <strong style={{ color: '#154E8A', ...monoStyle }}>{formatNumber(scheduledPending)}</strong> chờ đăng
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong style={{ color: scheduledFailed > 0 ? '#B91C1C' : '#475569', ...monoStyle }}>{formatNumber(scheduledFailed)}</strong> lỗi đăng
                </span>
              </div>
            </div>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '26px',
                fontWeight: '700',
                lineHeight: 1,
                color: scheduledFailed > 0 ? '#B91C1C' : '#0F3D6E',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              {formatNumber(scheduledPending + scheduledFailed)}
            </span>
          </div>
          <div>
            <button
              type="button"
              onClick={() => onOpenSection('articles?sub=schedule')}
              className="admin-btn admin-btn--secondary admin-btn--sm"
            >
              <i className="fa-regular fa-calendar-check" aria-hidden="true" />
              <span>Xem lịch xuất bản</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
