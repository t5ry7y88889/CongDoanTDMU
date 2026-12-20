import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import PortalSmartSearch from '../components/PortalSmartSearch';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { formatViDate } from '../utils/formatDate';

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
  if (!raw || raw.includes('/images/banner.jpg')) return '/uploads/thumbs/art_3_cover.jpg';
  return raw.startsWith('http') || raw.startsWith('/') ? raw : '/' + raw;
}

function parseDateChip(rawDate) {
  if (!rawDate) return { day: '--', month: 'Mới' };
  const d = new Date(String(rawDate).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return { day: '--', month: 'Mới' };
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: `Th${String(d.getMonth() + 1).padStart(2, '0')}`
  };
}

const Home = () => {
  const [articles, setArticles] = useState([]);
  const [banners, setBanners] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [templatesCount, setTemplatesCount] = useState(0);
  const [welfareList, setWelfareList] = useState([]);
  const [externalLinks, setExternalLinks] = useState([]);
  const [quickNotices, setQuickNotices] = useState([]);
  const [officeInfo, setOfficeInfo] = useState({
    address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
    hotline: '(0274) 3.815.184',
    email: 'congdoan@tdmu.edu.vn'
  });
  const [stats, setStats] = useState({ online: 1, totalViews: 0 });
  const [loading, setLoading] = useState(true);
  const [stageIndex, setStageIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    fetch('/api/articles?status=published&summaryOnly=1')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) setArticles(data.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));

    fetch('/api/banners')
      .then((r) => r.json())
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) {
          setBanners(res.data.filter((b) => b.image && !b.image.includes('banner.jpg')));
        }
      })
      .catch(() => {});

    fetch('/api/documents')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) setDocuments(data.data);
      })
      .catch(() => {});

    fetch('/api/templates')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) setTemplatesCount(data.data.length);
      })
      .catch(() => {});

    fetch('/api/welfare')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) setWelfareList(data.data);
      })
      .catch(() => {});

    fetch('/api/external-links')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data) && data.data.length > 0) setExternalLinks(data.data);
      })
      .catch(() => {});

    fetch('/api/quick-notices')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.data)) setQuickNotices(data.data);
      })
      .catch(() => {});

    getSiteSettings()
      .then((res) => {
        if (res?.success && res.data) {
          setOfficeInfo((prev) => ({
            address: res.data.address || prev.address,
            hotline: res.data.hotline || prev.hotline,
            email: res.data.email || prev.email
          }));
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

  // Combine top real articles + any valid admin banner into a unified above-the-fold lead stage
  const stageSlides = useMemo(() => {
    const slides = [];
    const seenUrls = new Set();

    articles.slice(0, 3).forEach((art) => {
      const href = `/bai-viet?id=${art.id}`;
      seenUrls.add(href);
      slides.push({
        id: `art-${art.id}`,
        title: art.title,
        summary: art.summary || '',
        image: resolveArticleImage(art),
        category: art.categoryName || 'Hoạt động công đoàn',
        date: formatViDate(art.publishedAt || art.createdAt),
        href,
        ctaLabel: 'Đọc bản tin'
      });
    });

    banners.forEach((b) => {
      const href = b.linkUrl || '/tin-tuc';
      if (seenUrls.has(href)) return;
      seenUrls.add(href);
      slides.push({
        id: `ban-${b.id}`,
        title: b.title,
        summary: b.subtitle || '',
        image: b.thumbImage || b.image,
        category: 'Tiêu điểm Công đoàn',
        date: '',
        href,
        ctaLabel: 'Xem chi tiết'
      });
    });

    return slides;
  }, [articles, banners]);

  useEffect(() => {
    if (stageSlides.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setStageIndex((prev) => (prev + 1) % stageSlides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [stageSlides.length, isPaused]);

  const activeSlide = stageSlides[stageIndex] || stageSlides[0] || null;
  const feedArticles = articles.slice(1, 5);
  const gridArticles = articles.length >= 6 ? articles.slice(5, 9) : articles.slice(1, 5);
  const featuredWelfare = welfareList.slice(0, 3);
  const recentDocs = documents.slice(0, 5);
  const linksToRender = externalLinks.length > 0 ? externalLinks : FALLBACK_EXTERNAL_LINKS;

  return (
    <>
      {/* BAND 1: Above-the-Fold Editorial Masthead Stage (No stacked giant banners) */}
      <section className="home-stage-band" aria-label="Tin tiêu điểm và thông báo mới nhất">
        <div className="container">
          {loading ? (
            <div className="py-5 text-center" style={{ color: '#475569' }}>
              Đang tải bản tin từ cơ sở dữ liệu...
            </div>
          ) : !activeSlide ? (
            <div className="py-5 text-center" style={{ color: '#475569' }}>
              Chưa có bài viết nào được xuất bản.
            </div>
          ) : (
            <div className="home-stage-grid">
              <article className="min-w-0">
                <div className="stage-lead-media-wrap">
                  <Link to={activeSlide.href} aria-label={activeSlide.title} className="d-block h-100">
                    <img
                      src={activeSlide.image}
                      alt={activeSlide.title}
                      width="760"
                      height="428"
                      fetchPriority="high"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/uploads/thumbs/art_3_cover.jpg';
                      }}
                    />
                  </Link>
                  {stageSlides.length > 1 && (
                    <div className="stage-slide-controls" aria-label="Điều khiển tin tiêu điểm">
                      <button
                        type="button"
                        className="hero-ctrl-btn"
                        onClick={() => setStageIndex((prev) => (prev - 1 + stageSlides.length) % stageSlides.length)}
                        aria-label="Tin tiêu điểm trước"
                      >
                        <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="hero-ctrl-btn"
                        onClick={() => setIsPaused((p) => !p)}
                        aria-label={isPaused ? 'Tiếp tục chuyển tin' : 'Tạm dừng chuyển tin'}
                      >
                        <i className={`fa-solid ${isPaused ? 'fa-play' : 'fa-pause'}`} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="hero-ctrl-btn"
                        onClick={() => setStageIndex((prev) => (prev + 1) % stageSlides.length)}
                        aria-label="Tin tiêu điểm kế tiếp"
                      >
                        <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                      </button>
                      <span className="hero-slide-counter" aria-live="polite">
                        {stageIndex + 1}/{stageSlides.length}
                      </span>
                    </div>
                  )}
                </div>

                <div className="stage-lead-body">
                  <div className="meta-quiet">
                    <span className="meta-quiet-category">{activeSlide.category}</span>
                    {activeSlide.date && <span>{activeSlide.date}</span>}
                  </div>
                  <h1 className="stage-lead-title">
                    <Link to={activeSlide.href}>{activeSlide.title}</Link>
                  </h1>
                  {activeSlide.summary && (
                    <p className="stage-lead-summary">{activeSlide.summary}</p>
                  )}
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <Link to={activeSlide.href} className="btn-tdmu-primary">
                      {activeSlide.ctaLabel}
                    </Link>
                    <Link to="/tin-tuc" className="btn-tdmu-outline">
                      Tất cả tin tức
                    </Link>
                  </div>
                </div>
              </article>

              <aside className="stage-feed-panel" aria-label="Thông báo và bản tin mới">
                <div className="band-heading-row mb-3">
                  <h2 className="band-heading" style={{ fontSize: '18px' }}>Bản tin mới cập nhật</h2>
                  <Link to="/tin-tuc" className="band-more-link">Xem thêm</Link>
                </div>

                <div className="stage-feed-list">
                  {feedArticles.map((art) => {
                    const chip = parseDateChip(art.publishedAt || art.createdAt);
                    return (
                      <div className="stage-feed-item" key={art.id}>
                        <div className="date-chip" aria-hidden="true">
                          <span className="date-chip-day">{chip.day}</span>
                          <span className="date-chip-month">{chip.month}</span>
                        </div>
                        <div className="min-w-0">
                          <span className="stage-feed-tag">{art.categoryName || 'Tin tức'}</span>
                          <h3 className="stage-feed-title">
                            <Link to={`/bai-viet?id=${art.id}`}>{art.title}</Link>
                          </h3>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {quickNotices.length > 0 && (
                  <div className="stage-notice-highlight">
                    <div className="fw-bold mb-1" style={{ fontSize: '13px', color: '#002855' }}>
                      <i className="fa-solid fa-bullhorn me-2" aria-hidden="true" style={{ color: '#B45309' }} />
                      Thông báo nhanh từ Văn phòng Công đoàn
                    </div>
                    <div className="d-flex flex-column gap-1">
                      {quickNotices.slice(0, 2).map((notice, idx) => (
                        <div key={notice.id || idx} style={{ fontSize: '13px', color: '#334155', lineHeight: 1.45 }}>
                          {notice.linkUrl ? (
                            <Link to={notice.linkUrl} className="fw-semibold text-decoration-underline">
                              {notice.content || notice.title}
                            </Link>
                          ) : (
                            <span>{notice.content || notice.title}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      </section>

      {/* BAND 2: Grounded Smart Search + 4-Column Quick Member Actions */}
      <section className="band-tint" aria-label="Tra cứu nhanh và tiện ích đoàn viên">
        <div className="container">
          <div className="band-heading-row mb-3">
            <h2 className="band-heading">Tra cứu nhanh và tiện ích đoàn viên</h2>
            <span style={{ fontSize: '13px', color: '#475569' }}>
              Dữ liệu đồng bộ từ kho văn bản, biểu mẫu và chính sách chính thức
            </span>
          </div>

          <PortalSmartSearch />

          <div className="quick-actions-grid mt-3">
            <Link to="/van-ban" className="quick-action-card">
              <span className="quick-action-icon">
                <i className="fa-solid fa-file-lines" aria-hidden="true" />
              </span>
              <span className="quick-action-title">Văn bản chỉ đạo &amp; điều hành</span>
              <span className="quick-action-meta">
                {documents.length > 0 ? `${documents.length} văn bản đang lưu hành` : 'Luật, quyết định, kế hoạch'}
              </span>
            </Link>

            <Link to="/bieu-mau" className="quick-action-card">
              <span className="quick-action-icon">
                <i className="fa-solid fa-folder-open" aria-hidden="true" />
              </span>
              <span className="quick-action-title">Biểu mẫu nghiệp vụ</span>
              <span className="quick-action-meta">
                {templatesCount > 0 ? `${templatesCount} mẫu đơn BM tải về ngay` : 'Mẫu gia nhập, trợ cấp, thi đua'}
              </span>
            </Link>

            <Link to="/phuc-loi-doan-vien" className="quick-action-card">
              <span className="quick-action-icon">
                <i className="fa-solid fa-heart-pulse" aria-hidden="true" />
              </span>
              <span className="quick-action-title">Chính sách phúc lợi</span>
              <span className="quick-action-meta">
                {welfareList.length > 0 ? `${welfareList.length} chương trình chăm lo đang áp dụng` : 'Khám sức khỏe, CEP, trợ cấp'}
              </span>
            </Link>

            <Link to="/lien-he#hop-thu-gop-y" className="quick-action-card">
              <span className="quick-action-icon">
                <i className="fa-solid fa-comments" aria-hidden="true" />
              </span>
              <span className="quick-action-title">Hộp thư góp ý &amp; phản hồi</span>
              <span className="quick-action-meta">
                Gửi kiến nghị tới Ban Thường vụ và xem giải đáp công khai
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* BAND 3: 2-Column Editorial News Grid + Institutional Sidebar */}
      <section className="band-paper" id="tintuc">
        <div className="container">
          <div className="row g-4 align-items-start">
            <div className="col-lg-8">
              <div className="band-heading-row">
                <h2 className="band-heading">Hoạt động và phong trào đoàn viên</h2>
                <Link to="/tin-tuc" className="band-more-link">Xem tất cả tin tức</Link>
              </div>

              {gridArticles.length > 0 ? (
                <div className="editorial-grid-2">
                  {gridArticles.map((art) => (
                    <article className="editorial-card" key={art.id}>
                      <Link
                        to={`/bai-viet?id=${art.id}`}
                        className="editorial-card-media"
                        aria-label={art.title}
                      >
                        <img
                          src={resolveArticleImage(art)}
                          alt={art.title}
                          width="420"
                          height="262"
                          loading="eager"
                          decoding="async"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = '/uploads/thumbs/art_3_cover.jpg';
                          }}
                        />
                      </Link>
                      <div className="editorial-card-body">
                        <div className="meta-quiet" style={{ fontSize: '12px' }}>
                          <span className="meta-quiet-category">{art.categoryName || 'Tin tức'}</span>
                          <span>{formatViDate(art.publishedAt || art.createdAt)}</span>
                        </div>
                        <h3 className="editorial-card-title">
                          <Link to={`/bai-viet?id=${art.id}`}>{art.title}</Link>
                        </h3>
                        {art.summary && (
                          <p className="editorial-card-sapo">{art.summary}</p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="portal-surface p-4 text-center" style={{ color: '#475569' }}>
                  Chưa có thêm bản tin nào khác.
                </div>
              )}
            </div>

            <aside className="col-lg-4 d-flex flex-column gap-4">
              <div className="portal-surface p-3 p-md-4">
                <h2 className="section-header-clean">Văn phòng Công đoàn</h2>
                <div className="d-flex flex-column gap-2" style={{ fontSize: '13.5px', color: '#334155' }}>
                  <div>
                    <strong className="d-block" style={{ color: '#0F172A' }}>Địa chỉ làm việc</strong>
                    <span>{officeInfo.address}</span>
                  </div>
                  <div>
                    <strong className="d-block" style={{ color: '#0F172A' }}>Điện thoại</strong>
                    <span>{officeInfo.hotline}</span>
                  </div>
                  <div>
                    <strong className="d-block" style={{ color: '#0F172A' }}>Email công vụ</strong>
                    <a href={`mailto:${officeInfo.email}`} className="fw-semibold text-decoration-none">
                      {officeInfo.email}
                    </a>
                  </div>
                  <div className="pt-2 mt-1 border-top">
                    <Link to="/co-cau-to-chuc" className="btn-tdmu-outline w-100">
                      Xem cơ cấu 16 Tổ Công đoàn
                    </Link>
                  </div>
                </div>
              </div>

              <div className="portal-surface p-3 p-md-4">
                <h2 className="section-header-clean">Liên kết đơn vị</h2>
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

      {/* BAND 4: Highlighted Welfare Policies (White Surface Band) */}
      {featuredWelfare.length > 0 && (
        <section className="band-white" aria-label="Chính sách chăm lo và phúc lợi nổi bật">
          <div className="container">
            <div className="band-heading-row">
              <h2 className="band-heading">Chăm lo và phúc lợi đoàn viên nổi bật</h2>
              <Link to="/phuc-loi-doan-vien" className="band-more-link">Xem toàn bộ chính sách</Link>
            </div>

            <div className="welfare-grid-3">
              {featuredWelfare.map((item) => (
                <article className="welfare-policy-card" key={item.id}>
                  <div className="d-flex justify-content-between align-items-center gap-2 mb-2 flex-wrap">
                    <span className="welfare-code-tag">{item.code}</span>
                    <span style={{ fontSize: '12px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                      {formatViDate(item.date) || item.date}
                    </span>
                  </div>
                  <h3 className="editorial-card-title mb-2" style={{ fontSize: '15px' }}>
                    <Link to="/phuc-loi-doan-vien">{item.title}</Link>
                  </h3>
                  <div className="welfare-meta-box mt-auto">
                    <div className="welfare-meta-row">
                      <span className="welfare-meta-label">Đối tượng</span>
                      <span style={{ color: '#334155' }}>{item.target_audience || item.target || 'Đoàn viên TDMU'}</span>
                    </div>
                    <div className="welfare-meta-row">
                      <span className="welfare-meta-label">Hỗ trợ</span>
                      <span style={{ color: '#334155' }}>{item.budget_range || item.amount || 'Theo quy định'}</span>
                    </div>
                  </div>
                  <div className="d-flex justify-content-between align-items-center gap-2">
                    <span className="small fw-semibold" style={{ color: '#475569' }}>
                      {item.category_name || 'Phúc lợi'}
                    </span>
                    <Link to="/phuc-loi-doan-vien" className="btn-tdmu-outline">
                      Xem chi tiết
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* BAND 5: Recent Official Documents Ledger */}
      <section className="band-paper" id="sectionTB" aria-label="Văn bản chỉ đạo mới ban hành">
        <div className="container">
          <div className="band-heading-row">
            <h2 className="band-heading">Văn bản chỉ đạo mới ban hành</h2>
            <Link to="/van-ban" className="band-more-link">Mở kho văn bản</Link>
          </div>

          <div className="portal-surface overflow-hidden">
            {recentDocs.length > 0 ? (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0" style={{ fontSize: '14px' }}>
                  <thead className="table-light">
                    <tr>
                      <th className="d-none d-md-table-cell" style={{ width: '150px', paddingLeft: '18px' }}>Số hiệu</th>
                      <th>Trích yếu văn bản</th>
                      <th className="d-none d-lg-table-cell" style={{ width: '160px' }}>Ngày ban hành</th>
                      <th style={{ width: '130px', textAlign: 'right', paddingRight: '18px' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentDocs.map((doc) => (
                      <tr key={doc.id}>
                        <td className="fw-bold d-none d-md-table-cell" style={{ color: '#002855', paddingLeft: '18px', fontVariantNumeric: 'tabular-nums' }}>
                          {doc.so_hieu}
                        </td>
                        <td style={{ paddingLeft: '14px' }}>
                          <div className="d-md-none fw-bold small mb-1" style={{ color: '#002855' }}>{doc.so_hieu}</div>
                          <div className="fw-semibold" style={{ color: '#0F172A' }}>{doc.tieu_de}</div>
                          <div className="small" style={{ color: '#475569' }}>
                            {doc.co_quan_ban_hanh || 'Công đoàn TDMU'}
                          </div>
                        </td>
                        <td className="d-none d-lg-table-cell" style={{ color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                          {formatViDate(doc.ngay_ban_hanh)}
                        </td>
                        <td className="text-end" style={{ paddingRight: '18px' }}>
                          <Link
                            to={`/van-ban#${doc.loai_van_ban || 'all'}`}
                            className="btn-tdmu-outline"
                          >
                            Xem văn bản
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mb-0 p-4" style={{ color: '#475569', fontSize: '14px' }}>
                Chưa có văn bản chỉ đạo nào được đăng tải.
              </p>
            )}
          </div>
        </div>
      </section>
    </>
  );
};

export default Home;
