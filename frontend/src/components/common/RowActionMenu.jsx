import React, { useEffect, useRef, useState } from 'react';

/**
 * Progressive-disclosure action menu for Admin table rows and cards.
 * Uses fixed viewport positioning so menus are never clipped by overflow:hidden tables.
 */
export default function RowActionMenu({
  items = [],
  label = 'Thao tác khác',
  align = 'right'
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, openUp: false });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const visibleItems = items.filter((item) => item && !item.hidden);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e) => {
      if (
        btnRef.current && !btnRef.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);

    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  if (visibleItems.length === 0) return null;

  const toggleMenu = (e) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuWidth = 192;
      const estimatedHeight = visibleItems.length * 36 + 16;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
      const rawLeft = align === 'left' ? rect.left : rect.right - menuWidth;
      const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));
      const top = openUp ? Math.max(8, rect.top - estimatedHeight - 4) : rect.bottom + 4;
      setCoords({ top, left, openUp });
    }
    setOpen((v) => !v);
  };

  return (
    <div style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={toggleMenu}
        style={{
          width: '30px',
          height: '30px',
          borderRadius: '6px',
          border: '1px solid #CBD5E1',
          background: open ? '#EFF6FF' : '#FFFFFF',
          color: open ? '#002855' : '#475569',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          fontSize: '13px',
          flexShrink: 0
        }}
      >
        <i className="fa-solid fa-ellipsis" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: '192px',
            background: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: '8px',
            boxShadow: '0 10px 26px rgba(15, 23, 42, 0.16)',
            padding: '4px',
            zIndex: 10040,
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}
        >
          {visibleItems.map((item, idx) => {
            if (item.divider) {
              return <div key={`div-${idx}`} style={{ height: '1px', background: '#E2E8F0', margin: '3px 6px' }} />;
            }
            const textColor = item.danger ? '#B91C1C' : '#1E293B';
            const iconColor = item.danger ? '#B91C1C' : (item.iconColor || '#475569');
            const content = (
              <>
                {item.icon && <i className={item.icon} style={{ width: '15px', textAlign: 'center', color: iconColor }} aria-hidden="true" />}
                <span>{item.label}</span>
              </>
            );
            const commonStyle = {
              width: '100%',
              background: 'transparent',
              border: 'none',
              borderRadius: '5px',
              padding: '7px 9px',
              fontSize: '12.5px',
              fontWeight: item.danger ? '600' : '500',
              color: textColor,
              textAlign: 'left',
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              cursor: item.disabled ? 'not-allowed' : 'pointer',
              opacity: item.disabled ? 0.5 : 1,
              whiteSpace: 'nowrap'
            };

            if (item.href) {
              return (
                <a
                  key={item.label}
                  role="menuitem"
                  href={item.href}
                  target={item.external ? '_blank' : undefined}
                  rel={item.external ? 'noreferrer' : undefined}
                  style={commonStyle}
                  onClick={() => setOpen(false)}
                  onMouseEnter={(e) => { e.currentTarget.style.background = item.danger ? '#FEF2F2' : '#F1F5F9'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                >
                  {content}
                </a>
              );
            }

            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                style={commonStyle}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = item.danger ? '#FEF2F2' : '#F1F5F9'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
