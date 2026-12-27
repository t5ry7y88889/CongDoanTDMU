import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { navTitles } from './studioHelpers';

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
  onOpenAuthModal
}) {
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const menuWrapRef = useRef(null);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    const handleOutside = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setActionsMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setActionsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [actionsMenuOpen]);

  const role = currentUser?.role;
  const roleLabel = role === 'admin' ? 'Quản trị viên' : (role === 'editor' ? 'Biên tập viên' : 'Cộng tác viên');
  const avatarInitials = (currentUser?.ho_ten || 'CB').split(' ').slice(-1)[0].slice(0, 2).toUpperCase();

  const runMenuAction = (fn) => {
    setActionsMenuOpen(false);
    fn();
  };

  return (
    <header className="top-studio-header">
      <div className="header-left-cluster">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-expanded={!sidebarCollapsed}
          aria-label="Thu gọn hoặc mở rộng thanh điều hướng"
          className="studio-icon-btn"
          title="Thu gọn / Mở rộng danh mục"
        >
          <i className="fa-solid fa-bars" aria-hidden="true" />
        </button>

        <div className="header-breadcrumb">
          <strong style={{ color: '#182230', fontSize: '13.5px', fontWeight: '600' }}>
            {navTitles[activeNav] || 'Soạn thảo & biên tập'}
          </strong>
        </div>

        {activeNav === 'ai-creator' && (
          <button
            type="button"
            onClick={onToggleDrafts}
            aria-expanded={draftsOpen}
            className={`studio-subtle-btn ${draftsOpen ? 'is-active' : ''}`}
            title="Mở / đóng tủ bản thảo"
          >
            <i className="fa-solid fa-box-archive" aria-hidden="true" />
            <span>Tủ bản thảo ({draftsCount})</span>
          </button>
        )}
      </div>

      <div className="header-action-cluster">
        {activeNav === 'ai-creator' ? (
          <>
            {(isSaving || lastSaveTime) && (
              <span className="header-save-status" aria-live="polite">
                {isSaving ? 'Đang lưu...' : `Đã lưu ${lastSaveTime}`}
              </span>
            )}

            <button
              type="button"
              onClick={onSaveDraft}
              disabled={isSaving || isArticleEmpty}
              className="action-btn studio-btn-secondary"
              title={isArticleEmpty ? 'Chưa có tiêu đề hoặc nội dung bài viết để lưu nháp' : 'Lưu bản thảo hiện tại'}
            >
              <i className="fa-regular fa-floppy-disk" aria-hidden="true" />
              <span>{isSaving ? 'Đang lưu' : 'Lưu nháp'}</span>
            </button>

            <button
              type="button"
              onClick={onSubmitForReview}
              disabled={isSaving || isArticleEmpty}
              className={`action-btn ${activeArticleStatus === 'requires_revision' ? 'studio-btn-danger' : 'studio-btn-primary'}`}
              title={isArticleEmpty ? 'Vui lòng soạn tiêu đề và nội dung bài viết trước khi gửi duyệt' : 'Gửi bài viết vào danh sách chờ Ban Biên Tập thẩm định'}
            >
              <i className="fa-solid fa-paper-plane" aria-hidden="true" />
              <span>{activeArticleStatus === 'requires_revision' ? 'Gửi lại duyệt' : 'Gửi chờ duyệt'}</span>
            </button>

            {/* Layer 2: Secondary & utility actions grouped under one clean menu */}
            <div ref={menuWrapRef} style={{ position: 'relative' }}>
              <button
                type="button"
                id="btn-studio-more-actions"
                aria-haspopup="menu"
                aria-expanded={actionsMenuOpen}
                onClick={() => setActionsMenuOpen((v) => !v)}
                className="action-btn studio-btn-secondary"
                title="Thêm tác vụ: Bài mới, Xuất Word/PDF, Cài đặt AI"
              >
                <i className="fa-solid fa-ellipsis" aria-hidden="true" />
                <span>Tác vụ</span>
              </button>

              {actionsMenuOpen && (
                <div role="menu" className="studio-overflow-menu">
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
                  <Link to="/" role="menuitem" className="studio-menu-item" onClick={() => setActionsMenuOpen(false)}>
                    <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                    <span>Mở Cổng thông tin</span>
                  </Link>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenCreator}
              className="action-btn studio-btn-primary"
              title="Mở soạn thảo & biên tập tin bài"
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
            <Link to="/" className="studio-icon-btn studio-hide-mobile" title="Mở Cổng thông tin" aria-label="Mở Cổng thông tin">
              <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
            </Link>
          </>
        )}

        <button
          type="button"
          onClick={onOpenAuthModal}
          className="studio-user-trigger"
          title="Thông tin tài khoản / Đăng xuất"
          style={{ height: 'auto', minHeight: '42px', padding: '5px 10px 5px 6px' }}
        >
          <span
            className="studio-user-avatar"
            aria-hidden="true"
            style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', lineHeight: 1.2 }}
          >
            {avatarInitials}
          </span>
          <span
            className="studio-user-meta"
            style={{ lineHeight: 1.38, gap: '1px', overflow: 'visible' }}
          >
            <span
              className="studio-user-name"
              style={{
                fontSize: '12.5px',
                lineHeight: 1.45,
                paddingTop: '2px',
                maxWidth: '190px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {currentUser?.ho_ten || 'Cán bộ TDMU'}
            </span>
            <span className="studio-user-role" style={{ fontSize: '12px', lineHeight: 1.3 }}>
              {roleLabel}
            </span>
          </span>
          <i className="fa-solid fa-chevron-down" style={{ fontSize: '12px', color: '#52627A' }} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
