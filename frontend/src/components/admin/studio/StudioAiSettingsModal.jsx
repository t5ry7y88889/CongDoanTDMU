import React, { useState } from 'react';
import { notify } from '../../../utils/dialog';

export default function StudioAiSettingsModal({
  isOpen,
  onClose,
  geminiKey,
  setGeminiKey,
  groqKey,
  setGroqKey,
  serverKeyInfo,
  onSave
}) {
  const [showKeys, setShowKeys] = useState(false);

  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '520px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2), 0 10px 10px -5px rgba(0,0,0,0.1)', overflow: 'hidden', border: '1px solid #E2E8F0' }}>
        <div style={{ padding: '16px 20px', background: 'linear-gradient(135deg,#002855,#001A38)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '800' }}>
            <i className="fa-solid fa-sliders" style={{ color: '#38BDF8' }} />
            <span>Cấu Hình API Key AI Vision &amp; Biên Tập Tin Bài</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94A3B8', fontSize: '18px', cursor: 'pointer', lineHeight: '1' }}>✕</button>
        </div>
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: '12px', color: '#166534', lineHeight: '1.5', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '10px 12px', borderRadius: '8px' }}>
            🟢 <strong>Máy chủ đã cấu hình sẵn Khóa AI công vụ:</strong> Hệ thống đã kích hoạt sẵn <strong>Google Gemini Flash</strong> (Vision &amp; Đa kênh) và <strong>Groq Qwen 27B</strong>. Bạn có thể <strong>để trống 2 ô bên dưới</strong> để sử dụng khóa mặc định của trường, hoặc nhập khóa riêng nếu muốn.
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ fontSize: '12px', fontWeight: '700', color: '#002855' }}>
                🔑 Google Gemini API Key (Vision &amp; Viết Bài Chuẩn):
              </label>
              <button
                type="button"
                onClick={() => setShowKeys(!showKeys)}
                style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '11px', cursor: 'pointer', fontWeight: '700' }}
              >
                {showKeys ? '🙈 Ẩn Khóa' : '👁️ Hiện Khóa'}
              </button>
            </div>
            <input
              type={showKeys ? 'text' : 'password'}
              value={geminiKey}
              onChange={e => setGeminiKey(e.target.value)}
              placeholder="AIzaSy..."
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #CBD5E1', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', outline: 'none', boxSizing: 'border-box', background: '#F8FAFC' }}
            />
            <span style={{ fontSize: '10.5px', color: '#16A34A', marginTop: '4px', display: 'block', fontWeight: '600' }}>✓ Đã tự động điền khóa chuẩn Google Gemini Flash của hệ thống.</span>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#002855', marginBottom: '6px' }}>
              ⚡ Groq API Key (Dự phòng siêu tốc Qwen 27B):
            </label>
            <input
              type={showKeys ? 'text' : 'password'}
              value={groqKey}
              onChange={e => setGroqKey(e.target.value)}
              placeholder="gsk_..."
              style={{ width: '100%', padding: '9px 12px', border: '1.5px solid #CBD5E1', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', outline: 'none', boxSizing: 'border-box', background: '#F8FAFC' }}
            />
            <span style={{ fontSize: '10.5px', color: '#16A34A', marginTop: '4px', display: 'block', fontWeight: '600' }}>
              {serverKeyInfo?.groqAvailable
                ? '✓ Hệ thống máy chủ đã cấu hình sẵn Groq API Key bảo mật (.env). Chỉ cần nhập nếu muốn dùng khóa cá nhân.'
                : 'Chưa phát hiện Groq API Key trên máy chủ. Vui lòng nhập khóa cá nhân hoặc cấu hình .env.'}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('gemini_api_key');
                localStorage.removeItem('groq_api_key');
                localStorage.removeItem('gemini_custom_api_key');
                localStorage.removeItem('groq_custom_api_key');
                setGeminiKey('');
                setGroqKey('');
                notify('Đã khôi phục! Hệ thống sẽ dùng khóa AI mặc định từ máy chủ (.env).');
              }}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#DC2626', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <i className="fa-solid fa-rotate-left" /> Dùng Khóa Mặc Định
            </button>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={onClose} style={{ padding: '8px 14px', borderRadius: '6px', border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#475569', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>Hủy</button>
              <button onClick={() => onSave(geminiKey, groqKey)} style={{ padding: '8px 18px', borderRadius: '6px', border: 'none', background: 'linear-gradient(135deg,#002855,#2563EB)', color: 'white', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>💾 Lưu Cấu Hình</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
