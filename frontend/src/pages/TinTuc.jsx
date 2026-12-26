import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import PaginationBar from '../components/PaginationBar';
import SubpageHeader from '../components/SubpageHeader';
import { useBookmarks } from '../context/useBookmarks';
import { formatViDate } from '../utils/formatDate';

function resolveImage(art) {
  const raw = art?.thumbImage || art?.image;
  if (!raw || raw.includes('/images/banner.jpg')) return '/uploads/thumbs/art_3_cover.jpg';
  return raw.startsWith('http') || raw.startsWith('/') ? raw : '/' + raw;
}

function formatCatLabel(name) {
  const raw = String(name || '').trim();
  if (!raw) return 'Tin tức';
  const map = {
    'hoạt động & phong trào': 'Hoạt động & Phong trào',
    'chăm lo & phúc lợi': 'Chăm lo & Phúc lợi',
    'thi đua & tuyên giáo': 'Thi đua & Tuyên giáo'
  };
  return map[raw.toLowerCase()] || raw;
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
    <>
      <SubpageHeader
        breadcrumbs={[{ label: 'Tin tức' }]}
        title="Tin tức và hoạt động"
        description="Cập nhật sự kiện, phong trào thi đua và hoạt động chăm lo đời sống đoàn viên toàn trường."
        rightSlot={
          <div className="position-relative" style={{ minWidth: '280px', maxWidth: '100%' }}>
            <label htmlFor="articleSearchInput" className="visually-hidden">
              Tìm kiếm bài viết, tác giả
            </label>
            <i
              className="fa-solid fa-magnifying-glass position-absolute"
              aria-hidden="true"
              style={{ left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)', fontSize: '13px' }}
            />
            <input
              type="search"
              id="articleSearchInput"
              className="form-control"
              style={{
                borderRadius: '6px',
                paddingLeft: '36px',
                minHeight: '40px',
                fontSize: '13.5px',
                border: '1px solid var(--line-control)',
                background: '#FFFFFF',
                color: 'var(--ink-primary)'
              }}
              placeholder="Tìm kiếm bài viết, tác giả..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
        }
      />

      <div className="subpage-content">
        <div className="container">
          <div className="doc-filter-bar mb-4" id="articleCategoryFilter" role="tablist" aria-label="Chuyên mục tin tức">
            <button
              type="button"
              role="tab"
              aria-selected={currentCategory === 'all'}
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
                  role="tab"
                  aria-selected={currentCategory === cat.name}
                  key={cat.id}
                  className={`doc-tab-btn ${currentCategory === cat.name ? 'active' : ''}`}
                  onClick={() => handleCategoryChange(cat.name)}
                >
                  {formatCatLabel(cat.name)} ({count})
                </button>
              );
            })}
            <button
              type="button"
              role="tab"
              aria-selected={currentCategory === 'saved'}
              className={`doc-tab-btn ${currentCategory === 'saved' ? 'active' : ''}`}
              onClick={() => handleCategoryChange('saved')}
            >
              Đã lưu ({bookmarks ? bookmarks.length : 0})
            </button>
          </div>

          {loading ? (
            <div className="text-center py-5" style={{ color: 'var(--ink-secondary)' }}>
              Đang tải danh sách bài viết...
            </div>
          ) : filteredArticles.length === 0 ? (
            <div className="text-center py-5 rounded-3 bg-white p-4" style={{ color: 'var(--ink-secondary)', boxShadow: 'var(--shadow-card)' }}>
              <p className="fw-bold mb-1" style={{ color: 'var(--ink-primary)' }}>Không tìm thấy bài viết nào khớp điều kiện</p>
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
                        <span className="meta-quiet-category" style={{ color: 'var(--tdmu-blue)' }}>
                          {formatCatLabel(leadArticle.categoryName || 'Tin tức')}
                        </span>
                        <span>{formatViDate(leadArticle.publishedAt || leadArticle.createdAt)}</span>
                      </div>
                      <h2 className="editorial-lead-title">
                        <Link to={`/bai-viet?id=${leadArticle.id}`}>{leadArticle.title}</Link>
                      </h2>
                      {leadArticle.summary && (
                        <p className="editorial-lead-sapo">{leadArticle.summary}</p>
                      )}
                      <div className="meta-quiet pt-2 mt-1" style={{ borderTop: '1px solid var(--line-subtle)' }}>
                        <span>{leadArticle.author || 'Ban Thường vụ'}</span>
                        <button
                          type="button"
                          className={`btn-bookmark-quiet ${isBookmarked(leadArticle.id) ? 'is-saved' : ''}`}
                          onClick={() => toggleBookmark(leadArticle)}
                        >
                          <i className={`fa-${isBookmarked(leadArticle.id) ? 'solid' : 'regular'} fa-bookmark`} aria-hidden="true" />
                          <span>{isBookmarked(leadArticle.id) ? 'Bỏ lưu bài viết' : 'Lưu đọc sau'}</span>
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
                          <span className="meta-quiet-category" style={{ color: 'var(--tdmu-blue)' }}>
                            {formatCatLabel(a.categoryName || a.category || a.ChuyenMuc || 'Tin tức')}
                          </span>
                          <span>{formatViDate(a.publishedAt || a.createdAt)}</span>
                        </div>
                        <button
                          type="button"
                          className={`btn-bookmark-quiet ${isBookmarked(a.id) ? 'is-saved' : ''}`}
                          style={isBookmarked(a.id) ? undefined : { color: 'var(--ink-secondary)' }}
                          onClick={() => toggleBookmark(a)}
                          aria-label={isBookmarked(a.id) ? `Bỏ lưu ${a.title}` : `Lưu ${a.title}`}
                        >
                          <i className={`fa-${isBookmarked(a.id) ? 'solid' : 'regular'} fa-bookmark`} aria-hidden="true" />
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
                <div className="mt-3">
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
    </>
  );
};

export default TinTuc;
