import React from 'react';
import { formatNumber } from './dashboardLabels';

export default function ChannelDistributionCard({ byChannel, onOpenSection }) {
  const maxChannelCount = Math.max(
    Number(byChannel.web) || 0,
    Number(byChannel.facebook) || 0,
    Number(byChannel.zalo) || 0,
    1
  );
  const totalSchedules =
    (Number(byChannel.scheduledPending) || 0) +
    (Number(byChannel.scheduledPublished) || 0) +
    (Number(byChannel.scheduledFailed) || 0) +
    (Number(byChannel.scheduledCancelled) || 0);

  return (
    <div className="admin-panel" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="admin-panel-head">
        <h3 className="admin-panel-title">Phân kênh xuất bản</h3>
        <button
          type="button"
          onClick={() => onOpenSection('schedule')}
          style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
        >
          Lịch đăng →
        </button>
      </div>
      <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[
            { key: 'web', label: 'Website (Cổng thông tin)', icon: 'fa-solid fa-globe', value: Number(byChannel.web) || 0, color: '#0D3B6E' },
            { key: 'facebook', label: 'Facebook Fanpage', icon: 'fa-brands fa-facebook', value: Number(byChannel.facebook) || 0, color: '#165699' },
            { key: 'zalo', label: 'Zalo', icon: 'fa-solid fa-comment-dots', value: Number(byChannel.zalo) || 0, color: '#3B82F6' }
          ].map((ch) => {
            const widthPct = ch.value > 0 ? Math.max(4, Math.round((ch.value / maxChannelCount) * 100)) : 0;
            const sharePct = byChannel.web > 0 && ch.key !== 'web'
              ? Math.round((ch.value / byChannel.web) * 100)
              : null;
            return (
              <div key={ch.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', marginBottom: '5px', gap: '8px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: '#182230', fontWeight: '600' }}>
                    <i className={ch.icon} style={{ color: ch.color, fontSize: '13px', width: '16px', textAlign: 'center' }} aria-hidden="true" />
                    <span>{ch.label}</span>
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', color: '#182230', fontWeight: '600', fontSize: '12.5px' }}>
                    {formatNumber(ch.value)} bài
                    {sharePct !== null && (
                      <span style={{ color: '#475569', fontWeight: '500', marginLeft: '6px' }}>({sharePct}%)</span>
                    )}
                  </span>
                </div>
                <div style={{ height: '8px', background: '#E2E8F0', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${widthPct}%`, background: ch.color, borderRadius: '4px', transition: 'width 0.25s ease' }} />
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 'auto', borderTop: '1px solid #E2E8F0', paddingTop: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#475569' }}>Hàng đợi lịch đăng đa kênh</span>
            <span style={{ fontSize: '12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
              Tổng: {formatNumber(totalSchedules)}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
            {[
              { label: 'Chờ đăng', value: byChannel.scheduledPending, color: '#165699', bg: '#EDF4FC' },
              { label: 'Đã đăng', value: byChannel.scheduledPublished, color: '#15803D', bg: '#F0FDF4' },
              { label: 'Lỗi', value: byChannel.scheduledFailed, color: '#B91C1C', bg: '#FEF2F2' },
              { label: 'Đã hủy', value: byChannel.scheduledCancelled, color: '#475569', bg: '#F1F5F9' }
            ].map((s) => (
              <div key={s.label} style={{ background: s.bg, borderRadius: '6px', padding: '8px 6px', textAlign: 'center', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '18px', fontWeight: '700', color: s.color, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
                  {formatNumber(s.value)}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', fontWeight: '500', marginTop: '2px' }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
