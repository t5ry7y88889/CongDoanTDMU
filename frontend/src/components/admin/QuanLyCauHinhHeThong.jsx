import React, { useState, useEffect } from 'react';
import GeneralConfigTab from './settings/GeneralConfigTab';
import AboutPageTab from './settings/AboutPageTab';
import MediaLibraryTab from './settings/MediaLibraryTab';
import PortalItemsTab from './settings/PortalItemsTab';
import PortalItemModals from './settings/PortalItemModals';
import usePortalItems from './settings/usePortalItems';
import { DEFAULT_SITE_SETTINGS, parseAboutPageJson } from './settings/siteSettingsDefaults';

export default function QuanLyCauHinhHeThong({ initialTab = 'notices' }) {
  const [subTab, setSubTab] = useState(initialTab); // 'banners' | 'notices' | 'links' | 'categories' | 'about' | 'media' | 'knowledge' | 'site'
  const [loading, setLoading] = useState(true);

  const portal = usePortalItems();
  const { notices, links, categories, loadNotices, loadLinks, loadCategories } = portal;
  const [siteSettings, setSiteSettings] = useState({ ...DEFAULT_SITE_SETTINGS });
  const [aboutForm, setAboutForm] = useState(() => parseAboutPageJson(null));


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
  }, [loadNotices, loadLinks, loadCategories]);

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

      {subTab === 'banners' && <PortalItemsTab section="banners" loading={loading} portal={portal} />}
      {subTab === 'notices' && <PortalItemsTab section="notices" loading={loading} portal={portal} />}
      {subTab === 'links' && <PortalItemsTab section="links" loading={loading} portal={portal} />}
      {subTab === 'categories' && <PortalItemsTab section="categories" loading={loading} portal={portal} />}
      {(subTab === 'media' || subTab === 'knowledge') && <MediaLibraryTab section={subTab} />}
      {subTab === 'about' && <AboutPageTab aboutForm={aboutForm} setAboutForm={setAboutForm} setSiteSettings={setSiteSettings} />}
      {subTab === 'site' && <GeneralConfigTab siteSettings={siteSettings} setSiteSettings={setSiteSettings} />}
      </div>

      <PortalItemModals portal={portal} />
    </div>
  );
}
