import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBookmarks } from '../context/useBookmarks';
import { stripDuplicateLeadAndTitle } from '../utils/sanitizeHtml';
import { notify } from '../utils/dialog';
import { formatViDate } from '../utils/formatDate';

function formatCatLabel(name) {
  const raw = String(name || '').trim();
  if (!raw) return 'Bài viết';
  const map = {
    'hoạt động & phong trào': 'Hoạt động & Phong trào',
    'chăm lo & phúc lợi': 'Chăm lo & Phúc lợi',
    'thi đua & tuyên giáo': 'Thi đua & Tuyên giáo'
  };
  return map[raw.toLowerCase()] || raw;
}

function resolveCoverImage(article) {
  const raw = String(article?.thumbImage || article?.image || '').trim();
  if (!raw || raw.includes('/images/banner.jpg')) return '';
  return raw.startsWith('http') || raw.startsWith('/') ? raw : `/${raw}`;
}

function normalizeImageBasename(src) {
  const clean = String(src || '').trim().split('?')[0].split('#')[0].toLowerCase();
  if (!clean) return '';
  const parts = clean.split('/');
  return parts[parts.length - 1] || '';
}

function bodyStartsWithExactImage(html, coverUrl) {
  if (!html || !coverUrl) return false;
  const coverClean = coverUrl.trim().split('?')[0].split('#')[0].toLowerCase();
  const coverBase = normalizeImageBasename(coverUrl);

  if (typeof document !== 'undefined') {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html;

    let firstMeaningful = wrapper.firstElementChild;
    while (firstMeaningful) {
      const hasMedia = Boolean(firstMeaningful.querySelector('img, figure'));
      const text = (firstMeaningful.textContent || '').trim();
      if (hasMedia || text.length > 0) break;
      firstMeaningful = firstMeaningful.nextElementSibling;
    }

    if (!firstMeaningful) return false;
    const leadingImg =
      firstMeaningful.tagName.toUpperCase() === 'IMG'
        ? firstMeaningful
        : firstMeaningful.querySelector('img');
    if (!leadingImg) return false;

    const leadingText = (firstMeaningful.textContent || '').trim();
    if (leadingText.length > 80) return false;

    const imgSrc = String(leadingImg.getAttribute('src') || '').trim().split('?')[0].split('#')[0].toLowerCase();
    if (!imgSrc) return false;
    return imgSrc === coverClean || (Boolean(coverBase) && normalizeImageBasename(imgSrc) === coverBase);
  }

  return false;
}

