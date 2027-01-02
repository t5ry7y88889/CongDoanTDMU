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
        <h2 className="admin-panel-title" style={{ margin: 0 }}>Phân kênh xuất bản</h2>
        <button
          type="button"
          onClick={() => onOpenSection('articles?sub=schedule')}
          className="admin-btn admin-btn--ghost admin-btn--sm"
          style={{ color: '#154E8A' }}
        >
          Lịch đăng
        </button>
      </div>
      <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[
            { key: 'web', label: 'Cổng thông tin', icon: 'fa-solid fa-globe', value: Number(byChannel.web) || 0, color: '#0F3D6E' },
            { key: 'facebook', label: 'Facebook Fanpage', icon: 'fa-brands fa-facebook', value: Number(byChannel.facebook) || 0, color: '#154E8A' },
            { key: 'zalo', label: 'Nhóm Zalo', icon: 'fa-solid fa-comment-dots', value: Number(byChannel.zalo) || 0, color: '#2563EB' }
          ].map((ch) => {
            const widthPct = ch.value > 0 ? Math.max(4, Math.round((ch.value / maxChannelCount) * 100)) : 0;
            const sharePct = byChannel.web > 0 && ch.key !== 'web'
              ? Math.round((ch.value / byChannel.web) * 100)
              : null;
            return (
              <div key={ch.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', marginBottom: '5px', gap: '8px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: '#1E293B', fontWeight: '600' }}>
                    <i className={ch.icon} style={{ color: ch.color, fontSize: '13px', width: '16px', textAlign: 'center' }} aria-hidden="true" />
                    <span>{ch.label}</span>
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', color: '#1E293B', fontWeight: '600', fontSize: '12.5px' }}>
                    {formatNumber(ch.value)} bài
                    {sharePct !== null && (
                      <span style={{ color: '#526277', fontWeight: '500', marginLeft: '6px' }}>({sharePct}%)</span>
                    )}
                  </span>
                </div>
                <div style={{ height: '8px', background: '#E2E8F0', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${widthPct}%`, background: ch.color, borderRadius: '4px', transition: 'width 0.2s ease' }} />
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ borderTop: '1px solid #DCE6F2', paddingTop: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#475569' }}>Hàng đợi lịch đăng</span>
            <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
              Tổng: {formatNumber(totalSchedules)}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
            {[
              { label: 'Chờ đăng', value: byChannel.scheduledPending, color: '#154E8A', bg: '#EAF2FB', border: '#BFDBFE' },
              { label: 'Đã đăng', value: byChannel.scheduledPublished, color: '#15803D', bg: '#F0FDF4', border: '#BBF7D0' },
              { label: 'Lỗi', value: byChannel.scheduledFailed, color: '#B91C1C', bg: '#FEF2F2', border: '#FECACA' },
              { label: 'Đã hủy', value: byChannel.scheduledCancelled, color: '#334155', bg: '#F1F5F9', border: '#CBD5E1' }
            ].map((s) => (
              <div key={s.label} style={{ background: s.bg, borderRadius: '6px', padding: '8px 6px', textAlign: 'center', border: `1px solid ${s.border}` }}>
                <div style={{ fontSize: '17px', fontWeight: '700', color: s.color, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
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
