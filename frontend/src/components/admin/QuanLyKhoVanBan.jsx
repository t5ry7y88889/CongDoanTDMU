import React, { useState, useEffect } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import { notify, confirmAction } from '../../utils/dialog';
import { formatViDate } from '../../utils/formatDate';

const DOC_CATEGORIES = [
  { value: 'tuyentruyen', label: 'Công văn tuyên truyền' },
  { value: 'kehoach', label: 'Kế hoạch hoạt động' },
  { value: 'luat', label: 'Văn bản luật' },
  { value: 'quyetdinh', label: 'Quyết định' },
  { value: 'huongdan', label: 'Hướng dẫn nghiệp vụ' },
  { value: 'thongbao', label: 'Thông báo' }
];

const TPL_CATEGORIES = [
  { value: 'doan_vien', label: 'Đoàn viên & Gia nhập' },
  { value: 'to_cong_doan', label: 'Tổ Công đoàn bộ phận' },
  { value: 'tro_cap', label: 'Chăm lo & Trợ cấp' },
  { value: 'thi_dua', label: 'Thi đua & Khen thưởng' },
  { value: 'tro_von', label: 'Quỹ trợ vốn' }
];

const DOC_CAT_LABELS = Object.fromEntries(DOC_CATEGORIES.map((c) => [c.value, c.label]));
const TPL_CAT_LABELS = Object.fromEntries(TPL_CATEGORIES.map((c) => [c.value, c.label]));

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}

