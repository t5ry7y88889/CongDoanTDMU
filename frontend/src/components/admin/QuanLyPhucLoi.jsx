import { useState, useEffect, useCallback } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import {
  AdminModal,
  AdminLoadingState,
  AdminErrorState,
  AdminEmptyState,
  AdminPageHeader,
  AdminStatusBadge
} from './common';
import { notify, confirmAction } from '../../utils/dialog';

const CATEGORIES = [
  { id: 'all', label: 'Tất cả chuyên mục' },
  { id: 'le_tet', label: 'Chăm lo lễ Tết & kỷ niệm' },
  { id: 'tro_cap', label: 'Trợ cấp khó khăn & hiếu hỷ' },
  { id: 'vay_von', label: 'Vay vốn Quỹ trợ vốn CEP' },
  { id: 'y_te', label: 'Khám sức khỏe & tầm soát' },
  { id: 'nu_cong', label: 'Nữ công & trẻ em' },
  { id: 'uu_dai', label: 'Ưu đãi đoàn viên' }
];

const STATUS_OPTIONS = [
  { value: 'published', label: 'Đang áp dụng', tone: 'success' },
  { value: 'draft', label: 'Bản nháp', tone: 'neutral' },
  { value: 'expired', label: 'Hết hiệu lực', tone: 'danger' }
];

const STATUS_MAP = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.value, s]));

const EMPTY_FORM = () => ({
  code: '',
  title: '',
  category: 'le_tet',
  target: '',
  budget_range: '',
  issuer: 'Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một',
  status: 'published',
  date: new Date().toISOString().split('T')[0],
  description: '',
  file_url: '',
  file_size: '',
  fileBase64: '',
  fileName: ''
});

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}

function getFileNameFromUrl(url) {
  if (!url) return '';
  return String(url).split('?')[0].replace(/\\/g, '/').split('/').pop() || '';
}

function isPdfUrl(url) {
  return String(url || '').toLowerCase().split('?')[0].endsWith('.pdf');
}

