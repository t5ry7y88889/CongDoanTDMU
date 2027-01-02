import React from 'react';
import { GENRE_OPTIONS } from './briefUtils';

export default function BriefStep1Source({
  attachedFiles,
  eventPhotos,
  onRemoveFile,
  isWorkspace,
  brief,
  normalizedGenre,
  updateBriefField,
  briefError,
  briefUploadRef,
  documents,
  docsLoading,
  docsError,
  docSearch,
  setDocSearch,
  selectedDocId,
  setSelectedDocId,
  extractingDoc,
  extractMessage,
  filteredDocs,
  selectedDoc,
  handleExtractCircular,
  uploadingFiles,
  preparingBrief,
  handlePrepareBrief
}) {
  return (
    <div className="brief-section">
      <div className="brief-step-heading">
        <span className="brief-step-num">Bước 1</span>
        <h2 className="brief-step-title">Chọn Công văn &amp; Nguồn tư liệu thực tế</h2>
      </div>

      <div className={isWorkspace ? 'brief-ws-grid-2' : 'brief-section'}>
        {/* Left column: Searchable 27 real TDMU circulars */}
        <div className="brief-card">
          <label htmlFor="brief-doc-search" className="brief-label">
            Kho công văn Công đoàn TDMU ({documents.length} văn bản)
          </label>
          <input
            id="brief-doc-search"
            type="text"
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            placeholder="Tìm theo số hiệu (VD: 52/KH-CĐCS, 90/KH-CĐCS), tiêu đề, đơn vị..."
            className="brief-input"
          />

          {docsLoading ? (
            <div className="brief-muted-note">Đang tải danh sách công văn...</div>
          ) : docsError ? (
            <div className="brief-alert-error" style={{ marginTop: '6px' }}>{docsError}</div>
          ) : (
            <div className={`brief-doc-list ${isWorkspace ? 'is-workspace' : ''}`} role="listbox" aria-label="Danh sách công văn TDMU">
              {filteredDocs.length === 0 ? (
                <div className="brief-muted-note">Không tìm thấy công văn phù hợp.</div>
              ) : filteredDocs.map((doc) => {
                const isPicked = String(doc.id) === String(selectedDocId);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="option"
                    aria-selected={isPicked}
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`brief-doc-item ${isPicked ? 'is-selected' : ''}`}
                  >
                    <div className="brief-doc-item-top">
                      <span className="brief-doc-code">{doc.code || `VB-${doc.id}`}</span>
                      {doc.issueDate && <span className="brief-doc-date">{doc.issueDate}</span>}
                    </div>
                    <div className="brief-doc-title">{doc.title}</div>
                    {(doc.category || doc.issuer) && (
                      <div className="brief-doc-meta">
                        {[doc.category, doc.issuer].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            disabled={!selectedDoc || extractingDoc}
            onClick={handleExtractCircular}
            className="brief-btn-secondary"
            style={{ width: '100%', marginTop: '10px' }}
          >
            <i className={`fa-solid ${extractingDoc ? 'fa-circle-notch fa-spin' : 'fa-file-import'}`} aria-hidden="true" />
            <span>{extractingDoc ? 'Đang trích xuất nội dung & ảnh...' : 'Trích xuất nội dung & ảnh từ công văn'}</span>
          </button>

          {extractMessage && (
            <div className="brief-alert-info" style={{ marginTop: '8px' }}>{extractMessage}</div>
          )}
        </div>

        {/* Right column: Upload files/photos + Genre + Notes + CTA */}
        <div className="brief-section">
          <div className="brief-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span className="brief-label" style={{ marginBottom: 0 }}>Tệp diễn biến &amp; ảnh chụp bổ sung</span>
              <span className="brief-count-pill">{attachedFiles.length} tệp · {eventPhotos.length} ảnh</span>
            </div>
            <button
              type="button"
              disabled={uploadingFiles}
              onClick={() => briefUploadRef.current?.click()}
              className="brief-btn-secondary"
              style={{ width: '100%' }}
            >
              <i className={`fa-solid ${uploadingFiles ? 'fa-circle-notch fa-spin' : 'fa-cloud-arrow-up'}`} aria-hidden="true" />
              <span>{uploadingFiles ? 'Đang tải & bóc tách tệp...' : 'Tải tệp (.docx, .pdf, .pptx, .xlsx, .zip) hoặc ảnh'}</span>
            </button>

            {attachedFiles.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '10px' }}>
                {attachedFiles.map((f, idx) => (
                  <div key={`${f.name}_${idx}`} className="brief-file-chip">
                    <span className="brief-file-name" title={f.name}>{f.name}</span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <span className="brief-file-meta">{f.size || 'Tài liệu'}</span>
                      {onRemoveFile && (
                        <button
                          type="button"
                          aria-label={`Gỡ tệp ${f.name}`}
                          onClick={() => onRemoveFile(f.name)}
                          className="brief-icon-danger"
                          style={{ padding: '1px 6px' }}
                        >
                          <i className="fa-solid fa-xmark" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="brief-card">
            <label htmlFor="brief-genre-select" className="brief-label">Thể loại bài viết</label>
            <select
              id="brief-genre-select"
              value={normalizedGenre}
              onChange={(e) => updateBriefField('genre', e.target.value)}
              className="brief-input"
              style={{ marginBottom: '10px' }}
            >
              {GENRE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>

            <label htmlFor="brief-editor-notes" className="brief-label">Ghi chú thực tế diễn ra</label>
            <textarea
              id="brief-editor-notes"
              rows={isWorkspace ? 5 : 3}
              value={brief.editorNotes || ''}
              onChange={(e) => updateBriefField('editorNotes', e.target.value)}
              placeholder="Ghi nhận thực tế tại sự kiện: số người tham dự thực tế, kết quả trao giải, phát biểu nổi bật chưa có trong kế hoạch gốc..."
              className="brief-textarea"
            />
          </div>

          {briefError && <div className="brief-alert-error">{briefError}</div>}

          <button
            type="button"
            disabled={preparingBrief}
            onClick={handlePrepareBrief}
            className="brief-btn-primary"
            style={{ width: '100%', padding: isWorkspace ? '11px 16px' : '8px 12px', fontSize: isWorkspace ? '13.5px' : '12px' }}
          >
            <i className={`fa-solid ${preparingBrief ? 'fa-circle-notch fa-spin' : 'fa-clipboard-list'}`} aria-hidden="true" />
            <span>{preparingBrief ? 'Đang tổng hợp dữ kiện & lập phiếu...' : 'Tổng hợp dữ kiện & lập Phiếu tóm tắt'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
