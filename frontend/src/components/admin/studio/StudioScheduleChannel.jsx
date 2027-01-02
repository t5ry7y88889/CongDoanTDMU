import React, { useState } from 'react';
import AdminStatusBadge from '../common/AdminStatusBadge';

function getScheduleStatusMeta(status) {
  const st = String(status || 'pending').toLowerCase();
  if (st === 'published' || st === 'done') {
    return { label: 'Đã xuất bản', tone: 'success', icon: 'fa-solid fa-circle-check', isPending: false };
  }
  if (st === 'cancelled') {
    return { label: 'Đã hủy', tone: 'neutral', icon: 'fa-solid fa-ban', isPending: false };
  }
  if (st === 'failed') {
    return { label: 'Lỗi đăng', tone: 'danger', icon: 'fa-solid fa-circle-exclamation', isPending: false };
  }
  if (st === 'processing') {
    return { label: 'Đang xử lý', tone: 'info', icon: 'fa-solid fa-circle-notch fa-spin', isPending: false };
  }
  return { label: 'Chờ đến giờ', tone: 'info', icon: 'fa-regular fa-clock', isPending: true };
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
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (isSubmitting || typeof onConfirmSchedule !== 'function') return;
    setIsSubmitting(true);
    try {
      await onConfirmSchedule();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px', background: '#F4F7FB' }}>
      <h1 className="sr-only">Lập lịch xuất bản đa kênh</h1>

      <div className="studio-schedule-grid">
        <div
          style={{
            background: '#FFFFFF',
            padding: '20px',
            borderRadius: '8px',
            border: '1px solid #DCE6F2',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px'
          }}
        >
          <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0F3D6E', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-calendar-plus" style={{ color: '#154E8A' }} aria-hidden="true" />
            <span>Hẹn lịch xuất bản tự động</span>
          </div>
          <p style={{ margin: 0, fontSize: '12.5px', color: '#475569', lineHeight: 1.5 }}>
            Hệ thống sẽ tự động kiểm tra và phát hành bài viết đúng thời gian đã chọn trên các kênh đã bật.
          </p>

          <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E', marginBottom: '8px', padding: 0 }}>
              Chọn các kênh phát hành
            </legend>
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
              {[
                ['web', 'Website'],
                ['fb', 'Facebook'],
                ['zalo', 'Zalo OA']
              ].map(([ch, label]) => {
                const inputId = `schedule-channel-${ch}`;
                return (
                  <label
                    key={ch}
                    htmlFor={inputId}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: '#1E293B', cursor: 'pointer' }}
                  >
                    <input
                      id={inputId}
                      type="checkbox"
                      checked={Boolean(scheduleChannels[ch])}
                      onChange={(e) => setScheduleChannels((p) => ({ ...p, [ch]: e.target.checked }))}
                      style={{ width: '15px', height: '15px', accentColor: '#154E8A' }}
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="admin-field">
            <label htmlFor="schedule-datetime-input" className="admin-label">
              Thời gian xuất bản
            </label>
            <input
              id="schedule-datetime-input"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="admin-input"
            />
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className="action-btn studio-btn-primary"
            style={{
              justifyContent: 'center',
              width: '100%',
              marginTop: '4px',
              background: isSubmitting ? '#E2E8F0' : '#154E8A',
              borderColor: isSubmitting ? '#CBD5E1' : '#154E8A',
              color: isSubmitting ? '#475569' : '#FFFFFF'
            }}
          >
            <i className={`fa-solid ${isSubmitting ? 'fa-circle-notch fa-spin' : 'fa-clock'}`} aria-hidden="true" />
            <span>{isSubmitting ? 'Đang lưu lịch phát hành...' : 'Xác nhận lập lịch tự động'}</span>
          </button>
        </div>

        <div
          style={{
            background: '#FFFFFF',
            padding: '20px',
            borderRadius: '8px',
            border: '1px solid #DCE6F2',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
            <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0F3D6E', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-list-check" style={{ color: '#154E8A' }} aria-hidden="true" />
              <span>Hàng đợi lập lịch ({schedulesList.length})</span>
            </div>
            <button
              type="button"
              onClick={onRefreshSchedules}
              style={{
                background: '#FFFFFF',
                border: '1px solid #94A3B8',
                borderRadius: '6px',
                padding: '5px 10px',
                color: '#154E8A',
                fontSize: '12px',
                cursor: 'pointer',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <i className="fa-solid fa-rotate-right" aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          </div>

          {schedulesList.length === 0 ? (
            <div style={{ padding: '40px 12px', textAlign: 'center', color: '#526277', fontSize: '13px' }}>
              <i className="fa-regular fa-calendar-xmark" aria-hidden="true" style={{ fontSize: '26px', marginBottom: '8px', display: 'block', color: '#94A3B8' }} />
              Chưa có lịch hẹn phát hành nào trong hàng đợi.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '420px', overflowY: 'auto' }}>
              {schedulesList.map((sch) => {
                const statusMeta = getScheduleStatusMeta(sch.status);
                const channelList = Array.isArray(sch.channels) && sch.channels.length > 0
                  ? sch.channels
                  : [sch.channelType || sch.channel || 'web'];
                return (
                  <div
                    key={sch.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      background: '#F4F7FB',
                      borderRadius: '8px',
                      border: '1px solid #DCE6F2',
                      fontSize: '12.5px',
                      gap: '12px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                      <div style={{ fontWeight: 700, color: '#1E293B', marginBottom: '4px' }}>
                        {sch.title || `Bài viết mã #${sch.articleId}`}
                      </div>
                      <div style={{ color: '#526277', fontSize: '12px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <i className="fa-regular fa-clock" aria-hidden="true" />
                          <span>{new Date(sch.scheduledAt).toLocaleString('vi-VN')}</span>
                        </span>
                        <span>Kênh: {channelList.map(formatChannelName).join(', ')}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <AdminStatusBadge tone={statusMeta.tone} icon={statusMeta.icon}>
                        {statusMeta.label}
                      </AdminStatusBadge>
                      {statusMeta.isPending && (
                        <button
                          type="button"
                          onClick={() => onCancelSchedule(sch.id)}
                          style={{
                            background: '#FEF2F2',
                            border: '1px solid #FECACA',
                            color: '#B91C1C',
                            borderRadius: '6px',
                            padding: '4px 9px',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: 700
                          }}
                          title="Hủy lịch hẹn"
                        >
                          Hủy
                        </button>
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
