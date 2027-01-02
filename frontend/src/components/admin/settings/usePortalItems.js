import { useState, useEffect, useCallback } from 'react';
import { notify, confirmAction } from '../../../utils/dialog';

export default function usePortalItems() {
  const [notices, setNotices] = useState([]);
  const [links, setLinks] = useState([]);
  const [categories, setCategories] = useState([]);

  // Modal & Action States
  const [modalItem, setModalItem] = useState(null); // null = closed, {} = add, { id... } = edit
  const [modalType, setModalType] = useState('');   // 'notice' | 'link' | 'category'
  const [saving, setSaving] = useState(false);

  // Form states
  const [formNotice, setFormNotice] = useState({ title: '', content: '', icon: 'fa-bullhorn', orderIndex: 1, linkUrl: '' });
  const [formLink, setFormLink] = useState({ title: '', url: '', orderIndex: 1 });
  const [formCategory, setFormCategory] = useState({ name: '', slug: '', description: '' });

  // Loaders
  const loadNotices = useCallback(async () => {
    try {
      const res = await fetch('/api/quick-notices?all=true').then(r => r.json());
      if (res.success && Array.isArray(res.data)) setNotices(res.data);
    } catch (e) { console.error('Lỗi nạp notices:', e); }
  }, []);

  const loadLinks = useCallback(async () => {
    try {
      const res = await fetch('/api/external-links?all=true').then(r => r.json());
      if (res.success && Array.isArray(res.data)) setLinks(res.data);
    } catch (e) { console.error('Lỗi nạp links:', e); }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/categories').then(r => r.json());
      if (res.success && Array.isArray(res.data)) setCategories(res.data);
    } catch (e) { console.error('Lỗi nạp categories:', e); }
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
      } else notify('Lỗi: ' + (res.error || 'Không thể lưu thông báo nhanh'));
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
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa thông báo nhanh'));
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
      } else notify('Lỗi: ' + (res.error || 'Không thể lưu liên kết ngoài'));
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
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa liên kết ngoài'));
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
      } else notify('Lỗi: ' + (res.error || 'Không thể lưu chuyên mục'));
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
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa chuyên mục'));
      }
    } catch (e) { notify('Lỗi: ' + e.message); }
  };

  return {
    notices,
    links,
    categories,
    loadNotices,
    loadLinks,
    loadCategories,
    modalItem,
    setModalItem,
    modalType,
    saving,
    formNotice,
    setFormNotice,
    formLink,
    setFormLink,
    formCategory,
    setFormCategory,
    openNoticeModal,
    saveNotice,
    deleteNotice,
    openLinkModal,
    saveLink,
    deleteLink,
    openCategoryModal,
    saveCategory,
    deleteCategory
  };
}
