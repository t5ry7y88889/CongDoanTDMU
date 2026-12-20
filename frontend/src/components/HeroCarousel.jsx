import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const defaultSlides = [
  {
    id: 1,
    image: '/uploads/thumbs/art_3_cover.jpg',
    title: 'Công đoàn Cơ sở Trường Đại học Thủ Dầu Một',
    subtitle: 'Đổi mới - Dân chủ - Đoàn kết - Phát triển vì quyền lợi chính đáng của đoàn viên và người lao động',
    linkUrl: '/gioi-thieu'
  }
];

const HeroCarousel = () => {
  const [slides, setSlides] = useState(defaultSlides);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    fetch('/api/banners')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          const formatted = res.data.map((b) => ({
            id: b.id,
            image: b.thumbImage || b.image || b.HinhAnhUrl || '/uploads/thumbs/art_3_cover.jpg',
            title: b.title || b.TieuDe || '',
            subtitle: b.subtitle || b.PhuDe || '',
            linkUrl: b.linkUrl || b.DuongDanLienKet || '/gioi-thieu'
          }));
          setSlides(formatted);
        } else {
          fetch('/api/articles?status=published&summaryOnly=1')
            .then((r) => r.json())
            .then((artRes) => {
              if (artRes.success && Array.isArray(artRes.data) && artRes.data.length > 0) {
                const validArticles = artRes.data.filter((a) => a.image && !a.image.includes('banner.jpg')).slice(0, 4);
                const topList = validArticles.length >= 2 ? validArticles : artRes.data.slice(0, 4);
                const formatted = topList.map((a) => ({
                  id: a.id,
                  articleId: a.id,
                  image: a.thumbImage || a.image || '/uploads/thumbs/art_3_cover.jpg',
                  title: a.title,
                  subtitle: a.summary
                    ? a.summary.length > 140
                      ? a.summary.slice(0, 140) + '...'
                      : a.summary
                    : 'Công đoàn Trường Đại học Thủ Dầu Một',
                  linkUrl: `/bai-viet?id=${a.id}`
                }));
                if (formatted.length > 0) setSlides(formatted);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [slides.length, isPaused]);

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <section id="sectionslide" className="my-3" aria-roledescription="carousel" aria-label="Tiêu điểm Công đoàn TDMU">
      <div className="container">
        <div className="hero-banner-stage position-relative overflow-hidden">
          {slides.map((s, idx) => {
            const targetUrl = s.linkUrl || (s.articleId ? `/bai-viet?id=${s.articleId}` : '/gioi-thieu');
            const isExternal = targetUrl.startsWith('http://') || targetUrl.startsWith('https://');
            const isActiveSlide = idx === currentIndex;

            return (
              <div
                key={s.id || idx}
                className="hero-banner-slide"
                style={{ display: isActiveSlide ? 'block' : 'none', height: '100%' }}
                aria-hidden={!isActiveSlide}
              >
                <img
                  src={s.image}
                  alt={s.title}
                  width="1200"
                  height="360"
                  fetchPriority={idx === 0 ? 'high' : 'auto'}
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = '/uploads/thumbs/art_3_cover.jpg';
                  }}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <div className="hero-banner-scrim">
                  <div className="hero-banner-caption">
                    <h2 className="hero-banner-title">
                      {isExternal ? (
                        <a href={targetUrl} target="_blank" rel="noopener noreferrer" className="hero-banner-link">
                          {s.title}
                        </a>
                      ) : (
                        <Link to={targetUrl} className="hero-banner-link">
                          {s.title}
                        </Link>
                      )}
                    </h2>
                    {s.subtitle && <p className="hero-banner-subtitle">{s.subtitle}</p>}
                  </div>
                </div>
              </div>
            );
          })}

          {slides.length > 1 && (
            <div className="hero-banner-controls">
              <button
                type="button"
                className="hero-ctrl-btn"
                onClick={handlePrev}
                aria-label="Ảnh trước"
              >
                <i className="fa-solid fa-chevron-left" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="hero-ctrl-btn"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Tiếp tục tự động chuyển ảnh' : 'Tạm dừng chuyển ảnh'}
                title={isPaused ? 'Tiếp tục chuyển ảnh' : 'Tạm dừng chuyển ảnh'}
              >
                <i className={`fa-solid ${isPaused ? 'fa-play' : 'fa-pause'}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="hero-ctrl-btn"
                onClick={handleNext}
                aria-label="Ảnh tiếp theo"
              >
                <i className="fa-solid fa-chevron-right" aria-hidden="true" />
              </button>
              <span className="hero-slide-counter" aria-live="polite">
                {currentIndex + 1} / {slides.length}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default HeroCarousel;
