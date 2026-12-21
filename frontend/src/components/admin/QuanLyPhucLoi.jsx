import React, { useState, useEffect } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import { notify, confirmAction } from '../../utils/dialog';

const CATEGORIES = [
  { id: 'all', label: 'Tất Cả Chuyên Mục' },
  { id: 'le_tet', label: 'Chăm Lo Lễ Tết & Kỷ Niệm', color: '#9A4A12', bg: '#FEF3C7', icon: 'fa-gift' },
  { id: 'tro_cap', label: 'Trợ Cấp Khó Khăn & Hiếu Hỷ', color: '#0B4F9C', bg: '#F7F8FA', icon: 'fa-hand-holding-heart' },
  { id: 'vay_von', label: 'Vay Vốn Quỹ Trợ Vốn CEP', color: '#15803D', bg: '#ECFDF5', icon: 'fa-sack-dollar' },
  { id: 'y_te', label: 'Khám Sức Khỏe & Tầm Soát', color: '#16A34A', bg: '#F0FDF4', icon: 'fa-notes-medical' },
  { id: 'nu_cong', label: 'Nữ Công & Trẻ Em', color: '#DB2777', bg: '#FDF2F8', icon: 'fa-children' },
  { id: 'uu_dai', label: 'Ưu Đãi Đoàn Viên', color: '#4B5563', bg: '#F3F4F6', icon: 'fa-tags' }
];

