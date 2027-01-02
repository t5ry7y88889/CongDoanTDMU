import React from 'react';
import { formatNumber, monoStyle } from './dashboardLabels';

export default function TopArticlesCard({ topArticles = [], onOpenSection }) {
  const items = topArticles.slice(0, 5);

  return (
    <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      <div className="admin-panel-head">
        <h2 className="admin-panel-title" style={{ margin: 0 }}>Top 5 bài viết nổi bật</h2>
        <button
          type="button"
          onClick={() => onOpenSection('articles')}
          className="admin-btn admin-btn--ghost admin-btn--sm"
          style={{ color: '#154E8A' }}
        >
          Quản lý bài
        </button>
      </div>
      {items.length === 0 ? (
        <div style={{ padding: '24px 18px', textAlign: 'center', fontSize: '13px', color: '#475569' }}>
          Chưa có bài viết xuất bản để xếp hạng.
        </div>
      ) : (
        <div>
          {items.map((art, index) => {
            const isLast = index === items.length - 1;
            return (
              <div
                key={art.id}
                style={{
                  padding: '10px 18px',
                  borderBottom: isLast ? 'none' : '1px solid #DCE6F2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0, flex: 1 }}>
                  <span
                    style={{
                      ...monoStyle,
                      fontWeight: '700',
                      color: '#0F3D6E',
                      background: '#EAF2FB',
                      border: '1px solid #BFDBFE',
                      borderRadius: '4px',
                      width: '24px',
                      height: '24px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '1px'
                    }}
                  >
                    {index + 1}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <a
                      href={`/bai-viet?id=${art.id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: '#1E293B',
                        fontWeight: '600',
                        fontSize: '13px',
                        textDecoration: 'none',
                        display: 'block',
                        lineHeight: 1.35,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                      title={art.title}
                    >
                      {art.title}
                    </a>
                    <div style={{ fontSize: '12px', color: '#526277', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span>{art.category || 'Tin hoạt động'}</span>
                      {art.hasFacebook && (
                        <span style={{ background: '#EAF2FB', color: '#154E8A', borderRadius: '4px', padding: '0 5px', fontWeight: '600' }}>FB</span>
                      )}
                      {art.hasZalo && (
                        <span style={{ background: '#F0FDF4', color: '#15803D', borderRadius: '4px', padding: '0 5px', fontWeight: '600' }}>Zalo</span>
                      )}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ ...monoStyle, fontSize: '13px', fontWeight: '700', color: '#0F3D6E' }}>
                    {formatNumber(art.views)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#526277' }}>lượt xem</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
