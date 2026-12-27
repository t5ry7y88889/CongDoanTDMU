import React, { useState } from 'react';
import { notify } from '../../../utils/dialog';

function StatusBadge({ label, active }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '3px 8px',
        borderRadius: '4px',
        fontSize: '12px',
        fontWeight: '600',
        background: active ? '#F0FDF4' : '#F1F5F9',
        color: active ? '#166534' : '#475569',
        border: `1px solid ${active ? '#BBF7D0' : '#CBD5E1'}`
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '7px',
          height: '7px',
          borderRadius: '50%',
          background: active ? '#16A34A' : '#94A3B8'
        }}
      />
      <span>{label}: {active ? 'Sẵn sàng' : 'Chưa bật'}</span>
    </span>
  );
}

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

  if (!isOpen) return null;

  const geminiReady = Boolean(serverKeyInfo?.geminiAvailable || geminiKey?.trim());
  const groqReady = Boolean(serverKeyInfo?.groqAvailable || groqKey?.trim());
  const cfReady = Boolean(serverKeyInfo?.cloudflareImageAvailable || (cfAccountId?.trim() && cfApiToken?.trim()));
  const falReady = Boolean(serverKeyInfo?.falAvailable || falKey?.trim());

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div style={{ background: '#FFFFFF', borderRadius: '10px', width: '100%', maxWidth: '560px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
        <div style={{ padding: '14px 20px', background: '#0D3B6E', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '700' }}>
            <i className="fa-solid fa-sliders" style={{ color: '#A5C9F2' }} aria-hidden="true" />
            <span>Cấu Hình API Key AI Biên Tập &amp; Tạo Ảnh</span>
          </div>
          <button type="button" aria-label="Đóng hộp thoại" onClick={onClose} style={{ background: 'none', border: 'none', color: '#CBD5E1', fontSize: '18px', cursor: 'pointer', lineHeight: '1' }}>
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px', overflowY: 'auto' }}>
          {/* Live key status badges from /api/ai/key-status */}
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '6px', padding: '10px 12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#0D3B6E' }}>Trạng thái dịch vụ AI hiện tại</span>
              <button
                type="button"
                onClick={() => setShowKeys(!showKeys)}
                style={{ background: 'none', border: 'none', color: '#165699', fontSize: '12px', cursor: 'pointer', fontWeight: '700' }}
              >
                {showKeys ? 'Ẩn khóa' : 'Hiện khóa'}
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <StatusBadge label="Gemini" active={geminiReady} />
              <StatusBadge label="Groq" active={groqReady} />
              <StatusBadge label="Cloudflare FLUX" active={cfReady} />
              <StatusBadge label="fal.ai" active={falReady} />
            </div>
          </div>

          <div style={{ fontSize: '12px', color: '#166534', lineHeight: '1.5', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '10px 12px', borderRadius: '6px' }}>
            <strong>Khóa AI công vụ trên máy chủ:</strong> Có thể để trống các ô bên dưới nếu máy chủ đã cấu hình sẵn qua <code>.env</code>, hoặc nhập khóa riêng để ưu tiên dùng trong phiên làm việc này.
          </div>

          {/* Gemini Key */}
          <div>
            <label htmlFor="settings-gemini-key" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0D3B6E', marginBottom: '5px' }}>
              Google Gemini API Key (Vision &amp; Biên tập bài chuẩn):
            </label>
            <input
              id="settings-gemini-key"
              type={showKeys ? 'text' : 'password'}
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIzaSy..."
              style={{ width: '100%', padding: '8px 11px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', boxSizing: 'border-box', background: '#F8FAFC', color: '#182230' }}
            />
            <span style={{ fontSize: '12px', color: serverKeyInfo?.geminiAvailable ? '#166534' : '#475569', marginTop: '4px', display: 'block' }}>
              {serverKeyInfo?.geminiAvailable
                ? 'Máy chủ đã có sẵn Gemini API Key (.env).'
                : 'Chưa thấy Gemini API Key trên máy chủ. Nhập khóa cá nhân nếu cần dùng Gemini.'}
            </span>
          </div>

          {/* Groq Key */}
          <div>
            <label htmlFor="settings-groq-key" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0D3B6E', marginBottom: '5px' }}>
              Groq API Key (Mô hình biên tập nhanh):
            </label>
            <input
              id="settings-groq-key"
              type={showKeys ? 'text' : 'password'}
              value={groqKey}
              onChange={(e) => setGroqKey(e.target.value)}
              placeholder="gsk_..."
              style={{ width: '100%', padding: '8px 11px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', boxSizing: 'border-box', background: '#F8FAFC', color: '#182230' }}
            />
            <span style={{ fontSize: '12px', color: serverKeyInfo?.groqAvailable ? '#166534' : '#475569', marginTop: '4px', display: 'block' }}>
              {serverKeyInfo?.groqAvailable
                ? 'Máy chủ đã cấu hình sẵn Groq API Key (.env).'
                : 'Chưa phát hiện Groq API Key trên máy chủ. Nhập khóa cá nhân hoặc cấu hình .env.'}
            </span>
          </div>

          {/* Cloudflare Workers AI FLUX + fal.ai Section */}
          <div style={{ borderTop: '1px solid #E2E7EE', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#0D3B6E', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-solid fa-image" style={{ color: '#165699' }} aria-hidden="true" />
              <span>Tạo ảnh AI thật (Cloudflare Workers AI FLUX.1-schnell - Miễn phí 10k neurons/ngày)</span>
            </div>

            <div>
              <label htmlFor="settings-cf-account" style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                Cloudflare Account ID:
              </label>
              <input
                id="settings-cf-account"
                type="text"
                value={cfAccountId}
                onChange={(e) => setCfAccountId?.(e.target.value)}
                placeholder="VD: 8f3a1b2c4d5e6f7a8b9c0d1e2f3a4b5c"
                style={{ width: '100%', padding: '8px 11px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', boxSizing: 'border-box', background: '#F8FAFC', color: '#182230' }}
              />
            </div>

            <div>
              <label htmlFor="settings-cf-token" style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                Cloudflare API Token (quyền Workers AI Read/Run):
              </label>
              <input
                id="settings-cf-token"
                type={showKeys ? 'text' : 'password'}
                value={cfApiToken}
                onChange={(e) => setCfApiToken?.(e.target.value)}
                placeholder="Nhập Cloudflare API Token..."
                style={{ width: '100%', padding: '8px 11px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', boxSizing: 'border-box', background: '#F8FAFC', color: '#182230' }}
              />
            </div>

            <div>
              <label htmlFor="settings-fal-key" style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                fal.ai API Key (tùy chọn dự phòng):
              </label>
              <input
                id="settings-fal-key"
                type={showKeys ? 'text' : 'password'}
                value={falKey}
                onChange={(e) => setFalKey?.(e.target.value)}
                placeholder="Nhập fal.ai API Key nếu sử dụng..."
                style={{ width: '100%', padding: '8px 11px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', boxSizing: 'border-box', background: '#F8FAFC', color: '#182230' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: '6px', paddingTop: '10px', borderTop: '1px solid #E2E7EE' }}>
            <button
              type="button"
              onClick={() => {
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
              }}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#991B1B', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true" />
              <span>Dùng Khóa Mặc Định</span>
            </button>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={onClose}
                style={{ padding: '8px 14px', borderRadius: '6px', border: '1px solid #CBD3DE', background: '#F8FAFC', color: '#475569', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => onSave(geminiKey, groqKey, cfAccountId, cfApiToken, falKey)}
                style={{ padding: '8px 18px', borderRadius: '6px', border: 'none', background: '#0D3B6E', color: '#FFFFFF', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
              >
                Lưu Cấu Hình
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
