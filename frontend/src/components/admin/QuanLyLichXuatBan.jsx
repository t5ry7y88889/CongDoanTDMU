import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AdminPageHeader,
  AdminLoadingState,
  AdminErrorState,
  AdminEmptyState,
  AdminStatusBadge
} from './common';
import { notify, confirmAction } from '../../utils/dialog';

function normalizeScheduleBucket(sch) {
  const st = String(sch?.status || 'pending').toLowerCase();
  if (st === 'published' || st === 'done') return 'published';
  if (st === 'failed') return 'failed';
  if (st === 'cancelled') return 'cancelled';
  return 'pending';
}

function getScheduleCardStatus(sch) {
  const st = String(sch?.status || 'pending').toLowerCase();
  if (st === 'published' || st === 'done') {
    return { label: 'Đã đăng', tone: 'success', isPending: false, isFailed: false };
  }
  if (st === 'cancelled') {
    return { label: 'Đã hủy', tone: 'neutral', isPending: false, isFailed: false };
  }
  if (st === 'failed') {
    return { label: 'Lỗi đăng', tone: 'danger', isPending: false, isFailed: true };
  }
  if (st === 'processing') {
    return { label: 'Đang xử lý', tone: 'info', isPending: false, isFailed: false };
  }
  const isPast = sch?.scheduledAt ? new Date(sch.scheduledAt) < new Date() : false;
  if (isPast) {
    return { label: 'Đang chờ xử lý', tone: 'info', isPending: true, isFailed: false };
  }
  return { label: 'Chờ đăng', tone: 'info', isPending: true, isFailed: false };
}

function getChannelBadgeMeta(ch) {
  const s = String(ch || 'web').toLowerCase();
  if (s === 'facebook' || s === 'fb') {
    return { label: 'Facebook', bg: '#EAF2FB', color: '#154E8A', border: '#BFDBFE' };
  }
  if (s === 'zalo' || s === 'zalo_oa' || s === 'zalo_group') {
    return { label: s === 'zalo_group' ? 'Nhóm Zalo' : 'Zalo', bg: '#F0FDF4', color: '#15803D', border: '#BBF7D0' };
  }
  return { label: 'Cổng thông tin', bg: '#F1F5F9', color: '#0F3D6E', border: '#CBD5E1' };
}

