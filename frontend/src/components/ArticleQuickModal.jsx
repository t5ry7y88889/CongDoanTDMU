import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { sanitizeHtml } from '../utils/sanitizeHtml';

const ArticleQuickModal = ({ article, isOpen, onClose }) => {
  const [fullArticle, setFullArticle] = useState(null);
  const articleId = article?.id;
  const hasInlineContent = Boolean(article?.content);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !articleId) return;
    let cancelled = false;

    if (hasInlineContent) {
      fetch(`/api/articles/${articleId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'view' })
      }).catch(() => {});
    } else {
      fetch(`/api/articles/${articleId}`)
        .then((r) => r.json())
        .then((res) => {
          if (!cancelled && res.success && res.data) {
            setFullArticle(res.data);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, articleId, hasInlineContent]);

  if (!isOpen || !article) return null;

  const displayArticle = fullArticle && String(fullArticle.id) === String(articleId) ? fullArticle : article;
  const viewsCount =
    displayArticle.views !== undefined
      ? displayArticle.views
      : displayArticle.viewsCount !== undefined
        ? displayArticle.viewsCount
        : displayArticle.LuotXem || 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quickArticleModalTitle"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1055,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <button
        type="button"
        aria-label="Đóng cửa sổ xem nhanh"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.55)',
          border: 'none',
          padding: 0,
          margin: 0
        }}
      />
      <div
        className="modal-content bg-white position-relative"
        style={{
          zIndex: 1,
          width: '100%',
          maxWidth: '800px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1px solid #E2E8F0',
          boxShadow: '0 20px 44px rgba(15, 23, 42, 0.24)'
        }}
      >
        <div className="py-3 px-4 text-white d-flex justify-content-between align-items-center gap-3" style={{ background: '#002855' }}>
          <h2 id="quickArticleModalTitle" className="fs-6 fw-bold text-truncate mb-0" title={article.title}>
            {article.title}
          </h2>
          <button
            type="button"
            className="btn-close btn-close-white flex-shrink-0"
            onClick={onClose}
            aria-label="Đóng"
          />
        </div>

        <div className="p-4 bg-white overflow-auto" style={{ flex: 1 }}>
          <div className="d-flex flex-wrap align-items-center gap-3 small border-bottom pb-2 mb-3" style={{ color: '#475569' }}>
            <span>
              <i className="fa-regular fa-calendar me-1" aria-hidden="true" />
              {displayArticle.date || (displayArticle.publishedAt ? String(displayArticle.publishedAt).slice(0, 10) : 'Mới cập nhật')}
            </span>
            <span>
              <i className="fa-solid fa-user-pen me-1" aria-hidden="true" />
              {displayArticle.author || 'Ban Thường vụ'}
            </span>
            <span>
              <i className="fa-regular fa-eye me-1" aria-hidden="true" />
              {viewsCount} lượt xem
            </span>
            {displayArticle.categoryName && (
              <span className="badge bg-light text-dark border ms-auto">
                {displayArticle.categoryName}
              </span>
            )}
          </div>

          {(displayArticle.thumbImage || displayArticle.image) && (
            <img
              src={displayArticle.thumbImage || displayArticle.image}
              alt={displayArticle.title}
              width="750"
              height="360"
              className="img-fluid rounded mb-3 w-100"
              style={{ maxHeight: '360px', objectFit: 'cover' }}
            />
          )}

          <div
            style={{ fontSize: '15px', lineHeight: 1.8, color: '#1E293B' }}
            dangerouslySetInnerHTML={{
              __html: sanitizeHtml(displayArticle.content || `<p>${displayArticle.summary || ''}</p>`)
            }}
          />
        </div>

        <div className="py-2 px-4 d-flex justify-content-between align-items-center border-top" style={{ background: '#F8FAFC' }}>
          <Link
            to={`/bai-viet?id=${article.id}`}
            className="btn-portal-access"
            onClick={onClose}
          >
            <i className="fa-solid fa-up-right-from-square me-2" aria-hidden="true" />
            <span>Mở toàn văn bài báo</span>
          </Link>
          <button type="button" className="btn btn-light border btn-sm px-3 fw-semibold" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default ArticleQuickModal;
