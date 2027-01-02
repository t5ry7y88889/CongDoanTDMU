import React from 'react';
import { Link } from 'react-router-dom';
import HopThoaiDangNhap from '../HopThoaiDangNhap.modal';
import { getRoleLabel } from './studioHelpers';

export default function StudioRestrictedAccess({
  currentUser,
  authModalOpen,
  setAuthModalOpen,
  onLoginSuccess,
  onLogout
}) {
  const roleDisplay = getRoleLabel(currentUser?.role, currentUser?.role || 'Đoàn viên cơ sở');

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#F7F8FA',
        padding: '24px',
        fontFamily: "var(--font-sans, 'Be Vietnam Pro', system-ui, sans-serif)"
      }}
    >
      <div
        style={{
          maxWidth: '520px',
          width: '100%',
          background: '#FFFFFF',
          borderRadius: '10px',
          padding: '32px',
          textAlign: 'center',
          border: '1px solid #E2E7EE'
        }}
      >
        <div
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '8px',
            background: '#FEF2F2',
            color: '#B91C1C',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            fontSize: '24px'
          }}
        >
          <i className="fa-solid fa-shield-halved" aria-hidden="true" />
        </div>
        <h1
          style={{
            fontFamily: "var(--font-editorial, 'Be Vietnam Pro', system-ui, sans-serif)",
            fontSize: '20px',
            fontWeight: '700',
            color: '#182230',
            margin: '0 0 10px 0'
          }}
        >
          Khu Vực Hạn Chế Quyền Truy Cập
        </h1>
        <div
          style={{
            display: 'inline-block',
            background: '#EAF2FB',
            color: '#154E8A',
            padding: '4px 12px',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: '700',
            marginBottom: '14px'
          }}
        >
          Vai trò hiện tại: {roleDisplay}
        </div>
        <p style={{ fontSize: '13.5px', color: '#475569', lineHeight: '1.6', margin: '0 0 22px 0' }}>
          Tài khoản <strong>{currentUser?.ho_ten || currentUser?.email || 'Đoàn viên'}</strong> không có quyền quản trị hoặc biên tập trong Phòng Biên tập Studio. Vui lòng quay lại Cổng thông tin đoàn viên hoặc đăng nhập bằng tài khoản Cán bộ có thẩm quyền.
        </p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/" className="action-btn studio-btn-primary" style={{ textDecoration: 'none' }}>
            <i className="fa-solid fa-house" aria-hidden="true" /> Về Cổng thông tin
          </Link>
          <Link to="/ho-so" className="action-btn studio-btn-secondary" style={{ textDecoration: 'none' }}>
            <i className="fa-solid fa-id-card" aria-hidden="true" /> Hồ sơ cá nhân
          </Link>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="action-btn studio-btn-secondary"
          >
            <i className="fa-solid fa-arrow-right-to-bracket" aria-hidden="true" /> Đổi tài khoản cán bộ
          </button>
        </div>
      </div>

      {authModalOpen && (
        <HopThoaiDangNhap
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          currentUser={currentUser}
          onLoginSuccess={onLoginSuccess}
          onLogout={onLogout}
        />
      )}
    </main>
  );
}
