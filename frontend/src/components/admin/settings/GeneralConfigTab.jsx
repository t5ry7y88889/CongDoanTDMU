import React, { useState } from 'react';
import { notify } from '../../../utils/dialog';
import { invalidateSiteSettingsCache } from '../../../utils/siteSettingsCache';
import { inputStyle, labelStyle } from './formStyles';
import useImageUpload from './useImageUpload';

export default function GeneralConfigTab({ siteSettings, setSiteSettings }) {
  const [saving, setSaving] = useState(false);
  const { uploadingField, handleQuickImageUpload } = useImageUpload();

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

  const showHomeBannerChecked = String(siteSettings.showHomeBanner).toLowerCase() === 'true';

  return (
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
  );
}
