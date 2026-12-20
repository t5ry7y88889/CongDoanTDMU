import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import HeroCarousel from '../components/HeroCarousel';
import { formatViDateTime } from '../utils/formatDate';

const FALLBACK_EXTERNAL_LINKS = [
  { id: 1, title: 'Đại học Thủ Dầu Một', url: 'https://tdmu.edu.vn/' },
  { id: 2, title: 'Đảng Bộ ĐH Thủ Dầu Một', url: 'https://danguy.tdmu.edu.vn/' },
  { id: 3, title: 'Tổng LĐLĐ Việt Nam', url: 'https://congdoanvietnam.vn' },
  { id: 4, title: 'LĐLĐ Tỉnh Bình Dương', url: 'https://binhduong.congdoan.vn/' },
  { id: 5, title: 'Báo Lao Động', url: 'https://laodong.vn/' },
  { id: 6, title: 'Phần mềm quản lý đoàn viên', url: 'http://doanvien.congdoan.vn/' }
];

function resolveArticleImage(art) {
  const raw = art?.thumbImage || art?.image;
  if (!raw) return '/images/banner.jpg';
  return raw.startsWith('http') || raw.startsWith('/') ? raw : '/' + raw;
}

function truncateText(text, maxLen) {
  if (!text) return '';
  return text.length > maxLen ? text.slice(0, maxLen).trimEnd() + '...' : text;
}