export default function QuanLyPhucLoi() {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [previewPolicy, setPreviewPolicy] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(EMPTY_FORM);

  const fetchPolicies = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setFetchError('');
    try {
      const response = await fetch('/api/welfare');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setPolicies(res.data);
      } else {
        setFetchError(res.error || 'Không thể tải danh sách văn bản phúc lợi.');
      }
    } catch (err) {
      console.error('Lỗi nạp danh sách phúc lợi:', err);
      setFetchError('Không thể kết nối máy chủ để tải danh sách văn bản phúc lợi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { fetchPolicies(false); }, 0);
    return () => clearTimeout(t);
  }, [fetchPolicies]);

  const openAddModal = () => {
    setForm(EMPTY_FORM());
    setEditingPolicy({});
  };

  const openEditModal = (p) => {
    const rawStatus = String(p.status || 'published').trim().toLowerCase();
    setForm({
      code: p.code || '',
      title: p.title || '',
      category: p.category || 'le_tet',
      target: p.target || p.target_audience || p.DoiTuongHuong || '',
      budget_range: p.budget_range || p.amount || p.MucHoTro || '',
      issuer: p.issuer || p.DonViBanHanh || 'Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một',
      status: STATUS_MAP[rawStatus] ? rawStatus : 'published',
      date: (p.date || '').split('T')[0] || '',
      description: p.description || p.MoTaNgan || '',
      file_url: p.file_url || p.FileDinhKemUrl || '',
      file_size: p.file_size || '',
      fileBase64: '',
      fileName: ''
    });
    setEditingPolicy(p);
  };

  const handleFileUploadChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const sizeStr = file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;
      setForm((prev) => ({
        ...prev,
        fileBase64: dataUrl,
        fileName: file.name,
        file_size: sizeStr
      }));
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      notify('Vui lòng nhập trích yếu hoặc tiêu đề văn bản chính sách!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingPolicy && editingPolicy.id);
      const url = isEdit ? `/api/welfare/${editingPolicy.id}` : '/api/welfare';
      const method = isEdit ? 'PUT' : 'POST';

      const payload = {
        code: form.code.trim(),
        title: form.title.trim(),
        category: form.category,
        target: form.target.trim(),
        budget_range: form.budget_range.trim(),
        issuer: form.issuer.trim() || 'Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một',
        status: form.status || 'published',
        date: form.date,
        description: form.description.trim(),
        file_url: form.file_url.trim(),
        file_size: form.file_size.trim()
      };

      if (form.fileBase64 && form.fileName) {
        payload.fileBase64 = form.fileBase64;
        payload.fileName = form.fileName;
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then((r) => r.json());

      if (res.success) {
        notify(`${isEdit ? 'Đã cập nhật văn bản phúc lợi!' : 'Đã đăng tải văn bản phúc lợi mới!'}`);
        setEditingPolicy(null);
        await fetchPolicies(false);
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu văn bản'));
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa văn bản "${title}" khỏi kho phúc lợi?`)) return;
    try {
      const res = await fetch(`/api/welfare/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        setPolicies((prev) => prev.filter((p) => p.id !== id));
        notify('Đã xóa văn bản phúc lợi thành công!');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  const filtered = policies.filter((p) => {
    const matchesCat = filterCat === 'all' || p.category === filterCat;
    const q = search.toLowerCase().trim();
    if (!q) return matchesCat;
    const code = (p.code || '').toLowerCase();
    const title = (p.title || '').toLowerCase();
    const desc = (p.description || '').toLowerCase();
    const issuer = (p.issuer || p.DonViBanHanh || '').toLowerCase();
    const budget = (p.budget_range || p.amount || p.MucHoTro || '').toLowerCase();
    return matchesCat && (code.includes(q) || title.includes(q) || desc.includes(q) || issuer.includes(q) || budget.includes(q));
  });

  const getCatBadge = (catKey) => {
    const c = CATEGORIES.find((x) => x.id === catKey) || CATEGORIES[1];
    return (
      <span style={{ background: '#F4F7FB', color: '#334155', border: '1px solid #DCE6F2', padding: '3px 9px', borderRadius: '4px', fontSize: '12px', fontWeight: '500', display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
        {c.label}
      </span>
    );
  };

  const renderStatusBadge = (rawStatus) => {
    const key = String(rawStatus || 'published').trim().toLowerCase();
    const cfg = STATUS_MAP[key] || STATUS_MAP.published;
    return <AdminStatusBadge tone={cfg.tone}>{cfg.label}</AdminStatusBadge>;
  };

  const activeCount = policies.filter((p) => String(p.status || 'published').toLowerCase() === 'published').length;
  const totalDownloads = policies.reduce((acc, p) => acc + (parseInt(p.downloads_count || p.LuotTai, 10) || 0), 0);

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
        <AdminPageHeader
          title="Quản lý văn bản và chính sách phúc lợi"
          subtitle="Đăng tải và quản trị quy chế, định mức hỗ trợ, kế hoạch chăm lo đoàn viên kèm tệp PDF chính thức."
          actions={(
            <>
              <button
                type="button"
                onClick={() => fetchPolicies(true)}
                className="admin-btn admin-btn--secondary"
              >
                <i className="fa-solid fa-rotate" aria-hidden="true" />
                <span>Làm mới</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="admin-btn admin-btn--primary"
              >
                <i className="fa-solid fa-file-circle-plus" aria-hidden="true" />
                <span>Thêm văn bản phúc lợi</span>
              </button>
            </>
          )}
        />

        <div className="admin-ledger-strip" aria-label="Thống kê văn bản phúc lợi">
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Tổng văn bản phúc lợi</span>
            <span className="admin-ledger-value">{policies.length}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Đang áp dụng</span>
            <span className="admin-ledger-value" style={{ color: '#15803D' }}>{activeCount}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Chuyên mục chăm lo</span>
            <span className="admin-ledger-value">{new Set(policies.map((p) => p.category)).size}</span>
          </div>
          <div className="admin-ledger-cell">
            <span className="admin-ledger-label">Tổng lượt tải tệp</span>
            <span className="admin-ledger-value" style={{ color: '#154E8A' }}>{totalDownloads}</span>
          </div>
        </div>

        {/* Filter Pills & Search */}
        <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '14px 18px', marginBottom: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {CATEGORIES.map((cat) => {
              const isSelected = filterCat === cat.id;
              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setFilterCat(cat.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: isSelected ? '1px solid #154E8A' : '1px solid #DCE6F2',
                    fontSize: '12.5px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    background: isSelected ? '#154E8A' : '#FFFFFF',
                    color: isSelected ? '#FFFFFF' : '#334155',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
          <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#526277', fontSize: '12px' }} />
            <input
              type="text"
              aria-label="Tìm văn bản phúc lợi theo số hiệu, trích yếu, định mức hoặc cơ quan ban hành"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm số hiệu, trích yếu, định mức..."
              style={{ width: '100%', height: '36px', padding: '6px 32px 6px 32px', border: '1px solid #94A3B8', borderRadius: '6px', fontSize: '13px', color: '#1E293B', background: '#FFFFFF', boxSizing: 'border-box' }}
            />
            {search && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setSearch('')}
                style={{
                  position: 'absolute',
                  right: '6px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#526277',
                  cursor: 'pointer',
                  width: '24px',
                  height: '24px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Policies Table */}
        <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', overflowX: 'auto' }}>
          {loading ? (
            <div style={{ padding: '20px' }}>
              <AdminLoadingState message="Đang tải kho văn bản phúc lợi..." rows={4} />
            </div>
          ) : fetchError ? (
            <div style={{ padding: '20px' }}>
              <AdminErrorState
                title="Không thể tải kho văn bản phúc lợi"
                message={fetchError}
                onRetry={() => fetchPolicies(true)}
                retryLabel="Thử tải lại"
              />
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: '20px' }}>
              <AdminEmptyState
                title="Không tìm thấy văn bản chính sách phúc lợi nào"
                description="Chưa có văn bản phù hợp với chuyên mục hoặc từ khóa tìm kiếm hiện tại."
                actionLabel={policies.length === 0 ? 'Thêm văn bản phúc lợi' : undefined}
                onAction={policies.length === 0 ? openAddModal : undefined}
              />
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
              <thead>
                <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: '600' }}>
                  <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Số hiệu</th>
                  <th style={{ padding: '12px 14px', minWidth: '280px' }}>Trích yếu, định mức và cơ quan ban hành</th>
                  <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Chuyên mục</th>
                  <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Trạng thái</th>
                  <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Ban hành</th>
                  <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Tệp đính kèm</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Lượt tải</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, idx) => {
                  const fileUrl = item.file_url || item.FileDinhKemUrl || '';
                  const hasFile = Boolean(item.id && fileUrl);
                  const downloadHref = hasFile ? `/api/welfare/download/${item.id}` : '';
                  const budgetRange = item.budget_range || item.amount || item.MucHoTro || '';
                  const issuer = item.issuer || item.DonViBanHanh || '';
                  const target = item.target || item.target_audience || item.DoiTuongHuong || '';

                  const menuItems = [
                    {
                      label: 'Chỉnh sửa',
                      icon: 'fa-solid fa-pen-to-square',
                      onClick: () => openEditModal(item)
                    },
                    ...(hasFile
                      ? [
                          {
                            label: 'Xem trước tệp PDF',
                            icon: 'fa-regular fa-eye',
                            iconColor: '#154E8A',
                            onClick: () => setPreviewPolicy(item)
                          },
                          {
                            label: 'Tải tệp đính kèm',
                            icon: 'fa-solid fa-download',
                            iconColor: '#475569',
                            href: downloadHref,
                            external: true
                          }
                        ]
                      : []),
                    { divider: true },
                    {
                      label: 'Xóa văn bản',
                      icon: 'fa-solid fa-trash',
                      danger: true,
                      onClick: () => handleDelete(item.id, item.title)
                    }
                  ];

                  return (
                    <tr
                      key={item.id || idx}
                      style={{ borderBottom: '1px solid #DCE6F2', transition: 'background 0.12s', verticalAlign: 'top' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#F4F7FB'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; }}
                    >
                      <td style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>
                        <span className="admin-mono-code" style={{ background: '#EAF2FB', color: '#154E8A', border: '1px solid #BFDBFE', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                          {item.code || `PL-0${item.id}`}
                        </span>
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ fontWeight: '600', color: '#1E293B', fontSize: '13.5px', lineHeight: 1.42 }}>
                          {item.title}
                        </div>
                        {item.description && (
                          <div style={{ fontSize: '12.5px', color: '#526277', marginTop: '4px', lineHeight: 1.45 }}>
                            {item.description}
                          </div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px', fontSize: '12px', color: '#475569' }}>
                          {budgetRange && (
                            <span style={{ background: '#EAF2FB', color: '#0F3D6E', border: '1px solid #BFDBFE', padding: '1px 7px', borderRadius: '4px', fontWeight: '600' }}>
                              Định mức: {budgetRange}
                            </span>
                          )}
                          {issuer && (
                            <span>Ban hành: {issuer}</span>
                          )}
                          {target && (
                            <span>Đối tượng: {target}</span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>
                        {getCatBadge(item.category)}
                      </td>
                      <td style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>
                        {renderStatusBadge(item.status)}
                      </td>
                      <td style={{ padding: '13px 14px', color: '#526277', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                        <span className="admin-mono-code" style={{ fontSize: '12px' }}>{(item.date || '').split('T')[0]}</span>
                      </td>
                      <td style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>
                        {hasFile ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'flex-start' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => setPreviewPolicy(item)}
                                className="admin-btn admin-btn--secondary admin-btn--sm"
                                style={{ minHeight: '28px', padding: '0 8px', fontSize: '12px' }}
                              >
                                <i className="fa-regular fa-eye" aria-hidden="true" />
                                <span>Xem trước</span>
                              </button>
                              <a
                                href={downloadHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: '#154E8A', fontSize: '12.5px', fontWeight: '600', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <i className="fa-solid fa-download" style={{ fontSize: '12px' }} aria-hidden="true" />
                                <span>Tải</span>
                              </a>
                            </div>
                            {item.file_size && (
                              <span style={{ fontSize: '12px', color: '#526277' }}>{item.file_size}</span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: '#526277' }}>Chưa đính kèm tệp</span>
                        )}
                      </td>
                      <td style={{ padding: '13px 14px', textAlign: 'center', fontWeight: '500', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                        {item.downloads_count || item.LuotTai || 0}
                      </td>
                      <td style={{ padding: '13px 14px', textAlign: 'center' }}>
                        <RowActionMenu
                          label={`Tác vụ văn bản phúc lợi ${item.title}`}
                          items={menuItems}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* MODAL THÊM / SỬA VĂN BẢN PHÚC LỢI */}
      <AdminModal
        isOpen={Boolean(editingPolicy)}
        onClose={() => setEditingPolicy(null)}
        title={editingPolicy?.id ? 'Cập nhật văn bản phúc lợi' : 'Đăng tải văn bản phúc lợi (kèm tệp PDF)'}
        subtitle="Quản trị quy chế chăm lo, mức hỗ trợ, cơ quan ban hành, trạng thái áp dụng và tệp văn bản gốc."
        width={640}
        footer={(
          <>
            <button type="button" onClick={() => setEditingPolicy(null)} className="admin-btn admin-btn--secondary">
              Hủy bỏ
            </button>
            <button type="submit" form="welfare-editor-form" disabled={saving} className="admin-btn admin-btn--primary">
              {saving ? 'Đang lưu...' : (editingPolicy?.id ? 'Cập nhật văn bản' : 'Lưu và đăng tải')}
            </button>
          </>
        )}
      >
        <form id="welfare-editor-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Tải tệp PDF / DOCX thật */}
          <div style={{ background: '#F4F7FB', border: '1px dashed #94A3B8', borderRadius: '8px', padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: '600', color: '#1E293B' }}>
                Tệp văn bản phúc lợi (PDF, DOCX, XLSX)
              </div>
              <div style={{ fontSize: '12px', color: '#526277', marginTop: '2px' }}>
                {form.fileName ? (
                  <span style={{ color: '#15803D', fontWeight: '600' }}>
                    Đã chọn tệp mới: {form.fileName}{form.file_size ? ` (${form.file_size})` : ''}
                  </span>
                ) : form.file_url ? (
                  <span>Tệp hiện tại: <strong style={{ color: '#1E293B' }}>{getFileNameFromUrl(form.file_url)}</strong></span>
                ) : (
                  'Chọn tệp PDF hoặc DOCX từ máy tính để đính kèm trực tiếp.'
                )}
              </div>
            </div>
            <div>
              <input
                id="welfare-file-upload"
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx"
                onChange={handleFileUploadChange}
                className="sr-only admin-image-field__file-input"
              />
              <label htmlFor="welfare-file-upload" className="admin-btn admin-btn--secondary admin-btn--sm admin-image-field__upload-label">
                <i className="fa-solid fa-upload" aria-hidden="true" />
                <span>{form.fileName || form.file_url ? 'Thay tệp khác' : 'Tải tệp từ máy'}</span>
              </label>
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="welfare-code" className="admin-label">Số / ký hiệu (*)</label>
              <input
                id="welfare-code"
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="Ví dụ: 15/QĐ-CĐCS"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="welfare-category" className="admin-label">Chuyên mục chăm lo (*)</label>
              <select
                id="welfare-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="admin-select"
              >
                {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="welfare-title" className="admin-label">Trích yếu và tiêu đề văn bản (*)</label>
            <textarea
              id="welfare-title"
              required
              rows={2}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Nhập tên chương trình hoặc kế hoạch phúc lợi"
              className="admin-textarea"
              style={{ minHeight: '64px' }}
            />
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="welfare-budget" className="admin-label">Mức hỗ trợ / Định mức</label>
              <input
                id="welfare-budget"
                type="text"
                value={form.budget_range}
                onChange={(e) => setForm({ ...form, budget_range: e.target.value })}
                placeholder="Ví dụ: 500.000đ - 2.000.000đ / suất"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="welfare-status" className="admin-label">Trạng thái áp dụng</label>
              <select
                id="welfare-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="admin-select"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="welfare-issuer" className="admin-label">Cơ quan ban hành</label>
              <input
                id="welfare-issuer"
                type="text"
                value={form.issuer}
                onChange={(e) => setForm({ ...form, issuer: e.target.value })}
                placeholder="Ban Thường vụ Công đoàn Trường ĐH Thủ Dầu Một"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="welfare-date" className="admin-label">Ngày ban hành</label>
              <input
                id="welfare-date"
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="welfare-target" className="admin-label">Đối tượng áp dụng</label>
            <input
              id="welfare-target"
              type="text"
              value={form.target}
              onChange={(e) => setForm({ ...form, target: e.target.value })}
              placeholder="Ví dụ: Toàn thể đoàn viên, giảng viên, người lao động TDMU"
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="welfare-description" className="admin-label">Tóm tắt nội dung chính sách</label>
            <textarea
              id="welfare-description"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Tóm tắt ngắn gọn nội dung chỉ đạo, quy định hoặc hướng dẫn để đoàn viên nắm nhanh..."
              className="admin-textarea"
              style={{ minHeight: '64px' }}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="welfare-file-url" className="admin-label">Hoặc đường dẫn tệp nội bộ hiện có (tùy chọn)</label>
            <input
              id="welfare-file-url"
              type="text"
              value={form.file_url}
              onChange={(e) => setForm({ ...form, file_url: e.target.value })}
              placeholder="/uploads/welfare/ten-file.pdf"
              className="admin-input"
            />
          </div>
        </form>
      </AdminModal>

      {/* MODAL XEM TRƯỚC PDF PHÚC LỢI */}
      <AdminModal
        isOpen={Boolean(previewPolicy)}
        onClose={() => setPreviewPolicy(null)}
        title={previewPolicy?.title || 'Xem trước văn bản phúc lợi'}
        subtitle={previewPolicy ? `${previewPolicy.code || 'Văn bản'} · ${getFileNameFromUrl(previewPolicy.file_url || previewPolicy.FileDinhKemUrl) || 'Tệp đính kèm'}` : ''}
        width={900}
        footer={(
          <>
            <button type="button" onClick={() => setPreviewPolicy(null)} className="admin-btn admin-btn--secondary">
              Đóng
            </button>
            {previewPolicy?.id && (
              <a
                href={`/api/welfare/download/${previewPolicy.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="admin-btn admin-btn--primary"
              >
                <i className="fa-solid fa-download" aria-hidden="true" />
                <span>Tải tệp gốc</span>
              </a>
            )}
          </>
        )}
      >
        {previewPolicy && (
          isPdfUrl(previewPolicy.file_url || previewPolicy.FileDinhKemUrl) ? (
            <iframe
              src={`/api/welfare/download/${previewPolicy.id}?inline=1`}
              title={previewPolicy.title || 'Xem trước văn bản phúc lợi'}
              style={{
                width: '100%',
                height: '68vh',
                border: '1px solid #DCE6F2',
                borderRadius: '6px',
                background: '#F4F7FB',
                display: 'block'
              }}
            />
          ) : (
            <div style={{ padding: '28px 20px', textAlign: 'center', background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px' }}>
              <i className="fa-regular fa-file-lines" style={{ fontSize: '32px', color: '#154E8A', marginBottom: '10px' }} aria-hidden="true" />
              <div style={{ fontSize: '14px', fontWeight: '600', color: '#1E293B', marginBottom: '6px' }}>
                Định dạng tệp này không hỗ trợ xem trực tiếp trên trình duyệt
              </div>
              <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 14px' }}>
                Vui lòng nhấn &ldquo;Tải tệp gốc&rdquo; để mở tệp trên thiết bị của bạn.
              </p>
              <a
                href={`/api/welfare/download/${previewPolicy.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="admin-btn admin-btn--primary"
              >
                <i className="fa-solid fa-download" aria-hidden="true" />
                <span>Tải tệp gốc</span>
              </a>
            </div>
          )
        )}
      </AdminModal>
    </div>
  );
}
