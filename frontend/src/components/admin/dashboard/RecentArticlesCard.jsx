import React from 'react';
import { STATUS_META, monoStyle } from './dashboardLabels';

export default function RecentArticlesCard({ recentArticles, onOpenSection }) {
  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <h2 className="admin-panel-title">Tin bài cập nhật gần đây</h2>
        <button
          type="button"
          onClick={() => onOpenSection('articles')}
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
  );
}
