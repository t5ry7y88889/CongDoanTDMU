import React, { useState, useEffect, useCallback, useId } from 'react';
import AdminModal from './common/AdminModal';
import AdminStatusBadge from './common/AdminStatusBadge';
import { AdminLoadingState, AdminErrorState, AdminEmptyState } from './common/AdminDataState';
import { notify } from '../../utils/dialog';

const ENTITY_OPTIONS = [
  { value: 'all', label: 'Tất cả phân hệ' },
  { value: 'article', label: 'Bài viết' },
  { value: 'document', label: 'Văn bản' },
  { value: 'user', label: 'Tài khoản' },
  { value: 'site_settings', label: 'Cấu hình' },
  { value: 'banner', label: 'Banner' },
  { value: 'media_asset', label: 'Media' },
  { value: 'feedback', label: 'Góp ý' },
  { value: 'welfare', label: 'Phúc lợi' },
  { value: 'template', label: 'Biểu mẫu' },
  { value: 'quick_notice', label: 'Thông báo nhanh' },
  { value: 'external_link', label: 'Liên kết ngoài' },
  { value: 'category', label: 'Chuyên mục' }
];

const ENTITY_LABELS = Object.fromEntries(
  ENTITY_OPTIONS.filter((o) => o.value !== 'all').map((o) => [o.value, o.label])
);

const ACTION_OPTIONS = [
  { value: 'all', label: 'Tất cả hành động' },
  { value: 'create', label: 'Tạo mới' },
  { value: 'update', label: 'Cập nhật' },
  { value: 'publish', label: 'Xuất bản' },
  { value: 'submit_review', label: 'Gửi duyệt' },
  { value: 'approve', label: 'Phê duyệt' },
  { value: 'request_revision', label: 'Yêu cầu chỉnh sửa' },
  { value: 'schedule', label: 'Lịch phát hành' },
  { value: 'delete', label: 'Xóa dữ liệu' },
  { value: 'soft_delete', label: 'Chuyển thùng rác' },
  { value: 'restore', label: 'Khôi phục' },
  { value: 'change_role', label: 'Phân quyền tài khoản' },
  { value: 'reset_password', label: 'Đặt lại mật khẩu' },
  { value: 'lock', label: 'Khóa tài khoản' },
  { value: 'unlock', label: 'Mở khóa tài khoản' },
  { value: 'reply', label: 'Phản hồi góp ý' }
];

const ACTION_LABELS = {
  create: 'Tạo mới',
  created: 'Tạo mới',
  added: 'Thêm mới',
  update: 'Cập nhật',
  updated: 'Cập nhật',
  draft_saved: 'Lưu bản thảo',
  publish: 'Xuất bản',
  published: 'Xuất bản',
  unpublish: 'Gỡ xuất bản',
  approve: 'Phê duyệt',
  approved: 'Phê duyệt',
  review_approved: 'Phê duyệt',
  review_published: 'Duyệt & xuất bản',
  submit_review: 'Gửi duyệt',
  submitted_for_review: 'Gửi duyệt',
  request_revision: 'Yêu cầu chỉnh sửa',
  revision_requested: 'Yêu cầu chỉnh sửa',
  review_revision_requested: 'Yêu cầu chỉnh sửa',
  delete: 'Xóa dữ liệu',
  deleted: 'Xóa dữ liệu',
  soft_delete: 'Chuyển thùng rác',
  restore: 'Khôi phục',
  restored: 'Khôi phục',
  purge: 'Xóa vĩnh viễn',
  purged: 'Xóa vĩnh viễn',
  change_role: 'Phân quyền',
  reset_password: 'Đặt lại mật khẩu',
  lock: 'Khóa tài khoản',
  unlock: 'Mở khóa tài khoản',
  reply: 'Phản hồi',
  schedule: 'Lịch phát hành',
  schedule_created: 'Tạo lịch phát hành',
  schedule_cancelled: 'Hủy lịch phát hành'
};

