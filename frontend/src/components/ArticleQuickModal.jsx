import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { sanitizeHtml } from '../utils/sanitizeHtml';

const ArticleQuickModal = ({ article, isOpen, onClose }) => {
  const [fullArticle, setFullArticle] = useState(null);
  const articleId = article?.id;
  const hasInlineContent = Boolean(article?.content);

  useEffect(() => {
    if (!isOpen || !articleId) return;
    let cancelled = false;

    if (hasInlineContent) {
      fetch(`/api/articles/${articleId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'view' })
      }).catch(err => console.error('Failed to increment view:', err));
    } else {
      fetch(`/api/articles/${articleId}`)
        .then(r => r.json())
        .then(res => {
          if (!cancelled && res.success && res.data) {
            setFullArticle(res.data);
          }
        })
        .catch(err => console.error('Failed to load article details:', err));
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, articleId, hasInlineContent]);

  if (!isOpen || !article) return null;

  const displayArticle = (fullArticle && String(fullArticle.id) === String(articleId)) ? fullArticle : article;
  const viewsCount = displayArticle.views !== undefined
    ? displayArticle.views
    : (displayArticle.viewsCount !== undefined ? displayArticle.viewsCount : (displayArticle.LuotXem || 0));

  return (
    <>
      <div className="modal-backdrop fade show" style={{ zIndex: 1050 }}></div>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        style={{ zIndex: 1055 }}
        onClick={onClose}
      >
        <div
          className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-content shadow-lg" style={{ borderRadius: '8px', overflow: 'hidden' }}>
            {/* Header */}
            <div className="modal-header py-3 px-4 text-white" style={{ background: '#002855' }}>
              <h5 className="modal-title fs-6 fw-bold text-truncate" title={article.title}>
                <i className="fa-solid fa-newspaper me-2 text-warning"></i>
                {article.title}
              </h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={onClose}
                aria-label="Close"
              ></button>
            </div>

              {/* Body */}
            <div className="modal-body p-4 bg-white">
              {/* Meta */}
              <div className="d-flex flex-wrap align-items-center gap-3 text-muted small border-bottom pb-2 mb-3">
                <span>
                  <i className="fa-regular fa-calendar me-1 text-primary"></i>
                  {displayArticle.date || displayArticle.createdAt || 'Mới cập nhật'}
                </span>
                <span>
                  <i className="fa-solid fa-user-pen me-1 text-primary"></i>
                  {displayArticle.author || 'Ban Thường Vụ'}
                </span>
                <span>
                  <i className="fa-regular fa-eye me-1 text-success"></i>
                  {viewsCount} lượt xem
                </span>
                {displayArticle.categoryName && (
                  <span className="badge bg-light text-primary border ms-auto">
                    {displayArticle.categoryName}
                  </span>
                )}
              </div>

              {/* Image */}
              {(displayArticle.thumbImage || displayArticle.image) && (
                <img
                  src={displayArticle.thumbImage || displayArticle.image}
                  alt={displayArticle.title}
                  className="img-fluid rounded mb-3 w-100 shadow-sm"
                  style={{ maxHeight: '360px', objectFit: 'cover' }}
                />
              )}

              {/* Content */}
              <div
                style={{ fontSize: '14.5px', lineHeight: 1.8, color: '#2d3748', textAlign: 'justify' }}
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(displayArticle.content || `<p>${displayArticle.summary || ''}</p>`)
                }}
              />
            </div>

            {/* Footer */}
            <div className="modal-footer bg-light py-2 px-4 d-flex justify-content-between">
              <Link
                to={`/bai-viet?id=${article.id}`}
                className="btn btn-primary btn-sm px-3"
                onClick={onClose}
              >
                <i className="fa-solid fa-up-right-from-square me-1"></i> Xem toàn văn trang riêng
              </Link>
              <button type="button" className="btn btn-secondary btn-sm px-3" onClick={onClose}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ArticleQuickModal;
