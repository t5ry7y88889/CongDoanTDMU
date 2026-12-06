import React, { Suspense, lazy } from 'react';

const CKArticleEditor = lazy(() => import('../../editor/CKArticleEditor'));

export default function StudioWebEditorCanvas({
  isDraggingOver,
  setIsDraggingOver,
  handleDrop,
  activeArticleStatus,
  activeArticleReviewNotes,
  currentUser,
  submitForReview,
  titleRef,
  title,
  setTitle,
  sapoRef,
  sapo,
  setSapo,
  editorRef,
  bodyHtml,
  setBodyHtml,
  setSelectedText,
  handleAiInlineEdit,
  aiInlineLoading
}) {
  return (
    <div
      style={{ flex: 1, overflowY: 'auto', background: '#F8FAFC', padding: '32px 24px 100px', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
      onDragOver={e => { e.preventDefault(); setIsDraggingOver(true); }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      {isDraggingOver && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(37,99,235,0.15)', border: '3px dashed #2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div style={{ background: 'white', borderRadius: '16px', padding: '24px 40px', fontSize: '18px', fontWeight: '800', color: '#2563EB', boxShadow: '0 10px 30px rgba(0,0,0,0.15)' }}>
            📂 Thả tài liệu hoặc ảnh vào đây để nạp vào Trợ lý Biên tập
          </div>
        </div>
      )}

      <div style={{
        width: '100%',
        maxWidth: '920px',
        minHeight: '100%',
        height: 'fit-content',
        background: '#FFFFFF',
        borderRadius: '12px',
        boxShadow: '0 4px 25px -4px rgba(0, 0, 0, 0.06), 0 1px 3px rgba(0, 0, 0, 0.04)',
        border: '1px solid #E2E8F0',
        padding: '36px 44px 60px',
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
            fontSize: 'clamp(20px, 2.2vw, 26px)',
            fontWeight: '800',
            color: '#002855',
            border: 'none',
            borderBottom: '1px solid transparent',
            outline: 'none',
            fontFamily: 'inherit',
            padding: '0 0 10px 0',
            lineHeight: '1.35',
            background: 'transparent',
            boxSizing: 'border-box',
            resize: 'none',
            overflowY: 'hidden',
            transition: 'border-color 0.2s',
            marginBottom: '14px',
            wordBreak: 'normal',
            overflowWrap: 'break-word'
          }}
          onFocus={e => { e.target.style.borderBottomColor = '#BFDBFE'; }}
          onBlur={e => { e.target.style.borderBottomColor = 'transparent'; }}
        />

        <div style={{
          background: '#F8FAFC',
          borderLeft: '4px solid #2563EB',
          borderRadius: '0 8px 8px 0',
          padding: '12px 18px',
          marginBottom: '20px',
          transition: 'background 0.2s'
        }}>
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
              outline: 'none',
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