const DIFF_FIELD_LABELS = {
  title: 'Tiêu đề',
  fullName: 'Họ và tên',
  ho_ten: 'Họ và tên',
  name: 'Tên',
  email: 'Email',
  role: 'Vai trò',
  active: 'Trạng thái kích hoạt',
  unit: 'Đơn vị / Tổ CĐ',
  position: 'Chức vụ',
  phone: 'Số điện thoại',
  status: 'Trạng thái',
  linkUrl: 'Đường dẫn',
  url: 'Địa chỉ URL',
  orderIndex: 'Thứ tự hiển thị',
  isActive: 'Hiển thị',
  isPublic: 'Công khai',
  slug: 'Slug',
  siteName: 'Tên cổng thông tin',
  showHomeBanner: 'Hiển thị banner trang chủ',
  hotline: 'Đường dây nóng',
  address: 'Địa chỉ',
  note: 'Ghi chú'
};

function sanitizeUiText(text) {
  return String(text || '').replace(/\s*\u2014\s*/g, ' - ').trim();
}

function formatActionLabel(rawAction) {
  const key = String(rawAction || '').toLowerCase().trim();
  return ACTION_LABELS[key] || sanitizeUiText(rawAction) || 'Thao tác';
}

function formatEntityLabel(entityType) {
  const key = String(entityType || '').toLowerCase().trim();
  return ENTITY_LABELS[key] || key || 'Hệ thống';
}

function getActionTone(rawAction) {
  const a = String(rawAction || '').toLowerCase();
  if (a.includes('publish') || a.includes('approve') || a === 'unlock' || a === 'restore') {
    return 'success';
  }
  if (a.includes('delete') || a === 'purge' || a === 'lock' || a.includes('revision') || a.includes('cancel')) {
    return 'danger';
  }
  if (a.includes('update') || a === 'change_role' || a === 'reset_password' || a === 'reply' || a === 'create') {
    return 'info';
  }
  return 'neutral';
}

function parseJsonObject(raw) {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    return null;
  } catch {
    return null;
  }
}

function formatDiffValue(val) {
  if (val === undefined || val === null || val === '') return '(trống)';
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (typeof val === 'object') {
    try {
      const s = JSON.stringify(val);
      return s.length > 260 ? `${s.slice(0, 260)}...` : s;
    } catch {
      return String(val);
    }
  }
  const str = String(val);
  return str.length > 300 ? `${str.slice(0, 300)}...` : str;
}

function buildDiffRows(beforeJson, afterJson) {
  const beforeObj = parseJsonObject(beforeJson) || {};
  const afterObj = parseJsonObject(afterJson) || {};
  const keys = Array.from(new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]));
  return keys.map((key) => {
    const beforeVal = beforeObj[key];
    const afterVal = afterObj[key];
    const beforeStr = formatDiffValue(beforeVal);
    const afterStr = formatDiffValue(afterVal);
    const changed = JSON.stringify(beforeVal ?? null) !== JSON.stringify(afterVal ?? null);
    return {
      key,
      label: DIFF_FIELD_LABELS[key] || key,
      beforeStr,
      afterStr,
      changed
    };
  });
}

