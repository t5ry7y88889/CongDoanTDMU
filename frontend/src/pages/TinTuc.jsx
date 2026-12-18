import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import PaginationBar from '../components/PaginationBar';
import { useBookmarks } from '../context/useBookmarks';

const TinTuc = () => {
  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [externalLinks, setExternalLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentCategory, setCurrentCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const { bookmarks, toggleBookmark, isBookmarked } = useBookmarks();

  useEffect(() => {
    let active = true;
    fetch('/api/articles?status=published&summaryOnly=1')
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.data)) {
          setArticles(res.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch('/api/categories')
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.data)) {
          setCategories(res.data);
        }
      })
      .catch(() => {});

    fetch('/api/external-links')
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.data)) {
          setExternalLinks(res.data);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const handleCategoryChange = (cat) => {
    setCurrentCategory(cat);
    setCurrentPage(1);
  };

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const strip = (str) =>
    (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();

  const filteredArticles = articles.filter((a) => {
    if (currentCategory === 'saved') {
      return isBookmarked(a.id);
    }
    const cat = a.categoryName || a.category || a.ChuyenMuc || '';
    const matchCat =
      currentCategory === 'all' ||
      cat.toLowerCase() === currentCategory.toLowerCase() ||
      cat.toLowerCase().includes(currentCategory.toLowerCase()) ||
      String(a.categoryId) === String(currentCategory);

    const q = strip(searchQuery.trim());
    const matchSearch =
      !q ||
      strip(a.title).includes(q) ||
      strip(a.summary).includes(q) ||
      strip(a.author || a.TacGia).includes(q);

    return matchCat && matchSearch;
  });

  const showHero = filteredArticles.length > 0 && currentPage === 1 && currentCategory === 'all' && !searchQuery;
  const heroArticle = showHero ? filteredArticles[0] : null;
  const allGridArticles = showHero ? filteredArticles.slice(1) : filteredArticles;

  const startIndex = (currentPage - 1) * pageSize;
  const currentGridArticles = allGridArticles.slice(startIndex, startIndex + pageSize);

  return (
    <div className="container my-3">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Tin tức &amp; Sự kiện</span>
      </div>

      <div className="content-box mb-4 py-3">
        <h1 className="tieudelon mb-3">CHUYÊN TRANG TIN TỨC &amp; HOẠT ĐỘNG CÔNG ĐOÀN</h1>
        <div className="row g-3 align-items-center">
          <div className="col-lg-8">
            <div className="doc-filter-bar mb-0 border-0 pb-0 d-flex flex-wrap gap-2" id="articleCategoryFilter">
              <button
                type="button"
                className={`doc-tab-btn ${currentCategory === 'all' ? 'active' : ''}`}
                onClick={() => handleCategoryChange('all')}
              >
                Tất cả ({articles.length})
              </button>
              {categories.map((cat) => {
                const count = articles.filter((a) => a.categoryName === cat.name || a.categoryId === cat.id).length;
                return (
                  <button
                    type="button"
                    key={cat.id}
                    className={`doc-tab-btn ${currentCategory === cat.name ? 'active' : ''}`}
                    onClick={() => handleCategoryChange(cat.name)}
                  >
                    {cat.name} ({count})
                  </button>
                );
              })}
              <button
                type="button"
                className={`doc-tab-btn ${currentCategory === 'saved' ? 'active' : ''}`}
                onClick={() => handleCategoryChange('saved')}
              >
                <i className="fa-regular fa-bookmark me-1" aria-hidden="true" />
                Đã lưu ({bookmarks ? bookmarks.length : 0})
              </button>
            </div>
          </div>
          <div className="col-lg-4">
            <div className="position-relative">
              <label htmlFor="articleSearchInput" className="visually-hidden">
                Tìm kiếm bài viết, tác giả
              </label>
              <i
                className="fa-solid fa-magnifying-glass position-absolute"
                aria-hidden="true"
                style={{ left: '12px', top: '11px', color: '#64748B' }}
              />
              <input
                type="text"
                id="articleSearchInput"
                className="form-control"
                style={{ borderRadius: '6px', paddingLeft: '36px', fontSize: '13.5px', border: '1px solid #CBD5E1' }}
                placeholder="Tìm kiếm bài viết, tác giả..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-9">
          {loading ? (
            <div className="text-center py-5" style={{ color: '#475569' }}>
              <i className="fa-solid fa-circle-notch fa-spin fa-2x text-primary mb-3" aria-hidden="true" />
              <div>Đang tải danh sách bài viết...</div>
            </div>
          ) : filteredArticles.length === 0 ? (
            <div className="col-12 text-center p-5 bg-white rounded border" style={{ color: '#475569' }}>
              <p className="fw-bold mb-1" style={{ color: '#0F172A' }}>Không tìm thấy bài viết nào khớp điều kiện</p>
              <p className="small mb-3">Thử xóa từ khóa tìm kiếm hoặc chuyển sang chuyên mục khác.</p>
              {(currentCategory !== 'all' || searchQuery) && (
                <button
                  type="button"
                  className="btn-portal-access border-0"
                  onClick={() => {
                    setCurrentCategory('all');
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                >
                  Xem toàn bộ tin tức
                </button>
              )}
            </div>
          ) : (
            <>
              {heroArticle && (
                <article className="news-hero-headline mb-4">
                  <div className="row g-0">
                    <div className="col-md-7">
                      <Link to={`/bai-viet?id=${heroArticle.id}`} className="hero-img-wrap d-block">
                        <img
                          src={heroArticle.thumbImage || heroArticle.image || '/images/banner.jpg'}
                          className="hero-img"
                          alt={heroArticle.title}
                          width="640"
                          height="360"
                          fetchPriority="high"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = '/images/banner.jpg';
                          }}
                        />
                      </Link>
                    </div>
                    <div className="col-md-5 p-4 d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex align-items-center gap-2 mb-2">
                          <span
                            style={{
                              background: '#002855',
                              color: '#FCD34D',
                              fontWeight: 700,
                              fontSize: '11px',
                              padding: '3px 8px',
                              borderRadius: '4px'
                            }}
                          >
                            {heroArticle.categoryName || 'TIN TIÊU ĐIỂM'}
                          </span>
                          <span className="small" style={{ color: '#475569' }}>
                            {heroArticle.publishedAt
                              ? String(heroArticle.publishedAt).slice(0, 10)
                              : heroArticle.createdAt
                                ? String(heroArticle.createdAt).slice(0, 10)
                                : ''}
                          </span>
                        </div>
                        <h2 className="mt-1 mb-2" style={{ fontFamily: "'Merriweather', Georgia, serif", fontSize: '19px', fontWeight: 700, lineHeight: 1.45 }}>
                          <Link to={`/bai-viet?id=${heroArticle.id}`} style={{ color: '#002855', textDecoration: 'none' }}>
                            {heroArticle.title}
                          </Link>
                        </h2>

                        <p
                          className="small mt-2 mb-3"
                          style={{
                            color: '#334155',
                            lineHeight: 1.65,
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          }}
                        >
                          {heroArticle.summary || 'Thông tin hoạt động chính thức từ Công đoàn Trường Đại học Thủ Dầu Một.'}
                        </p>
                      </div>

                      <div>
                        <div className="d-flex justify-content-between align-items-center small mb-3 border-top pt-2" style={{ color: '#475569' }}>
                          <div className="d-flex align-items-center gap-3">
                            <span>
                              <i className="fa-regular fa-eye me-1" aria-hidden="true" />
                              <strong>{heroArticle.viewsCount ?? heroArticle.views ?? heroArticle.LuotXem ?? 0}</strong> lượt xem
                            </span>
                            <button
                              type="button"
                              className="btn btn-sm btn-link p-0 text-decoration-none"
                              style={{ color: isBookmarked(heroArticle.id) ? '#B91C1C' : '#475569' }}
                              onClick={() => toggleBookmark(heroArticle)}
                              aria-label={isBookmarked(heroArticle.id) ? 'Bỏ lưu bài viết tiêu điểm' : 'Lưu bài viết tiêu điểm để đọc sau'}
                            >
                              <i className={`fa-${isBookmarked(heroArticle.id) ? 'solid' : 'regular'} fa-bookmark me-1`} aria-hidden="true" />
                              <span>{isBookmarked(heroArticle.id) ? 'Đã lưu' : 'Lưu đọc sau'}</span>
                            </button>
                          </div>
                          <span className="fw-semibold" style={{ color: '#002855' }}>{heroArticle.author || 'Ban Thường vụ'}</span>
                        </div>
                        <Link
                          to={`/bai-viet?id=${heroArticle.id}`}
                          className="btn-portal-access w-100 justify-content-center"
                        >
                          <span>Đọc toàn văn bản tin</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              <div className="row g-3">
                {currentGridArticles.map((a) => (
                  <div className="col-md-6" key={a.id}>
                    <article className="magazine-card h-100 d-flex flex-column">
                      <Link to={`/bai-viet?id=${a.id}`} className="magazine-thumb-wrap d-block">
                        <img
                          src={a.thumbImage || a.image || '/images/banner.jpg'}
                          className="magazine-thumb"
                          alt={a.title}
                          width="420"
                          height="210"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = '/images/banner.jpg';
                          }}
                        />
                        <div className="position-absolute bottom-0 start-0 m-2">
                          <span
                            style={{
                              background: 'rgba(0, 40, 85, 0.92)',
                              color: '#FCD34D',
                              fontWeight: 700,
                              fontSize: '11px',
                              padding: '2px 8px',
                              borderRadius: '4px'
                            }}
                          >
                            {a.categoryName || a.category || a.ChuyenMuc || 'Tin tức'}
                          </span>
                        </div>
                      </Link>

                      <div className="p-3 d-flex flex-column justify-content-between flex-grow-1">
                        <div>
                          <h3 className="mb-2" style={{ fontFamily: "'Merriweather', Georgia, serif", fontSize: '15.5px', fontWeight: 700, lineHeight: 1.45 }}>
                            <Link to={`/bai-viet?id=${a.id}`} style={{ color: '#002855', textDecoration: 'none' }}>
                              {a.title}
                            </Link>
                          </h3>
                          <p
                            className="small mb-3"
                            style={{
                              color: '#475569',
                              fontSize: '13px',
                              lineHeight: 1.55,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden'
                            }}
                          >
                            {a.summary || ''}
                          </p>
                        </div>

                        <div className="d-flex justify-content-between align-items-center small pt-2 border-top" style={{ color: '#475569' }}>
                          <div>
                            <span className="me-3">
                              <i className="fa-regular fa-calendar me-1" aria-hidden="true" />
                              {a.publishedAt
                                ? String(a.publishedAt).slice(0, 10)
                                : a.createdAt
                                  ? String(a.createdAt).slice(0, 10)
                                  : ''}
                            </span>
                            <span>
                              <i className="fa-regular fa-eye me-1" aria-hidden="true" />
                              {a.viewsCount ?? a.views ?? a.LuotXem ?? 0}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-link p-1"
                            style={{ color: isBookmarked(a.id) ? '#B91C1C' : '#475569' }}
                            onClick={() => toggleBookmark(a)}
                            aria-label={isBookmarked(a.id) ? `Bỏ lưu ${a.title}` : `Lưu ${a.title}`}
                          >
                            <i className={`fa-${isBookmarked(a.id) ? 'solid' : 'regular'} fa-bookmark`} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  </div>
                ))}
              </div>

              {allGridArticles.length > 0 && (
                <div className="mt-4">
                  <PaginationBar
                    currentPage={currentPage}
                    totalItems={allGridArticles.length}
                    pageSize={pageSize}
                    pageSizeOptions={[6, 12, 24]}
                    onPageChange={(p) => setCurrentPage(p)}
                    onPageSizeChange={(s) => {
                      setPageSize(s);
                      setCurrentPage(1);
                    }}
                    itemLabel="bài viết"
                  />
                </div>
              )}
            </>
          )}
        </div>

        <aside className="col-lg-3" aria-label="Thông tin chuyên mục và liên kết">
          <div className="panel-tdmu mb-4">
            <h2 className="panel-heading-tdmu m-0">Chuyên mục tin bài</h2>
            <div className="list-group-tdmu">
              <button
                type="button"
                className="list-group-item w-100 text-start border-0 bg-transparent d-flex justify-content-between align-items-center"
                onClick={() => handleCategoryChange('all')}
                style={{ fontWeight: currentCategory === 'all' ? 700 : 500, color: currentCategory === 'all' ? '#002855' : '#334155' }}
              >
                <span>Tất cả bài viết</span>
                <span className="badge bg-light text-dark border">{articles.length}</span>
              </button>
              {categories.map((cat) => {
                const count = articles.filter((a) => a.categoryName === cat.name || a.categoryId === cat.id).length;
                return (
                  <button
                    type="button"
                    key={cat.id}
                    className="list-group-item w-100 text-start border-0 bg-transparent d-flex justify-content-between align-items-center"
                    onClick={() => handleCategoryChange(cat.name)}
                    style={{ fontWeight: currentCategory === cat.name ? 700 : 500, color: currentCategory === cat.name ? '#002855' : '#334155' }}
                  >
                    <span>{cat.name}</span>
                    <span className="badge bg-light text-dark border">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel-tdmu mb-4">
            <h2 className="panel-heading-tdmu m-0">Liên kết đơn vị</h2>
            <div className="list-group-tdmu">
              {externalLinks.length > 0 ? (
                externalLinks.map((link) => (
                  <a key={link.id} href={link.url} target="_blank" rel="noopener noreferrer" className="list-group-item">
                    {link.title}
                  </a>
                ))
              ) : (
                <>
                  <a href="https://tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Trường Đại học Thủ Dầu Một
                  </a>
                  <a href="https://danguy.tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Đảng bộ ĐH Thủ Dầu Một
                  </a>
                  <a href="https://congdoanvietnam.vn" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Tổng LĐLĐ Việt Nam
                  </a>
                  <a href="https://binhduong.congdoan.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    LĐLĐ Tỉnh Bình Dương
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="panel-tdmu">
            <h2 className="panel-heading-tdmu m-0">Số liệu chuyên trang</h2>
            <div className="p-3" style={{ fontSize: '13px', color: '#334155' }}>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Bài đã xuất bản</span>
                <strong>{articles.length}</strong>
              </div>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Tổng lượt đọc</span>
                <strong>{articles.reduce((sum, a) => sum + (a.viewsCount || a.views || 0), 0).toLocaleString('vi-VN')}</strong>
              </div>
              <div className="d-flex justify-content-between py-1">
                <span>Đang lưu trên máy bạn</span>
                <strong>{bookmarks ? bookmarks.length : 0}</strong>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default TinTuc;
