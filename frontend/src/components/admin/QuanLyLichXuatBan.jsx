import React, { useState, useEffect } from 'react';
import { notify, confirmAction } from '../../utils/dialog';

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
          <h1 style={{ fontSize: '21px', fontWeight: '700', color: '#004A99', margin: '0 0 4px 0' }}>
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
        <div style={{ background: 'white', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '52px 20px', textAlign: 'center' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '8px', background: '#F1F5F9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', fontSize: '22px' }}>
            <i className="fa-regular fa-calendar-xmark" aria-hidden="true" />
          </div>
          <h2 style={{ fontSize: '15.5px', fontWeight: '700', color: '#0F172A', margin: '0 0 6px' }}>Hiện không có bài viết nào trong hàng đợi hẹn giờ</h2>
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
            const isPast = new Date(sch.scheduledAt) < new Date();
            return (
              <div
                key={sch.id}
                style={{
                  background: 'white',
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: '9999px',
                      fontSize: '11px',
                      fontWeight: '700',
                      background: isPast ? '#FEF3C7' : '#DCFCE7',
                      color: isPast ? '#92400E' : '#166534',
                      border: `1px solid ${isPast ? '#93C5FD' : '#86EFAC'}`
                    }}>
                      {isPast ? 'ĐANG XỬ LÝ / CHỜ TRIGGER' : 'SẮP PHÁT HÀNH'}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#004A99' }}>
                      ⏰ {new Date(sch.scheduledAt).toLocaleString('vi-VN')}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#0F172A', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                    {sch.title || 'Bài viết chưa đặt tiêu đề'}
                  </h3>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
                    {(sch.channels || []).map(ch => (
                      <span
                        key={ch}
                        style={{
                          fontSize: '11px',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          background: ch === 'facebook' ? '#1877F215' : ch === 'zalo' ? '#0068FF15' : '#004A9915',
                          color: ch === 'facebook' ? '#1877F2' : ch === 'zalo' ? '#0068FF' : '#004A99',
                          fontWeight: '600',
                          border: `1px solid ${ch === 'facebook' ? '#1877F240' : ch === 'zalo' ? '#0068FF40' : '#004A9940'}`
                        }}
                      >
                        {ch === 'facebook' ? 'Facebook' : ch === 'zalo' ? 'Zalo OA' : 'Cổng TTDT'}
                      </span>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #F1F5F9', paddingTop: '12px' }}>
                  <button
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
                    <i className="fa-solid fa-trash me-1" /> Hủy Lịch
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