function escapeCsvCell(value) {
  const s = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatDateTimeFull(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} ${d.toLocaleDateString('vi-VN')}`;
}

export default function QuanLyNhatKyTacNghiep() {
  const searchId = useId();
  const entitySelectId = useId();
  const actionSelectId = useId();
  const fromDateId = useId();
  const toDateId = useId();

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [search, setSearch] = useState('');
  const [filterEntity, setFilterEntity] = useState('all');
  const [filterAction, setFilterAction] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const fetchLogs = useCallback(async (filters = {}) => {
    setLoading(true);
    setFetchError('');
    try {
      const params = new URLSearchParams({ limit: '200' });
      if (filters.entityType && filters.entityType !== 'all') {
        params.set('entityType', filters.entityType);
      }
      if (filters.action && filters.action !== 'all') {
        params.set('action', filters.action);
      }
      if (filters.q && filters.q.trim()) {
        params.set('q', filters.q.trim());
      }
      if (filters.from) {
        params.set('from', filters.from);
      }
      if (filters.to) {
        params.set('to', filters.to);
      }

      const response = await fetch(`/api/audits?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setLogs(res.data);
      } else {
        setLogs([]);
        setFetchError(res.error || 'Không thể tải nhật ký tác nghiệp.');
      }
    } catch (e) {
      console.error('Lỗi nạp nhật ký:', e);
      setFetchError('Không thể kết nối máy chủ để tải nhật ký tác nghiệp.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchLogs({
        entityType: filterEntity,
        action: filterAction,
        q: search,
        from: fromDate,
        to: toDate
      });
    }, 220);
    return () => clearTimeout(t);
  }, [fetchLogs, filterEntity, filterAction, search, fromDate, toDate]);

  const reloadCurrent = () => {
    fetchLogs({
      entityType: filterEntity,
      action: filterAction,
      q: search,
      from: fromDate,
      to: toDate
    });
  };

  const resetFilters = () => {
    setSearch('');
    setFilterEntity('all');
    setFilterAction('all');
    setFromDate('');
    setToDate('');
  };

  const handleExportCsv = () => {
    if (logs.length === 0) {
      notify('Không có bản ghi nhật ký nào để xuất CSV.');
      return;
    }

    const headers = [
      'Thời gian',
      'Cán bộ thực hiện',
      'Email',
      'Địa chỉ IP',
      'Phân hệ',
      'Mã đối tượng',
      'Hành động',
      'Tóm tắt nội dung'
    ];

    const rows = logs.map((log) => {
      const createdAt = log.createdAt || log.created_at;
      const actorName = log.actorName || log.user_name || 'Cán bộ Công đoàn';
      const actorEmail = log.actorEmail || log.user_email || '';
      const entityLabel = formatEntityLabel(log.entityType);
      const actionLabel = formatActionLabel(log.action);
      const summary = sanitizeUiText(log.summary || log.details || log.target || '-');

      return [
        formatDateTimeFull(createdAt),
        actorName,
        actorEmail,
        log.ipAddress || '',
        entityLabel,
        log.entityId || '',
        actionLabel,
        summary
      ].map(escapeCsvCell).join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `nhat-ky-tac-nghiep-${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(`Đã xuất ${logs.length} dòng nhật ký ra tệp CSV (UTF-8).`);
  };

  const hasActiveFilter = Boolean(
    search.trim() || filterEntity !== 'all' || filterAction !== 'all' || fromDate || toDate
  );

  const selectedDiffRows = selectedLog
    ? buildDiffRows(selectedLog.beforeJson, selectedLog.afterJson)
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header action bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
          Theo dõi lịch sử biên tập, xuất bản, phân quyền, cập nhật văn bản và cấu hình hệ thống phục vụ kiểm tra của Ủy ban Kiểm tra.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || logs.length === 0}
            className="admin-btn admin-btn--secondary"
          >
            <i className="fa-solid fa-file-csv" style={{ color: '#154E8A' }} aria-hidden="true" />
            <span>Xuất CSV</span>
          </button>
          <button
            type="button"
            onClick={reloadCurrent}
            disabled={loading}
            className="admin-btn admin-btn--secondary"
          >
            <i className={`fa-solid fa-rotate-right ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới nhật ký</span>
          </button>
        </div>
      </div>

      {/* Structured Filters Panel */}
      <div className="admin-panel" style={{ padding: '14px 16px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 185px), 1fr))', gap: '10px', alignItems: 'end' }}>
          <div className="admin-field" style={{ gridColumn: 'span 1' }}>
            <label htmlFor={searchId} className="admin-label" style={{ fontSize: '12.5px' }}>
              Tìm kiếm
            </label>
            <div style={{ position: 'relative' }}>
              <i
                className="fa-solid fa-magnifying-glass"
                aria-hidden="true"
                style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#475569', fontSize: '12px' }}
              />
              <input
                id={searchId}
                type="text"
                placeholder="Cán bộ, đối tượng, nội dung..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="admin-input"
                style={{ paddingLeft: '32px' }}
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor={entitySelectId} className="admin-label" style={{ fontSize: '12.5px' }}>
              Phân hệ
            </label>
            <select
              id={entitySelectId}
              value={filterEntity}
              onChange={(e) => setFilterEntity(e.target.value)}
              className="admin-select"
            >
              {ENTITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor={actionSelectId} className="admin-label" style={{ fontSize: '12.5px' }}>
              Hành động
            </label>
            <select
              id={actionSelectId}
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              className="admin-select"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor={fromDateId} className="admin-label" style={{ fontSize: '12.5px' }}>
              Từ ngày
            </label>
            <input
              id={fromDateId}
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor={toDateId} className="admin-label" style={{ fontSize: '12.5px' }}>
              Đến ngày
            </label>
            <input
              id={toDateId}
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="admin-input"
            />
          </div>
        </div>

        <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12.5px', color: '#475569', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
            Hiển thị <strong style={{ color: '#1E293B' }}>{logs.length}</strong> bản ghi nhật ký
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="admin-btn admin-btn--ghost admin-btn--sm"
              style={{ color: '#154E8A' }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Logs Table Panel */}
      <div className="admin-panel">
        {loading ? (
          <div style={{ padding: '24px' }}>
            <AdminLoadingState message="Đang tải lịch sử tác nghiệp..." rows={5} />
          </div>
        ) : fetchError ? (
          <div style={{ padding: '24px' }}>
            <AdminErrorState
              title="Không thể tải nhật ký tác nghiệp"
              message={fetchError}
              onRetry={reloadCurrent}
            />
          </div>
        ) : logs.length === 0 ? (
          <div style={{ padding: '24px' }}>
            <AdminEmptyState
              title="Chưa có sự kiện tác nghiệp nào khớp bộ lọc"
              description="Các thao tác biên tập, duyệt bài, phân quyền và cập nhật cấu hình sẽ tự động ghi nhận tại đây."
              actionLabel={hasActiveFilter ? 'Xóa bộ lọc' : undefined}
              onAction={hasActiveFilter ? resetFilters : undefined}
              icon="fa-solid fa-clock-rotate-left"
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: 600 }}>
                  <th style={{ padding: '12px 14px', width: '135px', whiteSpace: 'nowrap' }}>Thời gian</th>
                  <th style={{ padding: '12px 14px', width: '210px', whiteSpace: 'nowrap' }}>Cán bộ thực hiện</th>
                  <th style={{ padding: '12px 14px', width: '135px', whiteSpace: 'nowrap' }}>Phân hệ</th>
                  <th style={{ padding: '12px 14px', width: '165px', whiteSpace: 'nowrap' }}>Hành động</th>
                  <th style={{ padding: '12px 14px', minWidth: '240px' }}>Tóm tắt nội dung</th>
                  <th style={{ padding: '12px 14px', width: '100px', textAlign: 'right', whiteSpace: 'nowrap' }}>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log, idx) => {
                  const createdAt = log.createdAt || log.created_at;
                  const actorName = log.actorName || log.user_name || 'Cán bộ Công đoàn';
                  const actorEmail = log.actorEmail || log.user_email || '-';
                  const summary = sanitizeUiText(log.summary || log.details || log.target || '-');

                  return (
                    <tr key={log.id || idx} style={{ borderBottom: '1px solid #DCE6F2' }}>
                      <td style={{ padding: '12px 14px', color: '#475569', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                        <div style={{ fontWeight: 600, color: '#1E293B', fontSize: '12.5px' }}>
                          {createdAt ? new Date(createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                        </div>
                        <div style={{ fontSize: '12px', color: '#526277' }}>
                          {createdAt ? new Date(createdAt).toLocaleDateString('vi-VN') : '-'}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 600, color: '#0F3D6E' }}>{actorName}</div>
                        <div style={{ fontSize: '12px', color: '#475569', fontFamily: 'var(--font-mono)' }}>{actorEmail}</div>
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <AdminStatusBadge tone="neutral">
                          {formatEntityLabel(log.entityType)}
                        </AdminStatusBadge>
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <AdminStatusBadge tone={getActionTone(log.action)}>
                          {formatActionLabel(log.action)}
                        </AdminStatusBadge>
                      </td>
                      <td style={{ padding: '12px 14px', color: '#1E293B', lineHeight: 1.45 }}>
                        {summary}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="admin-btn admin-btn--secondary admin-btn--sm"
                        >
                          <i className="fa-regular fa-eye" style={{ color: '#154E8A' }} aria-hidden="true" />
                          <span>Chi tiết</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Detail & Before/After Diff Modal */}
      <AdminModal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Chi tiết sự kiện tác nghiệp"
        subtitle="Đối chiếu thông tin cán bộ thực hiện, địa chỉ IP và thay đổi dữ liệu trước/sau."
        width={720}
        footer={(
          <button
            type="button"
            onClick={() => setSelectedLog(null)}
            className="admin-btn admin-btn--primary"
          >
            Đóng
          </button>
        )}
      >
        {selectedLog && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Metadata grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: '12px',
                padding: '14px',
                borderRadius: '8px',
                background: '#F4F7FB',
                border: '1px solid #DCE6F2',
                fontSize: '13px'
              }}
            >
              <div>
                <div style={{ fontSize: '12px', color: '#526277' }}>Cán bộ thực hiện</div>
                <div style={{ fontWeight: 600, color: '#0F3D6E', marginTop: '2px' }}>
                  {selectedLog.actorName || selectedLog.user_name || 'Cán bộ Công đoàn'}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', fontFamily: 'var(--font-mono)' }}>
                  {selectedLog.actorEmail || selectedLog.user_email || '-'}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', color: '#526277' }}>Thời gian &amp; Địa chỉ IP</div>
                <div style={{ fontWeight: 600, color: '#1E293B', marginTop: '2px', fontFamily: 'var(--font-mono)', fontSize: '12.5px' }}>
                  {formatDateTimeFull(selectedLog.createdAt || selectedLog.created_at)}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                  IP: {selectedLog.ipAddress || 'Không ghi nhận'}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', color: '#526277' }}>Phân hệ &amp; Hành động</div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                  <AdminStatusBadge tone="neutral">
                    {formatEntityLabel(selectedLog.entityType)}
                    {selectedLog.entityId ? ` #${selectedLog.entityId}` : ''}
                  </AdminStatusBadge>
                  <AdminStatusBadge tone={getActionTone(selectedLog.action)}>
                    {formatActionLabel(selectedLog.action)}
                  </AdminStatusBadge>
                </div>
              </div>
            </div>

            {/* Readable summary */}
            <div style={{ padding: '12px 14px', borderRadius: '6px', border: '1px solid #DCE6F2', background: '#FFFFFF' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#526277', marginBottom: '4px' }}>
                Tóm tắt thao tác
              </div>
              <div style={{ fontSize: '13.5px', color: '#1E293B', fontWeight: 500, lineHeight: 1.5 }}>
                {sanitizeUiText(selectedLog.summary || selectedLog.details || selectedLog.target || '-')}
              </div>
            </div>

            {/* Before / After Field Diff */}
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 600, color: '#1E293B' }}>
                So sánh dữ liệu trước và sau thay đổi
              </h3>
              {selectedDiffRows.length === 0 ? (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: '6px',
                    border: '1px solid #DCE6F2',
                    background: '#F4F7FB',
                    color: '#475569',
                    fontSize: '13px'
                  }}
                >
                  Sự kiện này không có dữ liệu chi tiết trước/sau để đối chiếu.
                </div>
              ) : (
                <div style={{ border: '1px solid #DCE6F2', borderRadius: '8px', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
                    <thead>
                      <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569' }}>
                        <th style={{ padding: '10px 12px', width: '160px' }}>Trường dữ liệu</th>
                        <th style={{ padding: '10px 12px' }}>Trước thay đổi</th>
                        <th style={{ padding: '10px 12px' }}>Sau thay đổi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDiffRows.map((row) => (
                        <tr
                          key={row.key}
                          style={{
                            borderBottom: '1px solid #DCE6F2',
                            background: row.changed ? '#EAF2FB' : '#FFFFFF'
                          }}
                        >
                          <td style={{ padding: '10px 12px', fontWeight: 600, color: '#1E293B', verticalAlign: 'top' }}>
                            {row.label}
                          </td>
                          <td
                            style={{
                              padding: '10px 12px',
                              color: row.changed ? '#991B1B' : '#475569',
                              wordBreak: 'break-word',
                              verticalAlign: 'top',
                              background: row.changed ? '#FEF2F2' : undefined
                            }}
                          >
                            {row.beforeStr}
                          </td>
                          <td
                            style={{
                              padding: '10px 12px',
                              color: row.changed ? '#15803D' : '#1E293B',
                              fontWeight: row.changed ? 600 : 400,
                              wordBreak: 'break-word',
                              verticalAlign: 'top',
                              background: row.changed ? '#F0FDF4' : undefined
                            }}
                          >
                            {row.afterStr}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