export default function QuanLyKhoVanBan({ initialTab = 'documents' }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  if (initialTab && initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab);
  }
  const [documents, setDocuments] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [docCategoryFilter, setDocCategoryFilter] = useState('all');
  const [tplCategoryFilter, setTplCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingDoc, setEditingDoc] = useState(null);
  const [editingTpl, setEditingTpl] = useState(null);
  const [saving, setSaving] = useState(false);

  const [formDoc, setFormDoc] = useState({
    so_hieu: '',
    tieu_de: '',
    loai_van_ban: 'kehoach',
    co_quan_ban_hanh: 'Ban Thường Vụ Công Đoàn TDMU',
    ngay_ban_hanh: new Date().toISOString().split('T')[0],
    nguoi_ky: 'TS. Lê Thị Kim Út',
    hieu_luc: 'con_hieu_luc',
    file_url: '',
    fileBase64: '',
    fileName: ''
  });

  const [formTpl, setFormTpl] = useState({
    code: '',
    title: '',
    category: 'doan_vien',
    description: '',
    file_url: '',
    fileBase64: '',
    fileName: ''
  });

  const loadDocuments = async () => {
    try {
      const res = await fetch('/api/documents').then((r) => r.json());
      if (res.success && Array.isArray(res.data)) setDocuments(res.data);
    } catch (e) {
      console.error('Lỗi nạp văn bản:', e);
    }
  };

  const loadTemplates = async () => {
    try {
      const res = await fetch('/api/templates').then((r) => r.json());
      if (res.success && Array.isArray(res.data)) setTemplates(res.data);
    } catch (e) {
      console.error('Lỗi nạp biểu mẫu:', e);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      Promise.all([loadDocuments(), loadTemplates()]).finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setEditingDoc(null);
        setEditingTpl(null);
      }
    };
    if (editingDoc || editingTpl) {
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
  }, [editingDoc, editingTpl]);

  const openAddDoc = () => {
    setFormDoc({
      so_hieu: '',
      tieu_de: '',
      loai_van_ban: 'kehoach',
      co_quan_ban_hanh: 'Ban Thường Vụ Công Đoàn TDMU',
      ngay_ban_hanh: new Date().toISOString().split('T')[0],
      nguoi_ky: 'TS. Lê Thị Kim Út',
      hieu_luc: 'con_hieu_luc',
      file_url: '',
      fileBase64: '',
      fileName: ''
    });
    setEditingDoc({});
  };

  const openEditDoc = (doc) => {
    setFormDoc({
      so_hieu: doc.so_hieu || '',
      tieu_de: doc.tieu_de || '',
      loai_van_ban: doc.loai_van_ban || 'tuyentruyen',
      co_quan_ban_hanh: doc.co_quan_ban_hanh || 'Ban Thường Vụ Công Đoàn TDMU',
      ngay_ban_hanh: (doc.ngay_ban_hanh || '').split('T')[0] || new Date().toISOString().split('T')[0],
      nguoi_ky: doc.nguoi_ky || '',
      hieu_luc: doc.hieu_luc || 'con_hieu_luc',
      file_url: doc.file_url || '',
      fileBase64: '',
      fileName: ''
    });
    setEditingDoc(doc);
  };

  const handleDocFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormDoc((prev) => ({ ...prev, fileBase64: dataUrl, fileName: file.name }));
    } catch (err) {
      notify(err.message);
    }
  };

  const saveDoc = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = Boolean(editingDoc && editingDoc.id);
      const url = isEdit ? `/api/documents/${editingDoc.id}` : '/api/documents';
      const method = isEdit ? 'PUT' : 'POST';
      const payload = {
        so_hieu: formDoc.so_hieu.trim(),
        tieu_de: formDoc.tieu_de.trim(),
        loai_van_ban: formDoc.loai_van_ban,
        co_quan_ban_hanh: formDoc.co_quan_ban_hanh.trim(),
        ngay_ban_hanh: formDoc.ngay_ban_hanh,
        nguoi_ky: formDoc.nguoi_ky.trim(),
        hieu_luc: formDoc.hieu_luc
      };
      if (formDoc.fileBase64 && formDoc.fileName) {
        payload.fileBase64 = formDoc.fileBase64;
        payload.fileName = formDoc.fileName;
      } else if (formDoc.file_url.trim()) {
        payload.file_url = formDoc.file_url.trim();
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then((r) => r.json());

      if (res.success) {
        notify(isEdit ? 'Đã cập nhật văn bản.' : 'Đã thêm văn bản mới.');
        setEditingDoc(null);
        loadDocuments();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu văn bản.'));
      }
    } catch (err) {
      notify('Lỗi: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteDoc = async (id, title) => {
    if (!(await confirmAction(`Bạn có chắc muốn xóa văn bản "${title}"?`))) return;
    try {
      const res = await fetch(`/api/documents/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
        notify('Đã xóa văn bản.');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa văn bản.'));
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  };

  const openAddTpl = () => {
    setFormTpl({
      code: '',
      title: '',
      category: 'doan_vien',
      description: '',
      file_url: '',
      fileBase64: '',
      fileName: ''
    });
    setEditingTpl({});
  };

  const openEditTpl = (tpl) => {
    setFormTpl({
      code: tpl.code || '',
      title: tpl.title || '',
      category: TPL_CAT_LABELS[tpl.category] ? tpl.category : 'doan_vien',
      description: tpl.description || '',
      file_url: tpl.file_url || '',
      fileBase64: '',
      fileName: ''
    });
    setEditingTpl(tpl);
  };

  const handleTplFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormTpl((prev) => ({ ...prev, fileBase64: dataUrl, fileName: file.name }));
    } catch (err) {
      notify(err.message);
    }
  };

  const saveTpl = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = Boolean(editingTpl && editingTpl.id);
      const url = isEdit ? `/api/templates/${editingTpl.id}` : '/api/templates';
      const method = isEdit ? 'PUT' : 'POST';
      const payload = {
        code: formTpl.code.trim(),
        title: formTpl.title.trim(),
        category: formTpl.category,
        description: formTpl.description.trim()
      };
      if (formTpl.fileBase64 && formTpl.fileName) {
        payload.fileBase64 = formTpl.fileBase64;
        payload.fileName = formTpl.fileName;
      } else if (formTpl.file_url.trim()) {
        payload.file_url = formTpl.file_url.trim();
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then((r) => r.json());

      if (res.success) {
        notify(isEdit ? 'Đã cập nhật biểu mẫu.' : 'Đã thêm biểu mẫu mới.');
        setEditingTpl(null);
        loadTemplates();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu biểu mẫu.'));
      }
    } catch (err) {
      notify('Lỗi: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteTpl = async (id, title) => {
    if (!(await confirmAction(`Bạn có chắc muốn xóa biểu mẫu "${title}"?`))) return;
    try {
      const res = await fetch(`/api/templates/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        setTemplates((prev) => prev.filter((t) => t.id !== id));
        notify('Đã xóa biểu mẫu.');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa biểu mẫu.'));
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    }
  };

  const filteredDocuments = documents.filter((d) => {
    const matchCategory = docCategoryFilter === 'all' || d.loai_van_ban === docCategoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch = !q ||
      (d.so_hieu || '').toLowerCase().includes(q) ||
      (d.tieu_de || '').toLowerCase().includes(q) ||
      (d.nguoi_ky || '').toLowerCase().includes(q) ||
      (d.co_quan_ban_hanh || '').toLowerCase().includes(q);
    return matchCategory && matchSearch;
  });

  const filteredTemplates = templates.filter((t) => {
    const matchCategory = tplCategoryFilter === 'all' || t.category === tplCategoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch = !q ||
      (t.code || '').toLowerCase().includes(q) ||
      (t.title || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q);
    return matchCategory && matchSearch;
  });

  const getDocCategoryBadgeStyle = (cat) => {
    if (cat === 'luat' || cat === 'quyetdinh') {
      return { background: '#F8FAFC', color: '#0B4F9C', border: '1px solid #CBD3DE' };
    }
    if (cat === 'kehoach') {
      return { background: '#FFFBEB', color: '#9A4A12', border: '1px solid #FDE68A' };
    }
    return { background: '#F8FAFC', color: '#475569', border: '1px solid #E2E7EE' };
  };

  const inputStyle = {
    width: '100%',
    padding: '8px 10px',
    border: '1px solid #CBD3DE',
    borderRadius: '5px',
    fontSize: '13px',
    color: '#182230',
    background: '#FFFFFF',
    boxSizing: 'border-box'
  };

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
      <header className="admin-gazette-header">
        <div>
          <span className="admin-domain-kicker">Lưu trữ hành chính · Tài liệu công đoàn</span>
          <h1 style={{ fontSize: '25px', fontWeight: '600', color: '#182230', margin: '0 0 4px 0' }}>
            Quản lý kho văn bản và biểu mẫu
          </h1>
          <p style={{ fontSize: '13.5px', color: '#475569', margin: 0 }}>
            Quản trị văn bản chỉ đạo điều hành, nghị quyết, kế hoạch và biểu mẫu nghiệp vụ cho đoàn viên tải về.
          </p>
        </div>
        <button
          type="button"
          onClick={activeTab === 'documents' ? openAddDoc : openAddTpl}
          className="action-btn studio-btn-primary"
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          <span>{activeTab === 'documents' ? 'Thêm văn bản' : 'Thêm biểu mẫu'}</span>
        </button>
      </header>

      <div className="admin-ledger-strip" aria-label="Thống kê kho văn bản và biểu mẫu">
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Văn bản chỉ đạo</span>
          <span className="admin-ledger-value" style={{ color: '#0B4F9C' }}>{documents.length}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Biểu mẫu nghiệp vụ</span>
          <span className="admin-ledger-value">{templates.length}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tổng tài liệu lưu trữ</span>
          <span className="admin-ledger-value">{documents.length + templates.length}</span>
        </div>
      </div>

      {/* Main View Tabs + Search */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => { setActiveTab('documents'); setSearchQuery(''); }}
            style={{
              padding: '8px 15px',
              borderRadius: '6px',
              border: activeTab === 'documents' ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer',
              background: activeTab === 'documents' ? '#0B4F9C' : '#FFFFFF',
              color: activeTab === 'documents' ? '#FFFFFF' : '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-file-pdf" style={{ color: activeTab === 'documents' ? '#A5C9F2' : '#52627A' }} aria-hidden="true" />
            <span>Kho văn bản chỉ đạo</span>
            <span style={{
              background: activeTab === 'documents' ? 'rgba(255,255,255,0.2)' : '#F8FAFC',
              color: activeTab === 'documents' ? '#FFFFFF' : '#0B4F9C',
              border: activeTab === 'documents' ? '1px solid rgba(255,255,255,0.18)' : '1px solid #E2E7EE',
              padding: '1px 7px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: '600',
              fontVariantNumeric: 'tabular-nums'
            }}>
              {documents.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('templates'); setSearchQuery(''); }}
            style={{
              padding: '8px 15px',
              borderRadius: '6px',
              border: activeTab === 'templates' ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer',
              background: activeTab === 'templates' ? '#0B4F9C' : '#FFFFFF',
              color: activeTab === 'templates' ? '#FFFFFF' : '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-file-word" style={{ color: activeTab === 'templates' ? '#A5C9F2' : '#52627A' }} aria-hidden="true" />
            <span>Biểu mẫu nghiệp vụ</span>
            <span style={{
              background: activeTab === 'templates' ? 'rgba(255,255,255,0.2)' : '#F8FAFC',
              color: activeTab === 'templates' ? '#FFFFFF' : '#0B4F9C',
              border: activeTab === 'templates' ? '1px solid rgba(255,255,255,0.18)' : '1px solid #E2E7EE',
              padding: '1px 7px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: '600',
              fontVariantNumeric: 'tabular-nums'
            }}>
              {templates.length}
            </span>
          </button>
        </div>

        <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
          <i
            className="fa-solid fa-magnifying-glass"
            aria-hidden="true"
            style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#52627A', fontSize: '12px' }}
          />
          <input
            type="text"
            aria-label={activeTab === 'documents' ? 'Tìm kiếm văn bản theo số hiệu, trích yếu, người ký' : 'Tìm kiếm biểu mẫu theo mã hiệu, tên biểu mẫu'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'documents' ? 'Tìm số hiệu, trích yếu, người ký...' : 'Tìm mã hiệu, tên biểu mẫu...'}
            style={{
              width: '100%',
              height: '36px',
              padding: '6px 28px 6px 32px',
              border: '1px solid #CBD3DE',
              borderRadius: '5px',
              fontSize: '13px',
              color: '#182230',
              background: '#FFFFFF',
              boxSizing: 'border-box'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setSearchQuery('')}
              style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: '#52627A', cursor: 'pointer', padding: '2px' }}
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {activeTab === 'documents' && (
        <div className="admin-panel">
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <h2 className="admin-panel-title">Danh sách văn bản chỉ đạo và điều hành</h2>
              <span style={{ fontSize: '12px', color: '#52627A', fontVariantNumeric: 'tabular-nums' }}>
                Hiển thị {filteredDocuments.length} / {documents.length} văn bản
              </span>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }} role="tablist" aria-label="Lọc văn bản theo phân loại">
              <button
                type="button"
                role="tab"
                aria-selected={docCategoryFilter === 'all'}
                onClick={() => setDocCategoryFilter('all')}
                style={{
                  padding: '5px 11px',
                  borderRadius: '5px',
                  border: docCategoryFilter === 'all' ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                  background: docCategoryFilter === 'all' ? '#0B4F9C' : '#F8FAFC',
                  color: docCategoryFilter === 'all' ? '#FFFFFF' : '#475569',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                Tất cả ({documents.length})
              </button>
              {DOC_CATEGORIES.map((cat) => {
                const count = documents.filter((d) => d.loai_van_ban === cat.value).length;
                const isActive = docCategoryFilter === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setDocCategoryFilter(cat.value)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: '5px',
                      border: isActive ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                      background: isActive ? '#EDF3FA' : '#F8FAFC',
                      color: isActive ? '#0B4F9C' : '#475569',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '140px', whiteSpace: 'nowrap' }}>Số hiệu</th>
                <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Trích yếu văn bản</th>
                <th style={{ padding: '12px 14px', width: '175px', whiteSpace: 'nowrap' }}>Phân loại</th>
                <th style={{ padding: '12px 14px', width: '125px', whiteSpace: 'nowrap' }}>Ngày ban hành</th>
                <th style={{ padding: '12px 14px', width: '160px', whiteSpace: 'nowrap' }}>Người ký</th>
                <th style={{ padding: '12px 14px', width: '100px', whiteSpace: 'nowrap' }}>Tệp</th>
                <th style={{ padding: '12px 14px', width: '84px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải kho văn bản...
                  </td>
                </tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    Không tìm thấy văn bản nào phù hợp điều kiện lọc.
                  </td>
                </tr>
              ) : filteredDocuments.map((d, i) => {
                const catStyle = getDocCategoryBadgeStyle(d.loai_van_ban);
                const isExpired = d.hieu_luc === 'het_hieu_luc';
                return (
                <tr key={d.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', fontWeight: '600', color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {d.so_hieu}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: '600', color: '#182230', lineHeight: 1.45 }}>{d.tieu_de}</div>
                    {isExpired && (
                      <span style={{
                        display: 'inline-block',
                        marginTop: '4px',
                        fontSize: '12px',
                        fontWeight: '600',
                        color: '#991B1B',
                        background: '#FEF2F2',
                        border: '1px solid #FECACA',
                        borderRadius: '4px',
                        padding: '1px 7px'
                      }}>
                        Hết hiệu lực
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <span style={{
                      display: 'inline-block',
                      padding: '3px 9px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '600',
                      whiteSpace: 'nowrap',
                      background: catStyle.background,
                      color: catStyle.color,
                      border: catStyle.border
                    }}>
                      {d.loai_van_ban_ten || DOC_CAT_LABELS[d.loai_van_ban] || d.loai_van_ban}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', color: '#52627A', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {formatViDate(d.ngay_ban_hanh)}
                  </td>
                  <td style={{ padding: '12px 14px', color: '#334155' }}>{d.nguoi_ky || 'Ban Thường vụ'}</td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <a
                      href={`/api/documents/download/${d.id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#0B4F9C', fontWeight: '600', fontSize: '12.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <i className="fa-solid fa-download" style={{ fontSize: '12px' }} aria-hidden="true" />
                      <span>Tải về</span>
                    </a>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ văn bản ${d.so_hieu}`}
                      items={[
                        {
                          label: 'Chỉnh sửa',
                          icon: 'fa-solid fa-pen',
                          iconColor: '#0B4F9C',
                          onClick: () => openEditDoc(d)
                        },
                        {
                          label: 'Tải tệp văn bản',
                          icon: 'fa-solid fa-download',
                          iconColor: '#475569',
                          href: `/api/documents/download/${d.id}`,
                          external: true
                        },
                        { divider: true },
                        {
                          label: 'Xóa văn bản',
                          icon: 'fa-solid fa-trash',
                          danger: true,
                          onClick: () => deleteDoc(d.id, d.tieu_de)
                        }
                      ]}
                    />
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {activeTab === 'templates' && (
        <div className="admin-panel">
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <h2 className="admin-panel-title">Danh sách biểu mẫu nghiệp vụ</h2>
              <span style={{ fontSize: '12px', color: '#52627A', fontVariantNumeric: 'tabular-nums' }}>
                Hiển thị {filteredTemplates.length} / {templates.length} biểu mẫu
              </span>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }} role="tablist" aria-label="Lọc biểu mẫu theo chuyên mục">
              <button
                type="button"
                role="tab"
                aria-selected={tplCategoryFilter === 'all'}
                onClick={() => setTplCategoryFilter('all')}
                style={{
                  padding: '5px 11px',
                  borderRadius: '5px',
                  border: tplCategoryFilter === 'all' ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                  background: tplCategoryFilter === 'all' ? '#0B4F9C' : '#F8FAFC',
                  color: tplCategoryFilter === 'all' ? '#FFFFFF' : '#475569',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                Tất cả ({templates.length})
              </button>
              {TPL_CATEGORIES.map((cat) => {
                const count = templates.filter((t) => t.category === cat.value).length;
                const isActive = tplCategoryFilter === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setTplCategoryFilter(cat.value)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: '5px',
                      border: isActive ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                      background: isActive ? '#EDF3FA' : '#F8FAFC',
                      color: isActive ? '#0B4F9C' : '#475569',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '125px', whiteSpace: 'nowrap' }}>Mã hiệu</th>
                <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Tên biểu mẫu</th>
                <th style={{ padding: '12px 14px', width: '195px', whiteSpace: 'nowrap' }}>Chuyên mục</th>
                <th style={{ padding: '12px 14px', width: '100px', whiteSpace: 'nowrap' }}>Tệp</th>
                <th style={{ padding: '12px 14px', width: '84px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải kho biểu mẫu...
                  </td>
                </tr>
              ) : filteredTemplates.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    Không tìm thấy biểu mẫu nào phù hợp điều kiện lọc.
                  </td>
                </tr>
              ) : filteredTemplates.map((t, i) => (
                <tr key={t.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', fontWeight: '600', color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {t.code}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: '600', color: '#182230', lineHeight: 1.4 }}>{t.title}</div>
                    {t.description && (
                      <div style={{ fontSize: '12px', color: '#52627A', marginTop: '2px' }}>{t.description}</div>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <span style={{
                      display: 'inline-block',
                      padding: '3px 9px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '600',
                      whiteSpace: 'nowrap',
                      background: '#F8FAFC',
                      color: '#475569',
                      border: '1px solid #E2E7EE'
                    }}>
                      {t.categoryName || TPL_CAT_LABELS[t.category] || t.category}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <a
                      href={`/api/templates/download/${t.id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#0B4F9C', fontWeight: '600', fontSize: '12.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <i className="fa-solid fa-download" style={{ fontSize: '12px' }} aria-hidden="true" />
                      <span>Tải về</span>
                    </a>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ biểu mẫu ${t.title}`}
                      items={[
                        {
                          label: 'Chỉnh sửa',
                          icon: 'fa-solid fa-pen',
                          iconColor: '#0B4F9C',
                          onClick: () => openEditTpl(t)
                        },
                        {
                          label: 'Tải tệp biểu mẫu',
                          icon: 'fa-solid fa-download',
                          iconColor: '#475569',
                          href: `/api/templates/download/${t.id}`,
                          external: true
                        },
                        { divider: true },
                        {
                          label: 'Xóa biểu mẫu',
                          icon: 'fa-solid fa-trash',
                          danger: true,
                          onClick: () => deleteTpl(t.id, t.title)
                        }
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}
      </div>

      {editingDoc && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '540px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '600', fontSize: '15px' }}>
                {editingDoc.id ? 'Chỉnh sửa văn bản' : 'Thêm văn bản chỉ đạo'}
              </span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingDoc(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', lineHeight: 1, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={saveDoc} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '12px' }}>
                <div>
                  <label htmlFor="docSoHieu" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Số hiệu (*)</label>
                  <input id="docSoHieu" type="text" required value={formDoc.so_hieu} onChange={(e) => setFormDoc({ ...formDoc, so_hieu: e.target.value })} style={inputStyle} placeholder="08/HD-CĐCS" />
                </div>
                <div>
                  <label htmlFor="docLoai" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Loại văn bản</label>
                  <select id="docLoai" value={formDoc.loai_van_ban} onChange={(e) => setFormDoc({ ...formDoc, loai_van_ban: e.target.value })} style={inputStyle}>
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="docTieuDe" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Trích yếu văn bản (*)</label>
                <textarea id="docTieuDe" required rows={2} value={formDoc.tieu_de} onChange={(e) => setFormDoc({ ...formDoc, tieu_de: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Nhập trích yếu nội dung văn bản..." />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 145px', gap: '12px' }}>
                <div>
                  <label htmlFor="docNguoiKy" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Người ký</label>
                  <input id="docNguoiKy" type="text" value={formDoc.nguoi_ky} onChange={(e) => setFormDoc({ ...formDoc, nguoi_ky: e.target.value })} style={inputStyle} />
                </div>
                <div>
                  <label htmlFor="docNgay" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Ngày ban hành</label>
                  <input id="docNgay" type="date" value={formDoc.ngay_ban_hanh} onChange={(e) => setFormDoc({ ...formDoc, ngay_ban_hanh: e.target.value })} style={inputStyle} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 145px', gap: '12px' }}>
                <div>
                  <label htmlFor="docCoQuan" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Cơ quan ban hành</label>
                  <input id="docCoQuan" type="text" value={formDoc.co_quan_ban_hanh} onChange={(e) => setFormDoc({ ...formDoc, co_quan_ban_hanh: e.target.value })} style={inputStyle} />
                </div>
                <div>
                  <label htmlFor="docHieuLuc" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Hiệu lực</label>
                  <select id="docHieuLuc" value={formDoc.hieu_luc} onChange={(e) => setFormDoc({ ...formDoc, hieu_luc: e.target.value })} style={inputStyle}>
                    <option value="con_hieu_luc">Còn hiệu lực</option>
                    <option value="het_hieu_luc">Hết hiệu lực</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="docFileUpload" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tải lên tệp mới (PDF / DOCX / XLSX, tùy chọn)</label>
                <div style={{ background: '#F8FAFC', border: '1px dashed #CBD3DE', borderRadius: '5px', padding: '10px 12px' }}>
                  <input id="docFileUpload" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={handleDocFileChange} style={{ width: '100%', fontSize: '12.5px', color: '#334155' }} />
                  {formDoc.fileName && <div style={{ fontSize: '12px', color: '#15803D', marginTop: '6px', fontWeight: '600' }}>Đã chọn: {formDoc.fileName}</div>}
                </div>
              </div>
              <div>
                <label htmlFor="docFileUrl" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Hoặc đường dẫn nội bộ hiện có (tùy chọn)</label>
                <input id="docFileUrl" type="text" value={formDoc.file_url} onChange={(e) => setFormDoc({ ...formDoc, file_url: e.target.value })} style={inputStyle} placeholder="uploads/documents/ten-file.pdf" />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setEditingDoc(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu văn bản'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingTpl && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '520px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '600', fontSize: '15px' }}>
                {editingTpl.id ? 'Chỉnh sửa biểu mẫu' : 'Thêm biểu mẫu nghiệp vụ'}
              </span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingTpl(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', lineHeight: 1, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={saveTpl} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '12px' }}>
                <div>
                  <label htmlFor="tplCode" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Mã hiệu (*)</label>
                  <input id="tplCode" type="text" required value={formTpl.code} onChange={(e) => setFormTpl({ ...formTpl, code: e.target.value })} style={inputStyle} placeholder="BM-06/CĐ" />
                </div>
                <div>
                  <label htmlFor="tplCat" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Chuyên mục</label>
                  <select id="tplCat" value={formTpl.category} onChange={(e) => setFormTpl({ ...formTpl, category: e.target.value })} style={inputStyle}>
                    {TPL_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="tplTitle" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tên biểu mẫu (*)</label>
                <input id="tplTitle" type="text" required value={formTpl.title} onChange={(e) => setFormTpl({ ...formTpl, title: e.target.value })} style={inputStyle} placeholder="Đơn đề nghị cấp thẻ đoàn viên" />
              </div>
              <div>
                <label htmlFor="tplDesc" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Mô tả ngắn</label>
                <textarea id="tplDesc" rows={2} value={formTpl.description} onChange={(e) => setFormTpl({ ...formTpl, description: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
              </div>
              <div>
                <label htmlFor="tplFileUpload" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tải lên tệp mới (DOCX / PDF / XLSX, tùy chọn)</label>
                <div style={{ background: '#F8FAFC', border: '1px dashed #CBD3DE', borderRadius: '5px', padding: '10px 12px' }}>
                  <input id="tplFileUpload" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={handleTplFileChange} style={{ width: '100%', fontSize: '12.5px', color: '#334155' }} />
                  {formTpl.fileName && <div style={{ fontSize: '12px', color: '#15803D', marginTop: '6px', fontWeight: '600' }}>Đã chọn: {formTpl.fileName}</div>}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setEditingTpl(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu biểu mẫu'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
