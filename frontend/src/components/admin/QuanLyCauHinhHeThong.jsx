import React, { useState, useEffect } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import QuanLyBanners from './QuanLyBanners';
import QuanLyKhoTriThucAI from './QuanLyKhoTriThucAI';
import QuanLyThuVienMedia from './QuanLyThuVienMedia';
import { notify, confirmAction } from '../../utils/dialog';
import { invalidateSiteSettingsCache } from '../../utils/siteSettingsCache';

const DEFAULT_SITE_SETTINGS = {
  siteName: 'Công đoàn Trường Đại học Thủ Dầu Một',
  brandSub: 'Thu Dau Mot University Trade Union',
  tenure: 'Nhiệm kỳ 2023 - 2028',
  hotline: '(0274) 3.815.184',
  email: 'congdoan@tdmu.edu.vn',
  officeEmail: 'vpcongdoan@tdmu.edu.vn',
  address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
  slogan: 'Đổi mới - Dân chủ - Đoàn kết - Phát triển vì quyền lợi đoàn viên',
  footerNote: 'Cổng thông tin điện tử Công đoàn cơ sở Trường Đại học Thủ Dầu Một',
  showHomeBanner: 'true',
  logoUnion: '/images/logo_cong_doan.png',
  logoUniversity: '/images/tdmu_mark.png'
};

const DEFAULT_ABOUT_PAGE = {
  heading: 'Quá trình hình thành và phát triển',
  photoUrl: '/uploads/cadres/gioi-thieu-dai-hoi.jpg',
  photoCaption: 'Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một',
  facts: [
    { value: '24/06/2009', label: 'Ngày thành lập' },
    { value: '700+', label: 'Công đoàn viên' },
    { value: '13 BCH · 3 UBKT', label: 'Cơ cấu lãnh đạo' },
    { value: '3 CĐBP & Tổ CĐ', label: 'Mạng lưới trực thuộc' }
  ],
  introParagraph:
    'Công đoàn cơ sở Trường Đại học Thủ Dầu Một tiền thân là Công đoàn Trường Cao đẳng Sư phạm tỉnh Bình Dương, chính thức được thành lập vào ngày 24/06/2009 cùng dấu mốc thành lập Trường Đại học Thủ Dầu Một (giai đoạn trước năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương). Công đoàn Trường là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động nhà trường, hoạt động dưới sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo trực tiếp của Liên đoàn Lao động TP. Hồ Chí Minh.',
  scaleParagraph:
    'Trải qua quá trình xây dựng và trưởng thành, Công đoàn cơ sở Trường Đại học Thủ Dầu Một hiện quy tụ hơn 700 công đoàn viên là giảng viên, viên chức và người lao động. Bộ máy tổ chức gồm Ban Chấp hành 13 thành viên (1 Chủ tịch, 2 Phó Chủ tịch, 10 Ủy viên), Ủy ban Kiểm tra 3 thành viên, cùng 3 Công đoàn bộ phận và hệ thống các Tổ Công đoàn trực thuộc tại các khoa, viện, trung tâm và phòng ban chức năng.',
  missionParagraph:
    'Đại diện, chăm lo và bảo vệ quyền, lợi ích hợp pháp, chính đáng của đoàn viên và người lao động; tham gia quản lý, kiểm tra, giám sát hoạt động tại cơ sở; tuyên truyền, vận động cán bộ, viên chức học tập nâng cao trình độ chuyên môn, kỹ năng nghề nghiệp, chấp hành pháp luật, đồng hành xây dựng Trường Đại học Thủ Dầu Một phát triển bền vững.',
  highlights: [
    'Hoạt động dưới sự lãnh đạo của Đảng ủy Trường và chỉ đạo của Liên đoàn Lao động TP. Hồ Chí Minh (trước năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương).',
    'Công đoàn cơ sở hoàn thành xuất sắc nhiệm vụ năm học 2022 - 2023 theo Quyết định số 16 ngày 25/10/2023.',
    'Hệ thống 3 Công đoàn bộ phận và 13 Tổ Công đoàn trực thuộc phối hợp chăm lo thiết thực đời sống vật chất, tinh thần cho hơn 700 công đoàn viên toàn trường.'
  ],
  mottoLabel: 'Phương châm hành động nhiệm kỳ 2023 - 2028',
  mottoQuote: 'Đổi mới - Dân chủ - Đoàn kết - Phát triển',
  mottoSub:
    'Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một.'
};

