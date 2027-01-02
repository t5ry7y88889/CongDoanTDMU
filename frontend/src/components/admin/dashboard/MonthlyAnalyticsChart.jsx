import React, { useState } from 'react';
import { formatNumber, formatCompactViews } from './dashboardLabels';

export default function MonthlyAnalyticsChart({ byMonth = [] }) {
  const [chartMetric, setChartMetric] = useState('views');
  const [selectedMonth, setSelectedMonth] = useState(null);

  const defaultMonth = byMonth.length > 0
    ? ([...byMonth].reverse().find((m) => (Number(m.views) || 0) > 0 || (Number(m.articles) || 0) > 0) || byMonth[byMonth.length - 1])
    : null;

  const activeMonthKey = selectedMonth && byMonth.some((m) => m.month === selectedMonth)
    ? selectedMonth
    : (defaultMonth?.month ?? null);

  const activeMonthData = activeMonthKey
    ? byMonth.find((m) => m.month === activeMonthKey)
    : null;

  const maxMonthValue = byMonth.reduce(
    (m, item) => Math.max(m, Number(chartMetric === 'articles' ? item.articles : item.views) || 0),
    0
  );

  return (
    <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="admin-panel-head" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            Mức độ tiếp cận tin bài 12 tháng qua
          </h2>
          <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', minHeight: '18px', fontVariantNumeric: 'tabular-nums' }}>
            {activeMonthData
              ? `Tháng ${activeMonthData.label}: ${formatNumber(activeMonthData.articles)} bài · ${formatNumber(activeMonthData.views)} lượt xem · ${formatNumber(activeMonthData.likes)} lượt thích`
              : 'Chọn một cột tháng để xem số liệu chi tiết.'}
          </div>
        </div>
        <div
          role="tablist"
          aria-label="Chỉ số biểu đồ"
          style={{
            display: 'inline-flex',
            background: '#F4F7FB',
            padding: '3px',
            borderRadius: '6px',
            border: '1px solid #DCE6F2',
            gap: '2px'
          }}
        >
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
                  padding: '5px 12px',
                  fontSize: '12px',
                  fontWeight: '600',
                  borderRadius: '4px',
                  border: 'none',
                  background: active ? '#0F3D6E' : 'transparent',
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

      <div style={{ padding: '18px 18px 16px', display: 'flex', flexDirection: 'column' }}>
        {byMonth.length === 0 ? (
          <div style={{ padding: '36px 16px', textAlign: 'center', fontSize: '13px', color: '#475569', background: '#F4F7FB', borderRadius: '6px', border: '1px solid #DCE6F2' }}>
            Chưa có dữ liệu tin bài xuất bản trong 12 tháng gần nhất.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', paddingBottom: '4px' }}>
            <div
              role="group"
              aria-label="Biểu đồ cột theo tháng"
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${byMonth.length}, minmax(44px, 1fr))`,
                gap: '8px',
                alignItems: 'end',
                minHeight: '220px',
                paddingTop: '24px',
                borderBottom: '1px solid #DCE6F2'
              }}
            >
              {byMonth.map((m) => {
                const value = Number(chartMetric === 'articles' ? m.articles : m.views) || 0;
                const pct = maxMonthValue > 0 ? Math.round((value / maxMonthValue) * 100) : 0;
                const barHeight = value > 0 ? Math.max(8, Math.round((pct / 100) * 156)) : 2;
                const isSelected = activeMonthKey === m.month;
                const baseColor = chartMetric === 'articles' ? '#154E8A' : '#0F3D6E';

                return (
                  <button
                    key={m.month}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedMonth(m.month)}
                    aria-label={`Tháng ${m.label}: ${formatNumber(m.articles)} bài, ${formatNumber(m.views)} lượt xem, ${formatNumber(m.likes)} lượt thích`}
                    style={{
                      background: isSelected ? '#EAF2FB' : 'transparent',
                      border: isSelected ? '1px solid #BFDBFE' : '1px solid transparent',
                      borderBottom: 'none',
                      padding: '6px 4px 0',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: '6px',
                      height: '100%',
                      borderRadius: '6px 6px 0 0',
                      cursor: 'pointer'
                    }}
                  >
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: isSelected ? '700' : '600',
                        color: isSelected ? '#0F3D6E' : '#475569',
                        fontFamily: 'var(--font-mono)',
                        fontVariantNumeric: 'tabular-nums'
                      }}
                    >
                      {chartMetric === 'articles' ? formatNumber(value) : formatCompactViews(value)}
                    </span>
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '38px',
                        height: `${barHeight}px`,
                        background: isSelected ? '#154E8A' : baseColor,
                        opacity: value === 0 ? 0.25 : (isSelected ? 1 : 0.82),
                        borderRadius: '4px 4px 0 0',
                        transition: 'height 0.2s ease, opacity 0.15s ease'
                      }}
                    />
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: isSelected ? '700' : '500',
                        color: isSelected ? '#0F3D6E' : '#526277',
                        padding: '6px 0 8px',
                        whiteSpace: 'nowrap',
                        fontFamily: 'var(--font-mono)',
                        fontVariantNumeric: 'tabular-nums'
                      }}
                    >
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
