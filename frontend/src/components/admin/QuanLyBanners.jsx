import React, { useState, useEffect } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import { notify, confirmAction } from '../../utils/dialog';

export default function QuanLyBanners({ embedded = false }) {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingBanner, setEditingBanner] = useState(null); // null = closed, {} = new, { id... } = edit
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Form state
  const [form, setForm] = useState({
    title: '',
    subtitle: '',
    image: '',
    linkUrl: '',
    orderIndex: 1,
    isActive: true
  });

  const fetchBanners = async () => {
    try {
      const res = await fetch('/api/banners?all=1').then(r => r.json());
      if (res.success && Array.isArray(res.data)) {
        setBanners(res.data);
      }
    } catch (err) {
      console.error('Lỗi nạp banners:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadBanners = () => {
    setLoading(true);
    return fetchBanners();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchBanners(); }, 0);
    return () => clearTimeout(t);
  }, []);

  const openAddModal = () => {
    setForm({
      title: '',
      subtitle: '',
      image: '/images/banner.jpg',
      linkUrl: '/gioi-thieu',
      orderIndex: banners.length + 1,
      isActive: true
    });
    setEditingBanner({});
  };

  const openEditModal = (b) => {
    setForm({
      title: b.title || b.TieuDe || '',
      subtitle: b.subtitle || b.PhuDe || '',
      image: b.image || b.HinhAnhUrl || '/images/banner.jpg',
      linkUrl: b.linkUrl || b.DuongDanLienKet || '',
      orderIndex: b.orderIndex || b.ThuTu || 1,
      isActive: b.isActive !== undefined ? b.isActive : (b.IsActive !== undefined ? b.IsActive : true)
    });
    setEditingBanner(b);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      notify('Vui lòng nhập tiêu đề banner!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingBanner && editingBanner.id);
      const url = isEdit ? `/api/banners/${editingBanner.id}` : '/api/banners';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      }).then(r => r.json());

      if (res.success) {
        notify(`${isEdit ? 'Đã cập nhật banner thành công!' : 'Đã thêm banner mới thành công!'}`);
        setEditingBanner(null);
        await loadBanners();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu banner'));
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa banner "${title}"?`)) return;
    try {
      const res = await fetch(`/api/banners/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        setBanners(prev => prev.filter(b => b.id !== id));
        notify('Đã xóa banner thành công!');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa banner'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

    const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const base64 = ev.target.result;
          const res = await fetch('/api/upload/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: base64, filename: file.name })
          }).then(r => r.json());
          if (res.success && res.url) {
            setForm(prev => ({ ...prev, image: res.url }));
          } else {
            notify(res.message || 'Lỗi tải ảnh lên máy chủ!');
          }
        } catch (fetchErr) {
          notify('Lỗi kết nối upload: ' + fetchErr.message);
        } finally {
          setUploadingImg(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notify('Lỗi đọc tệp ảnh: ' + err.message);
      setUploadingImg(false);
    }
  };

  const toggleActive = async (b) => {
    const newStatus = !(b.isActive !== undefined ? b.isActive : b.IsActive);
    try {
      const res = await fetch(`/api/banners/${b.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...b, isActive: newStatus })
      }).then(r => r.json());
      if (res.success) {
        setBanners(prev => prev.map(item => item.id === b.id ? { ...item, isActive: newStatus, IsActive: newStatus } : item));
      }
    } catch (err) {
      console.error('Lỗi đổi trạng thái banner:', err);
    }
  };

  const filteredBanners = banners.filter(b => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const title = (b.title || b.TieuDe || '').toLowerCase();
    const sub = (b.subtitle || b.PhuDe || '').toLowerCase();
    return title.includes(q) || sub.includes(q);
  });

  return (
    <div className={embedded ? '' : 'admin-page'}>
      {embedded ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 600, color: '#182230', margin: 0 }}>
              Danh sách banner chiến dịch trang chủ
            </h3>
            <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
              Quản lý hình ảnh và khẩu hiệu tuyên truyền hiển thị tại Dải Banner chiến dịch trên Trang chủ.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" onClick={loadBanners} className="action-btn studio-btn-secondary">
              <i className="fa-solid fa-rotate" aria-hidden="true" /> Làm mới
            </button>
            <button type="button" onClick={openAddModal} className="action-btn studio-btn-primary">
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm banner mới
            </button>
          </div>
        </div>
      ) : (
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '21px', fontWeight: 600, color: '#182230', margin: '0 0 4px 0' }}>
            Quản trị banner chiến dịch trang chủ
          </h1>
          <p style={{ fontSize: '13px', color: '#52627A', margin: 0 }}>
            Quản lý hình ảnh và khẩu hiệu tuyên truyền hiển thị tại Dải Banner chiến dịch trên Trang chủ.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={loadBanners}
            className="action-btn studio-btn-secondary"
          >
            <i className="fa-solid fa-rotate" aria-hidden="true" /> Làm mới
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="action-btn studio-btn-primary"
          >
            <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm banner mới
          </button>
        </div>
      </header>
      )}

      <div
        role="note"
        style={{
          background: '#F8FAFC',
          border: '1px solid #E2E7EE',
          borderLeft: '3px solid #0B4F9C',
          borderRadius: '6px',
          padding: '10px 14px',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          fontSize: '12.5px',
          color: '#475569',
          lineHeight: 1.5
        }}
      >
        <i className="fa-solid fa-circle-info" style={{ color: '#0B4F9C', marginTop: '2px', flexShrink: 0 }} aria-hidden="true" />
        <span>
          Các banner đang kích hoạt sẽ hiển thị trong <strong style={{ color: '#182230', fontWeight: 600 }}>Dải Banner chiến dịch</strong> trên Trang chủ. Quản trị viên có thể bật hoặc tắt hiển thị khu vực này bất cứ lúc nào tại mục <strong style={{ color: '#182230', fontWeight: 600 }}>Cấu hình chung</strong>.
        </span>
      </div>

      <div className="admin-ledger-strip" aria-label="Thống kê banner trang chủ">
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tổng số banner</span>
          <span className="admin-ledger-value">{banners.length}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Đang hiển thị trang chủ</span>
          <span className="admin-ledger-value" style={{ color: '#15803D' }}>{banners.filter(b => b.isActive || b.IsActive).length}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Đang ẩn</span>
          <span className="admin-ledger-value" style={{ color: '#475569' }}>{banners.filter(b => !(b.isActive || b.IsActive)).length}</span>
        </div>
      </div>

      {/* Search Toolbar */}
      <div style={{ background: '#FFF', border: '1px solid #E2E7EE', borderRadius: '10px', padding: '14px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', width: '320px', maxWidth: '100%' }}>
          <input
            type="text"
            aria-label="Tìm banner theo tiêu đề, khẩu hiệu"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tìm theo tiêu đề, khẩu hiệu..."
            style={{ width: '100%', padding: '8px 12px 8px 34px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', boxSizing: 'border-box' }}
          />
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748B', fontSize: '12px' }} />
        </div>
        <span style={{ fontSize: '12.5px', color: '#475569' }}>
          Hiển thị <strong>{filteredBanners.length}</strong> / {banners.length} banner
        </span>
      </div>

      {/* Banner Cards Grid */}
      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: '#475569' }}>
          <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '28px', color: '#0B4F9C', marginBottom: '12px' }} />
          <div>Đang nạp danh sách banner...</div>
        </div>
      ) : filteredBanners.length === 0 ? (
        <div style={{ padding: '60px', textAlign: 'center', color: '#64748B', background: '#FFF', borderRadius: '10px', border: '1px solid #E2E7EE' }}>
          <i className="fa-regular fa-image" style={{ fontSize: '36px', color: '#CBD3DE', marginBottom: '10px' }} />
          <div>Không tìm thấy banner nào phù hợp</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '20px' }}>
          {filteredBanners.map((b, idx) => {
            const active = b.isActive !== undefined ? b.isActive : b.IsActive;
            const title = b.title || b.TieuDe || 'Banner';
            const subtitle = b.subtitle || b.PhuDe || '';
            const img = b.image || b.HinhAnhUrl || '/images/banner.jpg';
            const order = b.orderIndex || b.ThuTu || (idx + 1);
            const link = b.linkUrl || b.DuongDanLienKet || '#';

            return (
              <div
                key={b.id || idx}
                style={{
                  background: '#FFF',
                  borderRadius: '12px',
                  border: '1px solid #E2E7EE',
                  overflow: 'hidden',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                {/* Image Preview with Badges */}
                <div style={{ position: 'relative', height: '180px', background: '#182230', overflow: 'hidden' }}>
                  <img
                    src={img}
                    alt={title}
                    width="360"
                    height="180"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: active ? 1 : 0.45 }}
                    onError={(e) => { e.target.src = '/images/banner.jpg'; }}
                  />
                  <div style={{ position: 'absolute', top: '10px', left: '10px', display: 'flex', gap: '6px' }}>
                    <span style={{ background: '#0B4F9C', color: 'white', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 600 }}>
                      Thứ tự: #{order}
                    </span>
                    <span
                      style={{
                        background: active ? '#15803D' : '#475569',
                        color: 'white',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontWeight: 600
                      }}
                    >
                      {active ? 'Hiển thị' : 'Đang ẩn'}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={{ fontSize: '14.5px', fontWeight: 600, color: '#182230', margin: '0 0 6px 0', lineHeight: 1.4 }}>
                      {title}
                    </h3>
                    {subtitle && (
                      <p style={{ fontSize: '12px', color: '#475569', margin: '0 0 10px 0', lineHeight: 1.5, display: '-webkit-box', WebKitLineClamp: 2, WebKitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {subtitle}
                      </p>
                    )}
                    <div style={{ fontSize: '12px', color: '#475569', wordBreak: 'break-all' }}>
                      <i className="fa-solid fa-link me-1" style={{ color: '#0B4F9C' }} aria-hidden="true" /> {link}
                    </div>
                  </div>

                  {/* Actions: 1 primary edit + overflow menu */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #F1F5F9' }}>
                    <span style={{ fontSize: '12px', fontWeight: '600', color: active ? '#15803D' : '#64748B' }}>
                      {active ? 'Đang hiển thị' : 'Đang ẩn'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => openEditModal(b)}
                        style={{
                          background: '#FFFFFF',
                          border: '1px solid #CBD3DE',
                          color: '#0B4F9C',
                          padding: '5px 11px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        Chỉnh sửa
                      </button>
                      <RowActionMenu
                        label={`Tác vụ banner ${title}`}
                        items={[
                          {
                            label: active ? 'Ẩn khỏi trang chủ' : 'Hiển thị lên trang chủ',
                            icon: active ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye',
                            onClick: () => toggleActive(b)
                          },
                          { divider: true },
                          {
                            label: 'Xóa banner',
                            icon: 'fa-solid fa-trash',
                            danger: true,
                            onClick: () => handleDelete(b.id, title)
                          }
                        ]}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      {editingBanner && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '560px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
            <div style={{ padding: '16px 20px', background: '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-images" style={{ color: '#CBD3DE' }} aria-hidden="true" />
                <span>{editingBanner.id ? 'Chỉnh sửa banner chiến dịch' : 'Thêm banner chiến dịch mới'}</span>
              </div>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingBanner(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Tiêu đề banner (*):
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="Nhập tiêu đề banner"
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Khẩu hiệu / Phụ đề:
                </label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={e => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="Nhập khẩu hiệu hoặc mô tả ngắn"
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '6px' }}>
                  Hình ảnh banner (chọn từ máy tính hoặc dán URL):
                </label>
                
                {/* Chọn ảnh trực tiếp từ máy tính */}
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <label style={{
                    background: '#0B4F9C',
                    color: '#FFF',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: uploadingImg ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}>
                    <i className={uploadingImg ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-cloud-arrow-up"} aria-hidden="true" />
                    <span>{uploadingImg ? 'Đang tải ảnh lên...' : 'Chọn ảnh từ máy tính'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadImage} disabled={uploadingImg} style={{ display: 'none' }} />
                  </label>
                  <span style={{ fontSize: '12px', color: '#475569' }}>hoặc dán đường dẫn ảnh bên dưới:</span>
                </div>

                <input
                  type="text"
                  required
                  value={form.image}
                  onChange={e => setForm({ ...form, image: e.target.value })}
                  placeholder="/uploads/banner.jpg hoặc /images/banner.jpg"
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', boxSizing: 'border-box' }}
                />

                {form.image && (
                  <div style={{ marginTop: '8px', height: '120px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #CBD3DE', position: 'relative', background: '#182230' }}>
                    <img
                      src={form.image}
                      alt="Xem trước banner"
                      width="520"
                      height="120"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={e => { e.target.src = '/images/banner.jpg'; }}
                    />
                    <div style={{ position: 'absolute', bottom: '6px', right: '8px', background: 'rgba(0,0,0,0.65)', color: '#FFF', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 600 }}>
                      Xem trước
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Đường dẫn khi bấm vào:
                  </label>
                  <input
                    type="text"
                    value={form.linkUrl}
                    onChange={e => setForm({ ...form, linkUrl: e.target.value })}
                    placeholder="/gioi-thieu"
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Thứ tự hiển thị:
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={form.orderIndex}
                    onChange={e => setForm({ ...form, orderIndex: parseInt(e.target.value, 10) || 1 })}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                <input
                  type="checkbox"
                  id="isActiveBanner"
                  checked={form.isActive}
                  onChange={e => setForm({ ...form, isActive: e.target.checked })}
                  style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#0B4F9C' }}
                />
                <label htmlFor="isActiveBanner" style={{ fontSize: '13px', fontWeight: 600, color: '#0B4F9C', cursor: 'pointer' }}>
                  Kích hoạt hiển thị trong Dải Banner chiến dịch trên Trang chủ
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setEditingBanner(null)}
                  style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '6px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ background: '#0B4F9C', color: 'white', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
                >
                  {saving ? 'Đang lưu...' : (editingBanner.id ? 'Cập nhật banner' : 'Lưu banner mới')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
