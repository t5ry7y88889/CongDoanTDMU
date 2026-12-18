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
  handleAiInlineEdit,
  aiInlineLoading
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
      style={{ flex: 1, overflowY: 'auto', background: '#F8FAFC', padding: '32px 24px 100px', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
      onDragOver={e => { e.preventDefault(); setIsDraggingOver(true); }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      {isDraggingOver && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(37,99,235,0.15)', border: '3px dashed #2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div style={{ background: 'white', borderRadius: '10px', padding: '20px 32px', fontSize: '15px', fontWeight: '700', color: '#002855', boxShadow: '0 10px 30px rgba(0,0,0,0.12)' }}>
            Thả tài liệu hoặc ảnh sự kiện vào đây để nạp hồ sơ
          </div>
        </div>
      )}

      <div style={{
        width: '100%',
        maxWidth: '920px',
        minHeight: '100%',
        height: 'fit-content',
        background: '#FFFFFF',
        borderRadius: '8px',
        border: '1px solid #E2E8F0',
        padding: '32px 40px 56px',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box'
      }}>
        {activeArticleStatus === 'requires_revision' && (
          <div style={{
            background: '#FEF2F2',
            border: '1.5px solid #FCA5A5',
            borderRadius: '8px',
            padding: '12px 16px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px'
          }}>
            <i className="fa-solid fa-triangle-exclamation" style={{ color: '#DC2626', fontSize: '18px', marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: '800', color: '#991B1B', fontSize: '13px', marginBottom: '2px' }}>
                BÀI VIẾT BỊ TRẢ VỀ YÊU CẦU CHỈNH SỬA
              </div>
              <div style={{ color: '#7F1D1D', fontSize: '12.5px', lineHeight: 1.4 }}>
                <strong>Ý kiến Ban Biên Tập:</strong> &quot;{activeArticleReviewNotes || 'Cán bộ vui lòng rà soát và bổ sung hoàn thiện nội dung trước khi gửi lại thẩm định.'}&quot;
              </div>
            </div>
            {currentUser?.role?.toLowerCase() === 'contributor' && (
              <button
                onClick={submitForReview}
                style={{
                  background: '#DC2626',
                  color: '#FFF',
                  border: 'none',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontWeight: '700',
                  fontSize: '11.5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  whiteSpace: 'nowrap'
                }}
              >
                <i className="fa-solid fa-paper-plane" /> Gửi lại thẩm định
              </button>
            )}
          </div>
        )}

        {activeArticleStatus === 'approved' && (
          <div style={{
            background: '#F0FDF4',
            border: '1.5px solid #86EFAC',
            borderRadius: '8px',
            padding: '10px 16px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <i className="fa-solid fa-circle-check" style={{ color: '#16A34A', fontSize: '16px' }} />
            <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#166534' }}>
              Bài viết đã được Ban Biên Tập phê duyệt đạt chuẩn! Vui lòng sang danh mục &quot;Quản Lý Tin Tức&quot; để tiến hành Xuất Bản Đa Kênh.
            </div>
          </div>
        )}

        {activeArticleStatus === 'pending_review' && (
          <div style={{
            background: '#FFFBEB',
            border: '1.5px solid #FCD34D',
            borderRadius: '8px',
            padding: '10px 16px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <i className="fa-solid fa-clock-rotate-left" style={{ color: '#D97706', fontSize: '16px' }} />
            <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#92400E' }}>
              Bài viết đang trong trạng thái chờ Ban Biên Tập thẩm định và phê duyệt.
            </div>
          </div>
        )}

        <h1 style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
          {title ? `Biên tập bài viết: ${title}` : 'Bàn soạn thảo tin bài Công đoàn TDMU'}
        </h1>
        <label
          htmlFor="article-title"
          style={{
            fontSize: '11.5px',
            fontWeight: '700',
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
          onChange={e => setTitle(e.target.value)}
          onInput={e => {
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.max(48, e.target.scrollHeight)}px`;
          }}
          placeholder="Nhập tiêu đề bài báo..."
          style={{
            width: '100%',
            minHeight: '48px',
            fontSize: 'clamp(20px, 2.2vw, 25px)',
            fontWeight: '700',
            color: '#002855',
            border: 'none',
            borderBottom: '2px solid #E2E8F0',
            fontFamily: "var(--font-editorial, 'Merriweather', Georgia, serif)",
            padding: '0 0 10px 0',
            lineHeight: '1.4',
            background: 'transparent',
            boxSizing: 'border-box',
            resize: 'none',
            overflowY: 'hidden',
            transition: 'border-color 0.2s',
            marginBottom: '16px',
            wordBreak: 'normal',
            overflowWrap: 'break-word'
          }}
          onFocus={e => { e.target.style.borderBottomColor = '#002855'; }}
          onBlur={e => { e.target.style.borderBottomColor = '#E2E8F0'; }}
        />

        <div style={{
          background: '#F7F8FA',
          border: '1px solid #E2E8F0',
          borderRadius: '6px',
          padding: '12px 14px',
          marginBottom: '20px'
        }}>
          <label
            htmlFor="article-sapo"
            style={{
              fontSize: '11.5px',
              fontWeight: '700',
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
            onChange={e => setSapo(e.target.value)}
            onInput={e => {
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
              lineHeight: '1.65',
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
          <Suspense fallback={<div className="p-4 text-center text-muted small">Đang tải trình soạn thảo CKEditor 5...</div>}>
            <CKArticleEditor
              ref={editorRef}
              value={bodyHtml}
              onChange={setBodyHtml}
              onSelectionChange={(text) => setSelectedText(text)}
              onAiInlineEdit={handleAiInlineEdit}
              aiLoading={aiInlineLoading}
              placeholder="Nhập nội dung chi tiết bài viết..."
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