export default function QuanLyLichXuatBan({ onGoToEditor, embedded = false }) {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'failed' | 'published' | 'cancelled'
  const [busyJobId, setBusyJobId] = useState(null);

  const fetchSchedules = useCallback(async () => {
    setFetchError('');
    try {
      const res = await fetch('/api/publish/schedules');
      if (!res.ok) {
        throw new Error(`Máy chủ phản hồi mã lỗi ${res.status}.`);
      }
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setSchedules(data.data);
      } else {
        throw new Error(data.message || data.error || 'Không thể tải danh sách lịch xuất bản.');
      }
    } catch (e) {
      setFetchError(e?.message || 'Lỗi kết nối máy chủ khi tải lịch xuất bản.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSchedules = useCallback(() => {
    setLoading(true);
    return fetchSchedules();
  }, [fetchSchedules]);

  useEffect(() => {
    const t = setTimeout(() => { fetchSchedules(); }, 0);
    return () => clearTimeout(t);
  }, [fetchSchedules]);

  const handleCancel = async (id) => {
    if (!await confirmAction('Bạn có chắc chắn muốn hủy lịch xuất bản này không?')) return;
    setBusyJobId(id);
    try {
      const res = await fetch(`/api/publish/schedule/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        notify('Đã hủy lịch xuất bản thành công.');
        loadSchedules();
      } else {
        notify(res.message || res.error || 'Không thể hủy lịch.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi hủy lịch.');
    } finally {
      setBusyJobId(null);
    }
  };

  const handleRetryFailed = async (sch) => {
    if (!sch?.articleId) {
      notify('Tác vụ này không có mã bài viết để thử đăng lại.');
      return;
    }
    const rawChannels = Array.isArray(sch.channels) && sch.channels.length > 0
      ? sch.channels
      : [sch.channelType || 'web'];
    const normalizedChannels = rawChannels.map((c) => {
      const s = String(c || 'web').toLowerCase();
      if (s === 'fb') return 'facebook';
      if (s === 'zalo_oa' || s === 'zalo_group') return 'zalo';
      return s;
    });

    setBusyJobId(sch.id);
    try {
      const res = await fetch('/api/publish/now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: sch.articleId,
          channels: normalizedChannels
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const resultsObj = data.data?.results || {};
        const failedCh = Object.entries(resultsObj).filter(([, r]) => !r?.success).map(([k]) => k);
        if (failedCh.length === 0) {
          notify('Đã thử đăng lại thành công.');
        } else {
          notify(`Đã thực thi lại nhưng vẫn còn kênh lỗi: ${failedCh.join(', ')}.`);
        }
        loadSchedules();
      } else {
        notify(data.error || data.message || 'Không thể thử đăng lại tác vụ này.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi thử đăng lại.');
    } finally {
      setBusyJobId(null);
    }
  };

  const counts = useMemo(() => {
    const acc = { all: schedules.length, pending: 0, failed: 0, published: 0, cancelled: 0 };
    schedules.forEach((sch) => {
      const bucket = normalizeScheduleBucket(sch);
      if (acc[bucket] !== undefined) acc[bucket] += 1;
    });
    return acc;
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    if (statusFilter === 'all') return schedules;
    return schedules.filter((sch) => normalizeScheduleBucket(sch) === statusFilter);
  }, [schedules, statusFilter]);

  const filterTabs = [
    { id: 'all', label: 'Tất cả', count: counts.all },
    { id: 'pending', label: 'Chờ đăng', count: counts.pending },
    { id: 'failed', label: 'Lỗi', count: counts.failed },
    { id: 'published', label: 'Đã đăng', count: counts.published },
    { id: 'cancelled', label: 'Đã hủy', count: counts.cancelled }
  ];

  return (
    <div className={embedded ? '' : 'admin-page'}>
      <div style={embedded ? undefined : { maxWidth: '1260px', margin: '0 auto' }}>
        {!embedded && (
          <AdminPageHeader
            title="Lịch xuất bản & hàng đợi phân phối đa kênh"
            subtitle="Quản lý tin bài hẹn giờ phát hành lên Cổng thông tin, Fanpage Facebook và Nhóm Zalo."
            actions={(
              <>
                <button
                  type="button"
                  onClick={loadSchedules}
                  disabled={loading}
                  className="admin-btn admin-btn--secondary"
                >
                  <i className={`fa-solid fa-rotate-right ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
                  <span>Làm mới</span>
                </button>
                {onGoToEditor && (
                  <button
                    type="button"
                    onClick={onGoToEditor}
                    className="admin-btn admin-btn--primary"
                  >
                    <i className="fa-solid fa-plus" aria-hidden="true" />
                    <span>Lập lịch bài mới</span>
                  </button>
                )}
              </>
            )}
          />
        )}

        {/* Status Filter Tabs */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '16px'
          }}
        >
          <div
            role="tablist"
            aria-label="Lọc lịch xuất bản theo trạng thái"
            style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}
          >
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.id)}
                  style={{
                    minHeight: '34px',
                    padding: '0 12px',
                    borderRadius: '6px',
                    border: active ? '1px solid #0F3D6E' : '1px solid #94A3B8',
                    background: active ? '#0F3D6E' : '#FFFFFF',
                    color: active ? '#FFFFFF' : '#1E293B',
                    fontSize: '12.5px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <span>{tab.label}</span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontVariantNumeric: 'tabular-nums',
                      fontSize: '12px',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      background: active ? 'rgba(255,255,255,0.18)' : (tab.id === 'failed' && tab.count > 0 ? '#FEF2F2' : '#EAF2FB'),
                      color: active ? '#FFFFFF' : (tab.id === 'failed' && tab.count > 0 ? '#B91C1C' : '#0F3D6E')
                    }}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {embedded && (
            <button
              type="button"
              onClick={loadSchedules}
              disabled={loading}
              className="admin-btn admin-btn--secondary admin-btn--sm"
            >
              <i className={`fa-solid fa-rotate-right ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
              <span>Làm mới lịch</span>
            </button>
          )}
        </div>

        {loading ? (
          <AdminLoadingState message="Đang nạp danh sách lịch hẹn phát hành..." rows={4} />
        ) : fetchError ? (
          <AdminErrorState
            title="Không thể tải lịch xuất bản"
            message={fetchError}
            onRetry={loadSchedules}
          />
        ) : filteredSchedules.length === 0 ? (
          <AdminEmptyState
            icon="fa-regular fa-calendar-xmark"
            title={statusFilter === 'all' ? 'Chưa có tác vụ nào trong hàng đợi' : 'Không có tác vụ phù hợp trạng thái đang lọc'}
            description={
              statusFilter === 'all'
                ? 'Khi soạn thảo tin bài, chọn mục hẹn lịch để đặt thời gian phát hành tự động đa kênh.'
                : 'Chọn trạng thái khác hoặc bấm "Tất cả" để xem toàn bộ lịch xuất bản.'
            }
            actionLabel={statusFilter !== 'all' ? 'Xem tất cả' : (onGoToEditor ? 'Mở trình soạn thảo tin bài' : undefined)}
            onAction={statusFilter !== 'all' ? () => setStatusFilter('all') : onGoToEditor}
          />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '14px' }}>
            {filteredSchedules.map((sch) => {
              const statusMeta = getScheduleCardStatus(sch);
              const channelList = Array.isArray(sch.channels) && sch.channels.length > 0
                ? sch.channels
                : [sch.channelType || 'web'];
              const isBusy = busyJobId === sch.id;

              return (
                <div
                  key={sch.id}
                  style={{
                    background: '#FFFFFF',
                    borderRadius: '8px',
                    border: '1px solid #DCE6F2',
                    padding: '16px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                      <AdminStatusBadge tone={statusMeta.tone}>
                        {statusMeta.label}
                      </AdminStatusBadge>
                      <span style={{ fontSize: '12px', fontWeight: '600', color: '#0F3D6E', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <i className="fa-regular fa-clock" aria-hidden="true" />
                        <span>{sch.scheduledAt ? new Date(sch.scheduledAt).toLocaleString('vi-VN') : 'Chưa đặt giờ'}</span>
                      </span>
                    </div>

                    <h3 style={{ fontSize: '14.5px', fontWeight: '700', color: '#1E293B', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                      {sch.title || 'Bài viết chưa đặt tiêu đề'}
                    </h3>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: sch.error ? '10px' : '4px' }}>
                      {channelList.map((ch, idx) => {
                        const badge = getChannelBadgeMeta(ch);
                        return (
                          <span
                            key={`${ch}-${idx}`}
                            style={{
                              fontSize: '12px',
                              padding: '2px 8px',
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

                    {sch.error && statusMeta.isFailed && (
                      <div style={{ fontSize: '12px', color: '#B91C1C', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '6px', padding: '7px 10px', wordBreak: 'break-word', lineHeight: 1.45 }}>
                        {sch.error}
                      </div>
                    )}
                  </div>

                  {(statusMeta.isPending || statusMeta.isFailed || sch.executedAt || sch.externalPostUrl) && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', borderTop: '1px solid #DCE6F2', paddingTop: '12px' }}>
                      <div style={{ fontSize: '12px', color: '#526277', fontFamily: 'var(--font-mono)' }}>
                        {sch.executedAt ? `Thực thi: ${new Date(sch.executedAt).toLocaleString('vi-VN')}` : ''}
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        {sch.externalPostUrl && normalizeScheduleBucket(sch) === 'published' && (
                          <a
                            href={sch.externalPostUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="admin-btn admin-btn--secondary admin-btn--sm"
                          >
                            <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                            <span>Xem bài</span>
                          </a>
                        )}
                        {statusMeta.isFailed && sch.articleId && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRetryFailed(sch)}
                            className="admin-btn admin-btn--primary admin-btn--sm"
                          >
                            <i className={`fa-solid fa-rotate-right ${isBusy ? 'fa-spin' : ''}`} aria-hidden="true" />
                            <span>{isBusy ? 'Đang thử lại...' : 'Thử đăng lại'}</span>
                          </button>
                        )}
                        {statusMeta.isPending && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancel(sch.id)}
                            className="admin-btn admin-btn--danger admin-btn--sm"
                          >
                            <i className="fa-solid fa-trash" aria-hidden="true" />
                            <span>Hủy lịch</span>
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
    </div>
  );
}
