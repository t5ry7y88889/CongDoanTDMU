import React, { useState } from 'react';
import { notify } from '../../../utils/dialog';
import AdminModal from '../common/AdminModal';
import AdminStatusBadge from '../common/AdminStatusBadge';

export default function StudioAiSettingsModal({
  isOpen,
  onClose,
  geminiKey,
  setGeminiKey,
  groqKey,
  setGroqKey,
  cfAccountId = '',
  setCfAccountId,
  cfApiToken = '',
  setCfApiToken,
  falKey = '',
  setFalKey,
  serverKeyInfo,
  onSave
}) {
  const [showKeys, setShowKeys] = useState(false);

  const geminiReady = Boolean(serverKeyInfo?.geminiAvailable || geminiKey?.trim());
  const groqReady = Boolean(serverKeyInfo?.groqAvailable || groqKey?.trim());
  const cfReady = Boolean(serverKeyInfo?.cloudflareImageAvailable || (cfAccountId?.trim() && cfApiToken?.trim()));
  const falReady = Boolean(serverKeyInfo?.falAvailable || falKey?.trim());

  const handleResetDefaults = () => {
    localStorage.removeItem('gemini_api_key');
    localStorage.removeItem('groq_api_key');
    localStorage.removeItem('gemini_custom_api_key');
    localStorage.removeItem('groq_custom_api_key');
    localStorage.removeItem('tdmu_cf_account_id');
    localStorage.removeItem('tdmu_cf_api_token');
    localStorage.removeItem('tdmu_fal_key');
    setGeminiKey('');
    setGroqKey('');
    setCfAccountId?.('');
    setCfApiToken?.('');
    setFalKey?.('');
    notify('Đã khôi phục khóa mặc định từ cấu hình máy chủ (.env).');
  };

  const footer = (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <button
        type="button"
        onClick={handleResetDefaults}
        className="admin-btn admin-btn--danger"
      >
        <i className="fa-solid fa-rotate-left" aria-hidden="true" />
        <span>Dùng khóa mặc định</span>
      </button>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" onClick={onClose} className="admin-btn admin-btn--secondary">
          Hủy
        </button>
        <button
          type="button"
          onClick={() => onSave(geminiKey, groqKey, cfAccountId, cfApiToken, falKey)}
          className="admin-btn admin-btn--primary"
        >
          Lưu cấu hình
        </button>
      </div>
    </div>
  );

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title="Cấu hình khóa API AI biên tập và tạo ảnh"
      subtitle="Quản lý khóa dịch vụ biên tập, kiểm chứng và tạo ảnh minh họa trong phiên làm việc."
      width={560}
      footer={footer}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E' }}>
              Trạng thái dịch vụ AI hiện tại
            </span>
            <button
              type="button"
              onClick={() => setShowKeys((v) => !v)}
              style={{ background: 'none', border: 'none', color: '#154E8A', fontSize: '12px', cursor: 'pointer', fontWeight: 700, padding: 0 }}
            >
              {showKeys ? 'Ẩn khóa' : 'Hiện khóa'}
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <AdminStatusBadge tone={geminiReady ? 'success' : 'neutral'}>
              Gemini: {geminiReady ? 'Sẵn sàng' : 'Chưa bật'}
            </AdminStatusBadge>
            <AdminStatusBadge tone={groqReady ? 'success' : 'neutral'}>
              Groq: {groqReady ? 'Sẵn sàng' : 'Chưa bật'}
            </AdminStatusBadge>
            <AdminStatusBadge tone={cfReady ? 'success' : 'neutral'}>
              Cloudflare FLUX: {cfReady ? 'Sẵn sàng' : 'Chưa bật'}
            </AdminStatusBadge>
            <AdminStatusBadge tone={falReady ? 'success' : 'neutral'}>
              fal.ai: {falReady ? 'Sẵn sàng' : 'Chưa bật'}
            </AdminStatusBadge>
          </div>
        </div>

        <div style={{ fontSize: '12px', color: '#15803D', lineHeight: 1.5, background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '10px 12px', borderRadius: '6px' }}>
          <strong>Khóa AI công vụ trên máy chủ:</strong> Có thể để trống các ô bên dưới nếu máy chủ đã cấu hình sẵn qua <code>.env</code>, hoặc nhập khóa riêng để ưu tiên dùng trong phiên làm việc này.
        </div>

        <div className="admin-field">
          <label htmlFor="settings-gemini-key" className="admin-label">
            Google Gemini API Key (phân tích ảnh và biên tập bài)
          </label>
          <input
            id="settings-gemini-key"
            type={showKeys ? 'text' : 'password'}
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            placeholder="AIzaSy..."
            className="admin-input"
            style={{ fontFamily: 'var(--font-mono, monospace)' }}
          />
          <p className="admin-help" style={{ color: serverKeyInfo?.geminiAvailable ? '#15803D' : '#526277' }}>
            {serverKeyInfo?.geminiAvailable
              ? 'Máy chủ đã có sẵn Gemini API Key (.env).'
              : 'Chưa thấy Gemini API Key trên máy chủ. Nhập khóa cá nhân nếu cần dùng Gemini.'}
          </p>
        </div>

        <div className="admin-field">
          <label htmlFor="settings-groq-key" className="admin-label">
            Groq API Key (mô hình biên tập nhanh)
          </label>
          <input
            id="settings-groq-key"
            type={showKeys ? 'text' : 'password'}
            value={groqKey}
            onChange={(e) => setGroqKey(e.target.value)}
            placeholder="gsk_..."
            className="admin-input"
            style={{ fontFamily: 'var(--font-mono, monospace)' }}
          />
          <p className="admin-help" style={{ color: serverKeyInfo?.groqAvailable ? '#15803D' : '#526277' }}>
            {serverKeyInfo?.groqAvailable
              ? 'Máy chủ đã cấu hình sẵn Groq API Key (.env).'
              : 'Chưa phát hiện Groq API Key trên máy chủ. Nhập khóa cá nhân hoặc cấu hình .env.'}
          </p>
        </div>

        <div style={{ borderTop: '1px solid #DCE6F2', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F3D6E', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-image" style={{ color: '#154E8A' }} aria-hidden="true" />
            <span>Tạo ảnh minh họa (Cloudflare Workers AI FLUX.1-schnell)</span>
          </div>

          <div className="admin-field">
            <label htmlFor="settings-cf-account" className="admin-label">
              Cloudflare Account ID
            </label>
            <input
              id="settings-cf-account"
              type="text"
              value={cfAccountId}
              onChange={(e) => setCfAccountId?.(e.target.value)}
              placeholder="VD: 8f3a1b2c4d5e6f7a8b9c0d1e2f3a4b5c"
              className="admin-input"
              style={{ fontFamily: 'var(--font-mono, monospace)' }}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="settings-cf-token" className="admin-label">
              Cloudflare API Token (quyền Workers AI Read/Run)
            </label>
            <input
              id="settings-cf-token"
              type={showKeys ? 'text' : 'password'}
              value={cfApiToken}
              onChange={(e) => setCfApiToken?.(e.target.value)}
              placeholder="Nhập Cloudflare API Token..."
              className="admin-input"
              style={{ fontFamily: 'var(--font-mono, monospace)' }}
            />
          </div>

          <div className="admin-field">
            <label htmlFor="settings-fal-key" className="admin-label">
              fal.ai API Key (tùy chọn dự phòng)
            </label>
            <input
              id="settings-fal-key"
              type={showKeys ? 'text' : 'password'}
              value={falKey}
              onChange={(e) => setFalKey?.(e.target.value)}
              placeholder="Nhập fal.ai API Key nếu sử dụng..."
              className="admin-input"
              style={{ fontFamily: 'var(--font-mono, monospace)' }}
            />
          </div>
        </div>
      </div>
    </AdminModal>
  );
}
