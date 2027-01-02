import React, { useState, useMemo } from 'react';
import { notify } from '../../../utils/dialog';
import { invalidateSiteSettingsCache } from '../../../utils/siteSettingsCache';
import { AdminLoadingState, AdminErrorState } from '../common/AdminDataState';
import { inputStyle, labelStyle } from './formStyles';
import useImageUpload from './useImageUpload';

const GENERAL_FIELDS = [
  'siteName',
  'brandSub',
  'tenure',
  'hotline',
  'email',
  'officeEmail',
  'address',
  'slogan',
  'footerNote',
  'showHomeBanner',
  'logoUnion',
  'logoUniversity'
];

function normalizeSettingField(settings, key) {
  if (key === 'showHomeBanner') {
    return String(settings?.[key]).toLowerCase() === 'true' ? 'true' : 'false';
  }
  return String(settings?.[key] ?? '');
}

export default function GeneralConfigTab({
  siteSettings,
  setSiteSettings,
  savedSiteSettings,
  onSaved,
  settingsLoading,
  settingsError,
  settingsLoaded,
  onRetrySettings,
  isAdmin = true,
  onPickMedia
}) {
  const [saving, setSaving] = useState(false);
  const [brokenLogos, setBrokenLogos] = useState({ union: false, university: false });
  const { uploadingField, handleQuickImageUpload } = useImageUpload();

  const isDirty = useMemo(() => {
    if (!settingsLoaded || !savedSiteSettings) return false;
    return GENERAL_FIELDS.some(
      (key) => normalizeSettingField(siteSettings, key) !== normalizeSettingField(savedSiteSettings, key)
    );
  }, [siteSettings, savedSiteSettings, settingsLoaded]);

  const handleResetChanges = () => {
    if (!savedSiteSettings) return;
    setSiteSettings((prev) => ({
      ...prev,
      ...savedSiteSettings
    }));
    setBrokenLogos({ union: false, university: false });
  };

  const saveGeneralSettings = async (e) => {
    e.preventDefault();
    if (!settingsLoaded || !isAdmin) return;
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
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const res = await response.json().catch(() => ({}));
      if (response.ok && res.success) {
        invalidateSiteSettingsCache();
        onSaved?.(payload);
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

  if (settingsLoading) {
    return (
      <div className="admin-panel" style={{ padding: '24px' }}>
        <AdminLoadingState message="Đang tải cấu hình chung từ máy chủ..." />
      </div>
    );
  }

  if (settingsError || !settingsLoaded) {
    return (
      <div className="admin-panel" style={{ padding: '24px' }}>
        <AdminErrorState
          title="Không thể tải cấu hình chung"
          message={settingsError || 'Dữ liệu cấu hình chưa tải được từ máy chủ. Chức năng lưu được tạm khóa để tránh ghi đè dữ liệu đang vận hành.'}
          onRetry={onRetrySettings}
        />
      </div>
    );
  }

  const showHomeBannerChecked = String(siteSettings.showHomeBanner).toLowerCase() === 'true';
  const readOnly = !isAdmin;
  const unionLogoSrc = siteSettings.logoUnion || '/images/logo_cong_doan.png';
  const universityLogoSrc = siteSettings.logoUniversity || '/images/tdmu_mark.png';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '1040px' }}>
      {/* Live Mini-Preview: Masthead + Footer */}
      <div className="admin-panel">
        <div style={{ padding: '12px 18px', borderBottom: '1px solid #DCE6F2', background: '#F4F7FB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#0F3D6E', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-regular fa-eye" aria-hidden="true" />
            <span>Xem trước trực tiếp đầu trang và chân trang</span>
          </span>
          <span style={{ fontSize: '12px', color: '#526277' }}>
            Cập nhật tức thì khi bạn chỉnh sửa các trường bên dưới
          </span>
        </div>
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px', background: '#FFFFFF' }}>
          {/* Mini Masthead */}
          <div style={{ border: '1px solid #DCE6F2', borderRadius: '6px', overflow: 'hidden' }}>
            <div style={{ background: '#0F3D6E', color: '#FFFFFF', padding: '6px 14px', fontSize: '12px', display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <span>{siteSettings.slogan || 'Đổi mới - Dân chủ - Đoàn kết - Phát triển'}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                Hotline: {siteSettings.hotline || '(0274) 3.815.184'}
              </span>
            </div>
            <div style={{ background: '#FFFFFF', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {!brokenLogos.union ? (
                  <img
                    src={unionLogoSrc}
                    alt="Xem trước Logo Công đoàn"
                    width="34"
                    height="34"
                    style={{ width: '34px', height: '34px', objectFit: 'contain', display: 'block' }}
                    onError={() => setBrokenLogos((prev) => ({ ...prev, union: true }))}
                  />
                ) : (
                  <div style={{ width: '34px', height: '34px', borderRadius: '4px', background: '#EAF2FB', color: '#154E8A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 600 }}>
                    CĐ
                  </div>
                )}
                {!brokenLogos.university ? (
                  <img
                    src={universityLogoSrc}
                    alt="Xem trước Biểu trưng Trường ĐH TDMU"
                    width="38"
                    height="34"
                    style={{ width: '38px', height: '34px', objectFit: 'contain', display: 'block' }}
                    onError={() => setBrokenLogos((prev) => ({ ...prev, university: true }))}
                  />
                ) : (
                  <div style={{ width: '38px', height: '34px', borderRadius: '4px', background: '#EAF2FB', color: '#154E8A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 600 }}>
                    TDMU
                  </div>
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0F3D6E', lineHeight: 1.3 }}>
                  {siteSettings.siteName || 'Công đoàn Trường Đại học Thủ Dầu Một'}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                  {siteSettings.brandSub || 'Thu Dau Mot University Trade Union'} · {siteSettings.tenure || 'Nhiệm kỳ 2023 - 2028'}
                </div>
              </div>
            </div>
          </div>

          {/* Mini Footer */}
          <div style={{ background: '#0F3D6E', color: '#FFFFFF', borderRadius: '6px', padding: '12px 14px', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ fontWeight: 600 }}>
              {siteSettings.footerNote || 'Cổng thông tin điện tử Công đoàn cơ sở Trường Đại học Thủ Dầu Một'}
            </div>
            <div style={{ color: '#DCE6F2' }}>
              {siteSettings.address || 'Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'}
            </div>
            <div style={{ color: '#DCE6F2', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
              {siteSettings.email || 'congdoan@tdmu.edu.vn'} · {siteSettings.officeEmail || 'vpcongdoan@tdmu.edu.vn'}
            </div>
          </div>
        </div>
      </div>

      {/* Form Panel */}
      <div className="admin-panel">
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #DCE6F2', background: '#F4F7FB' }}>
          <h2 className="admin-panel-title">
            Cấu hình thông tin chung cổng thông tin
          </h2>
          <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0' }}>
            Các thông tin hành chính, nhận diện biểu trưng và tùy chọn hiển thị đồng bộ trên thanh tiêu đề, chân trang và mục liên hệ.
          </p>
        </div>

        {readOnly && (
          <div
            role="status"
            style={{
              margin: '16px 24px 0',
              padding: '12px 14px',
              background: '#EAF2FB',
              border: '1px solid #BFDBFE',
              borderRadius: '6px',
              color: '#154E8A',
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}
          >
            <i className="fa-solid fa-circle-info" aria-hidden="true" />
            <span>
              Chế độ chỉ xem: Chỉ Quản trị viên (Admin) mới có quyền lưu thay đổi cấu hình chung hệ thống.
            </span>
          </div>
        )}

        {isDirty && !readOnly && (
          <div
            role="status"
            style={{
              margin: '16px 24px 0',
              padding: '10px 14px',
              background: '#EAF2FB',
              border: '1px solid #BFDBFE',
              borderRadius: '6px',
              color: '#0F3D6E',
              fontSize: '13px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap'
            }}
          >
            <span style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
              <span>Có thay đổi chưa lưu</span>
            </span>
            <button
              type="button"
              onClick={handleResetChanges}
              className="admin-btn admin-btn--secondary admin-btn--sm"
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true" />
              <span>Hủy thay đổi</span>
            </button>
          </div>
        )}

        <form onSubmit={saveGeneralSettings} style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label htmlFor="cfg-site-name" style={labelStyle}>
              Tiêu đề cổng thông tin (*)
            </label>
            <input
              id="cfg-site-name"
              type="text"
              required
              disabled={readOnly}
              value={siteSettings.siteName || ''}
              onChange={(e) => setSiteSettings({ ...siteSettings, siteName: e.target.value })}
              style={inputStyle}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '14px' }}>
            <div>
              <label htmlFor="cfg-brand-sub" style={labelStyle}>
                Tên tiếng Anh phụ đề
              </label>
              <input
                id="cfg-brand-sub"
                type="text"
                disabled={readOnly}
                value={siteSettings.brandSub || ''}
                onChange={(e) => setSiteSettings({ ...siteSettings, brandSub: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="cfg-tenure" style={labelStyle}>
                Nhiệm kỳ đại hội
              </label>
              <input
                id="cfg-tenure"
                type="text"
                disabled={readOnly}
                value={siteSettings.tenure || ''}
                onChange={(e) => setSiteSettings({ ...siteSettings, tenure: e.target.value })}
                style={inputStyle}
                placeholder="Nhiệm kỳ 2023 - 2028"
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '14px' }}>
            <div>
              <label htmlFor="cfg-hotline" style={labelStyle}>
                Đường dây nóng (Hotline)
              </label>
              <input
                id="cfg-hotline"
                type="text"
                disabled={readOnly}
                value={siteSettings.hotline || ''}
                onChange={(e) => setSiteSettings({ ...siteSettings, hotline: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="cfg-email" style={labelStyle}>
                Email chính thức
              </label>
              <input
                id="cfg-email"
                type="email"
                disabled={readOnly}
                value={siteSettings.email || ''}
                onChange={(e) => setSiteSettings({ ...siteSettings, email: e.target.value })}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor="cfg-office-email" style={labelStyle}>
                Email văn phòng Công đoàn
              </label>
              <input
                id="cfg-office-email"
                type="email"
                disabled={readOnly}
                value={siteSettings.officeEmail || ''}
                onChange={(e) => setSiteSettings({ ...siteSettings, officeEmail: e.target.value })}
                style={inputStyle}
                placeholder="vpcongdoan@tdmu.edu.vn"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cfg-address" style={labelStyle}>
              Địa chỉ trụ sở Công đoàn
            </label>
            <input
              id="cfg-address"
              type="text"
              disabled={readOnly}
              value={siteSettings.address || ''}
              onChange={(e) => setSiteSettings({ ...siteSettings, address: e.target.value })}
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor="cfg-slogan" style={labelStyle}>
              Khẩu hiệu hành động
            </label>
            <input
              id="cfg-slogan"
              type="text"
              disabled={readOnly}
              value={siteSettings.slogan || ''}
              onChange={(e) => setSiteSettings({ ...siteSettings, slogan: e.target.value })}
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor="cfg-footer-note" style={labelStyle}>
              Dòng thông tin chân trang
            </label>
            <input
              id="cfg-footer-note"
              type="text"
              disabled={readOnly}
              value={siteSettings.footerNote || ''}
              onChange={(e) => setSiteSettings({ ...siteSettings, footerNote: e.target.value })}
              style={inputStyle}
              placeholder="Cổng thông tin điện tử Công đoàn cơ sở Trường Đại học Thủ Dầu Một"
            />
          </div>

          {/* Dual Logos */}
          <div style={{ paddingTop: '14px', borderTop: '1px solid #DCE6F2', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#1E293B' }}>
              Biểu trưng &amp; nhận diện đầu trang
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '14px' }}>
              {/* Union Logo */}
              <div style={{ padding: '14px', background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label htmlFor="cfg-logo-union" style={{ ...labelStyle, marginBottom: 0 }}>
                  Logo Công đoàn
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '6px',
                      background: '#FFFFFF',
                      border: '1px solid #DCE6F2',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      overflow: 'hidden'
                    }}
                  >
                    {!brokenLogos.union ? (
                      <img
                        src={unionLogoSrc}
                        alt="Logo Công đoàn"
                        width="38"
                        height="38"
                        style={{ width: '38px', height: '38px', objectFit: 'contain' }}
                        onError={() => setBrokenLogos((prev) => ({ ...prev, union: true }))}
                      />
                    ) : (
                      <i className="fa-regular fa-image" style={{ color: '#475569' }} aria-hidden="true" />
                    )}
                  </div>
                  <input
                    id="cfg-logo-union"
                    type="text"
                    disabled={readOnly}
                    value={siteSettings.logoUnion || ''}
                    onChange={(e) => {
                      setBrokenLogos((prev) => ({ ...prev, union: false }));
                      setSiteSettings({ ...siteSettings, logoUnion: e.target.value });
                    }}
                    style={{ ...inputStyle, flex: 1 }}
                    placeholder="/images/logo_cong_doan.png"
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    id="cfg-logo-union-file"
                    type="file"
                    accept="image/*"
                    disabled={readOnly || uploadingField !== null}
                    onChange={(e) => handleQuickImageUpload(e, 'logoUnion', (url) => {
                      setBrokenLogos((prev) => ({ ...prev, union: false }));
                      setSiteSettings((prev) => ({ ...prev, logoUnion: url }));
                    })}
                    className="sr-only"
                  />
                  <label
                    htmlFor="cfg-logo-union-file"
                    className={`admin-btn admin-btn--secondary admin-btn--sm${(readOnly || uploadingField !== null) ? ' is-disabled' : ''}`}
                    style={{ margin: 0 }}
                  >
                    <i className={uploadingField === 'logoUnion' ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-upload'} aria-hidden="true" />
                    <span>{uploadingField === 'logoUnion' ? 'Đang tải...' : 'Tải ảnh'}</span>
                  </label>
                  {typeof onPickMedia === 'function' && (
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => onPickMedia((url) => {
                        setBrokenLogos((prev) => ({ ...prev, union: false }));
                        setSiteSettings((prev) => ({ ...prev, logoUnion: url }));
                      }, 'Chọn Logo Công đoàn từ Thư viện Media')}
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                    >
                      <i className="fa-regular fa-images" aria-hidden="true" />
                      <span>Chọn từ Thư viện Media</span>
                    </button>
                  )}
                </div>
              </div>

              {/* University Logo */}
              <div style={{ padding: '14px', background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label htmlFor="cfg-logo-university" style={{ ...labelStyle, marginBottom: 0 }}>
                  Biểu trưng Trường ĐH TDMU
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '50px',
                      height: '44px',
                      borderRadius: '6px',
                      background: '#FFFFFF',
                      border: '1px solid #DCE6F2',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      overflow: 'hidden'
                    }}
                  >
                    {!brokenLogos.university ? (
                      <img
                        src={universityLogoSrc}
                        alt="Biểu trưng Trường ĐH TDMU"
                        width="44"
                        height="38"
                        style={{ height: '38px', width: 'auto', maxWidth: '44px', objectFit: 'contain' }}
                        onError={() => setBrokenLogos((prev) => ({ ...prev, university: true }))}
                      />
                    ) : (
                      <i className="fa-regular fa-image" style={{ color: '#475569' }} aria-hidden="true" />
                    )}
                  </div>
                  <input
                    id="cfg-logo-university"
                    type="text"
                    disabled={readOnly}
                    value={siteSettings.logoUniversity || ''}
                    onChange={(e) => {
                      setBrokenLogos((prev) => ({ ...prev, university: false }));
                      setSiteSettings({ ...siteSettings, logoUniversity: e.target.value });
                    }}
                    style={{ ...inputStyle, flex: 1 }}
                    placeholder="/images/tdmu_mark.png"
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    id="cfg-logo-university-file"
                    type="file"
                    accept="image/*"
                    disabled={readOnly || uploadingField !== null}
                    onChange={(e) => handleQuickImageUpload(e, 'logoUniversity', (url) => {
                      setBrokenLogos((prev) => ({ ...prev, university: false }));
                      setSiteSettings((prev) => ({ ...prev, logoUniversity: url }));
                    })}
                    className="sr-only"
                  />
                  <label
                    htmlFor="cfg-logo-university-file"
                    className={`admin-btn admin-btn--secondary admin-btn--sm${(readOnly || uploadingField !== null) ? ' is-disabled' : ''}`}
                    style={{ margin: 0 }}
                  >
                    <i className={uploadingField === 'logoUniversity' ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-upload'} aria-hidden="true" />
                    <span>{uploadingField === 'logoUniversity' ? 'Đang tải...' : 'Tải ảnh'}</span>
                  </label>
                  {typeof onPickMedia === 'function' && (
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => onPickMedia((url) => {
                        setBrokenLogos((prev) => ({ ...prev, university: false }));
                        setSiteSettings((prev) => ({ ...prev, logoUniversity: url }));
                      }, 'Chọn Biểu trưng Trường ĐH TDMU từ Thư viện Media')}
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                    >
                      <i className="fa-regular fa-images" aria-hidden="true" />
                      <span>Chọn từ Thư viện Media</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Homepage Banner Strip Toggle */}
          <div
            style={{
              padding: '12px 14px',
              background: '#F4F7FB',
              border: '1px solid #DCE6F2',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px'
            }}
          >
            <input
              type="checkbox"
              id="showHomeBannerToggle"
              disabled={readOnly}
              checked={showHomeBannerChecked}
              onChange={(e) => setSiteSettings({ ...siteSettings, showHomeBanner: e.target.checked ? 'true' : 'false' })}
              style={{ width: '17px', height: '17px', marginTop: '2px', accentColor: '#154E8A' }}
            />
            <label htmlFor="showHomeBannerToggle" style={{ margin: 0 }}>
              <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#1E293B' }}>
                Hiển thị dải Banner chiến dịch trên Trang chủ
              </div>
              <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px' }}>
                Khi bật, các banner đang kích hoạt ở mục Banner chiến dịch sẽ xuất hiện trên Trang chủ cổng thông tin.
              </div>
            </label>
          </div>

          <div style={{ marginTop: '6px', paddingTop: '16px', borderTop: '1px solid #DCE6F2', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <span style={{ fontSize: '12.5px', color: '#475569' }}>
              Thay đổi có hiệu lực ngay sau khi lưu cấu hình.
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {isDirty && !readOnly && (
                <button
                  type="button"
                  onClick={handleResetChanges}
                  className="admin-btn admin-btn--secondary"
                >
                  Hủy thay đổi
                </button>
              )}
              <button
                type="submit"
                disabled={saving || readOnly || !settingsLoaded}
                className="admin-btn admin-btn--primary"
              >
                {saving ? 'Đang lưu...' : 'Lưu thay đổi cấu hình'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
