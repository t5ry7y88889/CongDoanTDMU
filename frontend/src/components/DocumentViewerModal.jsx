import React, { useEffect, useState } from 'react';

/**
 * Shared Document Reader Modal for Văn bản, Phúc lợi & Biểu mẫu PDFs.
 * Mirrors the live document-viewer capability of congdoan.tdmu.edu.vn
 * with a clean TDMU university chrome (slim navy bar + compact metadata strip + full-height PDF).
 */
const DocumentViewerModal = ({
  open,
  onClose,
  code,
  categoryLabel,
  title,
  issuer,
  dateLabel,
  fileSize,
  signer,
  sourceUrl,
  externalDocUrl,
  previewUrl,
  downloadUrl,
  fileType = 'pdf',
  note
}) => {
  const [loadedSrc, setLoadedSrc] = useState('');
  const isPdf = String(fileType || 'pdf').toLowerCase() === 'pdf' && Boolean(previewUrl);
  const viewerSrc = isPdf ? `${previewUrl}#view=FitH&navpanes=0` : '';
  const iframeLoaded = Boolean(viewerSrc) && loadedSrc === viewerSrc;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="tdmu-modal-backdrop doc-viewer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="docViewerModalTitle"
    >
      <button
        type="button"
        className="tdmu-modal-scrim"
        aria-label="Đóng trình xem tài liệu"
        onClick={onClose}
      />

      <div className="tdmu-modal-dialog doc-viewer-dialog">
        {/* Slim Navy Header Bar */}
        <header className="doc-viewer-head">
          <div className="doc-viewer-head-info">
            <div className="doc-viewer-badges">
              {code && <span className="doc-viewer-code">{code}</span>}
              {categoryLabel && <span className="doc-viewer-cat">{categoryLabel}</span>}
            </div>
            <h2 id="docViewerModalTitle" className="doc-viewer-title" title={title}>
              {title}
            </h2>
          </div>

          <div className="doc-viewer-actions">
            {isPdf && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="doc-viewer-btn"
                title="Mở toàn màn hình ở tab mới"
              >
                <i className="fa-solid fa-up-right-from-square" aria-hidden="true" />
                <span className="d-none d-md-inline">Mở tab mới</span>
              </a>
            )}
            {downloadUrl && (
              <a href={downloadUrl} className="doc-viewer-btn doc-viewer-btn-primary">
                <i className="fa-solid fa-download" aria-hidden="true" />
                <span className="d-none d-sm-inline">Tải tệp</span>
              </a>
            )}
            <button
              type="button"
              className="doc-viewer-close"
              aria-label="Đóng trình xem"
              onClick={onClose}
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Compact Single-Line Metadata Strip */}
        <div className="doc-viewer-meta">
          {issuer && (
            <span className="doc-viewer-meta-item">
              <strong>Ban hành:</strong> {issuer}
            </span>
          )}
          {dateLabel && (
            <span className="doc-viewer-meta-item" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <strong>Ngày:</strong> {dateLabel}
            </span>
          )}
          {signer && (
            <span className="doc-viewer-meta-item">
              <strong>Người ký:</strong> {signer}
            </span>
          )}
          {fileSize && (
            <span className="doc-viewer-meta-item">
              <strong>Tệp:</strong> {String(fileType || 'PDF').toUpperCase()} ({fileSize})
            </span>
          )}
          {externalDocUrl && (
            <a
              href={externalDocUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="doc-viewer-meta-link"
            >
              Bản Word (Google Docs)
            </a>
          )}
          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="doc-viewer-meta-link"
            >
              Nguồn gốc: congdoan.tdmu.edu.vn
            </a>
          )}
        </div>

        {/* Full-Height Live PDF Viewer */}
        <div className="doc-viewer-body">
          {isPdf ? (
            <>
              {!iframeLoaded && (
                <div className="doc-viewer-loading" aria-live="polite">
                  <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                  <span>Đang mở bản xem trước tài liệu gốc...</span>
                </div>
              )}
              <iframe
                key={viewerSrc}
                src={viewerSrc}
                title={title}
                className="doc-viewer-iframe"
                onLoad={() => setLoadedSrc(viewerSrc)}
              />
            </>
          ) : (
            <div className="doc-viewer-empty">
              <i className="fa-regular fa-file-zipper" style={{ fontSize: '36px', color: '#154E8A' }} aria-hidden="true" />
              <p className="fw-semibold mb-1 mt-3" style={{ color: '#1E293B', fontSize: '15px' }}>
                Định dạng .{String(fileType || '').toUpperCase()} không hỗ trợ xem trước trực tiếp
              </p>
              <p className="mb-3" style={{ color: '#526277', fontSize: '13.5px', maxWidth: '420px' }}>
                {note || 'Vui lòng tải tệp gốc về máy để mở và sử dụng đầy đủ nội dung.'}
              </p>
              {downloadUrl && (
                <a href={downloadUrl} className="btn-tdmu-primary">
                  <i className="fa-solid fa-download" aria-hidden="true" />
                  <span>Tải tệp gốc ({fileSize || fileType.toUpperCase()})</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Subtle Footer Fallback */}
        {isPdf && (
          <footer className="doc-viewer-foot">
            <span className="doc-viewer-foot-note">
              Nếu trình duyệt điện thoại không hiển thị khung PDF, hãy chọn{' '}
              <a href={previewUrl} target="_blank" rel="noopener noreferrer">
                Mở tab mới
              </a>{' '}
              hoặc{' '}
              <a href={downloadUrl}>Tải tệp gốc</a>.
            </span>
            <button type="button" className="doc-viewer-foot-close" onClick={onClose}>
              Đóng (Esc)
            </button>
          </footer>
        )}
      </div>
    </div>
  );
};

export default DocumentViewerModal;
