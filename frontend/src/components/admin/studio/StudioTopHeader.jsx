import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearAuthSession } from '../../../utils/authFetch';
import { getRoleLabel, navTitles } from './studioHelpers';

export default function StudioTopHeader({
  activeNav,
  sidebarCollapsed,
  onToggleSidebar,
  draftsOpen,
  onToggleDrafts,
  draftsCount,
  isSaving,
  isArticleEmpty = false,
  lastSaveTime,
  onNewArticle,
  onExportWord,
  onExportPdf,
  onOpenSettings,
  onSaveDraft,
  onSubmitForReview,
  activeArticleStatus,
  onOpenCreator,
  currentUser,
  onOpenAuthModal,
  onLogout,
  copilotOpen = false,
  onToggleCopilot
}) {
  const navigate = useNavigate();
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isCompactMobile, setIsCompactMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));

  const actionsWrapRef = useRef(null);
  const accountWrapRef = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e) => setIsCompactMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!actionsMenuOpen && !accountMenuOpen) return;
    const handleOutside = (e) => {
      if (actionsMenuOpen && actionsWrapRef.current && !actionsWrapRef.current.contains(e.target)) {
        setActionsMenuOpen(false);
      }
      if (accountMenuOpen && accountWrapRef.current && !accountWrapRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setActionsMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [actionsMenuOpen, accountMenuOpen]);

  const roleLabel = getRoleLabel(currentUser?.role, 'Cộng tác viên');
  const displayName = currentUser?.ho_ten || currentUser?.name || 'Cán bộ TDMU';
  const avatarInitials = displayName.trim().split(/\s+/).slice(-1)[0].slice(0, 2).toUpperCase() || 'CB';

  const runMenuAction = (fn) => {
    setActionsMenuOpen(false);
    setAccountMenuOpen(false);
    fn?.();
  };

  const handleLogoutClick = async () => {
    if (loggingOut) return;
    setAccountMenuOpen(false);
    setActionsMenuOpen(false);
    setLoggingOut(true);
    try {
      if (typeof onLogout === 'function') {
        await onLogout();
      } else {
        try {
          await fetch('/api/auth/logout', { method: 'POST' });
        } catch {
          // best-effort logout
        }
        clearAuthSession();
        navigate('/dang-nhap', { replace: true });
      }
    } finally {
      setLoggingOut(false);
    }
  };

  const isStudio = activeNav === 'ai-creator';
  const submitLabel = activeArticleStatus === 'requires_revision' ? 'Gửi lại duyệt' : 'Gửi chờ duyệt';

  return (
    <header
      className="top-studio-header"
      style={{
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        padding: isCompactMobile ? '6px 10px' : undefined,
        gap: isCompactMobile ? '6px' : undefined
      }}
    >
      <div
        className="header-left-cluster"
        style={{
          minWidth: 0,
          flex: '1 1 auto',
          gap: isCompactMobile ? '6px' : '10px',
          overflow: 'hidden'
        }}
      >
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-expanded={!sidebarCollapsed}
          aria-label="Thu gọn hoặc mở rộng thanh điều hướng"
          className="studio-icon-btn"
          title="Thu gọn / Mở rộng danh mục"
          style={{
            position: 'relative',
            zIndex: 2,
            flexShrink: 0,
            ...(isCompactMobile ? { width: '44px', height: '44px', minWidth: '44px', minHeight: '44px' } : {})
          }}
        >
          <i className="fa-solid fa-bars" aria-hidden="true" />
        </button>

        {(!isCompactMobile || !isStudio) && (
          <div className="header-breadcrumb" style={{ minWidth: 0, flex: '1 1 auto' }}>
            <strong
              style={{
                color: '#182230',
                fontSize: '13.5px',
                fontWeight: '600',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block'
              }}
            >
              {navTitles[activeNav] || 'Soạn thảo & biên tập'}
            </strong>
          </div>
        )}

        {isStudio && (
          <button
            type="button"
            onClick={onToggleDrafts}
            aria-expanded={draftsOpen}
            className={`studio-subtle-btn ${draftsOpen ? 'is-active' : ''}`}
            title="Mở / đóng tủ bản thảo"
            style={
              isCompactMobile
                ? {
                    minHeight: '44px',
                    height: '44px',
                    padding: '0 10px',
                    fontSize: '12px',
                    flexShrink: 0
                  }
                : undefined
            }
          >
            <i className="fa-solid fa-box-archive" aria-hidden="true" />
            <span>{isCompactMobile ? `Bản thảo (${draftsCount})` : `Tủ bản thảo (${draftsCount})`}</span>
          </button>
        )}
      </div>

      <div
        className="header-action-cluster"
        style={{
          flexShrink: 0,
          gap: isCompactMobile ? '6px' : '8px'
        }}
      >
        {isStudio ? (
          <>
            {!isCompactMobile && (isSaving || lastSaveTime) && (
              <span className="header-save-status" aria-live="polite">
                {isSaving ? 'Đang lưu...' : `Đã lưu ${lastSaveTime}`}
              </span>
            )}

            <button
              type="button"
              onClick={onSaveDraft}
              disabled={isSaving || isArticleEmpty}
              className="action-btn studio-btn-secondary"
              aria-label={isSaving ? 'Đang lưu bản thảo' : 'Lưu bản thảo hiện tại'}
              title={isArticleEmpty ? 'Chưa có tiêu đề hoặc nội dung bài viết để lưu nháp' : 'Lưu bản thảo hiện tại'}
              style={
                isCompactMobile
                  ? {
                      minWidth: '44px',
                      minHeight: '44px',
                      height: '44px',
                      padding: '0 10px',
                      fontSize: '12px'
                    }
                  : undefined
              }
            >
              <i className="fa-regular fa-floppy-disk" aria-hidden="true" />
              <span>{isCompactMobile ? (isSaving ? 'Lưu...' : 'Lưu') : (isSaving ? 'Đang lưu' : 'Lưu nháp')}</span>
            </button>

            {!isCompactMobile && (
              <button
                type="button"
                onClick={onSubmitForReview}
                disabled={isSaving || isArticleEmpty}
                className={`action-btn ${activeArticleStatus === 'requires_revision' ? 'studio-btn-danger' : 'studio-btn-primary'}`}
                title={isArticleEmpty ? 'Vui lòng soạn tiêu đề và nội dung bài viết trước khi gửi duyệt' : 'Gửi bài viết vào danh sách chờ Ban Biên Tập thẩm định'}
              >
                <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                <span>{submitLabel}</span>
              </button>
            )}

            <div ref={actionsWrapRef} style={{ position: 'relative' }}>
              <button
                type="button"
                id="btn-studio-more-actions"
                aria-haspopup="menu"
                aria-expanded={actionsMenuOpen}
                aria-label="Thêm tác vụ biên tập"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setActionsMenuOpen((v) => !v);
                }}
                className="action-btn studio-btn-secondary"
                title="Thêm tác vụ: Gửi duyệt, Trợ lý biên tập, Bài mới, Xuất Word/PDF"
                style={
                  isCompactMobile
                    ? {
                        width: '44px',
                        minWidth: '44px',
                        height: '44px',
                        minHeight: '44px',
                        padding: 0
                      }
                    : undefined
                }
              >
                <i className="fa-solid fa-ellipsis" aria-hidden="true" />
                {!isCompactMobile && <span>Tác vụ</span>}
              </button>

              {actionsMenuOpen && (
                <div
                  role="menu"
                  aria-label="Tác vụ biên tập"
                  className="studio-overflow-menu"
                  style={{ maxWidth: 'calc(100vw - 20px)' }}
                >
                  {isCompactMobile && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isSaving || isArticleEmpty}
                        className="studio-menu-item"
                        style={{ color: isArticleEmpty ? '#94A3B8' : '#0F3D6E', fontWeight: '600' }}
                        onClick={() => runMenuAction(onSubmitForReview)}
                      >
                        <i className="fa-solid fa-paper-plane" style={{ color: isArticleEmpty ? '#94A3B8' : '#0F3D6E' }} aria-hidden="true" />
                        <span>{submitLabel}</span>
                      </button>
                      <div className="studio-menu-divider" />
                    </>
                  )}

                  {typeof onToggleCopilot === 'function' && (
                    <button
                      type="button"
                      role="menuitem"
                      className="studio-menu-item"
                      onClick={() => runMenuAction(onToggleCopilot)}
                    >
                      <i className="fa-solid fa-pen-ruler" style={{ color: '#154E8A' }} aria-hidden="true" />
                      <span>{copilotOpen ? 'Đóng Trợ lý biên tập' : 'Mở Trợ lý biên tập'}</span>
                    </button>
                  )}

                  <button type="button" role="menuitem" className="studio-menu-item" onClick={() => runMenuAction(onNewArticle)}>
                    <i className="fa-solid fa-plus" aria-hidden="true" />
                    <span>Tạo bài viết mới</span>
                  </button>

                  <div className="studio-menu-divider" />

                  <button type="button" role="menuitem" id="btn-export-word" className="studio-menu-item" onClick={() => runMenuAction(onExportWord)}>
                    <i className="fa-solid fa-file-word" style={{ color: '#15803D' }} aria-hidden="true" />
                    <span>Xuất bản thảo Word (.docx)</span>
                  </button>
                  <button type="button" role="menuitem" id="btn-export-pdf" className="studio-menu-item" onClick={() => runMenuAction(onExportPdf)}>
                    <i className="fa-solid fa-file-pdf" style={{ color: '#B91C1C' }} aria-hidden="true" />
                    <span>Xuất bản thảo PDF (.pdf)</span>
                  </button>

                  <div className="studio-menu-divider" />

                  <button type="button" role="menuitem" className="studio-menu-item" onClick={() => runMenuAction(onOpenSettings)}>
                    <i className="fa-solid fa-sliders" aria-hidden="true" />
                    <span>Cấu hình khóa AI</span>
                  </button>
                  <a
                    href="/"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    className="studio-menu-item"
                    onClick={() => setActionsMenuOpen(false)}
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                    <span>Mở Cổng thông tin</span>
                  </a>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenCreator}
              aria-label="Soạn bài mới"
              className="action-btn studio-btn-primary"
              title="Mở soạn thảo & biên tập tin bài"
              style={
                isCompactMobile
                  ? {
                      width: '44px',
                      minWidth: '44px',
                      height: '44px',
                      minHeight: '44px',
                      padding: 0
                    }
                  : undefined
              }
            >
              <i className="fa-solid fa-pen-nib" aria-hidden="true" />
              <span className="studio-hide-mobile">Soạn bài mới</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="action-btn studio-btn-secondary studio-hide-mobile"
              title="Cấu hình khóa API cho Groq và Gemini"
            >
              <i className="fa-solid fa-sliders" aria-hidden="true" />
              <span>Cài đặt AI</span>
            </button>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="studio-icon-btn studio-hide-mobile"
              title="Mở Cổng thông tin"
              aria-label="Mở Cổng thông tin"
            >
              <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
            </a>
          </>
        )}

        <div ref={accountWrapRef} style={{ position: 'relative', flexShrink: 0 }}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={accountMenuOpen}
            aria-label={`Tài khoản ${displayName}`}
            onClick={() => {
              setActionsMenuOpen(false);
              setAccountMenuOpen((v) => !v);
            }}
            className="studio-user-trigger"
            title="Tài khoản cán bộ & Đăng xuất"
            style={{
              height: 'auto',
              minHeight: isCompactMobile ? '44px' : '40px',
              minWidth: isCompactMobile ? '44px' : undefined,
              padding: isCompactMobile ? '4px 6px' : '4px 10px 4px 6px',
              justifyContent: 'center'
            }}
          >
            <span
              className="studio-user-avatar"
              aria-hidden="true"
              style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', lineHeight: 1.2 }}
            >
              {avatarInitials}
            </span>
            {!isCompactMobile && (
              <span
                className="studio-user-meta"
                style={{ lineHeight: 1.32, gap: '1px', overflow: 'visible' }}
              >
                <span
                  className="studio-user-name"
                  style={{
                    fontSize: '12.5px',
                    lineHeight: 1.35,
                    maxWidth: '180px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {displayName}
                </span>
                <span className="studio-user-role" style={{ fontSize: '12px', lineHeight: 1.25 }}>
                  {roleLabel}
                </span>
              </span>
            )}
            <i
              className={`fa-solid ${accountMenuOpen ? 'fa-chevron-up' : 'fa-chevron-down'}`}
              style={{ fontSize: '11px', color: '#52627A' }}
              aria-hidden="true"
            />
          </button>

          {accountMenuOpen && (
            <div
              role="menu"
              aria-label="Menu tài khoản cán bộ"
              className="studio-overflow-menu"
              style={{ minWidth: '252px', maxWidth: 'calc(100vw - 20px)', right: 0 }}
            >
              <div style={{ padding: '8px 10px 10px', borderBottom: '1px solid #E2E7EE', marginBottom: '4px' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#182230', lineHeight: 1.35 }}>
                  {displayName}
                </div>
                {currentUser?.email && (
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#475569',
                      marginTop: '2px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {currentUser.email}
                  </div>
                )}
                <div style={{ marginTop: '6px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: '12px',
                      fontWeight: '600',
                      color: '#154E8A',
                      background: '#EAF2FB',
                      padding: '2px 8px',
                      borderRadius: '4px'
                    }}
                  >
                    {roleLabel}
                  </span>
                </div>
              </div>

              <button
                type="button"
                role="menuitem"
                className="studio-menu-item"
                onClick={() => runMenuAction(onOpenAuthModal)}
              >
                <i className="fa-solid fa-repeat" aria-hidden="true" />
                <span>Đổi tài khoản cán bộ</span>
              </button>

              {typeof onOpenSettings === 'function' && (
                <button
                  type="button"
                  role="menuitem"
                  className="studio-menu-item"
                  onClick={() => runMenuAction(onOpenSettings)}
                >
                  <i className="fa-solid fa-sliders" aria-hidden="true" />
                  <span>Cài đặt AI</span>
                </button>
              )}

              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                className="studio-menu-item"
                onClick={() => setAccountMenuOpen(false)}
              >
                <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                <span>Mở Cổng thông tin</span>
              </a>

              <div className="studio-menu-divider" />

              <button
                type="button"
                role="menuitem"
                disabled={loggingOut}
                className="studio-menu-item"
                style={{ color: '#B91C1C', fontWeight: '600' }}
                onClick={handleLogoutClick}
              >
                <i className="fa-solid fa-right-from-bracket" style={{ color: '#B91C1C' }} aria-hidden="true" />
                <span>{loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