const Home = () => {
  const [articles, setArticles] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [externalLinks, setExternalLinks] = useState([]);
  const [quickNotices, setQuickNotices] = useState([]);
  const [stats, setStats] = useState({ online: 1, totalViews: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/articles?status=published&summaryOnly=1')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) {
          setArticles(data.data);
        }
      })
      .catch((err) => console.error('Error fetching live articles:', err))
      .finally(() => setLoading(false));

    fetch('/api/documents')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) {
          setDocuments(data.data.slice(0, 6));
        }
      })
      .catch(() => {});

    fetch('/api/external-links')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data) && data.data.length > 0) {
          setExternalLinks(data.data);
        }
      })
      .catch(() => {});

    fetch('/api/quick-notices')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) {
          setQuickNotices(data.data);
        }
      })
      .catch(() => {});

    const fetchStats = () => {
      fetch('/api/stats/realtime')
        .then((r) => r.json())
        .then((data) => {
          if (data && data.success) {
            setStats({
              online: data.online || 1,
              totalViews: data.totalViews || 0
            });
          }
        })
        .catch(() => {});
    };

    fetchStats();
    fetch('/api/stats/ping', { method: 'POST' }).catch(() => {});
    const interval = setInterval(() => {
      fetch('/api/stats/ping', { method: 'POST' })
        .then(() => fetchStats())
        .catch(() => {});
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const leadArticle = articles[0] || null;
  const secondaryArticles = articles.slice(1, 6);
  const linksToRender = externalLinks.length > 0 ? externalLinks : FALLBACK_EXTERNAL_LINKS;

  return (
    <>
      <HeroCarousel />

      <section className="my-4" id="tintuc">
        <div className="container">
          <div className="row g-4 align-items-start">
            <div className="col-lg-8">
              <div className="portal-surface p-3 p-md-4 mb-4">
                <div className="d-flex align-items-baseline justify-content-between gap-3 flex-wrap mb-3">
                  <h1 className="page-header-clean mb-0 flex-grow-1">Tin tức và hoạt động</h1>
                  <Link
                    to="/tin-tuc"
                    className="fw-semibold text-decoration-none"
                    style={{ color: '#002855', fontSize: '14px', whiteSpace: 'nowrap' }}
                  >
                    Xem tất cả tin tức
                  </Link>
                </div>

                {loading ? (
                  <div className="py-5 text-center" style={{ color: '#475569' }}>
                    Đang tải bản tin từ cơ sở dữ liệu...
                  </div>
                ) : !leadArticle ? (
                  <div className="py-5 text-center" style={{ color: '#475569' }}>
                    Chưa có bài viết nào được xuất bản.
                  </div>
                ) : (
                  <>
                    <article className="editorial-lead">
                      <Link
                        to={`/bai-viet?id=${leadArticle.id}`}
                        className="editorial-lead-media"
                        aria-label={leadArticle.title}
                      >
                        <img
                          src={resolveArticleImage(leadArticle)}
                          alt={leadArticle.title}
                          width="720"
                          height="405"
                          loading="eager"
                          decoding="async"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = '/images/banner.jpg';
                          }}
                        />
                      </Link>
                      <div className="meta-quiet">
                        <span className="meta-quiet-category">{leadArticle.categoryName || 'Tin tức'}</span>
                        <span>{formatViDateTime(leadArticle.publishedAt || leadArticle.createdAt) || 'Đang cập nhật'}</span>
                        <span>{(leadArticle.viewsCount || leadArticle.views || leadArticle.LuotXem || 0).toLocaleString('vi-VN')} lượt xem</span>
                      </div>
                      <h2 className="editorial-lead-title">
                        <Link to={`/bai-viet?id=${leadArticle.id}`}>{leadArticle.title}</Link>
                      </h2>
                      {leadArticle.summary && (
                        <p className="editorial-lead-sapo">{truncateText(leadArticle.summary, 240)}</p>
                      )}
                    </article>

                    {secondaryArticles.length > 0 && (
                      <div className="news-row-list">
                        {secondaryArticles.map((art) => (
                          <article className="news-row-item" key={art.id}>
                            <Link
                              to={`/bai-viet?id=${art.id}`}
                              className="news-row-thumb"
                              aria-label={art.title}
                            >
                              <img
                                src={resolveArticleImage(art)}
                                alt={art.title}
                                width="360"
                                height="225"
                                loading="lazy"
                                decoding="async"
                                onError={(e) => {
                                  e.target.onerror = null;
                                  e.target.src = '/images/banner.jpg';
                                }}
                              />
                            </Link>
                            <div className="news-row-body">
                              <div className="meta-quiet">
                                <span className="meta-quiet-category">{art.categoryName || 'Tin tức'}</span>
                                <span>{formatViDateTime(art.publishedAt || art.createdAt) || 'Đang cập nhật'}</span>
                                <span>{(art.viewsCount || art.views || art.LuotXem || 0).toLocaleString('vi-VN')} lượt xem</span>
                              </div>
                              <h3 className="news-row-title">
                                <Link to={`/bai-viet?id=${art.id}`}>{art.title}</Link>
                              </h3>
                              {art.summary && (
                                <p className="news-row-sapo">{truncateText(art.summary, 165)}</p>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="portal-surface p-3 p-md-4" id="sectionTB">
                <div className="d-flex align-items-baseline justify-content-between gap-3 flex-wrap mb-2">
                  <h2 className="section-header-clean mb-0 flex-grow-1">Văn bản mới ban hành</h2>
                  <Link
                    to="/van-ban"
                    className="fw-semibold text-decoration-none"
                    style={{ color: '#002855', fontSize: '13.5px', whiteSpace: 'nowrap' }}
                  >
                    Xem kho văn bản
                  </Link>
                </div>

                {documents.length > 0 ? (
                  <div className="ledger-list">
                    {documents.map((doc) => (
                      <Link
                        key={doc.id}
                        to={`/van-ban#${doc.loai_van_ban || 'tuyentruyen'}`}
                        className="ledger-row"
                      >
                        <span className="ledger-code">{doc.so_hieu}</span>
                        <span className="ledger-title">{doc.tieu_de}</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="mb-0 py-2" style={{ color: '#475569', fontSize: '14px' }}>
                    Chưa có văn bản chỉ đạo nào được đăng tải.
                  </p>
                )}
              </div>
            </div>

            <aside className="col-lg-4 d-flex flex-column gap-4">
              <div className="portal-surface p-3 p-md-4">
                <h2 className="section-header-clean">Thông báo nhanh</h2>
                {quickNotices.length > 0 ? (
                  <div className="ledger-list">
                    {quickNotices.map((notice, idx) => (
                      <div key={notice.id || idx} className="py-2" style={{ borderBottom: idx === quickNotices.length - 1 ? 'none' : '1px solid #E2E8F0' }}>
                        <div className="fw-semibold mb-1" style={{ color: '#0F172A', fontSize: '14px' }}>
                          {notice.title}
                        </div>
                        <div style={{ color: '#334155', fontSize: '13.5px', lineHeight: 1.55 }}>
                          {notice.linkUrl ? (
                            <Link to={notice.linkUrl} style={{ color: '#002855', textDecoration: 'underline', textUnderlineOffset: '2px' }}>
                              {notice.content}
                            </Link>
                          ) : (
                            notice.content
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mb-0" style={{ color: '#475569', fontSize: '14px' }}>
                    Hiện chưa có thông báo mới.
                  </p>
                )}
              </div>

              <div className="portal-surface p-3 p-md-4">
                <h2 className="section-header-clean">Liên kết website</h2>
                <ul className="quiet-link-list">
                  {linksToRender.map((link) => (
                    <li key={link.id || link.url}>
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {link.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="stats-quiet-box">
                <h2 className="section-header-clean">Thống kê truy cập</h2>
                <div className="stats-quiet-row">
                  <span>Đang truy cập</span>
                  <span className="stats-quiet-value">{stats.online.toLocaleString('vi-VN')}</span>
                </div>
                <div className="stats-quiet-row">
                  <span>Tổng lượt xem</span>
                  <span className="stats-quiet-value">{stats.totalViews.toLocaleString('vi-VN')}</span>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
};

export default Home;
