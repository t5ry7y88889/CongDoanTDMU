import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearAuthSession, setAuthSession } from '../../utils/authFetch';
import { getRoleLabel } from './studio/studioHelpers';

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
    badgeBg: '#EAF2FB',
    badgeColor: '#154E8A'
  },
  {
    name: 'Cộng tác viên truyền thông',
    email: 'contributor@tdmu.edu.vn',
    badge: 'Cộng tác viên',
    badgeBg: '#F1F5F9',
    badgeColor: '#334155'
  }
];

export default function HopThoaiDangNhap({
  isOpen,
  onClose,
  currentUser,
  onLoginSuccess,
  onLogout
}) {
  const navigate = useNavigate();
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const showDemoAccounts = Boolean(import.meta.env?.DEV);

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

  const handleLogoutCurrent = async () => {
    if (logoutLoading) return;
    setLogoutLoading(true);
    try {
      if (typeof onLogout === 'function') {
        onClose?.();
        await onLogout();
      } else {
        try {
          await fetch('/api/auth/logout', { method: 'POST' });
        } catch {
          // best-effort logout
        }
        clearAuthSession();
        onClose?.();
        navigate('/dang-nhap', { replace: true });
      }
    } finally {
      setLogoutLoading(false);
    }
  };

  const currentRoleLabel = currentUser?.roleName || getRoleLabel(currentUser?.role, '');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-switch-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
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
            background: '#0F3D6E',
            padding: '14px 18px',
            color: '#FFFFFF',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.16)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <img
              width="34"
              height="34"
              src="/images/logo_cong_doan.png"
              alt="Logo Công đoàn TDMU"
              style={{ width: '34px', height: '34px', objectFit: 'contain', flexShrink: 0 }}
              onError={(e) => { e.target.style.display = 'none'; }}
            />
            <div style={{ minWidth: 0 }}>
              <h2 id="auth-switch-modal-title" style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#FFFFFF' }}>
                Chuyển đổi phiên cán bộ
              </h2>
              <div style={{ fontSize: '12px', color: '#C7D9EE', marginTop: '2px' }}>
                Công đoàn Trường Đại học Thủ Dầu Một
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chuyển đổi phiên"
            style={{
              background: 'rgba(255, 255, 255, 0.14)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              color: '#FFFFFF',
              borderRadius: '6px',
              width: '44px',
              height: '44px',
              minWidth: '44px',
              minHeight: '44px',
              cursor: 'pointer',
              fontSize: '15px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: '20px', maxHeight: '72vh', overflowY: 'auto' }}>
          {showDemoAccounts && (
            <div style={{ marginBottom: '16px', background: '#F7F8FA', border: '1px solid #E2E7EE', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '8px' }}>
                Chọn nhanh email tài khoản thử nghiệm (nhập mật khẩu bên dưới):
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
                      <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#154E8A' }}>{acc.name}</div>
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
          )}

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
                minHeight: '42px',
                borderRadius: '6px',
                border: 'none',
                background: '#0F3D6E',
                color: '#FFFFFF',
                fontWeight: '700',
                fontSize: '13px',
                cursor: loginLoading ? 'not-allowed' : 'pointer'
              }}
            >
              {loginLoading ? 'Đang xác thực...' : 'Đăng nhập phiên làm việc'}
            </button>
          </form>

          {currentUser && (
            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #E2E7EE' }}>
              <button
                type="button"
                disabled={logoutLoading}
                onClick={handleLogoutCurrent}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  minHeight: '42px',
                  borderRadius: '6px',
                  border: '1px solid #FECACA',
                  background: '#FEF2F2',
                  color: '#B91C1C',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: logoutLoading ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                <i className="fa-solid fa-right-from-bracket" aria-hidden="true" />
                <span>{logoutLoading ? 'Đang đăng xuất...' : 'Đăng xuất tài khoản hiện tại'}</span>
              </button>
            </div>
          )}
        </div>

        <div
          style={{
            padding: '12px 20px',
            background: '#F7F8FA',
            borderTop: '1px solid #E2E7EE',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            fontSize: '12px',
            color: '#475569'
          }}
        >
          <div style={{ minWidth: 0 }}>
            Phiên hiện tại:{' '}
            <strong style={{ color: '#154E8A' }}>{currentUser?.ho_ten || 'Chưa xác thực'}</strong>
            {currentRoleLabel ? ` (${currentRoleLabel})` : ''}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '7px 14px',
              minHeight: '36px',
              borderRadius: '6px',
              border: '1px solid #CBD3DE',
              background: '#FFFFFF',
              color: '#334155',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '12px',
              flexShrink: 0
            }}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