export default function QuanLyPhucLoi() {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [editingPolicy, setEditingPolicy] = useState(null); // null = closed, {} = add, { id... } = edit
  const [saving, setSaving] = useState(false);

  // Form State
  const [form, setForm] = useState({
    code: '',
    title: '',
    category: 'le_tet',
    target: 'Toàn thể đoàn viên, cán bộ, giảng viên, người lao động Trường ĐH Thủ Dầu Một',
    date: new Date().toISOString().split('T')[0],
    description: '',
    file_url: '/uploads/welfare/Quy_Dinh_Cham_Lo_Doan_Vien_2026.pdf',
    file_size: '2.5 MB'
  });

  const fetchPolicies = async () => {
    try {
      const res = await fetch('/api/welfare').then(r => r.json());
      if (res.success && Array.isArray(res.data)) {
        setPolicies(res.data);
      }
    } catch (err) {
      console.error('Lỗi nạp danh sách phúc lợi:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadPolicies = () => {
    setLoading(true);
    return fetchPolicies();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchPolicies(); }, 0);
    return () => clearTimeout(t);
  }, []);

  const openAddModal = () => {
    setForm({
      code: `${Math.floor(Math.random() * 80) + 10}/QĐ-CĐCS`,
      title: '',
      category: 'le_tet',
      target: 'Toàn thể đoàn viên, cán bộ, giảng viên, người lao động Trường ĐH Thủ Dầu Một',
      date: new Date().toISOString().split('T')[0],
      description: '',
      file_url: '/uploads/welfare/Quy_Che_Phuc_Loi_2026.pdf',
      file_size: '2.4 MB'
    });
    setEditingPolicy({});
  };

  const openEditModal = (p) => {
    setForm({
      code: p.code || '',
      title: p.title || '',
      category: p.category || 'le_tet',
      target: p.target || p.target_audience || p.DoiTuongHuong || '',
      date: (p.date || '').split('T')[0] || new Date().toISOString().split('T')[0],
      description: p.description || p.MoTaNgan || '',
      file_url: p.file_url || p.FileDinhKemUrl || '',
      file_size: p.file_size || '2.0 MB'
    });
    setEditingPolicy(p);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      notify('Vui lòng nhập trích yếu / tiêu đề văn bản chính sách!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingPolicy && editingPolicy.id);
      const url = isEdit ? `/api/welfare/${editingPolicy.id}` : '/api/welfare';
      const method = isEdit ? 'PUT' : 'POST';

      const payload = {
        ...form,
        issuer: 'Ban Thường Vụ Công Đoàn TDMU',
        status: 'published'
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(r => r.json());

      if (res.success) {
        notify(`${isEdit ? 'Đã cập nhật văn bản phúc lợi!' : 'Đã đăng tải văn bản phúc lợi mới!'}`);
        setEditingPolicy(null);
        await loadPolicies();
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
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa văn bản "${title}" khỏi Kho Phúc Lợi?`)) return;
    try {
      const res = await fetch(`/api/welfare/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        setPolicies(prev => prev.filter(p => p.id !== id));
        notify('Đã xóa văn bản phúc lợi thành công!');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  const filtered = policies.filter(p => {
    const matchesCat = filterCat === 'all' || p.category === filterCat;
    const q = search.toLowerCase().trim();
    if (!q) return matchesCat;
    const code = (p.code || '').toLowerCase();
    const title = (p.title || '').toLowerCase();
    const desc = (p.description || '').toLowerCase();
    return matchesCat && (code.includes(q) || title.includes(q) || desc.includes(q));
  });

  const getCatBadge = (catKey) => {
    const c = CATEGORIES.find(x => x.id === catKey) || CATEGORIES[1];
    return (
      <span style={{ background: '#F4F6F9', color: '#334155', border: '1px solid #E2E7EE', padding: '3px 9px', borderRadius: '4px', fontSize: '12px', fontWeight: '500', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
        {c.label}
      </span>
    );
  };

  return (
    <div className="admin-page">
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '21px', fontWeight: '700', color: '#182230', margin: '0 0 4px 0' }}>
            Quản Lý Văn Bản &amp; Chính Sách Phúc Lợi
          </h1>
          <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>
            Đăng tải và quản lý quy chế, kế hoạch chăm lo đoàn viên đính kèm tệp PDF chính thức.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={loadPolicies}
            className="action-btn studio-btn-secondary"
          >
            <i className="fa-solid fa-rotate" aria-hidden="true" /> Làm mới
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="action-btn studio-btn-primary"
          >
            <i className="fa-solid fa-file-circle-plus" aria-hidden="true" /> Thêm văn bản phúc lợi
          </button>
        </div>
      </header>

      <div className="admin-ledger-strip" aria-label="Thống kê văn bản phúc lợi">
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tổng văn bản phúc lợi</span>
          <span className="admin-ledger-value">{policies.length}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Chuyên mục chăm lo</span>
          <span className="admin-ledger-value">{new Set(policies.map(p => p.category)).size}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tổng lượt tải tệp PDF</span>
          <span className="admin-ledger-value">{policies.reduce((acc, p) => acc + (parseInt(p.downloads_count || p.LuotTai, 10) || 0), 0)}</span>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div style={{ background: '#FFF', border: '1px solid #E2E7EE', borderRadius: '10px', padding: '14px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {CATEGORIES.map(cat => (
            <button
              type="button"
              key={cat.id}
              onClick={() => setFilterCat(cat.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: filterCat === cat.id ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                fontSize: '12.5px',
                fontWeight: filterCat === cat.id ? '700' : '600',
                cursor: 'pointer',
                background: filterCat === cat.id ? '#0B4F9C' : '#FFFFFF',
                color: filterCat === cat.id ? '#FFFFFF' : '#334155'
              }}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
          <input
            type="text"
            aria-label="Tìm văn bản phúc lợi theo số hiệu, trích yếu"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tìm theo số hiệu, trích yếu..."
            style={{ width: '100%', padding: '8px 12px 8px 34px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', boxSizing: 'border-box' }}
          />
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748B', fontSize: '12px' }} />
        </div>
      </div>

      {/* Policies Table */}
      <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#475569' }}>
            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '28px', color: '#0B4F9C', marginBottom: '12px' }} />
            <div>Đang tải kho văn bản phúc lợi...</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: '#64748B' }}>
            <i className="fa-regular fa-folder-open" style={{ fontSize: '36px', color: '#CBD3DE', marginBottom: '10px' }} />
            <div>Không tìm thấy văn bản chính sách phúc lợi nào</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F4F6F9', borderBottom: '1px solid #E2E7EE', color: '#475569', fontWeight: '600' }}>
                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Số hiệu</th>
                <th style={{ padding: '12px 14px', minWidth: '280px' }}>Trích yếu &amp; nội dung quy định</th>
                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Chuyên mục</th>
                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Ban hành</th>
                <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Tệp PDF</th>
                <th style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Lượt tải</th>
                <th style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Tác vụ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => (
                <tr
                  key={item.id || idx}
                  style={{ borderBottom: '1px solid #E2E7EE', transition: 'background 0.12s' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#F4F6F9'}
                  onMouseLeave={e => e.currentTarget.style.background = '#FFF'}
                >
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    <span className="admin-mono-code" style={{ background: '#EEF4FB', color: '#0B4F9C', padding: '3px 8px', borderRadius: '3px', whiteSpace: 'nowrap', display: 'inline-block' }}>
                      {item.code || `PL-0${item.id}`}
                    </span>
                  </td>
                  <td style={{ padding: '14px' }}>
                    <div style={{ fontWeight: '600', color: '#182230', fontSize: '14px', lineHeight: 1.42 }}>
                      {item.title}
                    </div>
                    {item.description && (
                      <div style={{ fontSize: '12.5px', color: '#5F6D7E', marginTop: '4px', lineHeight: 1.5 }}>
                        {item.description}
                      </div>
                    )}
                    {item.target && (
                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px' }}>
                        Đối tượng: {item.target}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    {getCatBadge(item.category)}
                  </td>
                  <td style={{ padding: '14px', color: '#5F6D7E', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                    <span className="admin-mono-code">{(item.date || '').split('T')[0]}</span>
                  </td>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    <a
                      href={item.file_url || '#'}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: '#FFFFFF',
                        border: '1px solid #CBD3DE',
                        color: '#182230',
                        padding: '5px 10px',
                        borderRadius: '5px',
                        fontSize: '12px',
                        fontWeight: '500',
                        textDecoration: 'none',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <i className="fa-regular fa-file-pdf" style={{ color: '#B91C1C' }} />
                      <span>Tải PDF ({item.file_size || '2.0 MB'})</span>
                    </a>
                  </td>
                  <td style={{ padding: '14px', textAlign: 'center', fontWeight: '500', color: '#5F6D7E' }}>
                    {item.downloads_count || item.LuotTai || 0}
                  </td>
                  <td style={{ padding: '14px', textAlign: 'center' }}>
                    <RowActionMenu
                      label={`Tác vụ văn bản phúc lợi ${item.title}`}
                      items={[
                        {
                          label: 'Chỉnh sửa',
                          icon: 'fa-solid fa-pen-to-square',
                          onClick: () => openEditModal(item)
                        },
                        {
                          label: 'Mở tệp PDF',
                          icon: 'fa-solid fa-file-pdf',
                          iconColor: '#B91C1C',
                          href: item.file_url || '#',
                          external: true
                        },
                        { divider: true },
                        {
                          label: 'Xóa văn bản',
                          icon: 'fa-solid fa-trash',
                          danger: true,
                          onClick: () => handleDelete(item.id, item.title)
                        }
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* MODAL THÊM / SỬA VĂN BẢN PHÚC LỢI */}
      {editingPolicy && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '580px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
            <div style={{ padding: '16px 20px', background: '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-file-pdf" style={{ color: '#CBD3DE' }} aria-hidden="true" />
                <span>{editingPolicy.id ? 'Cập Nhật Văn Bản Phúc Lợi' : 'Đăng Tải Văn Bản Phúc Lợi (Kèm PDF)'}</span>
              </div>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingPolicy(null)} style={{ background: 'none', border: 'none', color: '#CBD3DE', fontSize: '20px', cursor: 'pointer' }}></button>
            </div>

            <form onSubmit={handleSave} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>Số / Ký Hiệu (*):</label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={e => setForm({ ...form, code: e.target.value })}
                    placeholder="Nhập số hiệu kế hoạch"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>Chuyên Mục Chăm Lo (*):</label>
                  <select
                    value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', background: '#FFF' }}
                  >
                    {CATEGORIES.filter(c => c.id !== 'all').map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>Trích Yếu &amp; Tiêu Đề Văn Bản (*):</label>
                <textarea
                  required
                  rows={2}
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="Nhập tên chương trình hoặc kế hoạch phúc lợi"
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', resize: 'none' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>Đối Tượng Áp Dụng:</label>
                <input
                  type="text"
                  value={form.target}
                  onChange={e => setForm({ ...form, target: e.target.value })}
                  placeholder="Nhập đối tượng thụ hưởng"
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>Đường Dẫn Tệp PDF Đính Kèm (*):</label>
                  <input
                    type="text"
                    required
                    value={form.file_url}
                    onChange={e => setForm({ ...form, file_url: e.target.value })}
                    placeholder="/uploads/welfare/Ke_Hoach_Kham_Suc_Khoe_2026.pdf"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>Ngày Ban Hành:</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={e => setForm({ ...form, date: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>Tóm Tắt Nội Dung Chính Sách:</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="Tóm tắt ngắn gọn nội dung chỉ đạo, quy định hoặc hướng dẫn để đoàn viên nắm nhanh..."
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', resize: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setEditingPolicy(null)}
                  style={{ background: '#F1F5F9', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '6px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ background: '#0B4F9C', color: 'white', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: '700', cursor: 'pointer' }}
                >
                  {saving ? 'Đang lưu...' : (editingPolicy.id ? 'Cập Nhật Văn Bản' : 'Lưu & Đăng Tải')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
