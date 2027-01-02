import React, { useState, useMemo } from 'react';
import { notify, confirmAction } from '../../../utils/dialog';
import { invalidateSiteSettingsCache } from '../../../utils/siteSettingsCache';
import { AdminLoadingState, AdminErrorState } from '../common/AdminDataState';
import { DEFAULT_ABOUT_PAGE, parseAboutPageJson } from './siteSettingsDefaults';
import { inputStyle, labelStyle } from './formStyles';
import useImageUpload from './useImageUpload';

export default function AboutPageTab({
  aboutForm,
  setAboutForm,
  savedAboutForm,
  setSiteSettings,
  onSaved,
  settingsLoading,
  settingsError,
  settingsLoaded,
  onRetrySettings,
  isAdmin = true,
  onPickMedia
}) {
  const [savingAbout, setSavingAbout] = useState(false);
  const [brokenPhotoUrl, setBrokenPhotoUrl] = useState('');
  const { uploadingField, handleQuickImageUpload } = useImageUpload();

  const isDirty = useMemo(() => {
    if (!settingsLoaded || !savedAboutForm) return false;
    return JSON.stringify(aboutForm) !== JSON.stringify(savedAboutForm);
  }, [aboutForm, savedAboutForm, settingsLoaded]);

  const handleResetChanges = () => {
    if (!savedAboutForm) return;
    setAboutForm(parseAboutPageJson(savedAboutForm));
    setBrokenPhotoUrl('');
  };

  const updateAboutFact = (idx, field, value) => {
    setAboutForm((prev) => {
      const nextFacts = prev.facts.map((fact, i) => (i === idx ? { ...fact, [field]: value } : fact));
      return { ...prev, facts: nextFacts };
    });
  };

  const updateAboutHighlight = (idx, value) => {
    setAboutForm((prev) => {
      const next = prev.highlights.map((item, i) => (i === idx ? value : item));
      return { ...prev, highlights: next };
    });
  };

  const addAboutHighlight = () => {
    setAboutForm((prev) => ({
      ...prev,
      highlights: [...prev.highlights, '']
    }));
  };

  const removeAboutHighlight = (idx) => {
    setAboutForm((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== idx)
    }));
  };

  const resetAboutDefaults = async () => {
    if (!isAdmin) return;
    if (!await confirmAction('Khôi phục mặc định toàn bộ nội dung Trang Giới thiệu về dữ liệu chuẩn TDMU?')) return;
    setAboutForm(parseAboutPageJson(null));
    setBrokenPhotoUrl('');
    notify('Đã nạp lại nội dung mặc định. Nhấn "Lưu nội dung Trang Giới thiệu" để áp dụng.');
  };

  const saveAboutPage = async (e) => {
    e.preventDefault();
    if (!settingsLoaded || !isAdmin) return;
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
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aboutPageJson: serialized })
      });
      const res = await response.json().catch(() => ({}));

      if (response.ok && res.success) {
        setAboutForm(cleaned);
        setSiteSettings((prev) => ({ ...prev, aboutPageJson: serialized }));
        onSaved?.(cleaned, serialized);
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

  if (settingsLoading) {
    return (
      <div className="admin-panel" style={{ padding: '24px' }}>
        <AdminLoadingState message="Đang tải nội dung Trang Giới thiệu..." />
      </div>
    );
  }

  if (settingsError || !settingsLoaded) {
    return (
      <div className="admin-panel" style={{ padding: '24px' }}>
        <AdminErrorState
          title="Không thể tải nội dung Trang Giới thiệu"
          message={settingsError || 'Dữ liệu chưa sẵn sàng. Chức năng lưu được tạm khóa để tránh ghi đè dữ liệu hiện tại.'}
          onRetry={onRetrySettings}
        />
      </div>
    );
  }

  const readOnly = !isAdmin;
  const trimmedPhotoUrl = String(aboutForm.photoUrl || '').trim();
  const isPhotoBroken = Boolean(trimmedPhotoUrl) && brokenPhotoUrl === trimmedPhotoUrl;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '1040px' }}>
      {/* Live Mini-Preview Card: Hero Heading + 4 Facts */}
      <div className="admin-panel">
        <div style={{ padding: '12px 18px', borderBottom: '1px solid #DCE6F2', background: '#F4F7FB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#0F3D6E', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-regular fa-eye" aria-hidden="true" />
            <span>Xem trước trực tiếp phần đầu Trang Giới thiệu</span>
          </span>
          <span style={{ fontSize: '12px', color: '#526277' }}>
            Đường dẫn công khai: /gioi-thieu
          </span>
        </div>
        <div style={{ padding: '16px 18px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '14px', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#154E8A', marginBottom: '4px' }}>
                Giới thiệu Công đoàn Trường ĐH Thủ Dầu Một
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0F3D6E', lineHeight: 1.35 }}>
                {aboutForm.heading || DEFAULT_ABOUT_PAGE.heading}
              </div>
              {aboutForm.mottoQuote && (
                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '6px' }}>
                  {aboutForm.mottoQuote}
                </div>
              )}
            </div>
            <div style={{ height: '110px', borderRadius: '6px', border: '1px solid #DCE6F2', background: '#F4F7FB', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {trimmedPhotoUrl && !isPhotoBroken ? (
                <img
                  src={trimmedPhotoUrl}
                  alt={aboutForm.photoCaption || 'Xem trước ảnh Đại hội'}
                  width="280"
                  height="110"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  onError={() => setBrokenPhotoUrl(trimmedPhotoUrl)}
                />
              ) : (
                <span style={{ fontSize: '12px', color: '#475569' }}>
                  {isPhotoBroken ? 'Không tải được ảnh Đại hội' : 'Chưa có ảnh Đại hội'}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: '10px' }}>
            {aboutForm.facts.map((fact, idx) => (
              <div
                key={idx}
                style={{
                  padding: '10px 12px',
                  background: '#F4F7FB',
                  border: '1px solid #DCE6F2',
                  borderRadius: '6px'
                }}
              >
                <div style={{ fontSize: '15px', fontWeight: 700, color: '#0F3D6E', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                  {fact.value || '-'}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                  {fact.label || `Chỉ số #${idx + 1}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Editor Form */}
      <div className="admin-panel">
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #DCE6F2', background: '#F4F7FB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h2 className="admin-panel-title">
              Biên tập nội dung Trang Giới thiệu
            </h2>
            <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0' }}>
              Cập nhật trực tiếp nội dung lịch sử hình thành, ảnh Đại hội, 4 số liệu nổi bật, dấu ấn phong trào và khung phương châm tại trang /gioi-thieu.
            </p>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={resetAboutDefaults}
              className="admin-btn admin-btn--secondary admin-btn--sm"
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true" />
              <span>Khôi phục mặc định</span>
            </button>
          )}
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
              Chế độ chỉ xem: Chỉ Quản trị viên (Admin) mới có quyền lưu thay đổi nội dung Trang Giới thiệu.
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

        <form onSubmit={saveAboutPage} style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Section 1: Heading & Photo */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label htmlFor="about-heading" style={labelStyle}>
                Tiêu đề chính (*)
              </label>
              <input
                id="about-heading"
                type="text"
                required
                disabled={readOnly}
                value={aboutForm.heading}
                onChange={(e) => setAboutForm((prev) => ({ ...prev, heading: e.target.value }))}
                style={inputStyle}
                placeholder="Quá trình hình thành và phát triển"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '14px', alignItems: 'start' }}>
              <div>
                <label htmlFor="about-photo-url" style={labelStyle}>
                  Ảnh Đại hội (đường dẫn, tải từ máy hoặc chọn từ thư viện)
                </label>
                <input
                  id="about-photo-url"
                  type="text"
                  disabled={readOnly}
                  value={aboutForm.photoUrl}
                  onChange={(e) => {
                    setBrokenPhotoUrl('');
                    setAboutForm((prev) => ({ ...prev, photoUrl: e.target.value }));
                  }}
                  style={inputStyle}
                  placeholder="/uploads/cadres/gioi-thieu-dai-hoi.jpg"
                />

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                  <input
                    id="about-photo-file"
                    type="file"
                    accept="image/*"
                    disabled={readOnly || uploadingField !== null}
                    onChange={(e) => handleQuickImageUpload(e, 'aboutPhoto', (url) => {
                      setBrokenPhotoUrl('');
                      setAboutForm((prev) => ({ ...prev, photoUrl: url }));
                    })}
                    className="sr-only"
                  />
                  <label
                    htmlFor="about-photo-file"
                    className={`admin-btn admin-btn--secondary admin-btn--sm${(readOnly || uploadingField !== null) ? ' is-disabled' : ''}`}
                    style={{ margin: 0 }}
                  >
                    <i className={uploadingField === 'aboutPhoto' ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-upload'} aria-hidden="true" />
                    <span>{uploadingField === 'aboutPhoto' ? 'Đang tải...' : 'Tải ảnh'}</span>
                  </label>
                  {typeof onPickMedia === 'function' && (
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => onPickMedia((url) => {
                        setBrokenPhotoUrl('');
                        setAboutForm((prev) => ({ ...prev, photoUrl: url }));
                      }, 'Chọn ảnh Đại hội từ Thư viện Media')}
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                    >
                      <i className="fa-regular fa-images" aria-hidden="true" />
                      <span>Chọn từ Thư viện Media</span>
                    </button>
                  )}
                </div>

                <div style={{ marginTop: '12px' }}>
                  <label htmlFor="about-photo-caption" style={labelStyle}>
                    Chú thích ảnh Đại hội
                  </label>
                  <input
                    id="about-photo-caption"
                    type="text"
                    disabled={readOnly}
                    value={aboutForm.photoCaption}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, photoCaption: e.target.value }))}
                    style={inputStyle}
                    placeholder="Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một"
                  />
                </div>
              </div>

              <div>
                <div style={labelStyle}>Xem trước ảnh Đại hội</div>
                <div
                  style={{
                    height: '156px',
                    borderRadius: '8px',
                    border: '1px solid #DCE6F2',
                    background: '#F4F7FB',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {trimmedPhotoUrl && !isPhotoBroken ? (
                    <img
                      key={trimmedPhotoUrl}
                      src={trimmedPhotoUrl}
                      alt={aboutForm.photoCaption || 'Ảnh Đại hội'}
                      width="320"
                      height="156"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      onError={() => setBrokenPhotoUrl(trimmedPhotoUrl)}
                    />
                  ) : (
                    <div style={{ textAlign: 'center', color: '#475569', padding: '12px' }}>
                      <i
                        className={isPhotoBroken ? 'fa-solid fa-circle-exclamation' : 'fa-regular fa-image'}
                        style={{ fontSize: '22px', display: 'block', marginBottom: '6px', color: isPhotoBroken ? '#B91C1C' : '#475569' }}
                        aria-hidden="true"
                      />
                      <span style={{ fontSize: '12.5px' }}>
                        {isPhotoBroken ? 'Không tải được đường dẫn ảnh này' : 'Chưa có ảnh xem trước'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: 4 Facts */}
          <div style={{ paddingTop: '16px', borderTop: '1px solid #DCE6F2' }}>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#1E293B', marginBottom: '4px' }}>
              4 ô số liệu nổi bật
            </div>
            <p style={{ fontSize: '12.5px', color: '#475569', margin: '0 0 12px 0' }}>
              Hiển thị dạng lưới 4 cột tóm tắt dấu mốc và quy mô tổ chức Công đoàn Trường.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '10px' }}>
              {aboutForm.facts.map((fact, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px',
                    padding: '12px',
                    background: '#F4F7FB',
                    border: '1px solid #DCE6F2',
                    borderRadius: '8px'
                  }}
                >
                  <div>
                    <label htmlFor={`about-fact-val-${idx}`} style={{ ...labelStyle, fontSize: '12px' }}>
                      Ô #{idx + 1}: Giá trị
                    </label>
                    <input
                      id={`about-fact-val-${idx}`}
                      type="text"
                      disabled={readOnly}
                      value={fact.value}
                      onChange={(e) => updateAboutFact(idx, 'value', e.target.value)}
                      style={inputStyle}
                      placeholder="VD: 24/06/2009"
                    />
                  </div>
                  <div>
                    <label htmlFor={`about-fact-label-${idx}`} style={{ ...labelStyle, fontSize: '12px' }}>
                      Ô #{idx + 1}: Nhãn
                    </label>
                    <input
                      id={`about-fact-label-${idx}`}
                      type="text"
                      disabled={readOnly}
                      value={fact.label}
                      onChange={(e) => updateAboutFact(idx, 'label', e.target.value)}
                      style={inputStyle}
                      placeholder="VD: Ngày thành lập"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: 3 Content Paragraphs */}
          <div style={{ paddingTop: '16px', borderTop: '1px solid #DCE6F2', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#1E293B' }}>
              Nội dung giới thiệu chính (3 đoạn)
            </div>

            <div>
              <label htmlFor="about-intro" style={labelStyle}>
                Đoạn 1: Quá trình hình thành
              </label>
              <textarea
                id="about-intro"
                rows={4}
                disabled={readOnly}
                value={aboutForm.introParagraph}
                onChange={(e) => setAboutForm((prev) => ({ ...prev, introParagraph: e.target.value }))}
                style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
              />
            </div>

            <div>
              <label htmlFor="about-scale" style={labelStyle}>
                Đoạn 2: Quy mô và cơ cấu tổ chức
              </label>
              <textarea
                id="about-scale"
                rows={4}
                disabled={readOnly}
                value={aboutForm.scaleParagraph}
                onChange={(e) => setAboutForm((prev) => ({ ...prev, scaleParagraph: e.target.value }))}
                style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
              />
            </div>

            <div>
              <label htmlFor="about-mission" style={labelStyle}>
                Đoạn 3: Tôn chỉ và mục đích hoạt động
              </label>
              <textarea
                id="about-mission"
                rows={4}
                disabled={readOnly}
                value={aboutForm.missionParagraph}
                onChange={(e) => setAboutForm((prev) => ({ ...prev, missionParagraph: e.target.value }))}
                style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
              />
            </div>
          </div>

          {/* Section 4: Highlights */}
          <div style={{ paddingTop: '16px', borderTop: '1px solid #DCE6F2' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#1E293B' }}>
                  Danh sách Dấu ấn phong trào tiêu biểu
                </div>
                <p style={{ fontSize: '12.5px', color: '#475569', margin: '2px 0 0 0' }}>
                  Thêm, sửa hoặc gỡ các thành tích, khen thưởng tiêu biểu của Công đoàn Trường.
                </p>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={addAboutHighlight}
                  className="admin-btn admin-btn--secondary admin-btn--sm"
                >
                  <i className="fa-solid fa-plus" aria-hidden="true" />
                  <span>Thêm dấu ấn</span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {aboutForm.highlights.length === 0 ? (
                <div style={{ padding: '16px', background: '#F4F7FB', border: '1px dashed #94A3B8', borderRadius: '8px', fontSize: '12.5px', color: '#475569', textAlign: 'center' }}>
                  Chưa có mục dấu ấn phong trào nào. Nhấn &ldquo;Thêm dấu ấn&rdquo; để bổ sung.
                </div>
              ) : aboutForm.highlights.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                  <label
                    htmlFor={`about-highlight-${idx}`}
                    style={{
                      minWidth: '34px',
                      height: '38px',
                      borderRadius: '6px',
                      background: '#EAF2FB',
                      border: '1px solid #BFDBFE',
                      color: '#154E8A',
                      fontSize: '12px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-mono)',
                      fontVariantNumeric: 'tabular-nums',
                      margin: 0
                    }}
                  >
                    #{idx + 1}
                  </label>
                  <input
                    id={`about-highlight-${idx}`}
                    type="text"
                    disabled={readOnly}
                    aria-label={`Dấu ấn phong trào số ${idx + 1}`}
                    value={item}
                    onChange={(e) => updateAboutHighlight(idx, e.target.value)}
                    style={{ ...inputStyle, flex: 1 }}
                    placeholder="Nhập nội dung dấu ấn phong trào hoặc khen thưởng..."
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => removeAboutHighlight(idx)}
                      aria-label={`Xóa dấu ấn #${idx + 1}`}
                      className="admin-btn admin-btn--danger admin-btn--sm"
                      style={{ height: '38px' }}
                    >
                      Xóa
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Section 5: Motto Box */}
          <div style={{ paddingTop: '16px', borderTop: '1px solid #DCE6F2', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#1E293B' }}>
              Khung phương châm hành động
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '14px' }}>
              <div>
                <label htmlFor="about-motto-label" style={labelStyle}>
                  Nhãn khung phương châm
                </label>
                <input
                  id="about-motto-label"
                  type="text"
                  disabled={readOnly}
                  value={aboutForm.mottoLabel}
                  onChange={(e) => setAboutForm((prev) => ({ ...prev, mottoLabel: e.target.value }))}
                  style={inputStyle}
                  placeholder="Phương châm hành động nhiệm kỳ 2023 - 2028"
                />
              </div>
              <div>
                <label htmlFor="about-motto-quote" style={labelStyle}>
                  Khẩu hiệu trích dẫn
                </label>
                <input
                  id="about-motto-quote"
                  type="text"
                  disabled={readOnly}
                  value={aboutForm.mottoQuote}
                  onChange={(e) => setAboutForm((prev) => ({ ...prev, mottoQuote: e.target.value }))}
                  style={inputStyle}
                  placeholder="Đổi mới - Dân chủ - Đoàn kết - Phát triển"
                />
              </div>
            </div>

            <div>
              <label htmlFor="about-motto-sub" style={labelStyle}>
                Dòng mô tả phụ
              </label>
              <input
                id="about-motto-sub"
                type="text"
                disabled={readOnly}
                value={aboutForm.mottoSub}
                onChange={(e) => setAboutForm((prev) => ({ ...prev, mottoSub: e.target.value }))}
                style={inputStyle}
                placeholder="Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một."
              />
            </div>
          </div>

          {/* Footer Save Bar */}
          <div style={{ marginTop: '4px', paddingTop: '16px', borderTop: '1px solid #DCE6F2', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <span style={{ fontSize: '12.5px', color: '#475569' }}>
              Nội dung sau khi lưu sẽ được áp dụng ngay cho trang Giới thiệu công khai.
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
                disabled={savingAbout || readOnly || !settingsLoaded}
                className="admin-btn admin-btn--primary"
              >
                {savingAbout ? 'Đang lưu...' : 'Lưu nội dung Trang Giới thiệu'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
