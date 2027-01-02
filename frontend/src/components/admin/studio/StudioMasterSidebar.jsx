import React, { useEffect } from 'react';
import { ROLE_PERMISSIONS, navSections } from './studioHelpers';

export default function StudioMasterSidebar({
  sidebarCollapsed,
  onToggleCollapse,
  activeNav,
  onNavClick,
  currentUser,
  isMobile = false,
  mobileOpen = false,
  onCloseMobile
}) {
  useEffect(() => {
    if (!isMobile || !mobileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobile, mobileOpen, onCloseMobile]);

  if (isMobile && !mobileOpen) {
    return null;
  }

  const expanded = isMobile ? true : !sidebarCollapsed;
  const allowedIds = ROLE_PERMISSIONS[currentUser?.role?.toLowerCase()] || ROLE_PERMISSIONS.contributor;

  const visibleSections = navSections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((item) => allowedIds.includes(item.id))
    }))
    .filter((sec) => sec.items.length > 0);

  const handleSelectItem = (id) => {
    onNavClick(id);
    if (isMobile) onCloseMobile?.();
  };

  const sidebarContent = (
    <aside
      role={isMobile ? 'dialog' : undefined}
      aria-modal={isMobile ? 'true' : undefined}
      aria-label="Điều hướng quản trị Công đoàn TDMU"
      className={isMobile ? 'admin-sidebar-mobile' : undefined}
      style={{
        width: expanded ? '240px' : '64px',
        background: '#0F3D6E',
        color: '#F8FAFC',
        transition: 'width 0.18s ease',
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid rgba(255, 255, 255, 0.12)',
        zIndex: 100,
        flexShrink: 0,
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          height: '56px',
          padding: expanded ? '0 12px 0 14px' : '0 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: expanded ? 'space-between' : 'center',
          gap: '8px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <img
            src="/images/logo_cong_doan.png"
            alt="Logo Công đoàn TDMU"
            width="34"
            height="34"
            style={{ height: '34px', width: '34px', objectFit: 'contain', flexShrink: 0 }}
            onError={(e) => { e.target.style.display = 'none'; }}
          />
          {expanded && (
            <div style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>
              <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#FFFFFF', letterSpacing: '0.01em' }}>
                Công đoàn TDMU
              </div>
              <div style={{ fontSize: '12px', color: '#C7D9EE' }}>
                Hệ thống Truyền thông
              </div>
            </div>
          )}
        </div>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng menu điều hướng"
            style={{
              background: 'rgba(255, 255, 255, 0.14)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              color: '#FFFFFF',
              borderRadius: '6px',
              width: '44px',
              height: '44px',
              minWidth: '44px',
              minHeight: '44px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        ) : (
          expanded && typeof onToggleCollapse === 'function' && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={expanded}
              aria-label="Thu gọn thanh điều hướng"
              title="Thu gọn thanh điều hướng"
              style={{
                background: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#E2EDF9',
                borderRadius: '6px',
                width: '30px',
                height: '30px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <i className="fa-solid fa-angles-left" style={{ fontSize: '12px' }} aria-hidden="true" />
            </button>
          )
        )}
      </div>

      <nav style={{ flex: 1, overflowY: 'auto', padding: '10px 8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {visibleSections.map((sec, si) => (
          <div key={si} style={{ marginBottom: '6px' }}>
            {expanded && (
              <div
                style={{
                  fontFamily: 'var(--font-sans)',
                  fontSize: '12px',
                  fontWeight: '600',
                  color: '#B6CEE8',
                  padding: '8px 10px 4px',
                  lineHeight: 1.3
                }}
              >
                {sec.label}
              </div>
            )}
            {sec.items.map((item) => {
              const collapsed = !expanded;
              const canonicalNav = {
                schedule: 'articles',
                templates: 'documents',
                banners: 'settings',
                audits: 'users'
              }[activeNav] || activeNav;
              const isActive = canonicalNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItem(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  data-tip={collapsed ? item.label : undefined}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'transparent',
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    padding: collapsed ? '10px 0' : '9px 10px'
                  }}
                >
                  <i
                    className={item.icon}
                    aria-hidden="true"
                    style={{
                      color: isActive ? '#A5C9F2' : '#B6CEE8',
                      fontSize: collapsed ? '15px' : '13.5px',
                      width: collapsed ? '100%' : '18px',
                      textAlign: 'center',
                      flexShrink: 0
                    }}
                  />
                  {expanded && (
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div
        style={{
          padding: expanded ? '10px 14px' : '8px 6px',
          borderTop: '1px solid rgba(255, 255, 255, 0.12)',
          fontSize: '12px',
          color: '#C7D9EE',
          display: 'flex',
          justifyContent: expanded ? 'flex-start' : 'center',
          alignItems: 'center',
          gap: '8px'
        }}
      >
        {expanded ? (
          <span>Công đoàn ĐH Thủ Dầu Một</span>
        ) : (
          typeof onToggleCollapse === 'function' ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={expanded}
              aria-label="Mở rộng thanh điều hướng"
              title="Mở rộng thanh điều hướng"
              style={{
                background: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#E2EDF9',
                borderRadius: '6px',
                width: '36px',
                height: '36px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <i className="fa-solid fa-angles-right" style={{ fontSize: '12px' }} aria-hidden="true" />
            </button>
          ) : (
            <span>TDMU</span>
          )
        )}
      </div>
    </aside>
  );

  if (isMobile) {
    return (
      <>
        <button
          type="button"
          className="admin-mobile-backdrop"
          onClick={onCloseMobile}
          aria-label="Đóng thanh điều hướng"
          style={{ border: 'none', padding: 0 }}
        />
        {sidebarContent}
      </>
    );
  }

  return sidebarContent;
}
