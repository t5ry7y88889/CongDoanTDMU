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
  const [_loading, setLoading] = useState(true);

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

  return (
    <div className="admin-page">
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '21px', fontWeight: '700', color: '#004A99', margin: '0 0 4px 0' }}>
            Quản lý kho văn bản và biểu mẫu
          </h1>
          <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>
            Quản trị văn bản chỉ đạo điều hành, nghị quyết, kế hoạch và biểu mẫu nghiệp vụ cho đoàn viên tải về.
          </p>
        </div>
      </header>

      <div className="admin-ledger-strip" aria-label="Thống kê kho văn bản và biểu mẫu">
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Văn bản chỉ đạo</span>
          <span className="admin-ledger-value">{documents.length}</span>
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

      <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveTab('documents')}
          style={{
            padding: '9px 18px',
            borderRadius: '6px',
            border: activeTab === 'documents' ? '1px solid #004A99' : '1px solid #CBD5E1',
            fontSize: '13px',
            fontWeight: activeTab === 'documents' ? '700' : '600',
            cursor: 'pointer',
            background: activeTab === 'documents' ? '#004A99' : '#FFF',
            color: activeTab === 'documents' ? '#FFF' : '#334155',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <i className="fa-solid fa-file-pdf" aria-hidden="true" />
          <span>Kho văn bản chỉ đạo ({documents.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          style={{
            padding: '9px 18px',
            borderRadius: '6px',
            border: activeTab === 'templates' ? '1px solid #004A99' : '1px solid #CBD5E1',
            fontSize: '13px',
            fontWeight: activeTab === 'templates' ? '700' : '600',
            cursor: 'pointer',
            background: activeTab === 'templates' ? '#004A99' : '#FFF',
            color: activeTab === 'templates' ? '#FFF' : '#334155',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <i className="fa-solid fa-file-word" aria-hidden="true" />
          <span>Kho biểu mẫu nghiệp vụ ({templates.length})</span>
        </button>
      </div>

      {activeTab === 'documents' && (
        <div style={{ background: '#FFF', borderRadius: '8px', border: '1px solid #E2E8F0', padding: '20px', overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <h2 style={{ fontSize: '15.5px', fontWeight: '700', color: '#004A99', margin: 0 }}>Danh sách văn bản chỉ đạo và điều hành</h2>
            <button type="button" onClick={openAddDoc} className="action-btn studio-btn-primary">
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm văn bản
            </button>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E8F0', color: '#475569', fontWeight: '700' }}>
                <th style={{ padding: '12px 14px', width: '140px' }}>Số hiệu</th>
                <th style={{ padding: '12px 14px' }}>Trích yếu văn bản</th>
                <th style={{ padding: '12px 14px', width: '140px' }}>Phân loại</th>
                <th style={{ padding: '12px 14px', width: '120px' }}>Ngày ban hành</th>
                <th style={{ padding: '12px 14px', width: '160px' }}>Người ký</th>
                <th style={{ padding: '12px 14px', width: '100px' }}>Tệp</th>
                <th style={{ padding: '12px 14px', width: '80px', textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((d, i) => (
                <tr key={d.id || i} style={{ borderBottom: '1px solid #E2E8F0' }}>
                  <td style={{ padding: '12px 14px', fontWeight: '700', color: '#004A99', fontVariantNumeric: 'tabular-nums' }}>
                    {d.so_hieu}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: '600', color: '#0F172A' }}>{d.tieu_de}</td>
                  <td style={{ padding: '12px 14px', color: '#475569' }}>{d.loai_van_ban_ten || DOC_CAT_LABELS[d.loai_van_ban] || d.loai_van_ban}</td>
                  <td style={{ padding: '12px 14px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                    {formatViDate(d.ngay_ban_hanh)}
                  </td>
                  <td style={{ padding: '12px 14px', color: '#334155' }}>{d.nguoi_ky || 'Ban Thường vụ'}</td>
                  <td style={{ padding: '12px 14px' }}>
                    <a
                      href={`/api/documents/download/${d.id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#004A99', fontWeight: '600', textDecoration: 'underline' }}
                    >
                      Tải về
                    </a>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                    <RowActionMenu
                      label={`Tác vụ văn bản ${d.so_hieu}`}
                      items={[
                        {
                          label: 'Chỉnh sửa',
                          icon: 'fa-solid fa-pen',
                          iconColor: '#004A99',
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
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'templates' && (
        <div style={{ background: '#FFF', borderRadius: '8px', border: '1px solid #E2E8F0', padding: '20px', overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <h2 style={{ fontSize: '15.5px', fontWeight: '700', color: '#004A99', margin: 0 }}>Danh sách biểu mẫu nghiệp vụ</h2>
            <button type="button" onClick={openAddTpl} className="action-btn studio-btn-primary">
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm biểu mẫu
            </button>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E8F0', color: '#475569', fontWeight: '700' }}>
                <th style={{ padding: '12px 14px', width: '120px' }}>Mã hiệu</th>
                <th style={{ padding: '12px 14px' }}>Tên biểu mẫu</th>
                <th style={{ padding: '12px 14px', width: '180px' }}>Chuyên mục</th>
                <th style={{ padding: '12px 14px', width: '100px' }}>Tệp</th>
                <th style={{ padding: '12px 14px', width: '80px', textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t, i) => (
                <tr key={t.id || i} style={{ borderBottom: '1px solid #E2E8F0' }}>
                  <td style={{ padding: '12px 14px', fontWeight: '700', color: '#004A99', fontVariantNumeric: 'tabular-nums' }}>
                    {t.code}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: '600', color: '#0F172A' }}>
                    {t.title}
                  </td>
                  <td style={{ padding: '12px 14px', color: '#475569' }}>
                    {t.categoryName || TPL_CAT_LABELS[t.category] || t.category}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <a
                      href={`/api/templates/download/${t.id}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#004A99', fontWeight: '600', textDecoration: 'underline' }}
                    >
                      Tải về
                    </a>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                    <RowActionMenu
                      label={`Tác vụ biểu mẫu ${t.title}`}
                      items={[
                        {
                          label: 'Chỉnh sửa',
                          icon: 'fa-solid fa-pen',
                          iconColor: '#004A99',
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
      )}

      {editingDoc && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFF', borderRadius: '10px', width: '100%', maxWidth: '540px', overflow: 'hidden', border: '1px solid #E2E8F0' }}>
            <div style={{ padding: '14px 20px', background: '#004A99', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '700', fontSize: '15px' }}>
                {editingDoc.id ? 'Chỉnh sửa văn bản' : 'Thêm văn bản chỉ đạo'}
              </span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingDoc(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '20px', lineHeight: 1, cursor: 'pointer' }}>
                ×
              </button>
            </div>
            <form onSubmit={saveDoc} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '12px' }}>
                <div>
                  <label htmlFor="docSoHieu" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Số hiệu (*)</label>
                  <input id="docSoHieu" type="text" required value={formDoc.so_hieu} onChange={(e) => setFormDoc({ ...formDoc, so_hieu: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }} placeholder="08/HD-CĐCS" />
                </div>
                <div>
                  <label htmlFor="docLoai" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Loại văn bản</label>
                  <select id="docLoai" value={formDoc.loai_van_ban} onChange={(e) => setFormDoc({ ...formDoc, loai_van_ban: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }}>
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="docTieuDe" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Trích yếu văn bản (*)</label>
                <textarea id="docTieuDe" required rows={2} value={formDoc.tieu_de} onChange={(e) => setFormDoc({ ...formDoc, tieu_de: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px', resize: 'vertical' }} placeholder="Nhập trích yếu nội dung văn bản..." />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 145px', gap: '12px' }}>
                <div>
                  <label htmlFor="docNguoiKy" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Người ký</label>
                  <input id="docNguoiKy" type="text" value={formDoc.nguoi_ky} onChange={(e) => setFormDoc({ ...formDoc, nguoi_ky: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }} />
                </div>
                <div>
                  <label htmlFor="docNgay" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Ngày ban hành</label>
                  <input id="docNgay" type="date" value={formDoc.ngay_ban_hanh} onChange={(e) => setFormDoc({ ...formDoc, ngay_ban_hanh: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 145px', gap: '12px' }}>
                <div>
                  <label htmlFor="docCoQuan" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Cơ quan ban hành</label>
                  <input id="docCoQuan" type="text" value={formDoc.co_quan_ban_hanh} onChange={(e) => setFormDoc({ ...formDoc, co_quan_ban_hanh: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }} />
                </div>
                <div>
                  <label htmlFor="docHieuLuc" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Hiệu lực</label>
                  <select id="docHieuLuc" value={formDoc.hieu_luc} onChange={(e) => setFormDoc({ ...formDoc, hieu_luc: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }}>
                    <option value="con_hieu_luc">Còn hiệu lực</option>
                    <option value="het_hieu_luc">Hết hiệu lực</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="docFileUpload" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tải lên tệp mới (PDF / DOCX / XLSX, tùy chọn)</label>
                <input id="docFileUpload" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={handleDocFileChange} style={{ width: '100%', fontSize: '13px' }} />
                {formDoc.fileName && <div style={{ fontSize: '12px', color: '#15803D', marginTop: '4px' }}>Đã chọn: {formDoc.fileName}</div>}
              </div>
              <div>
                <label htmlFor="docFileUrl" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Hoặc đường dẫn nội bộ hiện có (tùy chọn)</label>
                <input id="docFileUrl" type="text" value={formDoc.file_url} onChange={(e) => setFormDoc({ ...formDoc, file_url: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }} placeholder="uploads/documents/ten-file.pdf" />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" onClick={() => setEditingDoc(null)} style={{ background: '#F7F8FA', border: '1px solid #CBD5E1', color: '#334155', padding: '8px 16px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#004A99', color: 'white', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu văn bản'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingTpl && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFF', borderRadius: '10px', width: '100%', maxWidth: '520px', overflow: 'hidden', border: '1px solid #E2E8F0' }}>
            <div style={{ padding: '14px 20px', background: '#004A99', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '700', fontSize: '15px' }}>
                {editingTpl.id ? 'Chỉnh sửa biểu mẫu' : 'Thêm biểu mẫu nghiệp vụ'}
              </span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingTpl(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '20px', lineHeight: 1, cursor: 'pointer' }}>
                ×
              </button>
            </div>
            <form onSubmit={saveTpl} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '12px' }}>
                <div>
                  <label htmlFor="tplCode" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Mã hiệu (*)</label>
                  <input id="tplCode" type="text" required value={formTpl.code} onChange={(e) => setFormTpl({ ...formTpl, code: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }} placeholder="BM-06/CĐ" />
                </div>
                <div>
                  <label htmlFor="tplCat" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Chuyên mục</label>
                  <select id="tplCat" value={formTpl.category} onChange={(e) => setFormTpl({ ...formTpl, category: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }}>
                    {TPL_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="tplTitle" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tên biểu mẫu (*)</label>
                <input id="tplTitle" type="text" required value={formTpl.title} onChange={(e) => setFormTpl({ ...formTpl, title: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px' }} placeholder="Đơn đề nghị cấp thẻ đoàn viên" />
              </div>
              <div>
                <label htmlFor="tplDesc" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Mô tả ngắn</label>
                <textarea id="tplDesc" rows={2} value={formTpl.description} onChange={(e) => setFormTpl({ ...formTpl, description: e.target.value })} style={{ width: '100%', padding: '8px 10px', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '13px', resize: 'vertical' }} />
              </div>
              <div>
                <label htmlFor="tplFileUpload" style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tải lên tệp mới (DOCX / PDF / XLSX, tùy chọn)</label>
                <input id="tplFileUpload" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={handleTplFileChange} style={{ width: '100%', fontSize: '13px' }} />
                {formTpl.fileName && <div style={{ fontSize: '12px', color: '#15803D', marginTop: '4px' }}>Đã chọn: {formTpl.fileName}</div>}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" onClick={() => setEditingTpl(null)} style={{ background: '#F7F8FA', border: '1px solid #CBD5E1', color: '#334155', padding: '8px 16px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#004A99', color: 'white', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu biểu mẫu'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
