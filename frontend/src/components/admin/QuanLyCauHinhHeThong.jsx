import React, { useState, useEffect } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import QuanLyBanners from './QuanLyBanners';
import QuanLyKhoTriThucAI from './QuanLyKhoTriThucAI';
import { notify, confirmAction } from '../../utils/dialog';

export default function QuanLyCauHinhHeThong({ initialTab = 'notices' }) {
  const [subTab, setSubTab] = useState(initialTab); // 'banners' | 'notices' | 'links' | 'categories' | 'knowledge' | 'site'
  const [loading, setLoading] = useState(true);

  // 1. Data States
  const [notices, setNotices] = useState([]);
  const [links, setLinks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [siteSettings, setSiteSettings] = useState({
    siteName: 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT',
    brandSub: 'THU DAU MOT UNIVERSITY TRADE UNION',
    hotline: '(0274) 3.815.184',
    email: 'congdoan@tdmu.edu.vn',
    address: 'Số 06, đường Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
    slogan: 'Đổi mới - Dân chủ - Đoàn kết - Phát triển vì quyền lợi đoàn viên'
  });

  // Modal States
  const [modalItem, setModalItem] = useState(null); // null = closed, {} = add, { id... } = edit
  const [modalType, setModalType] = useState('');   // 'notice' | 'link' | 'category'
  const [saving, setSaving] = useState(false);

  // Form states
  const [formNotice, setFormNotice] = useState({ title: '', content: '', icon: 'fa-bullhorn', orderIndex: 1, linkUrl: '' });
  const [formLink, setFormLink] = useState({ title: '', url: '', orderIndex: 1 });
  const [formCategory, setFormCategory] = useState({ name: '', slug: '', description: '' });

  // Loaders
  const loadNotices = async () => {
    try {
      const res = await fetch('/api/quick-notices').then(r => r.json());
      if (res.success && Array.isArray(res.data)) setNotices(res.data);
    } catch (e) { console.error('Lỗi nạp notices:', e); }
  };

  const loadLinks = async () => {
    try {
      const res = await fetch('/api/external-links').then(r => r.json());
      if (res.success && Array.isArray(res.data)) setLinks(res.data);
    } catch (e) { console.error('Lỗi nạp links:', e); }
  };

  const loadCategories = async () => {
    try {
      const res = await fetch('/api/categories').then(r => r.json());
      if (res.success && Array.isArray(res.data)) setCategories(res.data);
    } catch (e) { console.error('Lỗi nạp categories:', e); }
  };

  const loadSiteSettings = async () => {
    try {
      const res = await fetch('/api/settings').then(r => r.json());
      if (res.success && res.data) setSiteSettings(prev => ({ ...prev, ...res.data }));
    } catch (e) { console.error('Lỗi nạp settings:', e); }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      Promise.all([loadNotices(), loadLinks(), loadCategories(), loadSiteSettings()]).finally(() => setLoading(false));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!modalItem) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setModalItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalItem]);

  // CRUD Notices
  const openNoticeModal = (item = null) => {
    setModalType('notice');
    if (item) {
      setFormNotice({ title: item.title, content: item.content || '', icon: item.icon || 'fa-bullhorn', orderIndex: item.orderIndex || 1, linkUrl: item.linkUrl || '' });
      setModalItem(item);
    } else {
      setFormNotice({ title: '', content: '', icon: 'fa-bullhorn', orderIndex: notices.length + 1, linkUrl: '' });
      setModalItem({});
    }
  };

  const saveNotice = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = Boolean(modalItem && modalItem.id);
      const url = isEdit ? `/api/quick-notices/${modalItem.id}` : '/api/quick-notices';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formNotice)
      }).then(r => r.json());
      if (res.success) {
        notify(isEdit ? 'Đã cập nhật thông báo nhanh!' : 'Đã thêm thông báo nhanh mới!');
        setModalItem(null);
        loadNotices();
      } else notify('Lỗi: ' + res.error);
    } catch (err) { notify('Lỗi kết nối: ' + err.message); }
    finally { setSaving(false); }
  };

  const deleteNotice = async (id, title) => {
    if (!await confirmAction(`Bạn có chắc muốn xóa thông báo "${title}"?`)) return;
    try {
      const res = await fetch(`/api/quick-notices/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        setNotices(prev => prev.filter(n => n.id !== id));
        notify('Đã xóa thông báo nhanh');
      }
    } catch (e) { notify('Lỗi: ' + e.message); }
  };

  // CRUD External Links
  const openLinkModal = (item = null) => {
    setModalType('link');
    if (item) {
      setFormLink({ title: item.title, url: item.url, orderIndex: item.orderIndex || 1 });
      setModalItem(item);
    } else {
      setFormLink({ title: '', url: 'https://', orderIndex: links.length + 1 });
      setModalItem({});
    }
  };

  const saveLink = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = Boolean(modalItem && modalItem.id);
      const url = isEdit ? `/api/external-links/${modalItem.id}` : '/api/external-links';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formLink)
      }).then(r => r.json());
      if (res.success) {
        notify(isEdit ? 'Đã cập nhật liên kết!' : 'Đã thêm liên kết ngoài!');
        setModalItem(null);
        loadLinks();
      } else notify('Lỗi: ' + res.error);
    } catch (err) { notify('Lỗi kết nối: ' + err.message); }
    finally { setSaving(false); }
  };

  const deleteLink = async (id, title) => {
    if (!await confirmAction(`Bạn có chắc muốn xóa liên kết "${title}"?`)) return;
    try {
      const res = await fetch(`/api/external-links/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        setLinks(prev => prev.filter(l => l.id !== id));
        notify('Đã xóa liên kết ngoài');
      }
    } catch (e) { notify('Lỗi: ' + e.message); }
  };

  // CRUD Categories
  const openCategoryModal = (item = null) => {
    setModalType('category');
    if (item) {
      setFormCategory({ name: item.name, slug: item.slug || '', description: item.description || '' });
      setModalItem(item);
    } else {
      setFormCategory({ name: '', slug: '', description: '' });
      setModalItem({});
    }
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isEdit = Boolean(modalItem && modalItem.id);
      const url = isEdit ? `/api/categories/${modalItem.id}` : '/api/categories';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formCategory)
      }).then(r => r.json());
      if (res.success) {
        notify(isEdit ? 'Đã cập nhật chuyên mục.' : 'Đã thêm chuyên mục mới.');
        setModalItem(null);
        loadCategories();
      } else notify('Lỗi: ' + res.error);
    } catch (err) { notify('Lỗi kết nối: ' + err.message); }
    finally { setSaving(false); }
  };

  const deleteCategory = async (id, name) => {
    if (!await confirmAction(`Bạn có chắc muốn xóa chuyên mục "${name}"?`)) return;
    try {
      const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        setCategories(prev => prev.filter(c => c.id !== id));
        notify('Đã xóa chuyên mục.');
      }
    } catch (e) { notify('Lỗi: ' + e.message); }
  };

  // Save General Site Settings
  const saveGeneralSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(siteSettings)
      }).then(r => r.json());
      if (res.success) {
        notify('Đã lưu cấu hình chung website thành công.');
      } else notify('Lỗi: ' + res.error);
    } catch (err) { notify('Lỗi kết nối: ' + err.message); }
    finally { setSaving(false); }
  };

  const inputStyle = {
    width: '100%',
    padding: '9px 12px',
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
          <span className="admin-domain-kicker">Quản trị hệ thống · Cổng thông tin</span>
          <h1 style={{ fontSize: '25px', fontWeight: '600', color: '#182230', margin: '0 0 4px 0' }}>
            Trang chủ &amp; cấu hình hệ thống
          </h1>
          <p style={{ fontSize: '13.5px', color: '#475569', margin: 0 }}>
            Quản trị banner đầu trang, thông báo chạy, liên kết ngoài, chuyên mục tin tức và thông tin hành chính chung.
          </p>
        </div>
      </header>

      {/* Sub Tabs Bar */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {[
          { id: 'banners', label: 'Banner trang chủ', icon: 'fa-images' },
          { id: 'notices', label: 'Thông báo nhanh', icon: 'fa-bullhorn', count: notices.length },
          { id: 'links', label: 'Liên kết ngoài', icon: 'fa-globe', count: links.length },
          { id: 'categories', label: 'Chuyên mục tin tức', icon: 'fa-folder-tree', count: categories.length },
          { id: 'knowledge', label: 'Kho tri thức AI', icon: 'fa-database' },
          { id: 'site', label: 'Cấu hình chung', icon: 'fa-gear' }
        ].map(t => (
          <button
            type="button"
            key={t.id}
            onClick={() => setSubTab(t.id)}
            style={{
              padding: '8px 15px',
              borderRadius: '6px',
              border: subTab === t.id ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer',
              background: subTab === t.id ? '#0B4F9C' : '#FFFFFF',
              color: subTab === t.id ? '#FFFFFF' : '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap'
            }}
          >
            <i className={`fa-solid ${t.icon}`} style={{ color: subTab === t.id ? '#A5C9F2' : '#52627A' }} aria-hidden="true" />
            <span>{t.label}</span>
            {t.count !== undefined && (
              <span style={{
                background: subTab === t.id ? 'rgba(255,255,255,0.2)' : '#F8FAFC',
                color: subTab === t.id ? '#FFFFFF' : '#0B4F9C',
                border: subTab === t.id ? '1px solid rgba(255,255,255,0.18)' : '1px solid #E2E7EE',
                padding: '1px 7px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                fontVariantNumeric: 'tabular-nums'
              }}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* SUBTAB 0: BANNER TRANG CHỦ */}
      {subTab === 'banners' && (
        <div className="admin-panel" style={{ padding: '20px 22px' }}>
          <QuanLyBanners embedded />
        </div>
      )}

      {subTab === 'knowledge' && <QuanLyKhoTriThucAI />}

      {/* SUBTAB 1: THÔNG BÁO NHANH */}
      {subTab === 'notices' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Danh sách thông báo nhanh (thanh chạy trang chủ)
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Hiển thị ở dải thanh thông báo động ngay dưới Banner chính.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNoticeModal()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm thông báo
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '76px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thứ tự</th>
                <th style={{ padding: '12px 14px', width: '230px', whiteSpace: 'nowrap' }}>Tiêu đề / chủ đề</th>
                <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Nội dung thông báo</th>
                <th style={{ padding: '12px 14px', width: '200px', whiteSpace: 'nowrap' }}>Đường dẫn chi tiết</th>
                <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải danh sách thông báo...
                  </td>
                </tr>
              ) : notices.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '44px 20px', textAlign: 'center', color: '#52627A' }}>
                    <div style={{ fontWeight: '600', color: '#182230', marginBottom: '6px' }}>Chưa có thông báo nhanh nào</div>
                    <div style={{ fontSize: '12.5px', marginBottom: '14px' }}>Thêm thông báo để hiển thị trên dải chạy ngang đầu trang chủ.</div>
                    <button
                      type="button"
                      onClick={() => openNoticeModal()}
                      className="action-btn studio-btn-primary"
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true" /> Tạo thông báo đầu tiên
                    </button>
                  </td>
                </tr>
              ) : notices.map((n, i) => (
                <tr key={n.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '600', color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{n.orderIndex || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: '600', color: '#182230' }}>
                    <i className={`fa-solid ${n.icon || 'fa-bullhorn'}`} style={{ color: '#9A4A12', marginRight: '8px' }} aria-hidden="true" />
                    {n.title}
                  </td>
                  <td style={{ padding: '12px 14px', color: '#334155', lineHeight: 1.45 }}>{n.content}</td>
                  <td style={{ padding: '12px 14px', color: '#0B4F9C', fontSize: '12.5px', fontFamily: 'var(--font-mono, monospace)' }}>
                    {n.linkUrl || '-'}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ thông báo ${n.title}`}
                      items={[
                        { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#0B4F9C', onClick: () => openNoticeModal(n) },
                        { divider: true },
                        { label: 'Xóa thông báo', icon: 'fa-solid fa-trash', danger: true, onClick: () => deleteNotice(n.id, n.title) }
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

      {/* SUBTAB 2: LIÊN KẾT NGOÀI HỮU ÍCH */}
      {subTab === 'links' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Danh sách liên kết website hữu ích
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Hiển thị ở cột bên phải trang chủ (Tổng LĐLĐ, LĐLĐ Tỉnh, Cổng ĐH TDMU...).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openLinkModal()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm liên kết
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '76px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thứ tự</th>
                <th style={{ padding: '12px 14px', width: '280px', whiteSpace: 'nowrap' }}>Tên cơ quan / đơn vị</th>
                <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Địa chỉ URL</th>
                <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải danh sách liên kết...
                  </td>
                </tr>
              ) : links.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ padding: '44px 20px', textAlign: 'center', color: '#52627A' }}>
                    <div style={{ fontWeight: '600', color: '#182230', marginBottom: '6px' }}>Chưa có liên kết ngoài nào</div>
                    <div style={{ fontSize: '12.5px', marginBottom: '14px' }}>Thêm liên kết đến Tổng LĐLĐ, LĐLĐ Tỉnh hoặc Cổng ĐH Thủ Dầu Một.</div>
                    <button
                      type="button"
                      onClick={() => openLinkModal()}
                      className="action-btn studio-btn-primary"
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm liên kết đầu tiên
                    </button>
                  </td>
                </tr>
              ) : links.map((l, i) => (
                <tr key={l.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '600', color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{l.orderIndex || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: '600', color: '#182230' }}>
                    <i className="fa-solid fa-arrow-up-right-from-square" style={{ color: '#0B4F9C', marginRight: '8px', fontSize: '12px' }} aria-hidden="true" />
                    {l.title}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <a href={l.url} target="_blank" rel="noreferrer" style={{ color: '#0B4F9C', textDecoration: 'none', fontSize: '12.5px', wordBreak: 'break-all' }}>{l.url}</a>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ liên kết ${l.title}`}
                      items={[
                        { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#0B4F9C', onClick: () => openLinkModal(l) },
                        { divider: true },
                        { label: 'Xóa liên kết', icon: 'fa-solid fa-trash', danger: true, onClick: () => deleteLink(l.id, l.title) }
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

      {/* SUBTAB 3: CHUYÊN MỤC TIN TỨC */}
      {subTab === 'categories' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Quản trị chuyên mục tin tức &amp; bài viết
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Phân loại các tuyến bài viết trên Cổng thông tin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCategoryModal()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm chuyên mục
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '70px', textAlign: 'center', whiteSpace: 'nowrap' }}>Mã</th>
                <th style={{ padding: '12px 14px', width: '240px', whiteSpace: 'nowrap' }}>Tên chuyên mục</th>
                <th style={{ padding: '12px 14px', width: '200px', whiteSpace: 'nowrap' }}>Slug định danh</th>
                <th style={{ padding: '12px 14px', minWidth: '220px', whiteSpace: 'nowrap' }}>Mô tả chuyên mục</th>
                <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải chuyên mục tin tức...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '44px 20px', textAlign: 'center', color: '#52627A' }}>
                    <div style={{ fontWeight: '600', color: '#182230', marginBottom: '6px' }}>Chưa có chuyên mục nào</div>
                    <div style={{ fontSize: '12.5px', marginBottom: '14px' }}>Tạo chuyên mục để phân loại tin bài trên cổng thông tin.</div>
                    <button
                      type="button"
                      onClick={() => openCategoryModal()}
                      className="action-btn studio-btn-primary"
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm chuyên mục đầu tiên
                    </button>
                  </td>
                </tr>
              ) : categories.map((c, i) => (
                <tr key={c.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '600', color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{c.id || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: '600', color: '#182230' }}>
                    <i className="fa-solid fa-folder" style={{ color: '#0B4F9C', marginRight: '8px', fontSize: '12.5px' }} aria-hidden="true" />
                    {c.name}
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <span style={{
                      fontFamily: 'var(--font-mono, monospace)',
                      fontSize: '12px',
                      color: '#475569',
                      background: '#F8FAFC',
                      border: '1px solid #E2E7EE',
                      padding: '2px 8px',
                      borderRadius: '4px'
                    }}>
                      {c.slug || '-'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', color: '#475569' }}>{c.description || 'Chuyên mục tin bài chính thức'}</td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ chuyên mục ${c.name}`}
                      items={[
                        { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#0B4F9C', onClick: () => openCategoryModal(c) },
                        { divider: true },
                        { label: 'Xóa chuyên mục', icon: 'fa-solid fa-trash', danger: true, onClick: () => deleteCategory(c.id, c.name) }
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

      {/* SUBTAB 4: CẤU HÌNH WEBSITE CHUNG */}
      {subTab === 'site' && (
        <div className="admin-panel" style={{ maxWidth: '820px' }}>
          <div style={{ padding: '16px 24px', borderBottom: '1px solid #E2E7EE', background: '#F8FAFC' }}>
            <h2 className="admin-panel-title">
              Cấu hình thông tin chung cổng thông tin
            </h2>
            <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
              Các thông tin hành chính này hiển thị đồng bộ trên thanh tiêu đề, chân trang và mục liên hệ.
            </p>
          </div>

          <form onSubmit={saveGeneralSettings} style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tiêu đề cổng thông tin (*)</label>
              <input
                type="text"
                required
                value={siteSettings.siteName}
                onChange={e => setSiteSettings({ ...siteSettings, siteName: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tên tiếng Anh phụ đề</label>
              <input
                type="text"
                value={siteSettings.brandSub}
                onChange={e => setSiteSettings({ ...siteSettings, brandSub: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Đường dây nóng (Hotline)</label>
                <input
                  type="text"
                  value={siteSettings.hotline}
                  onChange={e => setSiteSettings({ ...siteSettings, hotline: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Hộp thư điện tử (Email)</label>
                <input
                  type="email"
                  value={siteSettings.email}
                  onChange={e => setSiteSettings({ ...siteSettings, email: e.target.value })}
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Địa chỉ trụ sở Công đoàn</label>
              <input
                type="text"
                value={siteSettings.address}
                onChange={e => setSiteSettings({ ...siteSettings, address: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Khẩu hiệu hành động</label>
              <input
                type="text"
                value={siteSettings.slogan}
                onChange={e => setSiteSettings({ ...siteSettings, slogan: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div style={{ marginTop: '6px', paddingTop: '16px', borderTop: '1px solid #E2E7EE', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <span style={{ fontSize: '12px', color: '#52627A' }}>
                Thay đổi có hiệu lực ngay sau khi lưu cấu hình.
              </span>
              <button
                type="submit"
                disabled={saving}
                style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '9px 22px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
              >
                {saving ? 'Đang lưu...' : 'Lưu thay đổi cấu hình'}
              </button>
            </div>
          </form>
        </div>
      )}
      </div>

      {/* MODALS (Notices, Links, Categories) */}
      {modalItem && modalType === 'notice' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '520px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '600', fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa thông báo nhanh' : 'Thêm thông báo nhanh'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveNotice} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tiêu đề / chủ đề (*)</label>
                <input type="text" required value={formNotice.title} onChange={e => setFormNotice({ ...formNotice, title: e.target.value })} style={inputStyle} placeholder="Nhập tiêu đề thông báo" />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Nội dung chi tiết (*)</label>
                <textarea required rows={3} value={formNotice.content} onChange={e => setFormNotice({ ...formNotice, content: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Nhập nội dung vắn tắt hiển thị trên dòng chạy..." />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Đường dẫn chi tiết</label>
                  <input type="text" value={formNotice.linkUrl} onChange={e => setFormNotice({ ...formNotice, linkUrl: e.target.value })} style={inputStyle} placeholder="/phuc-loi-doan-vien" />
                </div>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Thứ tự</label>
                  <input type="number" min="1" value={formNotice.orderIndex} onChange={e => setFormNotice({ ...formNotice, orderIndex: parseInt(e.target.value, 10) || 1 })} style={inputStyle} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu thông báo'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalItem && modalType === 'link' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '500px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '600', fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa liên kết ngoài' : 'Thêm liên kết ngoài'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveLink} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tên cơ quan / đơn vị (*)</label>
                <input type="text" required value={formLink.title} onChange={e => setFormLink({ ...formLink, title: e.target.value })} style={inputStyle} placeholder="Nhập tên cơ quan hoặc đơn vị" />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Địa chỉ URL (*)</label>
                <input type="url" required value={formLink.url} onChange={e => setFormLink({ ...formLink, url: e.target.value })} style={inputStyle} placeholder="https://ldld.binhduong.gov.vn" />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Thứ tự hiển thị</label>
                <input type="number" min="1" value={formLink.orderIndex} onChange={e => setFormLink({ ...formLink, orderIndex: parseInt(e.target.value, 10) || 1 })} style={inputStyle} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu liên kết'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalItem && modalType === 'category' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '500px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: '600', fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa chuyên mục' : 'Thêm chuyên mục mới'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveCategory} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Tên chuyên mục (*)</label>
                <input type="text" required value={formCategory.name} onChange={e => setFormCategory({ ...formCategory, name: e.target.value })} style={inputStyle} placeholder="Nhập tên chuyên mục" />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Slug định danh</label>
                <input type="text" value={formCategory.slug} onChange={e => setFormCategory({ ...formCategory, slug: e.target.value })} style={inputStyle} placeholder="hoat-dong-phong-trao" />
              </div>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>Mô tả</label>
                <textarea rows={2} value={formCategory.description} onChange={e => setFormCategory({ ...formCategory, description: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Mô tả tóm tắt nội dung của chuyên mục..." />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu chuyên mục'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
