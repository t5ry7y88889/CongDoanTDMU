import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import PortalSmartSearch from '../components/PortalSmartSearch';
import { formatViDate } from '../utils/formatDate';
import { getSiteSettings } from '../utils/siteSettingsCache';

function resolveBannerImage(banner) {
  const raw = banner?.image || banner?.HinhAnhUrl || '';
  if (!raw) return '/uploads/thumbs/art_3_cover.jpg';
  return raw.startsWith('http') || raw.startsWith('/') ? raw : '/' + raw;
}

function resolveArticleImage(art) {
  const raw = art?.thumbImage || art?.image;
  if (!raw || raw.includes('/images/banner.jpg')) return '/uploads/thumbs/art_3_cover.jpg';
  return raw.startsWith('http') || raw.startsWith('/') ? raw : '/' + raw;
}

function isAllCapsPoster(title) {
  const s = String(title || '').trim();
  if (s.length < 18) return false;
  const letters = s.replace(/[^A-Za-zÀ-ỹ]/g, '');
  return letters.length > 10 && letters === letters.toUpperCase();
}

const Home = () => {
  const [articles, setArticles] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [welfareList, setWelfareList] = useState([]);
  const [quickNotices, setQuickNotices] = useState([]);
  const [banners, setBanners] = useState([]);
  const [bannersLoaded, setBannersLoaded] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [siteSettings, setSiteSettings] = useState({
    showHomeBanner: 'true',
    tenure: '2023 - 2028'
  });
  const [orgCounts, setOrgCounts] = useState({ cadres: 15, units: 16 });
  const [loading, setLoading] = useState(true);
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    let active = true;

    const loadDynamicConfig = () => {
      getSiteSettings()
        .then((res) => {
          if (!active) return;
          if (res && res.success && res.data) {
            setSiteSettings((prev) => ({
              ...prev,
              showHomeBanner: res.data.showHomeBanner !== undefined ? String(res.data.showHomeBanner) : prev.showHomeBanner,
              tenure: (res.data.tenure || '').trim() || prev.tenure
            }));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setBannersLoaded(true);
        });

      fetch('/api/banners')
        .then((r) => r.json())
        .then((res) => {
          if (!active) return;
          if (res && res.success && Array.isArray(res.data)) {
            const activeList = res.data
              .filter((b) => b.isActive !== false && b.IsActive !== false && b.IsActive !== 0)
              .sort((a, b) => (Number(a.orderIndex || a.ThuTu || 0) - Number(b.orderIndex || b.ThuTu || 0)));
            setBanners(activeList);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setBannersLoaded(true);
        });
    };

    loadDynamicConfig();
    window.addEventListener('tdmu_settings_updated', loadDynamicConfig);

    fetch('/api/articles?status=published&summaryOnly=1')
      .then((r) => r.json())
      .then((data) => {
        if (active && data && Array.isArray(data.data)) setArticles(data.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch('/api/documents')
      .then((r) => r.json())
      .then((data) => {
        if (active && data && Array.isArray(data.data)) setDocuments(data.data);
      })
      .catch(() => {});

    fetch('/api/templates')
      .then((r) => r.json())
      .then((data) => {
        if (active && data && Array.isArray(data.data)) setTemplates(data.data);
      })
      .catch(() => {});

    fetch('/api/welfare')
      .then((r) => r.json())
      .then((data) => {
        if (active && data && Array.isArray(data.data)) setWelfareList(data.data);
      })
      .catch(() => {});

    fetch('/api/quick-notices')
      .then((r) => r.json())
      .then((data) => {
        if (active && data && Array.isArray(data.data)) setQuickNotices(data.data);
      })
      .catch(() => {});

    fetch('/api/org-full-tree')
      .then((r) => r.json())
      .then((res) => {
        if (active && res?.success && res.data) {
          const units = Array.isArray(res.data.units) ? res.data.units.length : 16;
          const cadres = Array.isArray(res.data.cadres) ? res.data.cadres.length : 15;
          if (units > 0 || cadres > 0) {
            setOrgCounts({ cadres: cadres || 15, units: units || 16 });
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      window.removeEventListener('tdmu_settings_updated', loadDynamicConfig);
    };
  }, []);

  // Curate editorial lead stories: pinned articles first, then real event photography ahead of poster graphics
  const leadSlides = useMemo(() => {
    if (!articles.length) return [];
    const sorted = [...articles].sort((a, b) => {
      const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      if (pinDiff !== 0) return pinDiff;
      const aPoster = isAllCapsPoster(a.title) ? 1 : 0;
      const bPoster = isAllCapsPoster(b.title) ? 1 : 0;
      if (aPoster !== bPoster) return aPoster - bPoster;
      return 0;
    });
    return sorted.slice(0, 4).map((art) => ({
      id: art.id,
      title: art.title,
      summary: art.summary || '',
      image: resolveArticleImage(art),
      category: art.categoryName || 'Hoạt Động & Phong Trào',
      date: formatViDate(art.publishedAt || art.createdAt),
      isPinned: Boolean(art.isPinned),
      href: `/bai-viet?id=${art.id}`
    }));
  }, [articles]);

  const activeLead = leadSlides[stageIndex % Math.max(leadSlides.length, 1)] || null;
  const showCampaignBanner = siteSettings.showHomeBanner !== 'false' && banners.length > 0;
  const activeBanner = showCampaignBanner ? banners[bannerIndex % banners.length] : null;
  const tenureDisplay = String(siteSettings.tenure || '2023 - 2028').replace(/^nhiệm\s*kỳ\s*/i, '').trim() || '2023 - 2028';

  const handlePrevBanner = () => {
    if (banners.length <= 1) return;
    setBannerIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const handleNextBanner = () => {
    if (banners.length <= 1) return;
    setBannerIndex((prev) => (prev + 1) % banners.length);
  };

  // Dispatch rail: 2–3 newest dispatches excluding the currently active lead
  const railDispatches = useMemo(() => {
    return articles
      .filter((a) => !activeLead || a.id !== activeLead.id)
      .slice(0, 2);
  }, [articles, activeLead]);

  // 4-column editorial strip: next 4 real-photo stories
  const stripArticles = useMemo(() => {
    const excludeIds = new Set([activeLead?.id, ...railDispatches.map((a) => a.id)].filter(Boolean));
    const fresh = articles.filter((a) => !excludeIds.has(a.id) && !isAllCapsPoster(a.title));
    if (fresh.length >= 4) return fresh.slice(0, 4);
    const nonPoster = articles.filter((a) => a.id !== activeLead?.id && !isAllCapsPoster(a.title));
    if (nonPoster.length >= 4) return nonPoster.slice(0, 4);
    return articles.filter((a) => a.id !== activeLead?.id).slice(0, 4);
  }, [articles, activeLead, railDispatches]);

  const featuredWelfare = welfareList.slice(0, 3);
  const recentDocs = documents.slice(0, 5);
  const quickTemplates = templates.slice(0, 5);

  const handlePrevSlide = () => {
    if (leadSlides.length <= 1) return;
    setStageIndex((prev) => (prev - 1 + leadSlides.length) % leadSlides.length);
  };

  const handleNextSlide = () => {
    if (leadSlides.length <= 1) return;
    setStageIndex((prev) => (prev + 1) % leadSlides.length);
  };

  return (
    <>
      {/* BAND 1: Swiss Quick-Lookup Command Strip */}
      <section className="swiss-lookup-band" aria-label="Tra cứu nhanh và lối tắt nghiệp vụ">
        <div className="container">
          <div className="swiss-lookup-grid">
            <div className="swiss-lookup-search">
              <PortalSmartSearch compact />
            </div>

            <div className="swiss-utility-tiles">
              <Link to="/van-ban" className="swiss-utility-tile">
                <div className="swiss-utility-top">
                  <span className="swiss-utility-count">
                    {documents.length > 0 ? `${documents.length} văn bản` : 'Văn bản'}
                  </span>
                  <i className="fa-solid fa-scale-balanced swiss-utility-icon" aria-hidden="true" />
                </div>
                <span className="swiss-utility-label">Văn bản chỉ đạo</span>
              </Link>

              <Link to="/bieu-mau" className="swiss-utility-tile">
                <div className="swiss-utility-top">
                  <span className="swiss-utility-count">
                    {templates.length > 0 ? `${templates.length} mẫu đơn BM` : 'Biểu mẫu BM'}
                  </span>
                  <i className="fa-regular fa-file-lines swiss-utility-icon" aria-hidden="true" />
                </div>
                <span className="swiss-utility-label">Biểu mẫu nghiệp vụ</span>
              </Link>

              <Link to="/phuc-loi-doan-vien" className="swiss-utility-tile is-editorial">
                <div className="swiss-utility-top">
                  <span className="swiss-utility-count">
                    {welfareList.length > 0 ? `${welfareList.length} chương trình` : 'Chính sách'}
                  </span>
                  <i className="fa-solid fa-hand-holding-heart swiss-utility-icon" aria-hidden="true" />
                </div>
                <span className="swiss-utility-label">Chính sách phúc lợi</span>
              </Link>

              <Link to="/lien-he#hop-thu-gop-y" className="swiss-utility-tile">
                <div className="swiss-utility-top">
                  <span className="swiss-utility-count">{orgCounts.units} Tổ CĐ</span>
                  <i className="fa-regular fa-comments swiss-utility-icon" aria-hidden="true" />
                </div>
                <span className="swiss-utility-label">Hộp thư góp ý</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CAMPAIGN BANNER STRIP (Admin-controlled via QuanLyBanners & showHomeBanner) */}
      {(() => {
        if (siteSettings.showHomeBanner === 'false') return null;
        if (!bannersLoaded) {
          return (
            <section className="home-campaign-band" aria-hidden="true">
              <div className="container">
                <div className="home-campaign-card home-campaign-skeleton">
                  <div className="home-skeleton-block" style={{ width: '100%', height: '90px', borderRadius: '6px' }} />
                  <div className="d-flex flex-column gap-2">
                    <div className="home-skeleton-block" style={{ width: '140px', height: '12px' }} />
                    <div className="home-skeleton-block" style={{ width: '72%', height: '18px' }} />
                    <div className="home-skeleton-block" style={{ width: '54%', height: '13px' }} />
                  </div>
                  <div className="home-skeleton-block" style={{ width: '108px', height: '36px', borderRadius: '6px' }} />
                </div>
              </div>
            </section>
          );
        }
        if (!activeBanner) return null;
        const bannerTitle = activeBanner.title || activeBanner.TieuDe || 'Thông điệp Công đoàn Trường Đại học Thủ Dầu Một';
        const bannerSub = activeBanner.subtitle || activeBanner.PhuDe || '';
        const bannerLink = (activeBanner.linkUrl || activeBanner.DuongDanLienKet || '').trim();
        const isExternal = /^https?:\/\//i.test(bannerLink);
        const hasLink = Boolean(bannerLink && bannerLink !== '#');

        return (
          <section className="home-campaign-band" aria-label="Thông điệp tuyên truyền nổi bật">
            <div className="container">
              <div className="home-campaign-card">
                <div className="home-campaign-thumb">
                  <img
                    src={resolveBannerImage(activeBanner)}
                    alt={bannerTitle}
                    width="160"
                    height="90"
                    loading="eager"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/uploads/thumbs/art_3_cover.jpg';
                    }}
                  />
                </div>

                <div className="home-campaign-body">
                  <span className="home-campaign-kicker">Thông điệp &amp; Chiến dịch</span>
                  <h2 className="home-campaign-title">{bannerTitle}</h2>
                  {bannerSub && <p className="home-campaign-subtitle">{bannerSub}</p>}
                </div>

                <div className="home-campaign-actions">
                  {hasLink && (
                    isExternal ? (
                      <a
                        href={bannerLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="home-campaign-cta"
                      >
                        <span>Xem chi tiết</span>
                        <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                      </a>
                    ) : (
                      <Link to={bannerLink} className="home-campaign-cta">
                        <span>Xem chi tiết</span>
                        <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                      </Link>
                    )
                  )}

                  {banners.length > 1 && (
                    <div className="home-campaign-pager" aria-label="Chuyển banner tuyên truyền">
                      <span className="home-campaign-counter">
                        {String((bannerIndex % banners.length) + 1).padStart(2, '0')}/{String(banners.length).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        className="home-campaign-nav-btn"
                        onClick={handlePrevBanner}
                        aria-label="Banner trước"
                      >
                        <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="home-campaign-nav-btn"
                        onClick={handleNextBanner}
                        aria-label="Banner tiếp theo"
                      >
                        <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* BAND 2: Broadsheet Asymmetric Hero (8:4 with vertical hairline rule) */}
      <section className="broadsheet-hero-band" aria-label="Tin tiêu điểm và bản tin mới nhất">
        <div className="container">
          {loading ? (
            <div className="broadsheet-grid" aria-busy="true" aria-label="Đang tải tin tiêu điểm">
              <div className="broadsheet-lead-col">
                <div className="home-skeleton-block mb-3" style={{ width: '180px', height: '14px' }} />
                <div className="home-skeleton-block mb-2" style={{ width: '92%', height: '38px' }} />
                <div className="home-skeleton-block mb-3" style={{ width: '68%', height: '38px' }} />
                <div className="home-skeleton-block mb-3" style={{ width: '85%', height: '18px' }} />
                <div className="home-skeleton-block" style={{ width: '100%', aspectRatio: '16 / 10', borderRadius: '6px' }} />
              </div>
              <div className="broadsheet-rail-col d-flex flex-column gap-4">
                <div className="home-skeleton-block" style={{ width: '140px', height: '14px' }} />
                <div className="home-skeleton-block" style={{ width: '100%', height: '92px' }} />
                <div className="home-skeleton-block" style={{ width: '100%', height: '92px' }} />
                <div className="home-skeleton-block" style={{ width: '100%', height: '140px' }} />
              </div>
            </div>
          ) : (
            <div className="broadsheet-grid">
              {/* Left 8 cols: Lead Editorial Story */}
              <article className="broadsheet-lead-col">
                {activeLead ? (
                  <>
                    <div className="broadsheet-meta-bar">
                      <div className="d-flex align-items-center flex-wrap gap-1">
                        {activeLead.isPinned && (
                          <>
                            <span className="editorial-pinned-kicker">
                              <i className="fa-solid fa-thumbtack me-1" aria-hidden="true" />
                              Tiêu điểm ghim
                            </span>
                            <span className="editorial-meta-dot">·</span>
                          </>
                        )}
                        <span className="editorial-kicker">{activeLead.category}</span>
                        {activeLead.date && (
                          <>
                            <span className="editorial-meta-dot">·</span>
                            <time className="editorial-mono-date">{activeLead.date}</time>
                          </>
                        )}
                      </div>

                      {leadSlides.length > 1 && (
                        <div className="broadsheet-pager">
                          <span className="broadsheet-pager-label">
                            Tiêu điểm {String(stageIndex + 1).padStart(2, '0')}/{String(leadSlides.length).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            className="broadsheet-pager-btn"
                            onClick={handlePrevSlide}
                            aria-label="Tin tiêu điểm trước"
                          >
                            <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="broadsheet-pager-btn"
                            onClick={handleNextSlide}
                            aria-label="Tin tiêu điểm tiếp theo"
                          >
                            <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h1 className="broadsheet-display-h1">
                      <Link to={activeLead.href}>{activeLead.title}</Link>
                    </h1>

                    {activeLead.summary && (
                      <p className="broadsheet-lead-summary">{activeLead.summary}</p>
                    )}

                    <figure className="broadsheet-figure">
                      <Link to={activeLead.href} className="broadsheet-photo-frame">
                        <img
                          src={activeLead.image}
                          alt={activeLead.title}
                          width="800"
                          height="500"
                          loading="eager"
                          fetchPriority="high"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = '/uploads/thumbs/art_5_cover.jpg';
                          }}
                        />
                      </Link>
                      <figcaption className="broadsheet-figcaption">
                        <span>Công đoàn Trường Đại học Thủ Dầu Một · {activeLead.category}</span>
                        <Link to={activeLead.href} className="broadsheet-read-link">
                          <span>Đọc toàn văn</span>
                          <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                        </Link>
                      </figcaption>
                    </figure>
                  </>
                ) : (
                  <div className="py-4">
                    <h1 className="broadsheet-display-h1">Công đoàn Trường Đại học Thủ Dầu Một</h1>
                    <p className="broadsheet-lead-summary mt-3">
                      Cổng thông tin chính thức tổng hợp tin tức hoạt động, chính sách chăm lo phúc lợi, văn bản chỉ đạo và biểu mẫu nghiệp vụ cho đoàn viên.
                    </p>
                  </div>
                )}
              </article>

              {/* Right 4 cols: Hairline-Ruled Dispatches + Real Institutional Facts */}
              <aside className="broadsheet-rail-col" aria-label="Bản tin mới và tổ chức công đoàn">
                <div className="broadsheet-rail-head">
                  <span className="broadsheet-rail-label">Bản tin mới nhất</span>
                  <Link to="/tin-tuc" className="editorial-mono-date text-decoration-none">
                    Tất cả tin →
                  </Link>
                </div>

                {railDispatches.map((art) => (
                  <article key={art.id} className="broadsheet-dispatch-item">
                    <div>
                      <span className="editorial-kicker">{art.categoryName || 'Tin tức'}</span>
                      <span className="editorial-meta-dot">·</span>
                      <time className="editorial-mono-date">{formatViDate(art.publishedAt || art.createdAt)}</time>
                    </div>
                    <h2 className="broadsheet-dispatch-title">
                      <Link to={`/bai-viet?id=${art.id}`}>{art.title}</Link>
                    </h2>
                    {art.summary && <p className="broadsheet-dispatch-summary">{art.summary}</p>}
                  </article>
                ))}

                {/* Real Institutional Facts Ledger */}
                <div className="institutional-facts-box">
                  <div className="d-flex align-items-center justify-content-between">
                    <span className="broadsheet-rail-label">Tổ chức Công đoàn cơ sở</span>
                    <Link to="/co-cau-to-chuc" className="editorial-mono-date text-decoration-none">
                      Chi tiết
                    </Link>
                  </div>

                  <div>
                    <div className="institutional-fact-row">
                      <span className="institutional-fact-key">Nhiệm kỳ đại hội</span>
                      <span className="institutional-fact-val font-mono-code">{tenureDisplay}</span>
                    </div>
                    <div className="institutional-fact-row">
                      <span className="institutional-fact-key">Ban Chấp hành</span>
                      <span className="institutional-fact-val">{orgCounts.cadres} Ủy viên BCH</span>
                    </div>
                    <div className="institutional-fact-row">
                      <span className="institutional-fact-key">Mạng lưới trực thuộc</span>
                      <span className="institutional-fact-val">{orgCounts.units} Tổ Công đoàn bộ phận</span>
                    </div>
                  </div>
                </div>

                {quickNotices.length > 0 && (
                  <div className="institutional-facts-box">
                    <span className="broadsheet-rail-label">Thông báo Văn phòng Công đoàn</span>
                    <div className="d-flex flex-column gap-2">
                      {quickNotices.slice(0, 2).map((notice, idx) => (
                        <div key={notice.id || idx} className="stage-notice-item" style={{ fontSize: '13px', lineHeight: 1.48 }}>
                          {notice.linkUrl ? (
                            <Link to={notice.linkUrl} className="stage-notice-link">
                              {notice.content || notice.title}
                            </Link>
                          ) : (
                            <span style={{ color: '#424750' }}>{notice.content || notice.title}</span>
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

      {/* BAND 3: 4-Column Hairline Editorial Strip (Zero Boxed Cards) */}
      {(loading || stripArticles.length > 0) && (
        <section className="editorial-strip-band" aria-label="Nhịp sống Công đoàn và sự kiện nổi bật">
          <div className="container">
            <div className="swiss-section-head">
              <h2 className="swiss-section-h2">Nhịp sống Công đoàn &amp; Sự kiện nổi bật</h2>
              <Link to="/tin-tuc" className="broadsheet-read-link">
                <span>Xem toàn bộ chuyên mục Tin tức</span>
                <i className="fa-solid fa-arrow-right" aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <div className="editorial-strip-4" aria-hidden="true">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="editorial-strip-col">
                    <div className="home-skeleton-block" style={{ width: '100%', aspectRatio: '16 / 10', borderRadius: '6px' }} />
                    <div className="home-skeleton-block" style={{ width: '60%', height: '12px' }} />
                    <div className="home-skeleton-block" style={{ width: '92%', height: '18px' }} />
                  </div>
                ))}
              </div>
            ) : (
            <div className="editorial-strip-4">
              {stripArticles.map((art) => (
                <article key={art.id} className="editorial-strip-col">
                  <Link to={`/bai-viet?id=${art.id}`} className="editorial-strip-thumb">
                    <img
                      src={resolveArticleImage(art)}
                      alt={art.title}
                      width="400"
                      height="250"
                      loading="eager"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/uploads/thumbs/art_5_cover.jpg';
                      }}
                    />
                  </Link>
                  <div>
                    <div>
                      <span className="editorial-kicker">{art.categoryName || 'Hoạt động'}</span>
                      <span className="editorial-meta-dot">·</span>
                      <time className="editorial-mono-date">{formatViDate(art.publishedAt || art.createdAt)}</time>
                    </div>
                    <h3 className="editorial-strip-title">
                      <Link to={`/bai-viet?id=${art.id}`}>{art.title}</Link>
                    </h3>
                  </div>
                </article>
              ))}
            </div>
            )}
          </div>
        </section>
      )}

      {/* BAND 4: Deep Ink Contrasting Band for Member Welfare (#0F253E) */}
      <section className="welfare-ink-band" aria-label="Chính sách chăm lo và phúc lợi đoàn viên">
        <div className="container">
          <div className="welfare-ink-head">
            <div>
              <span className="welfare-ink-kicker">
                Chính sách phúc lợi đoàn viên · {welfareList.length || 5} chương trình
              </span>
              <h2 className="welfare-ink-h2">Chăm lo sức khỏe, tài chính &amp; trợ cấp đoàn viên</h2>
            </div>
            <Link to="/phuc-loi-doan-vien" className="welfare-ink-more">
              <span>Xem tất cả {welfareList.length || 5} chương trình phúc lợi</span>
              <i className="fa-solid fa-arrow-right" aria-hidden="true" />
            </Link>
          </div>

          <div className="welfare-ink-grid-3">
            {featuredWelfare.map((item) => (
              <article key={item.id} className="welfare-ink-item">
                <div>
                  <div className="welfare-ink-top">
                    <span className="welfare-ink-code">{item.code || 'CHÍNH SÁCH'}</span>
                    <span className="editorial-mono-date" style={{ color: '#CBD3DE' }}>
                      {formatViDate(item.date || item.publish_date || item.created_at)}
                    </span>
                  </div>
                  <h3 className="welfare-ink-title">{item.title}</h3>
                  <p className="welfare-ink-meta">
                    {(item.target || item.target_audience) && (
                      <span className="d-block mb-1">
                        <strong style={{ color: '#F1F3F6' }}>Đối tượng:</strong> {item.target || item.target_audience}
                      </span>
                    )}
                    {(item.benefit_amount || item.issuer) && (
                      <span className="d-block">
                        <strong style={{ color: '#F1F3F6' }}>{item.benefit_amount ? 'Hỗ trợ:' : 'Ban hành:'}</strong> {item.benefit_amount || item.issuer}
                      </span>
                    )}
                  </p>
                </div>

                <Link to="/phuc-loi-doan-vien" className="welfare-ink-cta">
                  <span>Xem hướng dẫn &amp; thủ tục</span>
                  <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* BAND 5: Swiss Tabular Document Ledger (8 cols) + Administrative Forms BM-01..BM-05 (4 cols) */}
      <section className="docs-forms-band" aria-label="Văn bản chỉ đạo và biểu mẫu nghiệp vụ">
        <div className="container">
          <div className="docs-forms-split">
            {/* Left 8 cols: Official Directives Ledger */}
            <div>
              <div className="swiss-section-head mb-3">
                <h2 className="swiss-section-h2">Văn bản chỉ đạo &amp; Pháp quy gần đây</h2>
                <Link to="/van-ban" className="broadsheet-read-link">
                  <span>Kho văn bản ({documents.length || 5})</span>
                  <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                </Link>
              </div>

              <div className="swiss-ledger-header">
                <span>Số hiệu</span>
                <span>Trích yếu nội dung</span>
                <span className="text-end">Ban hành</span>
              </div>

              <div>
                {recentDocs.map((doc) => {
                  const docCode = doc.so_hieu || doc.SoHieuVanBan || doc.code || 'VĂN BẢN';
                  const docTitle = doc.tieu_de || doc.TenVanBan || doc.title || '';
                  const docIssuer = doc.co_quan_ban_hanh || doc.CoQuanBanHanh || doc.issuer || '';
                  const docDate = formatViDate(doc.ngay_ban_hanh || doc.NgayBanHanh || doc.date || doc.created_at || doc.createdAt);
                  return (
                    <Link key={doc.id || doc.MaVanBan} to="/van-ban" className="swiss-ledger-row">
                      <div>
                        <span className="swiss-doc-badge">{docCode}</span>
                      </div>
                      <div>
                        <div className="swiss-doc-title">{docTitle}</div>
                        {docIssuer && <div className="swiss-doc-issuer">{docIssuer}</div>}
                      </div>
                      <div className="swiss-doc-right">
                        <time className="editorial-mono-date">{docDate}</time>
                        <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px', color: '#0B4F9C' }} aria-hidden="true" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Right 4 cols: Administrative Forms BM-01 to BM-05 */}
            <aside className="swiss-forms-panel" aria-label="Biểu mẫu nghiệp vụ tải nhanh">
              <div className="swiss-forms-head">
                <h3 className="swiss-forms-title">Biểu mẫu nghiệp vụ</h3>
                <span className="swiss-forms-range">BM-01 – BM-05</span>
              </div>

              <div>
                {quickTemplates.length > 0 ? (
                  quickTemplates.map((tpl) => (
                    <a
                      key={tpl.id}
                      href={`/api/templates/download/${tpl.id}`}
                      className="swiss-form-row"
                      title={`Tải nhanh ${tpl.code || 'biểu mẫu'}`}
                    >
                      <span>
                        <strong className="swiss-form-code">{tpl.code}</strong>
                        <span>{tpl.title}</span>
                      </span>
                      <i className="fa-solid fa-download flex-shrink-0" style={{ fontSize: '13px', color: '#0B4F9C' }} aria-hidden="true" />
                    </a>
                  ))
                ) : (
                  <p className="small mb-2" style={{ color: '#424750' }}>
                    Đang tải danh sách biểu mẫu nghiệp vụ chính thức...
                  </p>
                )}
              </div>

              <div className="pt-3 mt-1 border-top" style={{ borderColor: '#E2E7EE' }}>
                <Link to="/bieu-mau" className="broadsheet-read-link">
                  <span>Xem toàn bộ kho biểu mẫu</span>
                  <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
};

export default Home;
