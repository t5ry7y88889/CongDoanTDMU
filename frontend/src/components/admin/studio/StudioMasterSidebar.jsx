import React, { useEffect } from 'react';
import { ROLE_PERMISSIONS, navSections } from './studioHelpers';

export default function StudioMasterSidebar({
  sidebarCollapsed,
  sidebarHovered,
  onHoverChange,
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

  const expanded = isMobile ? true : (!sidebarCollapsed || sidebarHovered);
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
      onMouseEnter={!isMobile ? () => onHoverChange(true) : undefined}
      onMouseLeave={!isMobile ? () => onHoverChange(false) : undefined}
      style={{
        width: expanded ? '238px' : '64px',
        background: '#0F253E',
        color: '#F8FAFC',
        transition: 'width 0.18s ease',
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid rgba(147, 197, 253, 0.16)',
        zIndex: 100,
        flexShrink: 0,
        overflow: 'hidden'
      }}
    >
      <div style={{ height: '54px', padding: '0 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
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
              <div style={{ fontSize: '13px', fontWeight: '600', color: '#FFFFFF', letterSpacing: '0.2px' }}>CÔNG ĐOÀN TDMU</div>
              <div style={{ fontSize: '12px', color: '#CBD3DE' }}>Hệ thống Truyền thông</div>
            </div>
          )}
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng menu điều hướng"
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: '6px',
              width: '36px',
              height: '36px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav style={{ flex: 1, overflowY: 'auto', padding: '10px 8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {visibleSections.map((sec, si) => (
          <div key={si} style={{ marginBottom: '4px' }}>
            {expanded && (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: '500', color: '#94A3B8', letterSpacing: '0.07em', padding: '10px 10px 4px' }}>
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
                      color: isActive ? '#A5C9F2' : '#94A3B8',
                      fontSize: collapsed ? '15px' : '13.5px',
                      width: collapsed ? '100%' : '18px',
                      textAlign: 'center',
                      flexShrink: 0
                    }}
                  />
                  {expanded && (
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div style={{ padding: '10px 14px', borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: '12px', color: '#CBD3DE', display: 'flex', justifyContent: expanded ? 'flex-start' : 'center', alignItems: 'center' }}>
        <span>{expanded ? 'TDMU CMS · v2.0' : 'v2'}</span>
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
