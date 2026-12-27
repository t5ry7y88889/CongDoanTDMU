import React, { useState, useEffect } from 'react';
import { notify, confirmAction } from '../../utils/dialog';

function getScheduleCardStatus(sch) {
  const st = String(sch?.status || 'pending').toLowerCase();
  if (st === 'published' || st === 'done') {
    return { label: 'Đã xuất bản', bg: '#DCFCE7', color: '#166534', border: '#86EFAC', isPending: false };
  }
  if (st === 'cancelled') {
    return { label: 'Đã hủy', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1', isPending: false };
  }
  if (st === 'failed') {
    return { label: 'Lỗi đăng', bg: '#FEE2E2', color: '#991B1B', border: '#FCA5A5', isPending: false };
  }
  if (st === 'processing') {
    return { label: 'Đang xử lý', bg: '#EDF4FC', color: '#165699', border: '#BFDBFE', isPending: false };
  }
  const isPast = sch?.scheduledAt ? new Date(sch.scheduledAt) < new Date() : false;
  if (isPast) {
    return { label: 'Đang chờ phát hành', bg: '#FEF3C7', color: '#92400E', border: '#FDE68A', isPending: true };
  }
  return { label: 'Sắp phát hành', bg: '#EDF4FC', color: '#0B4F9C', border: '#BFDBFE', isPending: true };
}

function getChannelBadgeMeta(ch) {
  const s = String(ch || 'web').toLowerCase();
  if (s === 'facebook' || s === 'fb') {
    return { label: 'Facebook', bg: '#1877F215', color: '#1877F2', border: '#1877F240' };
  }
  if (s === 'zalo' || s === 'zalo_oa' || s === 'zalo_group') {
    return { label: s === 'zalo_group' ? 'Nhóm Zalo' : 'Zalo OA', bg: '#0068FF15', color: '#0068FF', border: '#0068FF40' };
  }
  return { label: 'Cổng TTDT', bg: '#0B4F9C15', color: '#0B4F9C', border: '#0B4F9C40' };
}

export default function QuanLyLichXuatBan({ onGoToEditor, embedded = false }) {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchSchedules = async () => {
    try {
      const res = await fetch('/api/publish/schedules').then(r => r.json());
      if (res.success && Array.isArray(res.data)) {
        setSchedules(res.data);
      }
    } catch (e) {
      console.error('Lỗi nạp lịch xuất bản:', e);
    } finally {
      setLoading(false);
    }
  };

  const loadSchedules = () => {
    setLoading(true);
    return fetchSchedules();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchSchedules(); }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleCancel = async (id) => {
    if (!await confirmAction('Bạn có chắc chắn muốn hủy lịch xuất bản này không?')) return;
    try {
      const res = await fetch(`/api/publish/schedule/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        notify('Đã hủy lịch xuất bản thành công!');
        loadSchedules();
      } else {
        notify(res.message || 'Không thể hủy lịch!');
      }
    } catch {
      notify('Lỗi kết nối máy chủ!');
    }
  };

  return (
    <div className={embedded ? '' : 'admin-page'}>
      {!embedded && (
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '21px', fontWeight: '700', color: '#182230', margin: '0 0 4px 0' }}>
            Lịch xuất bản &amp; hàng đợi phân phối đa kênh
          </h1>
          <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
            Quản lý tin bài hẹn giờ phát hành lên Cổng thông tin, Fanpage Facebook và Zalo.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={loadSchedules}
            className="action-btn studio-btn-secondary"
          >
            <i className="fa-solid fa-rotate-right" aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          {onGoToEditor && (
            <button
              type="button"
              onClick={onGoToEditor}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" />
              <span>Lập lịch bài mới</span>
            </button>
          )}
        </div>
      </header>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#475569' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x" style={{ marginBottom: '12px' }} aria-hidden="true" />
          <div>Đang nạp danh sách lịch hẹn phát hành...</div>
        </div>
      ) : schedules.length === 0 ? (
        <div style={{ background: 'white', border: '1px solid #E2E7EE', borderRadius: '8px', padding: '52px 20px', textAlign: 'center' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '8px', background: '#F1F5F9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', fontSize: '22px' }}>
            <i className="fa-regular fa-calendar-xmark" aria-hidden="true" />
          </div>
          <h2 style={{ fontSize: '15.5px', fontWeight: '700', color: '#182230', margin: '0 0 6px' }}>Hiện không có bài viết nào trong hàng đợi hẹn giờ</h2>
          <p style={{ fontSize: '13px', color: '#475569', maxWidth: '420px', margin: '0 auto 18px' }}>
            Khi soạn thảo tin bài, chọn mục &quot;Hẹn lịch&quot; để đặt thời gian phát hành tự động đa kênh.
          </p>
          {onGoToEditor && (
            <button
              type="button"
              onClick={onGoToEditor}
              className="action-btn studio-btn-primary"
            >
              Mở trình soạn thảo tin bài
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '14px' }}>
          {schedules.map(sch => {
            const statusMeta = getScheduleCardStatus(sch);
            const channelList = Array.isArray(sch.channels) && sch.channels.length > 0
              ? sch.channels
              : [sch.channelType || 'web'];
            return (
              <div
                key={sch.id}
                style={{
                  background: 'white',
                  borderRadius: '8px',
                  border: '1px solid #E2E7EE',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: '9999px',
                      fontSize: '12px',
                      fontWeight: '700',
                      background: statusMeta.bg,
                      color: statusMeta.color,
                      border: `1px solid ${statusMeta.border}`
                    }}>
                      {statusMeta.label}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C' }}>
                      ⏰ {sch.scheduledAt ? new Date(sch.scheduledAt).toLocaleString('vi-VN') : 'Chưa đặt giờ'}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#182230', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                    {sch.title || 'Bài viết chưa đặt tiêu đề'}
                  </h3>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: sch.error ? '10px' : '16px' }}>
                    {channelList.map((ch, idx) => {
                      const badge = getChannelBadgeMeta(ch);
                      return (
                        <span
                          key={`${ch}-${idx}`}
                          style={{
                            fontSize: '12px',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            background: badge.bg,
                            color: badge.color,
                            fontWeight: '600',
                            border: `1px solid ${badge.border}`
                          }}
                        >
                          {badge.label}
                        </span>
                      );
                    })}
                  </div>

                  {sch.error && String(sch.status || '').toLowerCase() === 'failed' && (
                    <div style={{ fontSize: '12px', color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '6px', padding: '6px 10px', marginBottom: '12px', wordBreak: 'break-word' }}>
                      {sch.error}
                    </div>
                  )}
                </div>

                {(statusMeta.isPending || sch.executedAt || sch.externalPostUrl) && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', borderTop: '1px solid #F1F5F9', paddingTop: '12px' }}>
                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      {sch.executedAt ? `Thực thi: ${new Date(sch.executedAt).toLocaleString('vi-VN')}` : ''}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      {sch.externalPostUrl && (String(sch.status || '').toLowerCase() === 'published' || String(sch.status || '').toLowerCase() === 'done') && (
                        <a
                          href={sch.externalPostUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: '#0B4F9C', fontSize: '12px', fontWeight: '600', textDecoration: 'none' }}
                        >
                          Xem bài →
                        </a>
                      )}
                      {statusMeta.isPending && (
                        <button
                          type="button"
                          onClick={() => handleCancel(sch.id)}
                          style={{
                            background: '#FEE2E2',
                            color: '#991B1B',
                            border: '1px solid #FCA5A5',
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                        >
                          <i className="fa-solid fa-trash me-1" aria-hidden="true" /> Hủy Lịch
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
