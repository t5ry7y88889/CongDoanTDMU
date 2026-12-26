import React, { useState, useEffect } from 'react';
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

const BaiViet = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const articleId = searchParams.get('id') || '1';

  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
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

  const handleToggleSpeech = () => {
    if (!('speechSynthesis' in window)) {
      notify('Trình duyệt của bạn không hỗ trợ tính năng phát thanh giọng nói tự động.');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      window._activeUtterance = null;
      return;
    }

    window.speechSynthesis.cancel();
    const rawText = `${article?.title || ''}. ${article?.summary || ''}. ${(article?.content_web || article?.content || article?.noi_dung || '').replace(/<[^>]*>?/gm, ' ')}`;
    const cleanText = rawText.replace(/\s+/g, ' ').trim();
    if (!cleanText) {
      notify('Nội dung bài viết chưa có văn bản để phát thanh.');
      return;
    }
    const utterance = new SpeechSynthesisUtterance(cleanText.slice(0, 2500));
    utterance.lang = 'vi-VN';
    utterance.rate = 0.95;

    const voices = window.speechSynthesis.getVoices() || [];
    const viVoice = voices.find((v) => (v.lang && v.lang.toLowerCase().startsWith('vi')) || (v.name && v.name.toLowerCase().includes('vietnam')));
    if (viVoice) utterance.voice = viVoice;

    utterance.onend = () => {
      setIsSpeaking(false);
      window._activeUtterance = null;
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      window._activeUtterance = null;
    };

    window._activeUtterance = utterance;
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  const copyArticleLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      notify('Đã sao chép liên kết bài viết vào bộ nhớ tạm.');
    }
  };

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

                <div className="meta-quiet pb-3 mb-4" style={{ borderBottom: '1px solid var(--line-subtle)' }}>
                  <span>Tác giả: <strong style={{ color: 'var(--ink-primary)' }}>{article.author || article.TacGia || 'Ban Thường vụ'}</strong></span>
                </div>

                <div
                  className="d-flex align-items-center justify-content-between gap-3 flex-wrap p-3 mb-4"
                  style={{ background: 'var(--tdmu-tint)', borderLeft: '3px solid var(--tdmu-blue)', borderRadius: '0 6px 6px 0' }}
                >
                  <div className="d-flex align-items-center gap-3">
                    <button
                      type="button"
                      onClick={handleToggleSpeech}
                      className="btn-portal-access border-0 justify-content-center"
                      style={{ width: '40px', height: '40px', padding: 0, background: isSpeaking ? 'var(--sem-pdf)' : 'var(--tdmu-navy)' }}
                      aria-label={isSpeaking ? 'Dừng phát thanh' : 'Nghe phát thanh bản tin'}
                    >
                      <i className={`fa-solid ${isSpeaking ? 'fa-pause' : 'fa-play'}`} aria-hidden="true" />
                    </button>
                    <div>
                      <div className="fw-semibold" style={{ color: 'var(--ink-primary)', fontSize: '14px' }}>Nghe bản tin</div>
                      <div style={{ color: 'var(--ink-secondary)', fontSize: '12.5px' }}>
                        {isSpeaking ? 'Đang phát nội dung bằng giọng đọc trình duyệt' : 'Đọc tự động nội dung bài viết bằng giọng nói'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={copyArticleLink}
                    style={{
                      background: '#FFFFFF',
                      color: 'var(--tdmu-blue)',
                      border: '1px solid var(--line-control)',
                      borderRadius: '6px',
                      padding: '6px 12px',
                      fontSize: '13px',
                      fontWeight: 600
                    }}
                  >
                    Sao chép liên kết
                  </button>
                </div>

                <div className="article-reading-measure">
                  {article.summary && (
                    <p
                      className="fw-semibold mb-4"
                      style={{ color: 'var(--ink-secondary)', fontSize: '16px', lineHeight: 1.65 }}
                    >
                      {article.summary}
                    </p>
                  )}

                  {(article.thumbImage || article.image) && !(article.content_web || article.noi_dung_web || article.content || '').includes('<img') && (
                    <figure className="mb-4">
                      <img
                        src={article.thumbImage || article.image}
                        alt={article.title}
                        width="800"
                        height="450"
                        className="img-fluid w-100"
                        style={{ maxHeight: '460px', objectFit: 'cover', borderRadius: '6px' }}
                      />
                      <figcaption className="mt-2" style={{ fontSize: '13px', color: 'var(--ink-secondary)' }}>
                        Ảnh minh họa: Cổng thông tin Công đoàn Trường Đại học Thủ Dầu Một
                      </figcaption>
                    </figure>
                  )}

                  <div
                    className="article-content"
                    dangerouslySetInnerHTML={{
                      __html: stripDuplicateLeadAndTitle(
                        article.content_web || article.noi_dung_web || article.content || `<p>${article.summary || 'Nội dung đang được cập nhật...'}</p>`,
                        article.title,
                        article.summary
                      )
                    }}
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
                        fontWeight: 600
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
                        fontWeight: 600
                      }}
                    >
                      Vỗ tay ({claps})
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(article)}
                      style={{
                        background: isBookmarked(article.id) ? 'var(--sem-pdf-bg)' : '#FFFFFF',
                        color: isBookmarked(article.id) ? 'var(--sem-pdf)' : 'var(--tdmu-blue)',
                        border: `1px solid ${isBookmarked(article.id) ? '#FECACA' : 'var(--line-control)'}`,
                        borderRadius: '6px',
                        padding: '6px 12px',
                        fontSize: '13.5px',
                        fontWeight: 600
                      }}
                    >
                      {isBookmarked(article.id) ? 'Đã lưu đọc sau' : 'Lưu đọc sau'}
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
