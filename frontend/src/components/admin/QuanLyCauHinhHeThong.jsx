import React, { useState, useEffect, useCallback, useMemo } from 'react';
import GeneralConfigTab from './settings/GeneralConfigTab';
import AboutPageTab from './settings/AboutPageTab';
import PortalItemsTab from './settings/PortalItemsTab';
import PortalItemModals from './settings/PortalItemModals';
import usePortalItems from './settings/usePortalItems';
import QuanLyThuVienMedia from './QuanLyThuVienMedia';
import QuanLyKhoTriThucAI from './QuanLyKhoTriThucAI';
import AdminPageHeader from './common/AdminPageHeader';
import AdminModal from './common/AdminModal';
import { AdminLoadingState, AdminErrorState, AdminEmptyState } from './common/AdminDataState';
import { DEFAULT_SITE_SETTINGS, parseAboutPageJson } from './settings/siteSettingsDefaults';
import { getStoredUser } from '../../utils/authFetch';
import { notify } from '../../utils/dialog';
import { invalidateSiteSettingsCache } from '../../utils/siteSettingsCache';

const HOME_SUB_TABS = new Set(['banners', 'notices', 'links', 'categories']);
const TOP_LEVEL_TABS = new Set(['home', 'about', 'media', 'knowledge', 'site']);

function resolveInitialTabs(initialTab) {
  if (HOME_SUB_TABS.has(initialTab)) {
    return { main: 'home', homeSub: initialTab };
  }
  if (TOP_LEVEL_TABS.has(initialTab)) {
    return { main: initialTab, homeSub: 'banners' };
  }
  return { main: 'home', homeSub: 'notices' };
}

