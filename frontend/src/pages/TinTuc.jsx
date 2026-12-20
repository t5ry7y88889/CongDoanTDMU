import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import PaginationBar from '../components/PaginationBar';
import { useBookmarks } from '../context/useBookmarks';
import { formatViDate } from '../utils/formatDate';

function resolveImage(art) {
  const raw = art?.thumbImage || art?.image;
  if (!raw || raw.includes('/images/banner.jpg')) return '/uploads/thumbs/art_3_cover.jpg';
  return raw.startsWith('http') || raw.startsWith('/') ? raw : '/' + raw;
}

const TinTuc = () => {
  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentCategory, setCurrentCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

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

  const showLead = filteredArticles.length > 0 && currentPage === 1 && currentCategory === 'all' && !searchQuery;
  const leadArticle = showLead ? filteredArticles[0] : null;
  const listPool = showLead ? filteredArticles.slice(1) : filteredArticles;

  const startIndex = (currentPage - 1) * pageSize;
  const currentList = listPool.slice(startIndex, startIndex + pageSize);

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Tin tức và hoạt động</span>
      </div>

      <div className="portal-surface p-3 p-md-4 mb-4">
        <h1 className="page-header-clean">Tin tức và hoạt động</h1>

        <div className="row g-3 align-items-center pb-3 mb-3" style={{ borderBottom: '1px solid #E2E8F0' }}>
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
                style={{ left: '12px', top: '12px', color: '#475569' }}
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

        {loading ? (
          <div className="text-center py-5" style={{ color: '#475569' }}>
            Đang tải danh sách bài viết...
          </div>
        ) : filteredArticles.length === 0 ? (
          <div className="text-center py-5" style={{ color: '#475569' }}>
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
            {leadArticle && (
              <article className="editorial-lead">
                <div className="row g-4 align-items-start">
                  <div className="col-lg-7">
                    <Link to={`/bai-viet?id=${leadArticle.id}`} className="editorial-lead-media mb-0" aria-label={leadArticle.title}>
                      <img
                        src={resolveImage(leadArticle)}
                        alt={leadArticle.title}
                        width="720"
                        height="405"
                        fetchPriority="high"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = '/uploads/thumbs/art_3_cover.jpg';
                        }}
                      />
                    </Link>
                  </div>
                  <div className="col-lg-5 d-flex flex-column gap-2">
                    <div className="meta-quiet">
                      <span className="meta-quiet-category">{leadArticle.categoryName || 'Tin tức'}</span>
                      <span>{formatViDate(leadArticle.publishedAt || leadArticle.createdAt)}</span>
                      <span>{(leadArticle.viewsCount ?? leadArticle.views ?? leadArticle.LuotXem ?? 0).toLocaleString('vi-VN')} lượt xem</span>
                    </div>
                    <h2 className="editorial-lead-title">
                      <Link to={`/bai-viet?id=${leadArticle.id}`}>{leadArticle.title}</Link>
                    </h2>
                    {leadArticle.summary && (
                      <p className="editorial-lead-sapo">{leadArticle.summary}</p>
                    )}
                    <div className="meta-quiet pt-2 mt-1" style={{ borderTop: '1px solid #E2E8F0' }}>
                      <span>{leadArticle.author || 'Ban Thường vụ'}</span>
                      <button
                        type="button"
                        className="btn btn-sm p-0 bg-transparent border-0 text-decoration-underline"
                        style={{ color: isBookmarked(leadArticle.id) ? '#B91C1C' : '#002855', fontSize: '13px', fontWeight: 600 }}
                        onClick={() => toggleBookmark(leadArticle)}
                      >
                        {isBookmarked(leadArticle.id) ? 'Bỏ lưu bài viết' : 'Lưu đọc sau'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            )}

            <div className="news-row-list">
              {currentList.map((a) => (
                <article className="news-row-item" key={a.id}>
                  <Link to={`/bai-viet?id=${a.id}`} className="news-row-thumb" aria-label={a.title}>
                    <img
                      src={resolveImage(a)}
                      alt={a.title}
                      width="360"
                      height="225"
                      loading="eager"
                      decoding="async"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/uploads/thumbs/art_3_cover.jpg';
                      }}
                    />
                  </Link>
                  <div className="news-row-body">
                    <div className="meta-quiet justify-content-between">
                      <div className="d-flex flex-wrap align-items-center gap-3">
                        <span className="meta-quiet-category">{a.categoryName || a.category || a.ChuyenMuc || 'Tin tức'}</span>
                        <span>{formatViDate(a.publishedAt || a.createdAt)}</span>
                        <span>{(a.viewsCount ?? a.views ?? a.LuotXem ?? 0).toLocaleString('vi-VN')} lượt xem</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm p-0 bg-transparent border-0"
                        style={{ color: isBookmarked(a.id) ? '#B91C1C' : '#475569', fontSize: '13px' }}
                        onClick={() => toggleBookmark(a)}
                        aria-label={isBookmarked(a.id) ? `Bỏ lưu ${a.title}` : `Lưu ${a.title}`}
                      >
                        <i className={`fa-${isBookmarked(a.id) ? 'solid' : 'regular'} fa-bookmark me-1`} aria-hidden="true" />
                        <span>{isBookmarked(a.id) ? 'Đã lưu' : 'Lưu'}</span>
                      </button>
                    </div>
                    <h3 className="news-row-title">
                      <Link to={`/bai-viet?id=${a.id}`}>{a.title}</Link>
                    </h3>
                    {a.summary && <p className="news-row-sapo">{a.summary}</p>}
                  </div>
                </article>
              ))}
            </div>

            {listPool.length > 0 && (
              <div className="mt-4 pt-3" style={{ borderTop: '1px solid #E2E8F0' }}>
                <PaginationBar
                  currentPage={currentPage}
                  totalItems={listPool.length}
                  pageSize={pageSize}
                  pageSizeOptions={[8, 16, 24]}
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
    </div>
  );
};

export default TinTuc;
