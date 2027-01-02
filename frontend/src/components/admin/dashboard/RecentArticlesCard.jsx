import React from 'react';
import { AdminStatusBadge } from '../common';
import { STATUS_META, formatShortDate, monoStyle } from './dashboardLabels';

export default function RecentArticlesCard({ recentArticles = [], onOpenSection }) {
  return (
    <section className="admin-panel" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="admin-panel-head">
        <h2 className="admin-panel-title" style={{ margin: 0 }}>Tin bài cập nhật gần đây</h2>
        <button
          type="button"
          onClick={() => onOpenSection('articles')}
          className="admin-btn admin-btn--ghost admin-btn--sm"
          style={{ color: '#154E8A' }}
        >
          Xem tất cả
        </button>
      </div>
      {recentArticles.length === 0 ? (
        <div style={{ padding: '28px 18px', textAlign: 'center', color: '#475569', fontSize: '13px' }}>
          Chưa có bài viết nào. Bấm &quot;Soạn bài mới&quot; để khởi tạo.
        </div>
      ) : (
        <div>
          {recentArticles.map((art, index) => {
            const artStatus = art.status || 'published';
            const meta = STATUS_META[artStatus] || STATUS_META.published;
            const isPublished = artStatus === 'published';
            const isLast = index === recentArticles.length - 1;
            const dateText = formatShortDate(art.updatedAt || art.createdAt);

            return (
              <div
                key={art.id}
                style={{
                  padding: '12px 18px',
                  borderBottom: isLast ? 'none' : '1px solid #DCE6F2',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '12px'
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  {isPublished ? (
                    <a
                      href={`/bai-viet?id=${art.id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#1E293B', fontWeight: '600', fontSize: '13.5px', textDecoration: 'none', display: 'block', lineHeight: 1.4 }}
                    >
                      {art.title}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenSection(artStatus === 'pending_review' ? 'articles?status=pending_review' : 'articles')}
                      style={{
                        color: '#154E8A',
                        fontWeight: '600',
                        fontSize: '13.5px',
                        textDecoration: 'none',
                        display: 'block',
                        lineHeight: 1.4,
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontFamily: 'inherit'
                      }}
                    >
                      {art.title}
                    </button>
                  )}
                  <div style={{ fontSize: '12px', color: '#526277', marginTop: '3px' }}>
                    {art.categoryName || 'Tin hoạt động'}
                    {dateText ? (
                      <>
                        {' · '}
                        <span style={monoStyle}>{dateText}</span>
                      </>
                    ) : null}
                  </div>
                </div>
                <AdminStatusBadge tone={meta.tone}>
                  {meta.label}
                </AdminStatusBadge>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