export default function QuanLyCauHinhHeThong({ initialTab = 'notices', currentUser: currentUserProp }) {
  const initial = resolveInitialTabs(initialTab);
  const [mainTab, setMainTab] = useState(initial.main); // 'home' | 'about' | 'media' | 'knowledge' | 'site'
  const [homeSubTab, setHomeSubTab] = useState(initial.homeSub); // 'banners' | 'notices' | 'links' | 'categories'
  const [portalLoading, setPortalLoading] = useState(true);

  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState('');
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [togglingBanner, setTogglingBanner] = useState(false);

  const portal = usePortalItems();
  const { notices, links, categories, loadNotices, loadLinks, loadCategories } = portal;

  const [siteSettings, setSiteSettings] = useState({ ...DEFAULT_SITE_SETTINGS });
  const [savedSiteSettings, setSavedSiteSettings] = useState(null);
  const [aboutForm, setAboutForm] = useState(() => parseAboutPageJson(null));
  const [savedAboutForm, setSavedAboutForm] = useState(null);

  // Shared Media Library Picker Modal for GeneralConfigTab & AboutPageTab
  const [mediaPicker, setMediaPicker] = useState({
    open: false,
    title: 'Chọn hình ảnh từ Thư viện Media',
    onSelect: null
  });
  const [pickerAssets, setPickerAssets] = useState([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState('');
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerBrokenIds, setPickerBrokenIds] = useState({});

  const activeUser = currentUserProp || getStoredUser();
  const isAdmin = String(activeUser?.role || '').trim().toLowerCase() === 'admin';

  const loadSiteSettings = useCallback(async () => {
    setSettingsLoading(true);
    setSettingsError('');
    try {
      const response = await fetch('/api/settings');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && res.data) {
        const merged = {
          ...DEFAULT_SITE_SETTINGS,
          ...res.data,
          showHomeBanner:
            res.data.showHomeBanner !== undefined
              ? (String(res.data.showHomeBanner).toLowerCase() === 'true' ? 'true' : 'false')
              : DEFAULT_SITE_SETTINGS.showHomeBanner
        };
        const parsedAbout = parseAboutPageJson(res.data.aboutPageJson);
        setSiteSettings(merged);
        setSavedSiteSettings(merged);
        setAboutForm(parsedAbout);
        setSavedAboutForm(parsedAbout);
        setSettingsLoaded(true);
      } else {
        setSettingsLoaded(false);
        setSettingsError(res.error || res.message || 'Không thể tải cấu hình hệ thống từ máy chủ.');
      }
    } catch (e) {
      console.error('Lỗi nạp settings:', e);
      setSettingsLoaded(false);
      setSettingsError('Không thể kết nối máy chủ để tải cấu hình hệ thống. Vui lòng thử lại.');
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      Promise.all([loadNotices(), loadLinks(), loadCategories()]).finally(() => setPortalLoading(false));
      loadSiteSettings();
    }, 0);
    return () => clearTimeout(t);
  }, [loadNotices, loadLinks, loadCategories, loadSiteSettings]);

  const handleToggleShowHomeBanner = async (checked) => {
    if (!settingsLoaded || !isAdmin || togglingBanner) return;
    const nextValue = checked ? 'true' : 'false';
    const prevValue = siteSettings.showHomeBanner;
    setTogglingBanner(true);
    setSiteSettings((prev) => ({ ...prev, showHomeBanner: nextValue }));
    try {
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showHomeBanner: nextValue })
      });
      const res = await response.json().catch(() => ({}));
      if (response.ok && res.success) {
        setSavedSiteSettings((prev) => (prev ? { ...prev, showHomeBanner: nextValue } : prev));
        invalidateSiteSettingsCache();
        notify(checked ? 'Đã bật hiển thị dải Banner chiến dịch trên Trang chủ.' : 'Đã ẩn dải Banner chiến dịch trên Trang chủ.');
      } else {
        setSiteSettings((prev) => ({ ...prev, showHomeBanner: prevValue }));
        notify('Lỗi: ' + (res.error || res.message || 'Không thể cập nhật trạng thái hiển thị banner.'));
      }
    } catch (err) {
      setSiteSettings((prev) => ({ ...prev, showHomeBanner: prevValue }));
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setTogglingBanner(false);
    }
  };

  const loadPickerAssets = useCallback(async () => {
    setPickerLoading(true);
    setPickerError('');
    try {
      const response = await fetch('/api/media-assets?limit=80');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setPickerAssets(res.data);
        setPickerBrokenIds({});
      } else {
        setPickerAssets([]);
        setPickerError(res.error || res.message || 'Không thể tải danh sách hình ảnh.');
      }
    } catch (err) {
      setPickerError('Lỗi kết nối khi tải Thư viện Media: ' + err.message);
    } finally {
      setPickerLoading(false);
    }
  }, []);

  const openMediaPicker = useCallback((onSelect, title = 'Chọn hình ảnh từ Thư viện Media') => {
    setPickerSearch('');
    setMediaPicker({ open: true, title, onSelect });
    loadPickerAssets();
  }, [loadPickerAssets]);

  const closeMediaPicker = () => {
    setMediaPicker((prev) => ({ ...prev, open: false, onSelect: null }));
  };

  const filteredPickerAssets = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return pickerAssets;
    return pickerAssets.filter((a) => {
      const name = String(a.FileName || '').toLowerCase();
      const key = String(a.ObjectKey || '').toLowerCase();
      const caption = String(a.AltText || a.AiCaption || '').toLowerCase();
      return name.includes(q) || key.includes(q) || caption.includes(q);
    });
  }, [pickerAssets, pickerSearch]);

  const homeItemsCount = notices.length + links.length + categories.length;

  const topTabs = [
    { id: 'home', label: 'Hiển thị Trang chủ', icon: 'fa-house-laptop', count: homeItemsCount },
    { id: 'about', label: 'Trang Giới thiệu', icon: 'fa-building-columns' },
    { id: 'media', label: 'Thư viện Media', icon: 'fa-photo-film' },
    { id: 'knowledge', label: 'Kho tri thức AI', icon: 'fa-database' },
    { id: 'site', label: 'Cấu hình chung', icon: 'fa-gear' }
  ];

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
        <AdminPageHeader
          title="Trang chủ & cấu hình hệ thống"
          subtitle="Quản trị hiển thị Trang chủ (banner, thông báo nhanh, liên kết ngoài, chuyên mục), nội dung Trang Giới thiệu, Thư viện Media, Kho tri thức AI và cấu hình chung."
        />

        {/* Tidy 5-tab top navigation bar */}
        <div
          role="tablist"
          aria-label="Phân mục cấu hình hệ thống"
          style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}
        >
          {topTabs.map((t) => {
            const isActive = mainTab === t.id;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                key={t.id}
                onClick={() => setMainTab(t.id)}
                className={`admin-btn ${isActive ? 'admin-btn--primary' : 'admin-btn--secondary'}`}
                style={{
                  borderColor: isActive ? '#154E8A' : '#DCE6F2',
                  background: isActive ? '#154E8A' : '#FFFFFF',
                  color: isActive ? '#FFFFFF' : '#334155'
                }}
              >
                <i
                  className={`fa-solid ${t.icon}`}
                  style={{ color: isActive ? '#A5C9F2' : '#475569' }}
                  aria-hidden="true"
                />
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    style={{
                      background: isActive ? 'rgba(255,255,255,0.2)' : '#F4F7FB',
                      color: isActive ? '#FFFFFF' : '#154E8A',
                      border: isActive ? '1px solid rgba(255,255,255,0.22)' : '1px solid #DCE6F2',
                      padding: '1px 7px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {mainTab === 'home' && (
          <PortalItemsTab
            section={homeSubTab}
            onSelectSection={setHomeSubTab}
            loading={portalLoading}
            portal={portal}
            showHomeBanner={siteSettings.showHomeBanner}
            settingsLoaded={settingsLoaded}
            isAdmin={isAdmin}
            togglingBanner={togglingBanner}
            onToggleShowHomeBanner={handleToggleShowHomeBanner}
          />
        )}

        {mainTab === 'about' && (
          <AboutPageTab
            aboutForm={aboutForm}
            setAboutForm={setAboutForm}
            savedAboutForm={savedAboutForm}
            setSiteSettings={setSiteSettings}
            onSaved={(cleaned, serialized) => {
              setSavedAboutForm(cleaned);
              setSavedSiteSettings((prev) => (prev ? { ...prev, aboutPageJson: serialized } : prev));
            }}
            settingsLoading={settingsLoading}
            settingsError={settingsError}
            settingsLoaded={settingsLoaded}
            onRetrySettings={loadSiteSettings}
            isAdmin={isAdmin}
            onPickMedia={openMediaPicker}
          />
        )}

        {mainTab === 'media' && <QuanLyThuVienMedia />}
        {mainTab === 'knowledge' && <QuanLyKhoTriThucAI />}

        {mainTab === 'site' && (
          <GeneralConfigTab
            siteSettings={siteSettings}
            setSiteSettings={setSiteSettings}
            savedSiteSettings={savedSiteSettings}
            onSaved={(savedPayload) => {
              setSavedSiteSettings((prev) => ({ ...(prev || {}), ...savedPayload }));
            }}
            settingsLoading={settingsLoading}
            settingsError={settingsError}
            settingsLoaded={settingsLoaded}
            onRetrySettings={loadSiteSettings}
            isAdmin={isAdmin}
            onPickMedia={openMediaPicker}
          />
        )}
      </div>

      <PortalItemModals portal={portal} />

      {/* Shared Media Library Picker Modal */}
      <AdminModal
        isOpen={mediaPicker.open}
        onClose={closeMediaPicker}
        title={mediaPicker.title}
        subtitle="Nhấn vào một hình ảnh đã tải lên để gán đường dẫn trực tiếp."
        width={760}
        footer={(
          <button type="button" onClick={closeMediaPicker} className="admin-btn admin-btn--secondary">
            Đóng
          </button>
        )}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <i
                className="fa-solid fa-magnifying-glass"
                aria-hidden="true"
                style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#475569', fontSize: '12px' }}
              />
              <input
                type="text"
                aria-label="Tìm ảnh trong Thư viện Media"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Tìm theo tên tệp, chú thích hoặc đường dẫn..."
                className="admin-input"
                style={{ paddingLeft: '34px' }}
              />
            </div>
            <button
              type="button"
              onClick={loadPickerAssets}
              disabled={pickerLoading}
              className="admin-btn admin-btn--secondary admin-btn--sm"
            >
              <i className={`fa-solid fa-rotate ${pickerLoading ? 'fa-spin' : ''}`} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          </div>

          {pickerLoading ? (
            <AdminLoadingState message="Đang tải danh sách hình ảnh..." rows={3} />
          ) : pickerError ? (
            <AdminErrorState title="Không thể tải Thư viện Media" message={pickerError} onRetry={loadPickerAssets} />
          ) : filteredPickerAssets.length === 0 ? (
            <AdminEmptyState
              title="Không có hình ảnh phù hợp"
              description="Thử từ khóa khác hoặc tải ảnh mới trong mục Thư viện Media."
              icon="fa-regular fa-images"
            />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '12px' }}>
              {filteredPickerAssets.map((asset) => {
                const url = asset.ObjectKey || asset.ThumbKey || '';
                const preview = asset.ThumbKey || asset.ObjectKey || '';
                const fileName = asset.FileName || url.split('/').pop() || 'hinh-anh';
                const isBroken = Boolean(pickerBrokenIds[asset.AssetId]) || !preview;

                return (
                  <button
                    key={asset.AssetId || url}
                    type="button"
                    onClick={() => {
                      if (url && typeof mediaPicker.onSelect === 'function') {
                        mediaPicker.onSelect(url);
                      }
                      closeMediaPicker();
                    }}
                    style={{
                      padding: 0,
                      textAlign: 'left',
                      background: '#FFFFFF',
                      border: '1px solid #DCE6F2',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column'
                    }}
                  >
                    <div style={{ width: '100%', aspectRatio: '16 / 10', background: '#F4F7FB', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      {isBroken ? (
                        <i className="fa-regular fa-image" style={{ color: '#475569', fontSize: '20px' }} aria-hidden="true" />
                      ) : (
                        <img
                          src={preview}
                          alt={fileName}
                          width="180"
                          height="112"
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          onError={() => setPickerBrokenIds((prev) => ({ ...prev, [asset.AssetId]: true }))}
                        />
                      )}
                    </div>
                    <div style={{ padding: '8px 10px' }}>
                      <div
                        title={fileName}
                        style={{
                          fontSize: '12px',
                          fontWeight: 600,
                          color: '#1E293B',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {fileName}
                      </div>
                      <div style={{ fontSize: '12px', color: '#526277', marginTop: '2px' }}>
                        {Number(asset.usageCount) > 0 ? `Đang dùng · ${asset.usageCount} nơi` : 'Chưa sử dụng'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </AdminModal>
    </div>
  );
}
