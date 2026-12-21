import React, { useState, useEffect, useCallback } from 'react';

export default function QuanLyNhatKyTacNghiep({ embedded = false }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('all');

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/audits').then(r => r.json());
      if (res.success && Array.isArray(res.data)) {
        setLogs(res.data);
      } else {
        setLogs([]);
      }
    } catch (e) {
      console.error('Lỗi nạp nhật ký:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadLogs = () => {
    setLoading(true);
    return fetchLogs();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchLogs(); }, 0);
    return () => clearTimeout(t);
  }, [fetchLogs]);

  const filteredLogs = logs.filter(log => {
    const text = ((log.user_name || '') + (log.user_email || '') + (log.target || '') + (log.details || '') + (log.action || '')).toLowerCase();
    const matchSearch = text.includes(search.toLowerCase());
    const matchAction = filterAction === 'all' || log.action?.toLowerCase().includes(filterAction.toLowerCase());
    return matchSearch && matchAction;
  });

  const getBadgeStyle = (act) => {
    const a = (act || '').toUpperCase();
    if (a.includes('XUẤT_BẢN') || a.includes('PUBLISH')) return { bg: '#DCFCE7', color: '#166534', border: '#86EFAC' };
    if (a.includes('XÓA') || a.includes('DELETE')) return { bg: '#FEE2E2', color: '#991B1B', border: '#FCA5A5' };
    if (a.includes('CẬP_NHẬT') || a.includes('UPDATE')) return { bg: '#FEF3C7', color: '#92400E', border: '#A5C9F2' };
    return { bg: '#E0F2FE', color: '#075985', border: '#CBD3DE' };
  };

  return (
    <div className={embedded ? '' : 'admin-page'}>
      {embedded ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
            Theo dõi lịch sử biên tập, xuất bản, cập nhật văn bản và thiết lập cấu hình của cán bộ.
          </p>
          <button type="button" onClick={loadLogs} className="action-btn studio-btn-secondary">
            <i className="fa-solid fa-rotate-right" aria-hidden="true" />
            <span>Làm mới nhật ký</span>
          </button>
        </div>
      ) : (
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '21px', fontWeight: '700', color: '#182230', margin: '0 0 4px 0' }}>
            Nhật ký tác nghiệp &amp; vết kiểm duyệt
          </h1>
          <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
            Theo dõi lịch sử biên tập, xuất bản, cập nhật văn bản và thiết lập cấu hình của cán bộ.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          className="action-btn studio-btn-secondary"
        >
          <i className="fa-solid fa-rotate-right" aria-hidden="true" />
          <span>Làm mới nhật ký</span>
        </button>
      </header>
      )}

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '240px', position: 'relative' }}>
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
          <input
            type="text"
            aria-label="Tìm nhật ký theo cán bộ, đối tượng, nội dung thao tác"
            placeholder="Tìm theo cán bộ, đối tượng, nội dung thao tác..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 14px 10px 40px',
              borderRadius: '8px',
              border: '1px solid #CBD3DE',
              fontSize: '13.5px',
              background: 'white',
              boxSizing: 'border-box'
            }}
          />
        </div>
        <select
          aria-label="Lọc nhật ký theo loại hành động"
          value={filterAction}
          onChange={e => setFilterAction(e.target.value)}
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            border: '1px solid #CBD3DE',
            fontSize: '13.5px',
            background: 'white',
            fontWeight: '600',
            color: '#334155'
          }}
        >
          <option value="all">Tất cả hành động</option>
          <option value="XUẤT_BẢN">Xuất bản</option>
          <option value="CẬP_NHẬT">Cập nhật / Chỉnh sửa</option>
          <option value="XÓA">Xóa dữ liệu</option>
          <option value="CẤU_HÌNH">Cấu hình hệ thống</option>
        </select>
      </div>

      {/* Logs Table */}
      <div style={{ background: 'white', borderRadius: '12px', border: '1px solid #E2E7EE', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
          <thead>
            <tr style={{ background: '#F1F5F9', borderBottom: '1px solid #CBD3DE', color: '#475569', fontWeight: '700' }}>
              <th style={{ padding: '14px 16px', width: '160px' }}>Thời gian</th>
              <th style={{ padding: '14px 16px', width: '220px' }}>Cán bộ thực hiện</th>
              <th style={{ padding: '14px 16px', width: '150px' }}>Hành động</th>
              <th style={{ padding: '14px 16px' }}>Đối tượng & Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="4" style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>
                  <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px' }} /> Đang tải lịch sử tác nghiệp...
                </td>
              </tr>
            ) : filteredLogs.length === 0 ? (
              <tr>
                <td colSpan="4" style={{ padding: '44px', textAlign: 'center', color: '#475569' }}>
                  <div style={{ fontWeight: '700', color: '#1E293B', marginBottom: '4px' }}>Chưa có sự kiện tác nghiệp nào khớp bộ lọc</div>
                  <div style={{ fontSize: '12.5px' }}>Các thao tác biên tập, duyệt bài và cập nhật dữ liệu sẽ tự động ghi nhận tại đây.</div>
                </td>
              </tr>
            ) : (
              filteredLogs.map((log, idx) => {
                const badge = getBadgeStyle(log.action);
                return (
                  <tr key={log.id || idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '14px 16px', color: '#475569', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: '600', color: '#334155' }}>
                        {log.created_at ? new Date(log.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                      </div>
                      <div style={{ fontSize: '11.5px' }}>
                        {log.created_at ? new Date(log.created_at).toLocaleDateString('vi-VN') : '-'}
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: '700', color: '#0B4F9C' }}>
                        {log.user_name || 'Cán bộ Công đoàn'}
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>
                        {log.user_email || '-'}
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{
                        display: 'inline-block',
                        padding: '4px 10px',
                        borderRadius: '9999px',
                        fontSize: '11px',
                        fontWeight: '700',
                        background: badge.bg,
                        color: badge.color,
                        border: `1px solid ${badge.border}`
                      }}>
                        {log.action || 'THAO_TÁC'}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: '600', color: '#1E293B', marginBottom: '4px' }}>
                        {log.target || log.details || '-'}
                      </div>
                      {log.target && log.details && log.target !== log.details && (
                        <div style={{ fontSize: '12px', color: '#475569' }}>
                          {log.details}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