const BaiViet = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const articleId = searchParams.get('id') || '1';

  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [relatedArticles, setRelatedArticles] = useState([]);
  const [likes, setLikes] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [claps, setClaps] = useState(0);
  const [isClapped, setIsClapped] = useState(false);

  const { toggleBookmark, isBookmarked } = useBookmarks();

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/articles/${articleId}`).then((r) => r.json());
        if (active && res.success && res.data) {
          setArticle(res.data);
          setLikes(res.data.likes || res.data.likesCount || 0);
          setClaps(res.data.claps || res.data.clapsCount || 0);
        } else if (active) {
          setArticle(null);
        }
      } catch (err) {
        console.error('Error loading article:', err);
        if (active) setArticle(null);
      } finally {
        if (active) setLoading(false);
      }

      try {
        const rRes = await fetch('/api/articles?status=published&summaryOnly=1').then((r) => r.json());
        if (active && rRes.success && Array.isArray(rRes.data)) {
          setRelatedArticles(rRes.data.filter((a) => String(a.id) !== String(articleId)).slice(0, 5));
        }
      } catch (err) {
        console.warn('Related fetch error:', err);
      }
    };

    loadAll();
    window.scrollTo(0, 0);
    return () => {
      active = false;
    };
  }, [articleId]);

  useEffect(() => {
    if (article?.title) {
      document.title = `${article.title} - Công đoàn TDMU`;
    }
  }, [article?.title]);

  const handleLike = async () => {
    try {
      const res = await fetch(`/api/articles/${articleId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'like' })
      }).then((r) => r.json());
      if (res.success) {
        setIsLiked((prev) => !prev);
        if (res.likesCount !== undefined) setLikes(res.likesCount);
        else setLikes((prev) => (isLiked ? Math.max(0, prev - 1) : prev + 1));
      }
    } catch {
      notify('Không thể cập nhật lượt thích lúc này.');
    }
  };

  const handleClap = async () => {
    try {
      const res = await fetch(`/api/articles/${articleId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'clap' })
      }).then((r) => r.json());
      if (res.success) {
        setIsClapped((prev) => !prev);
        if (res.clapsCount !== undefined) setClaps(res.clapsCount);
        else setClaps((prev) => (isClapped ? Math.max(0, prev - 1) : prev + 1));
      }
    } catch {
      notify('Không thể cập nhật lượt vỗ tay lúc này.');
    }
  };

  const copyArticleLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      notify('Đã sao chép liên kết bài viết vào bộ nhớ tạm.');
    }
  };

  const sanitizedBodyHtml = useMemo(() => {
    if (!article) return '';
    return stripDuplicateLeadAndTitle(
      article.content_web || article.noi_dung_web || article.content || `<p>${article.summary || 'Nội dung đang được cập nhật...'}</p>`,
      article.title,
      article.summary
    );
  }, [article]);

  const leadCoverUrl = useMemo(() => resolveCoverImage(article), [article]);
  const showLeadCover = useMemo(
    () => Boolean(leadCoverUrl) && !bodyStartsWithExactImage(sanitizedBodyHtml, leadCoverUrl),
    [leadCoverUrl, sanitizedBodyHtml]
  );

  if (loading) {
    return (
      <div className="subpage-content">
        <div className="container py-5 text-center" style={{ color: 'var(--ink-secondary)' }}>
          Đang tải toàn văn bài viết từ hệ thống...
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="subpage-content">
        <div className="container py-4">
          <div className="portal-surface p-5 text-center">
            <h1 className="page-header-clean d-inline-block">Không tìm thấy bài viết</h1>
            <p style={{ color: 'var(--ink-secondary)' }}>Bài viết có thể đã bị gỡ hoặc chưa được xuất bản.</p>
            <Link to="/tin-tuc" className="btn-portal-access mt-2">Quay lại trang tin tức</Link>
          </div>
        </div>
      </div>
    );
  }

  const publishedDate = formatViDate(article.publishedAt || article.createdAt);
  const categoryLabel = formatCatLabel(article.categoryName || article.category || 'Hoạt động công đoàn');

  return (
    <>
      <section className="subpage-banner subpage-banner--slim">
        <div className="container">
          <nav className="subpage-breadcrumb mb-0" aria-label="Đường dẫn trang">
            <Link to="/">Trang chủ</Link>
            <span className="subpage-breadcrumb-sep" aria-hidden="true">/</span>
            <Link to="/tin-tuc">Tin tức</Link>
            <span className="subpage-breadcrumb-sep" aria-hidden="true">/</span>
            <span aria-current="page">{categoryLabel}</span>
          </nav>
        </div>
      </section>

      <div className="subpage-content">
        <div className="container">
          <div className="row g-4 align-items-start">
            <div className="col-lg-8">
              <article className="portal-surface p-3 p-md-5">
                <div className="meta-quiet mb-2">
                  <span className="meta-quiet-category">{categoryLabel}</span>
                  {publishedDate && <span>{publishedDate}</span>}
                </div>

                <h1
                  className="mb-3"
                  style={{
                    fontFamily: "'Be Vietnam Pro', sans-serif",
                    fontSize: 'clamp(24px, 2.6vw, 32px)',
                    fontWeight: 700,
                    lineHeight: 1.32,
                    color: 'var(--ink-primary)',
                    textAlign: 'left'
                  }}
                >
                  {article.title}
                </h1>

                <div
                  className="meta-quiet d-flex align-items-center justify-content-between flex-wrap gap-2 pb-3 mb-4"
                  style={{ borderBottom: '1px solid var(--line-subtle)' }}
                >
                  <span>
                    Tác giả:{' '}
                    <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                      {article.author || article.TacGia || 'Ban Thường vụ'}
                    </strong>
                  </span>

                  <div className="d-flex align-items-center flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={copyArticleLink}
                      className="d-inline-flex align-items-center gap-1 border-0 bg-transparent p-0"
                      style={{
                        color: 'var(--tdmu-blue)',
                        fontSize: '13px',
                        fontWeight: 500,
                        transition: 'color 0.14s ease'
                      }}
                    >
                      <i className="fa-regular fa-copy" aria-hidden="true" />
                      <span>Sao chép liên kết</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleBookmark(article)}
                      className="d-inline-flex align-items-center gap-1 border-0 bg-transparent p-0"
                      style={{
                        color: isBookmarked(article.id) ? 'var(--sem-pdf)' : 'var(--tdmu-blue)',
                        fontSize: '13px',
                        fontWeight: 500,
                        transition: 'color 0.14s ease'
                      }}
                    >
                      <i
                        className={`${isBookmarked(article.id) ? 'fa-solid' : 'fa-regular'} fa-bookmark`}
                        aria-hidden="true"
                      />
                      <span>{isBookmarked(article.id) ? 'Đã lưu đọc sau' : 'Lưu đọc sau'}</span>
                    </button>
                  </div>
                </div>

                <div className="article-reading-measure">
                  {article.summary && (
                    <p
                      className="mb-4"
                      style={{
                        color: 'var(--ink-secondary)',
                        fontSize: '16px',
                        fontWeight: 600,
                        lineHeight: 1.65
                      }}
                    >
                      {article.summary}
                    </p>
                  )}

                  {showLeadCover && (
                    <figure className="mb-4" style={{ margin: '0 0 24px 0' }}>
                      <img
                        src={leadCoverUrl}
                        alt={article.title}
                        width="800"
                        height="480"
                        loading="eager"
                        fetchPriority="high"
                        className="w-100"
                        style={{
                          width: '100%',
                          aspectRatio: '16 / 10',
                          maxHeight: '460px',
                          objectFit: 'cover',
                          objectPosition: 'center 25%',
                          borderRadius: '8px',
                          display: 'block',
                          background: 'var(--bg-well)'
                        }}
                        onError={(e) => {
                          const fig = e.currentTarget.closest('figure');
                          if (fig) fig.style.display = 'none';
                        }}
                      />
                    </figure>
                  )}

                  <div
                    className="article-content"
                    dangerouslySetInnerHTML={{ __html: sanitizedBodyHtml }}
                  />
                </div>

                <div
                  className="d-flex justify-content-between align-items-center flex-wrap gap-2 py-3 my-4"
                  style={{ borderTop: '1px solid var(--line-subtle)', borderBottom: '1px solid var(--line-subtle)' }}
                >
                  <div className="d-flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleLike}
                      style={{
                        background: isLiked ? '#F0FDF4' : '#FFFFFF',
                        color: isLiked ? '#15803D' : 'var(--ink-primary)',
                        border: `1px solid ${isLiked ? '#BBF7D0' : 'var(--line-control)'}`,
                        borderRadius: '6px',
                        padding: '6px 12px',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        transition: 'background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease'
                      }}
                    >
                      Thích ({likes})
                    </button>
                    <button
                      type="button"
                      onClick={handleClap}
                      style={{
                        background: isClapped ? 'var(--tdmu-accent-soft)' : '#FFFFFF',
                        color: isClapped ? 'var(--tdmu-blue)' : 'var(--ink-primary)',
                        border: `1px solid ${isClapped ? '#BFDBFE' : 'var(--line-control)'}`,
                        borderRadius: '6px',
                        padding: '6px 12px',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        transition: 'background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease'
                      }}
                    >
                      Vỗ tay ({claps})
                    </button>
                  </div>
                </div>

                <div
                  className="p-3 d-flex justify-content-between align-items-center flex-wrap gap-3"
                  style={{ background: 'var(--tdmu-tint)', borderLeft: '3px solid var(--tdmu-blue)', borderRadius: '0 6px 6px 0' }}
                >
                  <div>
                    <div className="fw-semibold" style={{ color: 'var(--tdmu-navy)', fontSize: '14.5px' }}>
                      Có ý kiến đóng góp hoặc thắc mắc về nội dung này?
                    </div>
                    <div style={{ color: 'var(--ink-secondary)', fontSize: '13px', marginTop: '2px' }}>
                      Gửi trực tiếp tới Ban Thường vụ Công đoàn và theo dõi phản hồi công khai tại Hộp thư góp ý.
                    </div>
                  </div>
                  <Link to="/lien-he#hop-thu-gop-y" className="btn-portal-access text-decoration-none">
                    Gửi góp ý &amp; xem phản hồi
                  </Link>
                </div>
              </article>
            </div>

            <aside className="col-lg-4 d-flex flex-column gap-4">
              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Tin tức liên quan</h2>
                <div className="portal-sidebar-body">
                  <div className="ledger-list">
                    {relatedArticles.map((r, idx) => (
                      <Link
                        key={r.id}
                        to={`/bai-viet?id=${r.id}`}
                        className="py-2 text-decoration-none d-block"
                        style={{ borderBottom: idx < relatedArticles.length - 1 ? '1px solid var(--line-subtle)' : 'none' }}
                      >
                        <div className="fw-semibold mb-1" style={{ color: 'var(--ink-primary)', fontSize: '14px', lineHeight: 1.45 }}>
                          {r.title}
                        </div>
                        <div style={{ color: 'var(--ink-muted)', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
                          {formatViDate(r.publishedAt || r.createdAt)}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Đường dẫn nhanh</h2>
                <div className="portal-sidebar-body">
                  <ul className="quiet-link-list">
                    <li><Link to="/van-ban">Kho văn bản chỉ đạo</Link></li>
                    <li><Link to="/bieu-mau">Kho biểu mẫu nghiệp vụ</Link></li>
                    <li><Link to="/phuc-loi-doan-vien">Chính sách phúc lợi</Link></li>
                    <li><Link to="/lien-he">Hộp thư góp ý</Link></li>
                  </ul>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </>
  );
};

export default BaiViet;
