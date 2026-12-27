import React, { useEffect, useState } from 'react';
import { setAuthSession } from '../../utils/authFetch';

const DEMO_ACCOUNTS = [
  {
    name: 'Quản trị viên hệ thống',
    email: 'admin@tdmu.edu.vn',
    badge: 'Quản trị viên',
    badgeBg: '#ECFDF5',
    badgeColor: '#065F46'
  },
  {
    name: 'Biên tập viên tin bài',
    email: 'editor@tdmu.edu.vn',
    badge: 'Biên tập viên',
    badgeBg: '#F7F8FA',
    badgeColor: '#0B4F9C'
  },
  {
    name: 'Cộng tác viên truyền thông',
    email: 'contributor@tdmu.edu.vn',
    badge: 'Cộng tác viên',
    badgeBg: '#FFFBEB',
    badgeColor: '#B45309'
  }
];

export default function HopThoaiDangNhap({
  isOpen,
  onClose,
  currentUser,
  onLoginSuccess
}) {
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const performLogin = async (email, password) => {
    setLoginLoading(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      }).then((r) => r.json());

      if (res.success && res.user) {
        setAuthSession(res.token, res.user);
        onLoginSuccess?.(res.user);
        onClose?.();
      } else {
        setLoginError(res.error || res.message || 'Email hoặc mật khẩu không chính xác.');
      }
    } catch (err) {
      setLoginError('Không thể kết nối máy chủ xác thực: ' + err.message);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSelectAccountEmail = (email) => {
    setLoginEmail(email);
    setLoginPassword('');
    setLoginError('');
    setTimeout(() => {
      const pwEl = document.getElementById('switch-modal-password');
      if (pwEl) pwEl.focus();
    }, 0);
  };

  const handleCustomLogin = (e) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Vui lòng nhập đầy đủ email công vụ và mật khẩu.');
      return;
    }
    performLogin(loginEmail.trim(), loginPassword);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-switch-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        zIndex: 100000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '10px',
          width: '100%',
          maxWidth: '480px',
          boxShadow: '0 20px 44px rgba(15, 23, 42, 0.24)',
          border: '1px solid #CBD3DE',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <div
          style={{
            background: '#0B4F9C',
            padding: '16px 20px',
            color: '#FFFFFF',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '2px solid #9A4A12'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img
              width="34"
              height="34"
              src="/images/logo_cong_doan.png"
              alt="Logo Công đoàn TDMU"
              style={{ width: '34px', height: '34px', objectFit: 'contain' }}
              onError={(e) => { e.target.style.display = 'none'; }}
            />
            <div>
              <h2 id="auth-switch-modal-title" style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#FFFFFF' }}>
                Chuyển đổi phiên cán bộ
              </h2>
              <div style={{ fontSize: '12px', color: '#CBD3DE', marginTop: '2px' }}>
                Công đoàn Trường Đại học Thủ Dầu Một
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chuyển đổi phiên"
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: '6px',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              fontSize: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: '20px', maxHeight: '72vh', overflowY: 'auto' }}>
          <div style={{ marginBottom: '16px', background: '#F7F8FA', border: '1px solid #E2E7EE', borderRadius: '8px', padding: '12px' }}>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '8px' }}>
              Chọn nhanh email tài khoản (nhập mật khẩu bên dưới để xác thực):
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loginLoading}
                  onClick={() => handleSelectAccountEmail(acc.email)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #CBD3DE',
                    background: '#FFFFFF',
                    cursor: loginLoading ? 'not-allowed' : 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#0B4F9C' }}>{acc.name}</div>
                    <div style={{ fontSize: '12px', color: '#475569' }}>{acc.email}</div>
                  </div>
                  <span
                    style={{
                      background: acc.badgeBg,
                      color: acc.badgeColor,
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '700',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {acc.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {loginError && (
            <div
              role="alert"
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#B91C1C',
                padding: '9px 12px',
                borderRadius: '6px',
                fontSize: '12.5px',
                marginBottom: '14px'
              }}
            >
              {loginError}
            </div>
          )}

          <form onSubmit={handleCustomLogin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label htmlFor="switch-modal-email" style={{ fontSize: '12px', fontWeight: '700', color: '#1E293B', display: 'block', marginBottom: '5px' }}>
                Email công vụ
              </label>
              <input
                id="switch-modal-email"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="ten.canbo@tdmu.edu.vn"
                autoComplete="email"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  border: '1px solid #CBD3DE',
                  borderRadius: '6px',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  color: '#182230'
                }}
              />
            </div>

            <div>
              <label htmlFor="switch-modal-password" style={{ fontSize: '12px', fontWeight: '700', color: '#1E293B', display: 'block', marginBottom: '5px' }}>
                Mật khẩu
              </label>
              <input
                id="switch-modal-password"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Nhập mật khẩu tài khoản"
                autoComplete="current-password"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  border: '1px solid #CBD3DE',
                  borderRadius: '6px',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  color: '#182230'
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              style={{
                marginTop: '4px',
                padding: '10px 14px',
                borderRadius: '6px',
                border: 'none',
                background: '#0B4F9C',
                color: '#FFFFFF',
                fontWeight: '700',
                fontSize: '13px',
                cursor: loginLoading ? 'not-allowed' : 'pointer'
              }}
            >
              {loginLoading ? 'Đang xác thực...' : 'Đăng nhập phiên làm việc'}
            </button>
          </form>
        </div>

        <div
          style={{
            padding: '12px 20px',
            background: '#F7F8FA',
            borderTop: '1px solid #E2E7EE',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '12px',
            color: '#475569'
          }}
        >
          <div>
            Phiên hiện tại:{' '}
            <strong style={{ color: '#0B4F9C' }}>{currentUser?.ho_ten || 'Chưa xác thực'}</strong>
            {currentUser?.roleName ? ` (${currentUser.roleName})` : ''}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #CBD3DE',
              background: '#FFFFFF',
              color: '#334155',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '12px'
            }}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
