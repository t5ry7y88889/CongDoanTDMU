import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { autoResizeTextarea } from './studioHelpers';

const CKArticleEditor = lazy(() => import('../../editor/CKArticleEditor'));

export default function StudioWebEditorCanvas({
  isDraggingOver,
  setIsDraggingOver,
  handleDrop,
  activeArticleStatus,
  activeArticleReviewNotes,
  currentUser,
  submitForReview,
  title,
  setTitle,
  sapo,
  setSapo,
  editorRef,
  bodyHtml,
  setBodyHtml,
  setSelectedText,
  handleAiInlineEdit: _handleAiInlineEdit,
  aiInlineLoading: _aiInlineLoading
}) {
  const titleRef = useRef(null);
  const sapoRef = useRef(null);

  useEffect(() => {
    autoResizeTextarea(titleRef.current, 48);
  }, [title]);

  useEffect(() => {
    autoResizeTextarea(sapoRef.current, 64);
  }, [sapo]);

  return (
    <div
      className="studio-web-scroll"
      style={{ flex: 1, overflowY: 'auto', background: '#F4F7FB', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      <style>{`
        .studio-web-scroll { padding: 28px 24px 100px; }
        .studio-web-sheet { padding: 32px 40px 56px; }
        @media (max-width: 767px) {
          .studio-web-scroll { padding: 12px 10px 64px; }
          .studio-web-sheet { padding: 16px 14px 32px; }
        }
      `}</style>
      {isDraggingOver && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15, 61, 110, 0.14)', border: '3px dashed #154E8A', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', padding: '20px 32px', fontSize: '15px', fontWeight: 700, color: '#0F3D6E', boxShadow: '0 10px 28px rgba(15, 61, 110, 0.14)' }}>
            Thả tài liệu hoặc ảnh sự kiện vào đây để nạp hồ sơ
          </div>
        </div>
      )}

      <div
        className="studio-web-sheet"
        style={{
          width: '100%',
          maxWidth: '920px',
          minHeight: '100%',
          height: 'fit-content',
          background: '#FFFFFF',
          borderRadius: '8px',
          border: '1px solid #DCE6F2',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box'
        }}
      >
        {activeArticleStatus === 'requires_revision' && (
          <div
            role="alert"
            style={{
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: '8px',
              padding: '12px 16px',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              flexWrap: 'wrap'
            }}
          >
            <i className="fa-solid fa-triangle-exclamation" style={{ color: '#B91C1C', fontSize: '17px', marginTop: '2px' }} aria-hidden="true" />
            <div style={{ flex: '1 1 240px' }}>
              <div style={{ fontWeight: 700, color: '#B91C1C', fontSize: '13.5px', marginBottom: '3px' }}>
                Bài viết được trả về yêu cầu chỉnh sửa
              </div>
              <div style={{ color: '#7F1D1D', fontSize: '12.5px', lineHeight: 1.5 }}>
                <strong>Ý kiến Ban Biên Tập:</strong> &quot;{activeArticleReviewNotes || 'Cán bộ vui lòng rà soát và bổ sung hoàn thiện nội dung trước khi gửi lại thẩm định.'}&quot;
              </div>
            </div>
            {currentUser?.role?.toLowerCase() === 'contributor' && (
              <button
                type="button"
                onClick={submitForReview}
                style={{
                  background: '#B91C1C',
                  color: '#FFFFFF',
                  border: 'none',
                  padding: '7px 12px',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap'
                }}
              >
                <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                <span>Gửi lại thẩm định</span>
              </button>
            )}
          </div>
        )}

        {activeArticleStatus === 'approved' && (
          <div
            role="status"
            style={{
              background: '#F0FDF4',
              border: '1px solid #BBF7D0',
              borderRadius: '8px',
              padding: '10px 16px',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}
          >
            <i className="fa-solid fa-circle-check" style={{ color: '#15803D', fontSize: '16px', flexShrink: 0 }} aria-hidden="true" />
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#15803D', lineHeight: 1.45 }}>
              Bài viết đã được Ban Biên Tập phê duyệt đạt chuẩn. Vui lòng chuyển sang mục &quot;Quản lý tin tức&quot; để xuất bản đa kênh.
            </div>
          </div>
        )}

        {activeArticleStatus === 'pending_review' && (
          <div
            role="status"
            style={{
              background: '#EAF2FB',
              border: '1px solid #BFDBFE',
              borderRadius: '8px',
              padding: '10px 16px',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}
          >
            <i className="fa-solid fa-clock-rotate-left" style={{ color: '#154E8A', fontSize: '16px', flexShrink: 0 }} aria-hidden="true" />
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#154E8A', lineHeight: 1.45 }}>
              Bài viết đang chờ Ban Biên Tập thẩm định và phê duyệt.
            </div>
          </div>
        )}

        <h1 className="sr-only">
          {title ? `Biên tập bài viết: ${title}` : 'Bàn soạn thảo tin bài Công đoàn TDMU'}
        </h1>

        <label
          htmlFor="article-title"
          style={{
            fontSize: '12.5px',
            fontWeight: 700,
            color: '#475569',
            marginBottom: '6px',
            display: 'block'
          }}
        >
          Tiêu đề bài viết
        </label>
        <textarea
          id="article-title"
          ref={titleRef}
          value={title}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          onChange={(e) => setTitle(e.target.value)}
          onInput={(e) => {
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.max(48, e.target.scrollHeight)}px`;
          }}
          placeholder="Nhập tiêu đề bài báo..."
          style={{
            width: '100%',
            minHeight: '48px',
            fontSize: 'clamp(20px, 2.2vw, 25px)',
            fontWeight: 700,
            color: '#0F3D6E',
            border: 'none',
            borderBottom: '2px solid #DCE6F2',
            fontFamily: "var(--font-editorial, 'Be Vietnam Pro', sans-serif)",
            padding: '0 0 10px 0',
            lineHeight: 1.4,
            background: 'transparent',
            boxSizing: 'border-box',
            resize: 'none',
            overflowY: 'hidden',
            transition: 'border-color 0.16s',
            marginBottom: '16px',
            wordBreak: 'normal',
            overflowWrap: 'break-word'
          }}
          onFocus={(e) => {
            e.target.style.borderBottomColor = '#154E8A';
          }}
          onBlur={(e) => {
            e.target.style.borderBottomColor = '#DCE6F2';
          }}
        />

        <div
          style={{
            background: '#F4F7FB',
            border: '1px solid #DCE6F2',
            borderRadius: '6px',
            padding: '12px 14px',
            marginBottom: '20px'
          }}
        >
          <label
            htmlFor="article-sapo"
            style={{
              fontSize: '12.5px',
              fontWeight: 700,
              color: '#475569',
              marginBottom: '6px',
              display: 'block'
            }}
          >
            Tóm tắt mở đầu (Sapo)
          </label>
          <textarea
            id="article-sapo"
            ref={sapoRef}
            value={sapo}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            onChange={(e) => setSapo(e.target.value)}
            onInput={(e) => {
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.max(64, e.target.scrollHeight)}px`;
            }}
            placeholder="Tóm tắt ngắn gọn nội dung trọng tâm của sự kiện..."
            style={{
              width: '100%',
              minHeight: '64px',
              border: 'none',
              background: 'transparent',
              fontSize: 'clamp(13.5px, 1.1vw, 15px)',
              fontStyle: 'italic',
              lineHeight: 1.65,
              color: '#334155',
              resize: 'none',
              overflowY: 'hidden',
              fontFamily: 'inherit',
              boxSizing: 'border-box',
              padding: '0',
              wordBreak: 'normal',
              overflowWrap: 'break-word'
            }}
          />
        </div>

        <div id="article-content" style={{ display: 'flex', flexDirection: 'column' }}>
          <Suspense fallback={<div style={{ padding: '16px', textAlign: 'center', color: '#526277', fontSize: '13px' }}>Đang tải trình soạn thảo CKEditor 5...</div>}>
            <CKArticleEditor
              ref={editorRef}
              value={bodyHtml}
              onChange={setBodyHtml}
              onSelectionChange={(text) => setSelectedText(text)}
              placeholder="Nhập nội dung chi tiết bài viết..."
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