function parseAboutPageJson(raw) {
  let parsed = null;
  if (raw && typeof raw === 'object') {
    parsed = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ...DEFAULT_ABOUT_PAGE,
      facts: DEFAULT_ABOUT_PAGE.facts.map((f) => ({ ...f })),
      highlights: [...DEFAULT_ABOUT_PAGE.highlights]
    };
  }

  const rawFacts = Array.isArray(parsed.facts) ? parsed.facts : [];
  const normalizedFacts = DEFAULT_ABOUT_PAGE.facts.map((fallback, idx) => {
    const item = rawFacts[idx];
    if (!item || typeof item !== 'object') return { ...fallback };
    return {
      value: String(item.value ?? item.val ?? fallback.value),
      label: String(item.label ?? item.key ?? fallback.label)
    };
  });

  const normalizedHighlights = Array.isArray(parsed.highlights)
    ? parsed.highlights.map((item) => String(item ?? ''))
    : [...DEFAULT_ABOUT_PAGE.highlights];

  return {
    heading: String(parsed.heading ?? DEFAULT_ABOUT_PAGE.heading),
    photoUrl: String(parsed.photoUrl ?? DEFAULT_ABOUT_PAGE.photoUrl),
    photoCaption: String(parsed.photoCaption ?? DEFAULT_ABOUT_PAGE.photoCaption),
    facts: normalizedFacts,
    introParagraph: String(parsed.introParagraph ?? DEFAULT_ABOUT_PAGE.introParagraph),
    scaleParagraph: String(parsed.scaleParagraph ?? DEFAULT_ABOUT_PAGE.scaleParagraph),
    missionParagraph: String(parsed.missionParagraph ?? DEFAULT_ABOUT_PAGE.missionParagraph),
    highlights: normalizedHighlights,
    mottoLabel: String(parsed.mottoLabel ?? DEFAULT_ABOUT_PAGE.mottoLabel),
    mottoQuote: String(parsed.mottoQuote ?? DEFAULT_ABOUT_PAGE.mottoQuote),
    mottoSub: String(parsed.mottoSub ?? DEFAULT_ABOUT_PAGE.mottoSub)
  };
}

