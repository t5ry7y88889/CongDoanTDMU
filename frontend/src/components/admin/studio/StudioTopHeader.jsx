import React from 'react';
import { Link } from 'react-router-dom';
import { navTitles } from './studioHelpers';

export default function StudioTopHeader({
  activeNav,
  onToggleSidebar,
  draftsOpen,
  onToggleDrafts,
  draftsCount,
  isSaving,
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
  const role = currentUser?.role;
  const roleColor = role === 'admin' ? '#DC2626' : (role === 'editor' ? '#2563EB' : '#D97706');
  const avatarBg = role === 'admin' ? '#002855' : (role === 'editor' ? '#0284C7' : '#D97706');
  const roleLabel = role === 'admin' ? 'Quản Trị Viên' : (role === 'editor' ? 'Biên Tập Viên' : 'Cộng Tác Viên');
  const avatarInitials = (currentUser?.ho_ten || 'CB').split(' ').slice(-1)[0].slice(0, 2).toUpperCase();

  return (
    <header className="top-studio-header">
      <div className="header-left-cluster">
        <button
          onClick={onToggleSidebar}
          style={{ background: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', color: '#334155', cursor: 'pointer', flexShrink: 0 }}
          title="Thu gọn / Mở rộng Danh mục"
        >
          <i className="fa-solid fa-bars" />
        </button>
        <div className="header-breadcrumb">
          <span className="breadcrumb-prefix">Trang Quản Trị</span>
          <span className="breadcrumb-prefix">/</span>
          <strong style={{ color: '#002855' }}>
            {navTitles[activeNav] || 'Soạn Thảo & Biên Tập'}
          </strong>
        </div>
        {activeNav === 'ai-creator' && (
          <button
            onClick={onToggleDrafts}
            style={{ background: draftsOpen ? '#EFF6FF' : '#F8FAFC', border: '1px solid #CBD5E1', color: draftsOpen ? '#1D4ED8' : '#64748B', borderRadius: '6px', padding: '5px 10px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap', flexShrink: 0 }}
            title="Mở / Đóng Tủ Bản Thảo"
          >
            <i className="fa-solid fa-box-archive" /> <span>Tủ Bản Thảo ({draftsCount})</span>
          </button>
        )}
      </div>

      <div className="header-action-cluster">
        {activeNav === 'ai-creator' ? (
          <>
            <div className="header-save-status">
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: isSaving ? '#F59E0B' : '#10B981', display: 'inline-block', flexShrink: 0 }} />
              <span>
                {isSaving ? 'Đang lưu...' : (lastSaveTime ? <span><span className="status-time-detail">Lưu tự động: </span>{lastSaveTime}</span> : 'Sẵn sàng')}
              </span>
            </div>
            <button onClick={onNewArticle} className="action-btn" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1D4ED8', fontWeight: '700' }} title="Tạo bài mới (tự động lưu bài hiện tại vào Tủ Bản Thảo)">
              <i className="fa-solid fa-plus" /> <span className="btn-text-new">Bài mới</span>
            </button>
            <button id="btn-export-word" onClick={onExportWord} className="action-btn" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#15803D', fontWeight: '700' }} title="Tải bài viết về máy dưới dạng Microsoft Word (.docx)">
              <i className="fa-solid fa-file-word" /> <span className="btn-text-export">Xuất Word</span>
            </button>
            <button id="btn-export-pdf" onClick={onExportPdf} className="action-btn" style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontWeight: '700' }} title="Tải bài viết về máy dưới dạng Adobe PDF (.pdf)">
              <i className="fa-solid fa-file-pdf" /> <span className="btn-text-export">Xuất PDF</span>
            </button>
            <button onClick={onOpenSettings} className="action-btn" style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', color: '#475569' }} title="Cài đặt API Key cho Gemini Vision và Groq">
              <i className="fa-solid fa-gear" /> <span className="btn-text-settings">Cài Đặt AI</span>
            </button>
            <button onClick={onSaveDraft} disabled={isSaving} className="action-btn" style={{ background: '#FFF', border: '1px solid #CBD5E1', color: '#002855' }} title="Lưu bản thảo hiện tại">
              <i className="fa-regular fa-floppy-disk" /> <span className="btn-text-draft">{isSaving ? 'Đang lưu...' : 'Lưu Bản Thảo'}</span>
            </button>
            <button
              onClick={onSubmitForReview}
              disabled={isSaving}
              className="action-btn"
              style={{
                background: activeArticleStatus === 'requires_revision'
                  ? 'linear-gradient(135deg,#DC2626,#991B1B)'
                  : 'linear-gradient(135deg,#D97706,#B45309)',
                color: 'white',
                fontWeight: '700',
                boxShadow: '0 2px 8px rgba(217,119,6,0.3)'
              }}
              title="Gửi toàn bộ bộ bài (Web, Facebook, Zalo) vào Danh mục Quản lý tin tức để Ban Biên Tập thẩm định"
            >
              <i className="fa-solid fa-paper-plane" />
              <span className="btn-text-publish">
                {activeArticleStatus === 'requires_revision' ? 'Gửi Lại Thẩm Định' : 'Gửi Bài Chờ Duyệt'}
              </span>
            </button>
          </>
        ) : (
          <>
            <button
              onClick={onOpenCreator}
              className="action-btn"
              style={{ background: 'linear-gradient(135deg,#002855,#2563EB)', color: 'white', fontWeight: '700' }}
              title="Mở Soạn Thảo & Biên Tập Tin Bài AI"
            >
              <i className="fa-solid fa-wand-magic-sparkles" /> Soạn Thảo Tin Bài AI
            </button>
            <button onClick={onOpenSettings} className="action-btn" style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', color: '#475569' }} title="Cài đặt API Key cho Gemini Vision và Groq">
              <i className="fa-solid fa-gear" /> <span className="btn-text-settings">Cài Đặt AI</span>
            </button>
          </>
        )}

        <div
          onClick={onOpenAuthModal}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '4px 10px',
            borderRadius: '20px',
            background: '#F1F5F9',
            border: '1px solid #CBD5E1',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            userSelect: 'none'
          }}
          title="Bấm để Đăng nhập / Chuyển tài khoản / Phân quyền cán bộ"
        >
          <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: avatarBg, color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10.5px', fontWeight: '800' }}>
            {avatarInitials}
          </div>
          <div style={{ textAlign: 'left', lineHeight: '1.2' }}>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#002855', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {currentUser?.ho_ten || 'Cán Bộ TDMU'}
            </div>
            <div style={{ fontSize: '9.5px', color: roleColor, fontWeight: '700' }}>
              {roleLabel}
            </div>
          </div>
          <i className="fa-solid fa-chevron-down" style={{ fontSize: '9px', color: '#94A3B8', marginLeft: '2px' }} />
        </div>

        <Link to="/" style={{ color: '#002855', fontSize: '12px', textDecoration: 'none', marginLeft: '2px' }} title="Xem Website">
          <i className="fa-solid fa-arrow-up-right-from-square" />
        </Link>
      </div>
    </header>
  );
}
