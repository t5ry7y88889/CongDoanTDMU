import React from 'react';

function getScheduleStatusMeta(status) {
  const st = String(status || 'pending').toLowerCase();
  if (st === 'published' || st === 'done') {
    return { label: 'ĐÃ XUẤT BẢN', bg: '#DCFCE7', color: '#166534', isPending: false };
  }
  if (st === 'cancelled') {
    return { label: 'ĐÃ HỦY', bg: '#F1F5F9', color: '#475569', isPending: false };
  }
  if (st === 'failed') {
    return { label: 'LỖI ĐĂNG', bg: '#FEE2E2', color: '#991B1B', isPending: false };
  }
  if (st === 'processing') {
    return { label: 'ĐANG XỬ LÝ', bg: '#EDF4FC', color: '#165699', isPending: false };
  }
  return { label: '⏳ CHỜ ĐẾN GIỜ', bg: '#FEF3C7', color: '#92400E', isPending: true };
}

function formatChannelName(ch) {
  const s = String(ch || 'web').toLowerCase();
  if (s === 'facebook' || s === 'fb') return 'Facebook';
  if (s === 'zalo' || s === 'zalo_oa' || s === 'zalo_group') return 'Zalo';
  return 'Website';
}

export default function StudioScheduleChannel({
  scheduleChannels,
  setScheduleChannels,
  scheduledAt,
  setScheduledAt,
  onConfirmSchedule,
  schedulesList,
  onRefreshSchedules,
  onCancelSchedule
}) {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: '24px' }}>
        <div style={{ background: '#FFF', padding: '20px', borderRadius: '10px', border: '1px solid #E2E7EE', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ fontSize: '14px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-calendar-plus" style={{ color: '#0B4F9C' }} /> Hẹn Lịch Xuất Bản Tự Động
          </div>
          <div style={{ fontSize: '12px', color: '#52627A' }}>Hệ thống Dispatcher sẽ tự động quét và phát hành đúng thời gian đã chọn:</div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C', display: 'block', marginBottom: '6px' }}>Chọn các kênh đăng:</label>
            <div style={{ display: 'flex', gap: '12px' }}>
              {[['web', 'Website'], ['fb', 'Facebook'], ['zalo', 'Zalo OA']].map(([ch, label]) => (
                <label key={ch} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}>
                  <input type="checkbox" checked={scheduleChannels[ch]} onChange={e => setScheduleChannels(p => ({ ...p, [ch]: e.target.checked }))} style={{ width: '15px', height: '15px' }} />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C', display: 'block', marginBottom: '6px' }}>Thời gian xuất bản:</label>
            <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px',  boxSizing: 'border-box' }} />
          </div>

          <button onClick={onConfirmSchedule} className="action-btn" style={{ background: '#0B4F9C', color: 'white', justifyContent: 'center', fontWeight: '700', padding: '10px 16px', marginTop: '6px' }}>
            <i className="fa-solid fa-clock" /> Xác Nhận Lập Lịch Tự Động
          </button>
        </div>

        <div style={{ background: '#FFF', padding: '20px', borderRadius: '10px', border: '1px solid #E2E7EE', boxShadow: '0 1px 4px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ fontSize: '14px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-list-check" style={{ color: '#0B4F9C' }} /> Hàng Đợi Lập Lịch ({schedulesList.length})
            </div>
            <button onClick={onRefreshSchedules} style={{ background: 'none', border: 'none', color: '#0B4F9C', fontSize: '12px', cursor: 'pointer', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <i className="fa-solid fa-rotate-right" /> Làm mới
            </button>
          </div>

          {schedulesList.length === 0 ? (
            <div style={{ padding: '40px 10px', textAlign: 'center', color: '#94A3B8', fontSize: '13px' }}>
              <i className="fa-regular fa-calendar-xmark" style={{ fontSize: '28px', marginBottom: '8px', display: 'block', color: '#CBD3DE' }} />
              Chưa có lịch hẹn phát hành nào trong hàng đợi.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '420px', overflowY: 'auto' }}>
              {schedulesList.map(sch => {
                const statusMeta = getScheduleStatusMeta(sch.status);
                const channelList = Array.isArray(sch.channels) && sch.channels.length > 0
                  ? sch.channels
                  : [sch.channelType || sch.channel || 'web'];
                return (
                  <div key={sch.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E7EE', fontSize: '12.5px', gap: '12px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: '700', color: '#182230', marginBottom: '3px' }}>{sch.title || ('Bài viết ID #' + sch.articleId)}</div>
                      <div style={{ color: '#52627A', fontSize: '12px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                        <span>⏰ {new Date(sch.scheduledAt).toLocaleString('vi-VN')}</span>
                        <span>Kênh: {channelList.map(formatChannelName).join(', ')}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                      <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: '700', background: statusMeta.bg, color: statusMeta.color, whiteSpace: 'nowrap' }}>
                        {statusMeta.label}
                      </span>
                      {statusMeta.isPending && (
                        <button type="button" onClick={() => onCancelSchedule(sch.id)} style={{ background: '#FEE2E2', border: 'none', color: '#DC2626', borderRadius: '4px', padding: '4px 8px', cursor: 'pointer', fontSize: '12px', fontWeight: '700' }} title="Hủy lịch hẹn">Hủy</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