export default function QuanLyCauHinhHeThong({ initialTab = 'notices' }) {
  const [subTab, setSubTab] = useState(initialTab); // 'banners' | 'notices' | 'links' | 'categories' | 'about' | 'media' | 'knowledge' | 'site'
  const [loading, setLoading] = useState(true);

  // 1. Data States
  const [notices, setNotices] = useState([]);
  const [links, setLinks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [siteSettings, setSiteSettings] = useState({ ...DEFAULT_SITE_SETTINGS });
  const [aboutForm, setAboutForm] = useState(() => parseAboutPageJson(null));

  // Modal & Action States
  const [modalItem, setModalItem] = useState(null); // null = closed, {} = add, { id... } = edit
  const [modalType, setModalType] = useState('');   // 'notice' | 'link' | 'category'
  const [saving, setSaving] = useState(false);
  const [savingAbout, setSavingAbout] = useState(false);
  const [uploadingField, setUploadingField] = useState(null); // 'logoUnion' | 'logoUniversity' | 'aboutPhoto' | null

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
      if (res.success && res.data) {
        setSiteSettings(prev => ({
          ...prev,
          ...res.data,
          showHomeBanner:
            res.data.showHomeBanner !== undefined
              ? (String(res.data.showHomeBanner).toLowerCase() === 'true' ? 'true' : 'false')
              : prev.showHomeBanner
        }));
        setAboutForm(parseAboutPageJson(res.data.aboutPageJson));
      }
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

  // Shared image uploader for Logos & About Photo
  const handleQuickImageUpload = (e, fieldKey, onUploaded) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingField(fieldKey);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const base64 = ev.target?.result;
          const res = await fetch('/api/upload/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: base64, filename: file.name })
          }).then(r => r.json());

          if (res.success && res.url) {
            onUploaded(res.url);
            notify('Đã tải ảnh lên thành công.');
          } else {
            notify(res.message || res.error || 'Không thể tải ảnh lên máy chủ.');
          }
        } catch (err) {
          notify('Lỗi kết nối tải ảnh lên: ' + err.message);
        } finally {
          setUploadingField(null);
        }
      };
      reader.onerror = () => {
        notify('Không thể đọc tệp ảnh đã chọn.');
        setUploadingField(null);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notify('Lỗi đọc tệp ảnh: ' + err.message);
      setUploadingField(null);
    }
  };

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
      const payload = {
        siteName: siteSettings.siteName || '',
        brandSub: siteSettings.brandSub || '',
        tenure: siteSettings.tenure || '',
        hotline: siteSettings.hotline || '',
        email: siteSettings.email || '',
        officeEmail: siteSettings.officeEmail || '',
        address: siteSettings.address || '',
        slogan: siteSettings.slogan || '',
        footerNote: siteSettings.footerNote || '',
        showHomeBanner: String(siteSettings.showHomeBanner).toLowerCase() === 'true' ? 'true' : 'false',
        logoUnion: siteSettings.logoUnion || '',
        logoUniversity: siteSettings.logoUniversity || ''
      };
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(r => r.json());
      if (res.success) {
        invalidateSiteSettingsCache();
        notify('Đã lưu cấu hình chung website thành công.');
      } else {
        notify('Lỗi: ' + (res.error || res.message || 'Không thể lưu cấu hình.'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  // About Page Editor Helpers
  const updateAboutFact = (idx, field, value) => {
    setAboutForm(prev => {
      const nextFacts = prev.facts.map((fact, i) => (i === idx ? { ...fact, [field]: value } : fact));
      return { ...prev, facts: nextFacts };
    });
  };

  const updateAboutHighlight = (idx, value) => {
    setAboutForm(prev => {
      const next = prev.highlights.map((item, i) => (i === idx ? value : item));
      return { ...prev, highlights: next };
    });
  };

  const addAboutHighlight = () => {
    setAboutForm(prev => ({
      ...prev,
      highlights: [...prev.highlights, '']
    }));
  };

  const removeAboutHighlight = (idx) => {
    setAboutForm(prev => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== idx)
    }));
  };

  const resetAboutDefaults = async () => {
    if (!await confirmAction('Khôi phục mặc định toàn bộ nội dung Trang Giới thiệu về dữ liệu chuẩn TDMU?')) return;
    setAboutForm(parseAboutPageJson(null));
    notify('Đã nạp lại nội dung mặc định. Nhấn "Lưu nội dung Trang Giới thiệu" để áp dụng.');
  };

  const saveAboutPage = async (e) => {
    e.preventDefault();
    setSavingAbout(true);
    try {
      const cleaned = {
        ...aboutForm,
        heading: aboutForm.heading.trim() || DEFAULT_ABOUT_PAGE.heading,
        photoUrl: aboutForm.photoUrl.trim(),
        photoCaption: aboutForm.photoCaption.trim(),
        facts: aboutForm.facts.map((f) => ({
          value: String(f.value || '').trim(),
          label: String(f.label || '').trim()
        })),
        introParagraph: aboutForm.introParagraph.trim(),
        scaleParagraph: aboutForm.scaleParagraph.trim(),
        missionParagraph: aboutForm.missionParagraph.trim(),
        highlights: aboutForm.highlights.map((h) => String(h || '').trim()).filter(Boolean),
        mottoLabel: aboutForm.mottoLabel.trim(),
        mottoQuote: aboutForm.mottoQuote.trim(),
        mottoSub: aboutForm.mottoSub.trim()
      };

      const serialized = JSON.stringify(cleaned);
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aboutPageJson: serialized })
      }).then(r => r.json());

      if (res.success) {
        setAboutForm(cleaned);
        setSiteSettings(prev => ({ ...prev, aboutPageJson: serialized }));
        invalidateSiteSettingsCache();
        notify('Đã lưu nội dung Trang Giới thiệu thành công.');
      } else {
        notify('Lỗi: ' + (res.error || res.message || 'Không thể lưu nội dung Trang Giới thiệu.'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setSavingAbout(false);
    }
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

  const labelStyle = {
    fontSize: '12.5px',
    fontWeight: 600,
    color: '#334155',
    display: 'block',
    marginBottom: '5px'
  };

  const showHomeBannerChecked = String(siteSettings.showHomeBanner).toLowerCase() === 'true';

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '25px', fontWeight: 600, color: '#182230', margin: '0 0 4px 0' }}>
            Trang chủ &amp; cấu hình hệ thống
          </h1>
          <p style={{ fontSize: '13.5px', color: '#475569', margin: 0 }}>
            Quản trị banner chiến dịch, thông báo nhanh, liên kết ngoài, chuyên mục, trang Giới thiệu, thư viện Media và cấu hình hành chính chung.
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
          { id: 'about', label: 'Trang Giới thiệu', icon: 'fa-building-columns' },
          { id: 'media', label: 'Thư viện Media', icon: 'fa-photo-film' },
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
              fontWeight: 600,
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
                fontWeight: 600,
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

      {subTab === 'media' && <QuanLyThuVienMedia />}

      {/* SUBTAB 1: THÔNG BÁO NHANH */}
      {subTab === 'notices' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Danh sách thông báo nhanh (thanh chạy trang chủ)
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Hiển thị ở dải thanh thông báo nhanh trên Trang chủ.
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
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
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
                    <div style={{ fontWeight: 600, color: '#182230', marginBottom: '6px' }}>Chưa có thông báo nhanh nào</div>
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
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{n.orderIndex || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: '#182230' }}>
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
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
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
                    <div style={{ fontWeight: 600, color: '#182230', marginBottom: '6px' }}>Chưa có liên kết ngoài nào</div>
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
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{l.orderIndex || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: '#182230' }}>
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
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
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
                    <div style={{ fontWeight: 600, color: '#182230', marginBottom: '6px' }}>Chưa có chuyên mục nào</div>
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
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{c.id || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: '#182230' }}>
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

      {/* SUBTAB 4: TRANG GIỚI THIỆU */}
      {subTab === 'about' && (
        <div className="admin-panel" style={{ maxWidth: '940px' }}>
          <div style={{ padding: '16px 24px', borderBottom: '1px solid #E2E7EE', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Biên tập nội dung Trang Giới thiệu
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Cập nhật trực tiếp nội dung lịch sử hình thành, ảnh Đại hội, 4 số liệu nổi bật, dấu ấn phong trào và khung phương châm tại trang /gioi-thieu.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAboutDefaults}
              className="action-btn studio-btn-secondary"
              style={{ fontSize: '12.5px', fontWeight: 600 }}
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true" /> Khôi phục mặc định
            </button>
          </div>

          <form onSubmit={saveAboutPage} style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Section 1: Heading & Photo */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tiêu đề chính (*)</label>
                <input
                  type="text"
                  required
                  value={aboutForm.heading}
                  onChange={e => setAboutForm(prev => ({ ...prev, heading: e.target.value }))}
                  style={inputStyle}
                  placeholder="Quá trình hình thành và phát triển"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px', alignItems: 'start' }}>
                <div>
                  <label style={labelStyle}>Ảnh Đại hội (đường dẫn hoặc tải từ máy)</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      value={aboutForm.photoUrl}
                      onChange={e => setAboutForm(prev => ({ ...prev, photoUrl: e.target.value }))}
                      style={{ ...inputStyle, flex: 1 }}
                      placeholder="/uploads/cadres/gioi-thieu-dai-hoi.jpg"
                    />
                    <label
                      style={{
                        background: '#F8FAFC',
                        border: '1px solid #CBD3DE',
                        color: '#0B4F9C',
                        padding: '8px 12px',
                        borderRadius: '5px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: uploadingField === 'aboutPhoto' ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        whiteSpace: 'nowrap',
                        margin: 0
                      }}
                    >
                      <i className={uploadingField === 'aboutPhoto' ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-upload'} aria-hidden="true" />
                      <span>{uploadingField === 'aboutPhoto' ? 'Đang tải...' : 'Tải ảnh'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingField !== null}
                        onChange={(e) => handleQuickImageUpload(e, 'aboutPhoto', (url) => setAboutForm(prev => ({ ...prev, photoUrl: url })))}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>

                  <div style={{ marginTop: '12px' }}>
                    <label style={labelStyle}>Chú thích ảnh Đại hội</label>
                    <input
                      type="text"
                      value={aboutForm.photoCaption}
                      onChange={e => setAboutForm(prev => ({ ...prev, photoCaption: e.target.value }))}
                      style={inputStyle}
                      placeholder="Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một"
                    />
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>Xem trước ảnh Đại hội</label>
                  <div
                    style={{
                      height: '132px',
                      borderRadius: '6px',
                      border: '1px solid #E2E7EE',
                      background: '#F8FAFC',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {aboutForm.photoUrl ? (
                      <img
                        key={aboutForm.photoUrl}
                        src={aboutForm.photoUrl}
                        alt={aboutForm.photoCaption || 'Ảnh Đại hội'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <span style={{ fontSize: '12.5px', color: '#52627A' }}>Chưa có ảnh xem trước</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: 4 Facts */}
            <div style={{ paddingTop: '16px', borderTop: '1px solid #E2E7EE' }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#182230', marginBottom: '4px' }}>
                4 ô số liệu nổi bật
              </div>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '0 0 12px 0' }}>
                Hiển thị dạng lưới 4 cột tóm tắt dấu mốc và quy mô tổ chức Công đoàn Trường.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '10px' }}>
                {aboutForm.facts.map((fact, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '8px',
                      padding: '10px',
                      background: '#F8FAFC',
                      border: '1px solid #E2E7EE',
                      borderRadius: '6px'
                    }}
                  >
                    <div>
                      <label style={{ ...labelStyle, fontSize: '12px' }}>Ô #{idx + 1}: Giá trị</label>
                      <input
                        type="text"
                        value={fact.value}
                        onChange={e => updateAboutFact(idx, 'value', e.target.value)}
                        style={inputStyle}
                        placeholder="VD: 24/06/2009"
                      />
                    </div>
                    <div>
                      <label style={{ ...labelStyle, fontSize: '12px' }}>Ô #{idx + 1}: Nhãn</label>
                      <input
                        type="text"
                        value={fact.label}
                        onChange={e => updateAboutFact(idx, 'label', e.target.value)}
                        style={inputStyle}
                        placeholder="VD: Ngày thành lập"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: 3 Content Paragraphs */}
            <div style={{ paddingTop: '16px', borderTop: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#182230' }}>
                Nội dung giới thiệu chính (3 đoạn)
              </div>

              <div>
                <label style={labelStyle}>Đoạn 1: Quá trình hình thành</label>
                <textarea
                  rows={4}
                  value={aboutForm.introParagraph}
                  onChange={e => setAboutForm(prev => ({ ...prev, introParagraph: e.target.value }))}
                  style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
                />
              </div>

              <div>
                <label style={labelStyle}>Đoạn 2: Quy mô và cơ cấu tổ chức</label>
                <textarea
                  rows={4}
                  value={aboutForm.scaleParagraph}
                  onChange={e => setAboutForm(prev => ({ ...prev, scaleParagraph: e.target.value }))}
                  style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
                />
              </div>

              <div>
                <label style={labelStyle}>Đoạn 3: Tôn chỉ và mục đích hoạt động</label>
                <textarea
                  rows={4}
                  value={aboutForm.missionParagraph}
                  onChange={e => setAboutForm(prev => ({ ...prev, missionParagraph: e.target.value }))}
                  style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
                />
              </div>
            </div>

            {/* Section 4: Highlights */}
            <div style={{ paddingTop: '16px', borderTop: '1px solid #E2E7EE' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#182230' }}>
                    Danh sách Dấu ấn phong trào tiêu biểu
                  </div>
                  <p style={{ fontSize: '12.5px', color: '#52627A', margin: '2px 0 0 0' }}>
                    Thêm, sửa hoặc gỡ các thành tích, khen thưởng tiêu biểu của Công đoàn Trường.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addAboutHighlight}
                  className="action-btn studio-btn-secondary"
                  style={{ fontSize: '12.5px', fontWeight: 600 }}
                >
                  <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm dấu ấn
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {aboutForm.highlights.length === 0 ? (
                  <div style={{ padding: '16px', background: '#F8FAFC', border: '1px dashed #CBD3DE', borderRadius: '6px', fontSize: '12.5px', color: '#52627A', textAlign: 'center' }}>
                    Chưa có mục dấu ấn phong trào nào. Nhấn &ldquo;Thêm dấu ấn&rdquo; để bổ sung.
                  </div>
                ) : aboutForm.highlights.map((item, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                    <span
                      style={{
                        minWidth: '30px',
                        height: '36px',
                        borderRadius: '5px',
                        background: '#F8FAFC',
                        border: '1px solid #E2E7EE',
                        color: '#0B4F9C',
                        fontSize: '12px',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontVariantNumeric: 'tabular-nums'
                      }}
                    >
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={item}
                      onChange={e => updateAboutHighlight(idx, e.target.value)}
                      style={{ ...inputStyle, flex: 1 }}
                      placeholder="Nhập nội dung dấu ấn phong trào hoặc khen thưởng..."
                    />
                    <button
                      type="button"
                      onClick={() => removeAboutHighlight(idx)}
                      aria-label={`Xóa dấu ấn #${idx + 1}`}
                      style={{
                        height: '36px',
                        padding: '0 12px',
                        borderRadius: '5px',
                        border: '1px solid #FECACA',
                        background: '#FFFFFF',
                        color: '#B91C1C',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      Xóa
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 5: Motto Box */}
            <div style={{ paddingTop: '16px', borderTop: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#182230' }}>
                Khung phương châm hành động
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={labelStyle}>Nhãn khung phương châm</label>
                  <input
                    type="text"
                    value={aboutForm.mottoLabel}
                    onChange={e => setAboutForm(prev => ({ ...prev, mottoLabel: e.target.value }))}
                    style={inputStyle}
                    placeholder="Phương châm hành động nhiệm kỳ 2023 - 2028"
                  />
                </div>
                <div>
                  <label style={labelStyle}>Khẩu hiệu trích dẫn</label>
                  <input
                    type="text"
                    value={aboutForm.mottoQuote}
                    onChange={e => setAboutForm(prev => ({ ...prev, mottoQuote: e.target.value }))}
                    style={inputStyle}
                    placeholder="Đổi mới - Dân chủ - Đoàn kết - Phát triển"
                  />
                </div>
              </div>

              <div>
                <label style={labelStyle}>Dòng mô tả phụ</label>
                <input
                  type="text"
                  value={aboutForm.mottoSub}
                  onChange={e => setAboutForm(prev => ({ ...prev, mottoSub: e.target.value }))}
                  style={inputStyle}
                  placeholder="Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một."
                />
              </div>
            </div>

            {/* Footer Save Bar */}
            <div style={{ marginTop: '4px', paddingTop: '16px', borderTop: '1px solid #E2E7EE', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <span style={{ fontSize: '12.5px', color: '#52627A' }}>
                Nội dung sau khi lưu sẽ được áp dụng ngay cho trang Giới thiệu công khai.
              </span>
              <button
                type="submit"
                disabled={savingAbout}
                style={{
                  background: '#0B4F9C',
                  color: '#FFFFFF',
                  border: 'none',
                  padding: '9px 22px',
                  borderRadius: '5px',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: savingAbout ? 'wait' : 'pointer'
                }}
              >
                {savingAbout ? 'Đang lưu...' : 'Lưu nội dung Trang Giới thiệu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUBTAB 5: CẤU HÌNH WEBSITE CHUNG */}
      {subTab === 'site' && (
        <div className="admin-panel" style={{ maxWidth: '880px' }}>
          <div style={{ padding: '16px 24px', borderBottom: '1px solid #E2E7EE', background: '#F8FAFC' }}>
            <h2 className="admin-panel-title">
              Cấu hình thông tin chung cổng thông tin
            </h2>
            <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
              Các thông tin hành chính, nhận diện biểu trưng và tùy chọn hiển thị đồng bộ trên thanh tiêu đề, chân trang và mục liên hệ.
            </p>
          </div>

          <form onSubmit={saveGeneralSettings} style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={labelStyle}>Tiêu đề cổng thông tin (*)</label>
              <input
                type="text"
                required
                value={siteSettings.siteName || ''}
                onChange={e => setSiteSettings({ ...siteSettings, siteName: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tên tiếng Anh phụ đề</label>
                <input
                  type="text"
                  value={siteSettings.brandSub || ''}
                  onChange={e => setSiteSettings({ ...siteSettings, brandSub: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Nhiệm kỳ đại hội</label>
                <input
                  type="text"
                  value={siteSettings.tenure || ''}
                  onChange={e => setSiteSettings({ ...siteSettings, tenure: e.target.value })}
                  style={inputStyle}
                  placeholder="Nhiệm kỳ 2023 - 2028"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Đường dây nóng (Hotline)</label>
                <input
                  type="text"
                  value={siteSettings.hotline || ''}
                  onChange={e => setSiteSettings({ ...siteSettings, hotline: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Email chính thức</label>
                <input
                  type="email"
                  value={siteSettings.email || ''}
                  onChange={e => setSiteSettings({ ...siteSettings, email: e.target.value })}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Email văn phòng Công đoàn</label>
                <input
                  type="email"
                  value={siteSettings.officeEmail || ''}
                  onChange={e => setSiteSettings({ ...siteSettings, officeEmail: e.target.value })}
                  style={inputStyle}
                  placeholder="vpcongdoan@tdmu.edu.vn"
                />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Địa chỉ trụ sở Công đoàn</label>
              <input
                type="text"
                value={siteSettings.address || ''}
                onChange={e => setSiteSettings({ ...siteSettings, address: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Khẩu hiệu hành động</label>
              <input
                type="text"
                value={siteSettings.slogan || ''}
                onChange={e => setSiteSettings({ ...siteSettings, slogan: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Dòng thông tin chân trang</label>
              <input
                type="text"
                value={siteSettings.footerNote || ''}
                onChange={e => setSiteSettings({ ...siteSettings, footerNote: e.target.value })}
                style={inputStyle}
                placeholder="Cổng thông tin điện tử Công đoàn cơ sở Trường Đại học Thủ Dầu Một"
              />
            </div>

            {/* Dual Logos */}
            <div style={{ paddingTop: '14px', borderTop: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#182230' }}>
                Biểu trưng &amp; nhận diện đầu trang
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
                <div style={{ padding: '12px', background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '6px' }}>
                  <label style={labelStyle}>Logo Công đoàn (logoUnion)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '5px',
                        background: '#FFFFFF',
                        border: '1px solid #E2E7EE',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        overflow: 'hidden'
                      }}
                    >
                      <img
                        src={siteSettings.logoUnion || '/images/logo_cong_doan.png'}
                        alt="Logo Công đoàn"
                        style={{ width: '36px', height: '36px', objectFit: 'contain' }}
                        onError={(e) => { e.currentTarget.src = '/images/logo_cong_doan.png'; }}
                      />
                    </div>
                    <input
                      type="text"
                      value={siteSettings.logoUnion || ''}
                      onChange={e => setSiteSettings({ ...siteSettings, logoUnion: e.target.value })}
                      style={{ ...inputStyle, flex: 1 }}
                      placeholder="/images/logo_cong_doan.png"
                    />
                    <label
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid #CBD3DE',
                        color: '#0B4F9C',
                        padding: '8px 11px',
                        borderRadius: '5px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: uploadingField === 'logoUnion' ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                        margin: 0
                      }}
                    >
                      <i className={uploadingField === 'logoUnion' ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-upload'} aria-hidden="true" />
                      <span>Tải ảnh</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingField !== null}
                        onChange={(e) => handleQuickImageUpload(e, 'logoUnion', (url) => setSiteSettings(prev => ({ ...prev, logoUnion: url })))}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                </div>

                <div style={{ padding: '12px', background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '6px' }}>
                  <label style={labelStyle}>Biểu trưng Trường ĐH TDMU (logoUniversity)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '48px',
                        height: '40px',
                        borderRadius: '5px',
                        background: '#FFFFFF',
                        border: '1px solid #E2E7EE',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        overflow: 'hidden'
                      }}
                    >
                      <img
                        src={siteSettings.logoUniversity || '/images/tdmu_mark.png'}
                        alt="Biểu trưng Trường ĐH TDMU"
                        style={{ height: '36px', width: 'auto', maxWidth: '44px', objectFit: 'contain' }}
                        onError={(e) => { e.currentTarget.src = '/images/tdmu_mark.png'; }}
                      />
                    </div>
                    <input
                      type="text"
                      value={siteSettings.logoUniversity || ''}
                      onChange={e => setSiteSettings({ ...siteSettings, logoUniversity: e.target.value })}
                      style={{ ...inputStyle, flex: 1 }}
                      placeholder="/images/tdmu_mark.png"
                    />
                    <label
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid #CBD3DE',
                        color: '#0B4F9C',
                        padding: '8px 11px',
                        borderRadius: '5px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: uploadingField === 'logoUniversity' ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                        margin: 0
                      }}
                    >
                      <i className={uploadingField === 'logoUniversity' ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-upload'} aria-hidden="true" />
                      <span>Tải ảnh</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingField !== null}
                        onChange={(e) => handleQuickImageUpload(e, 'logoUniversity', (url) => setSiteSettings(prev => ({ ...prev, logoUniversity: url })))}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Homepage Banner Strip Toggle */}
            <div
              style={{
                padding: '12px 14px',
                background: '#F8FAFC',
                border: '1px solid #E2E7EE',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px'
              }}
            >
              <input
                type="checkbox"
                id="showHomeBannerToggle"
                checked={showHomeBannerChecked}
                onChange={e => setSiteSettings({ ...siteSettings, showHomeBanner: e.target.checked ? 'true' : 'false' })}
                style={{ width: '16px', height: '16px', marginTop: '2px', cursor: 'pointer', accentColor: '#0B4F9C' }}
              />
              <label htmlFor="showHomeBannerToggle" style={{ cursor: 'pointer', margin: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#182230' }}>
                  Hiển thị dải Banner chiến dịch trên Trang chủ
                </div>
                <div style={{ fontSize: '12px', color: '#52627A', marginTop: '2px' }}>
                  Khi bật, các banner đang kích hoạt ở tab Banner trang chủ sẽ xuất hiện trên Trang chủ cổng thông tin.
                </div>
              </label>
            </div>

            <div style={{ marginTop: '6px', paddingTop: '16px', borderTop: '1px solid #E2E7EE', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <span style={{ fontSize: '12px', color: '#52627A' }}>
                Thay đổi có hiệu lực ngay sau khi lưu cấu hình.
              </span>
              <button
                type="submit"
                disabled={saving}
                style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '9px 22px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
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
              <span style={{ fontWeight: 600, fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa thông báo nhanh' : 'Thêm thông báo nhanh'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveNotice} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tiêu đề / chủ đề (*)</label>
                <input type="text" required value={formNotice.title} onChange={e => setFormNotice({ ...formNotice, title: e.target.value })} style={inputStyle} placeholder="Nhập tiêu đề thông báo" />
              </div>
              <div>
                <label style={labelStyle}>Nội dung chi tiết (*)</label>
                <textarea required rows={3} value={formNotice.content} onChange={e => setFormNotice({ ...formNotice, content: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Nhập nội dung vắn tắt hiển thị trên dòng chạy..." />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>Đường dẫn chi tiết</label>
                  <input type="text" value={formNotice.linkUrl} onChange={e => setFormNotice({ ...formNotice, linkUrl: e.target.value })} style={inputStyle} placeholder="/phuc-loi-doan-vien" />
                </div>
                <div>
                  <label style={labelStyle}>Thứ tự</label>
                  <input type="number" min="1" value={formNotice.orderIndex} onChange={e => setFormNotice({ ...formNotice, orderIndex: parseInt(e.target.value, 10) || 1 })} style={inputStyle} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu thông báo'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalItem && modalType === 'link' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '500px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa liên kết ngoài' : 'Thêm liên kết ngoài'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveLink} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tên cơ quan / đơn vị (*)</label>
                <input type="text" required value={formLink.title} onChange={e => setFormLink({ ...formLink, title: e.target.value })} style={inputStyle} placeholder="Nhập tên cơ quan hoặc đơn vị" />
              </div>
              <div>
                <label style={labelStyle}>Địa chỉ URL (*)</label>
                <input type="url" required value={formLink.url} onChange={e => setFormLink({ ...formLink, url: e.target.value })} style={inputStyle} placeholder="https://congdoantphochiminh.org.vn/" />
              </div>
              <div>
                <label style={labelStyle}>Thứ tự hiển thị</label>
                <input type="number" min="1" value={formLink.orderIndex} onChange={e => setFormLink({ ...formLink, orderIndex: parseInt(e.target.value, 10) || 1 })} style={inputStyle} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu liên kết'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalItem && modalType === 'category' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '500px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa chuyên mục' : 'Thêm chuyên mục mới'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveCategory} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tên chuyên mục (*)</label>
                <input type="text" required value={formCategory.name} onChange={e => setFormCategory({ ...formCategory, name: e.target.value })} style={inputStyle} placeholder="Nhập tên chuyên mục" />
              </div>
              <div>
                <label style={labelStyle}>Slug định danh</label>
                <input type="text" value={formCategory.slug} onChange={e => setFormCategory({ ...formCategory, slug: e.target.value })} style={inputStyle} placeholder="hoat-dong-phong-trao" />
              </div>
              <div>
                <label style={labelStyle}>Mô tả</label>
                <textarea rows={2} value={formCategory.description} onChange={e => setFormCategory({ ...formCategory, description: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Mô tả tóm tắt nội dung của chuyên mục..." />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu chuyên mục'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
