import React, { useState } from 'react';
import { formatNumber, formatCompactViews } from './dashboardLabels';

export default function MonthlyAnalyticsChart({ byMonth }) {
  const [chartMetric, setChartMetric] = useState('views');
  const [hoveredMonth, setHoveredMonth] = useState(null);

  const maxMonthValue = byMonth.reduce(
    (m, item) => Math.max(m, Number(chartMetric === 'articles' ? item.articles : item.views) || 0),
    0
  );
  const activeMonthData = hoveredMonth
    ? byMonth.find((m) => m.month === hoveredMonth)
    : null;

  return (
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
        {byMonth.length === 0 ? (
          <div style={{ padding: '36px 12px', textAlign: 'center', fontSize: '13px', color: '#475569', background: '#F8FAFC', borderRadius: '6px', border: '1px dashed #CBD5E1' }}>
            Chưa có dữ liệu bài xuất bản theo tháng trong CSDL.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', paddingBottom: '4px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${byMonth.length}, minmax(44px, 1fr))`,
                gap: '10px',
                alignItems: 'end',
                minHeight: '200px',
                paddingTop: '24px',
                borderBottom: '1px solid #CBD5E1'
              }}
            >
              {byMonth.map((m) => {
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
  );
}
