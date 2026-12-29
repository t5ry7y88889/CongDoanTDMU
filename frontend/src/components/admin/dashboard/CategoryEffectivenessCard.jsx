import React from 'react';
import { formatNumber } from './dashboardLabels';

export default function CategoryEffectivenessCard({ byCategory, hasFacebookInsights }) {
  const maxCategoryViews = byCategory.reduce(
    (m, item) => Math.max(m, Number(item.views) || 0),
    0
  );
  const maxCategoryArticles = byCategory.reduce(
    (m, item) => Math.max(m, Number(item.articles) || 0),
    0
  );

  return (
    <div className="admin-panel" style={{ flex: hasFacebookInsights ? '0 0 auto' : 1, display: 'flex', flexDirection: 'column' }}>
      <div className="admin-panel-head">
        <h3 className="admin-panel-title">Hiệu quả theo chuyên mục</h3>
        <span style={{ fontSize: '12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
          {byCategory.length} chuyên mục
        </span>
      </div>
      {byCategory.length === 0 ? (
        <div style={{ padding: '28px 18px', textAlign: 'center', fontSize: '13px', color: '#475569' }}>
          Chưa có dữ liệu thống kê theo chuyên mục.
        </div>
      ) : (
        <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
          {[...byCategory]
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
  );
}
