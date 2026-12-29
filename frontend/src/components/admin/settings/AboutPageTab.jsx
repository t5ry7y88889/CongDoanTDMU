import React, { useState } from 'react';
import { notify, confirmAction } from '../../../utils/dialog';
import { invalidateSiteSettingsCache } from '../../../utils/siteSettingsCache';
import { DEFAULT_ABOUT_PAGE, parseAboutPageJson } from './siteSettingsDefaults';
import { inputStyle, labelStyle } from './formStyles';
import useImageUpload from './useImageUpload';

export default function AboutPageTab({ aboutForm, setAboutForm, setSiteSettings }) {
  const [savingAbout, setSavingAbout] = useState(false);
  const { uploadingField, handleQuickImageUpload } = useImageUpload();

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

  return (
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
  );
}
