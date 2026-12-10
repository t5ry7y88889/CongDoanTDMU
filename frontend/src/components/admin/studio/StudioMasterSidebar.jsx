import React from 'react';
import { ROLE_PERMISSIONS, navSections } from './studioHelpers';

export default function StudioMasterSidebar({
  sidebarCollapsed,
  sidebarHovered,
  onHoverChange,
  activeNav,
  onNavClick,
  currentUser
}) {
  const expanded = !sidebarCollapsed || sidebarHovered;
  const allowedIds = ROLE_PERMISSIONS[currentUser?.role?.toLowerCase()] || ROLE_PERMISSIONS.admin;

  const visibleSections = navSections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((item) => allowedIds.includes(item.id))
    }))
    .filter((sec) => sec.items.length > 0);

  return (
    <aside
      aria-label="Điều hướng quản trị Công đoàn TDMU"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      style={{
        width: expanded ? '236px' : '64px',
        background: '#002855',
        color: '#FFF',
        transition: 'width 0.2s ease',
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid rgba(255,255,255,0.08)',
        zIndex: 100,
        flexShrink: 0,
        overflow: 'hidden'
      }}
    >
      <div style={{ height: '54px', padding: '0 14px', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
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
            <div style={{ fontSize: '13px', fontWeight: '800', color: '#FFFFFF', letterSpacing: '0.2px' }}>CÔNG ĐOÀN TDMU</div>
            <div style={{ fontSize: '10px', color: '#CBD5E1' }}>Hệ thống Truyền thông</div>
          </div>
        )}
      </div>

      <nav style={{ flex: 1, overflowY: 'auto', padding: '10px 8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {visibleSections.map((sec, si) => (
          <div key={si} style={{ marginBottom: '4px' }}>
            {expanded && (
              <div style={{ fontSize: '10px', fontWeight: '700', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.6px', padding: '8px 10px 4px' }}>
                {sec.label}
              </div>
            )}
            {sec.items.map((item) => {
              const collapsed = !expanded;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavClick(item.id)}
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
                      color: isActive ? '#FCD34D' : '#CBD5E1',
                      fontSize: collapsed ? '15px' : '13.5px',
                      width: collapsed ? '100%' : '18px',
                      textAlign: 'center',
                      flexShrink: 0
                    }}
                  />
                  {expanded && (
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div style={{ padding: '10px 14px', borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: '10.5px', color: '#94A3B8', display: 'flex', justifyContent: expanded ? 'space-between' : 'center', alignItems: 'center' }}>
        {expanded && <span>TDMU CMS v2.0</span>}
        <span style={{ color: '#CBD5E1', fontSize: '10px', fontWeight: '600' }} title="Hệ thống sẵn sàng">
          {expanded ? 'Đang hoạt động' : 'v2'}
        </span>
      </div>
    </aside>
  );
}
