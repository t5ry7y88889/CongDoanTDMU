import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBookmarks } from '../context/useBookmarks';
import { stripDuplicateLeadAndTitle } from '../utils/sanitizeHtml';
import { notify } from '../utils/dialog';
import { formatViDate } from '../utils/formatDate';
import { getStoredUser } from '../utils/authFetch';

const BaiViet = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const articleId = searchParams.get('id') || '1';

  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState(() => {
    const u = getStoredUser();
    return { author_name: u?.ho_ten || u?.name || '', content: '' };
  });
  const [submittingComment, setSubmittingComment] = useState(false);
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
        const cRes = await fetch(`/api/comments?article_id=${articleId}`).then((r) => r.json());
        if (active && cRes.success && Array.isArray(cRes.data)) {
          setComments(cRes.data.filter((c) => String(c.article_id) === String(articleId)));
        }
      } catch (err) {
        console.warn('Comments fetch error:', err);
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

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    if (!newComment.content.trim()) return;

    try {
      setSubmittingComment(true);
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          article_id: parseInt(articleId, 10),
          author_name: newComment.author_name,
          content: newComment.content
        })
      }).then((r) => r.json());

      if (res.success && res.data) {
        setComments((prev) => [res.data, ...prev]);
        setNewComment((prev) => ({ ...prev, content: '' }));
      } else {
        notify(res.error || 'Không thể gửi bình luận.');
      }
    } catch {
      notify('Lỗi gửi bình luận!');
    } finally {
      setSubmittingComment(false);
    }
  };

  const copyArticleLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      notify('Đã sao chép liên kết bài viết vào bộ nhớ tạm.');
    }
  };

  if (loading) {
    return (
      <div className="container my-5 text-center py-5" style={{ color: '#475569' }}>
        Đang tải toàn văn bài viết từ hệ thống...
      </div>
    );
  }

  if (!article) {
    return (
      <div className="container my-5">
        <div className="portal-surface p-5 text-center">
          <h1 className="page-header-clean d-inline-block">Không tìm thấy bài viết</h1>
          <p style={{ color: '#475569' }}>Bài viết có thể đã bị gỡ hoặc chưa được xuất bản.</p>
          <Link to="/tin-tuc" className="btn-portal-access mt-2">Quay lại trang tin tức</Link>
        </div>
      </div>
    );
  }

  const publishedDate = formatViDate(article.publishedAt || article.createdAt);
  const viewsCount = article.viewsCount ?? article.views ?? article.LuotXem ?? 0;

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <Link to="/tin-tuc">Tin tức và hoạt động</Link> / <span>{article.categoryName || article.category || 'Hoạt động công đoàn'}</span>
      </div>

      <div className="row g-4 align-items-start">
        <div className="col-lg-8">
          <article className="portal-surface p-3 p-md-5">
            <div className="meta-quiet mb-2">
              <span className="meta-quiet-category">{article.categoryName || article.category || 'Hoạt động công đoàn'}</span>
              {publishedDate && <span>{publishedDate}</span>}
              <span>{viewsCount.toLocaleString('vi-VN')} lượt xem</span>
              <span>{comments.length} bình luận</span>
            </div>

            <h1
              className="mb-3"
              style={{
                fontFamily: "'Merriweather', Georgia, serif",
                fontSize: 'clamp(24px, 2.6vw, 32px)',
                fontWeight: 700,
                lineHeight: 1.32,
                color: '#0F172A',
                textAlign: 'left'
              }}
            >
              {article.title}
            </h1>

            <div className="meta-quiet pb-3 mb-4" style={{ borderBottom: '1px solid #E2E8F0' }}>
              <span>Tác giả: <strong style={{ color: '#0F172A' }}>{article.author || article.TacGia || 'Ban Thường vụ'}</strong></span>
            </div>

            <div
              className="d-flex align-items-center justify-content-between gap-3 flex-wrap p-3 mb-4"
              style={{ background: '#F7F8FA', border: '1px solid #E2E8F0', borderRadius: '6px' }}
            >
              <div className="d-flex align-items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  className="btn-portal-access border-0 justify-content-center"
                  style={{ width: '40px', height: '40px', padding: 0, background: isSpeaking ? '#B91C1C' : '#002855' }}
                  aria-label={isSpeaking ? 'Dừng phát thanh' : 'Nghe phát thanh bản tin'}
                >
                  <i className={`fa-solid ${isSpeaking ? 'fa-pause' : 'fa-play'}`} aria-hidden="true" />
                </button>
                <div>
                  <div className="fw-semibold" style={{ color: '#0F172A', fontSize: '14px' }}>Nghe bản tin</div>
                  <div style={{ color: '#475569', fontSize: '12.5px' }}>
                    {isSpeaking ? 'Đang phát nội dung bằng giọng đọc trình duyệt' : 'Đọc tự động nội dung bài viết bằng giọng nói'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={copyArticleLink}
                style={{
                  background: '#FFFFFF',
                  color: '#002855',
                  border: '1px solid #CBD5E1',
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
                  style={{ color: '#334155', fontSize: '16px', lineHeight: 1.65 }}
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
                  <figcaption className="mt-2" style={{ fontSize: '13px', color: '#475569' }}>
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
              style={{ borderTop: '1px solid #E2E8F0', borderBottom: '1px solid #E2E8F0' }}
            >
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleLike}
                  style={{
                    background: isLiked ? '#F0FDF4' : '#FFFFFF',
                    color: isLiked ? '#15803D' : '#0F172A',
                    border: `1px solid ${isLiked ? '#BBF7D0' : '#CBD5E1'}`,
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
                    background: isClapped ? '#FFFBEB' : '#FFFFFF',
                    color: isClapped ? '#B45309' : '#0F172A',
                    border: `1px solid ${isClapped ? '#FDE68A' : '#CBD5E1'}`,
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
                    background: isBookmarked(article.id) ? '#FEF2F2' : '#FFFFFF',
                    color: isBookmarked(article.id) ? '#B91C1C' : '#002855',
                    border: `1px solid ${isBookmarked(article.id) ? '#FECACA' : '#CBD5E1'}`,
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

            <div className="pt-2">
              <h2 className="section-header-clean">Ý kiến và thảo luận ({comments.length})</h2>

              <form onSubmit={handleSubmitComment} className="mb-4">
                <div className="row g-2">
                  <div className="col-md-4">
                    <label htmlFor="commentAuthorInput" className="visually-hidden">Họ và tên người bình luận</label>
                    <input
                      id="commentAuthorInput"
                      type="text"
                      className="form-control"
                      style={{ borderColor: '#CBD5E1', borderRadius: '6px' }}
                      placeholder="Họ và tên của bạn"
                      value={newComment.author_name}
                      onChange={(e) => setNewComment({ ...newComment, author_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-8">
                    <div className="input-group">
                      <label htmlFor="commentContentInput" className="visually-hidden">Nội dung ý kiến thảo luận</label>
                      <input
                        id="commentContentInput"
                        type="text"
                        className="form-control"
                        style={{ borderColor: '#CBD5E1' }}
                        placeholder="Viết ý kiến thảo luận về bài viết..."
                        value={newComment.content}
                        onChange={(e) => setNewComment({ ...newComment, content: e.target.value })}
                        required
                      />
                      <button
                        type="submit"
                        className="btn-portal-access border-0"
                        disabled={submittingComment}
                        aria-label="Gửi ý kiến thảo luận"
                      >
                        {submittingComment ? 'Đang gửi...' : 'Gửi'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {comments.length === 0 ? (
                <p className="mb-0" style={{ color: '#475569', fontSize: '14px' }}>
                  Chưa có bình luận nào cho bài viết này.
                </p>
              ) : (
                <div className="d-flex flex-column gap-3">
                  {comments.map((c, i) => (
                    <div key={c.id || i} className="p-3" style={{ background: '#F7F8FA', border: '1px solid #E2E8F0', borderRadius: '6px' }}>
                      <div className="d-flex justify-content-between align-items-baseline gap-2 mb-1">
                        <strong style={{ color: '#002855', fontSize: '14px' }}>
                          {c.author_name || c.author || 'Đoàn viên'}
                        </strong>
                        <span style={{ color: '#475569', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
                          {formatViDate(c.createdAt)}
                        </span>
                      </div>
                      <div style={{ fontSize: '14px', color: '#1E293B', lineHeight: 1.6 }}>{c.content}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        </div>

        <aside className="col-lg-4 d-flex flex-column gap-4">
          <div className="portal-surface p-3 p-md-4">
            <h2 className="section-header-clean">Tin tức liên quan</h2>
            <div className="ledger-list">
              {relatedArticles.map((r) => (
                <Link
                  key={r.id}
                  to={`/bai-viet?id=${r.id}`}
                  className="py-2 text-decoration-none d-block"
                  style={{ borderBottom: '1px solid #E2E8F0' }}
                >
                  <div className="fw-semibold mb-1" style={{ color: '#0F172A', fontSize: '14px', lineHeight: 1.45 }}>
                    {r.title}
                  </div>
                  <div style={{ color: '#475569', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
                    {formatViDate(r.publishedAt || r.createdAt)}
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="portal-surface p-3 p-md-4">
            <h2 className="section-header-clean">Đường dẫn nhanh</h2>
            <ul className="quiet-link-list">
              <li><Link to="/van-ban">Kho văn bản chỉ đạo</Link></li>
              <li><Link to="/bieu-mau">Kho biểu mẫu nghiệp vụ</Link></li>
              <li><Link to="/phuc-loi-doan-vien">Chính sách phúc lợi</Link></li>
              <li><Link to="/lien-he">Hòm thư góp ý</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default BaiViet;
