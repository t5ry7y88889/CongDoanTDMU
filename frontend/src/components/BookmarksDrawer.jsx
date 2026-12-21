import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatViDate } from '../utils/formatDate';

const BookmarksDrawer = ({ isOpen, onClose, bookmarks = [], onRemoveBookmark }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="bookmarksDrawerTitle">
      <button
        type="button"
        aria-label="Đóng tủ sách đọc sau"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.5)',
          border: 'none',
          zIndex: 1040
        }}
      />
      <div
        className="offcanvas offcanvas-end show d-flex flex-column bg-white"
        tabIndex="-1"
        style={{
          width: 'min(380px, 92vw)',
          zIndex: 1045,
          visibility: 'visible',
          borderLeft: '1px solid #E2E8F0',
          boxShadow: '-12px 0 32px rgba(15, 23, 42, 0.18)'
        }}
      >
        <div className="offcanvas-header text-white" style={{ background: '#002B52' }}>
          <h2 id="bookmarksDrawerTitle" className="offcanvas-title fw-bold fs-6 mb-0">
            <i className="fa-regular fa-bookmark me-2" aria-hidden="true" style={{ color: '#A6C8F5' }} />
            Tủ sách đọc sau ({bookmarks.length})
          </h2>
          <button type="button" className="btn-close btn-close-white" onClick={onClose} aria-label="Đóng" />
        </div>

        <div className="offcanvas-body p-3 flex-grow-1 overflow-auto" style={{ background: '#F8FAFC' }}>
          {bookmarks.length === 0 ? (
            <div className="text-center py-5" style={{ color: '#475569' }}>
              <i className="fa-solid fa-book-open fa-2x mb-3 d-block" aria-hidden="true" style={{ color: '#94A3B8' }} />
              <p className="mb-1 fw-bold" style={{ color: '#0F172A' }}>Tủ sách hiện đang trống</p>
              <small>Bấm vào biểu tượng đánh dấu trên các bài viết để lưu đọc lại khi cần.</small>
            </div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {bookmarks.map((item) => (
                <div key={item.id || item.article_id} className="p-2 rounded bg-white border position-relative">
                  <div className="d-flex gap-2 align-items-start">
                    {item.thumbnail && (
                      <img
                        src={item.thumbnail}
                        alt=""
                        width="64"
                        height="54"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = '/images/banner.jpg';
                        }}
                        className="rounded"
                        style={{ width: '64px', height: '54px', objectFit: 'cover', flexShrink: 0 }}
                      />
                    )}
                    <div className="flex-grow-1 pe-4">
                      <Link
                        to={`/bai-viet?id=${item.id || item.article_id}`}
                        className="fw-bold text-decoration-none"
                        style={{
                          fontSize: '13px',
                          color: '#002B52',
                          lineHeight: 1.4,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}
                        onClick={onClose}
                      >
                        {item.title}
                      </Link>
                      <div className="small mt-1" style={{ fontSize: '12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                        {formatViDate(item.date) || 'Gần đây'}
                      </div>
                    </div>
                  </div>
                  {onRemoveBookmark && (
                    <button
                      type="button"
                      className="btn btn-sm btn-link btn-tdmu-danger-text position-absolute top-0 end-0 p-2"
                      onClick={() => onRemoveBookmark(item.id || item.article_id)}
                      aria-label={`Bỏ lưu ${item.title}`}
                    >
                      <i className="fa-solid fa-xmark" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-3 bg-white border-top text-center" style={{ fontSize: '12px', color: '#475569' }}>
          Danh sách lưu trữ trực tiếp trên trình duyệt của bạn.
        </div>
      </div>
    </div>
  );
};

export default BookmarksDrawer;
