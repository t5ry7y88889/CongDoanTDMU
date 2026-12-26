import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { formatViDate } from '../utils/formatDate';
import { getSiteSettings } from '../utils/siteSettingsCache';

const DOC_FILTER_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'ke-hoach', label: 'Kế hoạch' },
  { key: 'quyet-dinh', label: 'Quyết định' },
  { key: 'phap-luat', label: 'Pháp luật' },
  { key: 'tuyen-truyen', label: 'Tuyên truyền' }
];

function normalizeVi(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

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

function parseQuickNotice(notice) {
  const rawTitle = String(notice?.title || '')
    .trim()
    .replace(/[:：]+$/, '')
    .trim();
  const rawContent = String(notice?.content || '').trim();
  if (rawTitle && rawContent) {
    if (rawContent.toLowerCase().startsWith(rawTitle.toLowerCase())) {
      return { title: '', content: rawContent };
    }
    return { title: rawTitle, content: rawContent };
  }
  return { title: '', content: rawContent || rawTitle };
}

function extractArticleIdFromLink(url) {
  const match = String(url || '').match(/[?&]id=(\d+)/i);
  return match ? Number(match[1]) : null;
}

function parseItemYear(dateVal) {
  const raw = String(dateVal || '').trim();
  const isoMatch = raw.match(/\b(20\d{2}|19\d{2})\b/);
  return isoMatch ? Number(isoMatch[1]) : null;
}

function parseTimestamp(dateVal) {
  const raw = String(dateVal || '').trim();
  if (!raw) return 0;
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? 0 : ts;
}

function matchesDocTab(doc, tabKey) {
  if (tabKey === 'all') return true;
  const rawType = normalizeVi(doc.loai_van_ban || doc.LoaiVanBan || doc.category || doc.type || '');
  if (!rawType) return false;
  const compactKey = rawType.replace(/[\s_-]+/g, '');
  if (tabKey === 'ke-hoach') return compactKey.includes('kehoach');
  if (tabKey === 'quyet-dinh') return compactKey.includes('quyetdinh');
  if (tabKey === 'phap-luat') return compactKey.includes('phapluat') || compactKey.includes('luat');
  if (tabKey === 'tuyen-truyen') return compactKey.includes('tuyentruyen');
  return true;
}

const Home = () => {
  const [articles, setArticles] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [docTab, setDocTab] = useState('all');
  const [templates, setTemplates] = useState([]);
  const [welfareList, setWelfareList] = useState([]);
  const [quickNotices, setQuickNotices] = useState([]);
  const [banners, setBanners] = useState([]);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [siteSettings, setSiteSettings] = useState({
    showHomeBanner: 'true'
  });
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
              showHomeBanner: res.data.showHomeBanner !== undefined ? String(res.data.showHomeBanner) : prev.showHomeBanner
            }));
          }
        })
        .catch(() => {});

      fetch('/api/banners')
        .then((r) => r.json())
        .then((res) => {
          if (!active) return;
          if (res && res.success && Array.isArray(res.data)) {
            const activeList = res.data
              .filter((b) => b.isActive !== false && b.IsActive !== false && b.IsActive !== 0)
              .sort((a, b) => Number(a.orderIndex || a.ThuTu || 0) - Number(b.orderIndex || b.ThuTu || 0));
            setBanners(activeList);
          }
        })
        .catch(() => {});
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

    return () => {
      active = false;
      window.removeEventListener('tdmu_settings_updated', loadDynamicConfig);
    };
  }, []);

  const showCampaignBanner = siteSettings.showHomeBanner !== 'false' && banners.length > 0;
  const activeBanner = showCampaignBanner ? banners[bannerIndex % banners.length] : null;
  const bannerArticleId = extractArticleIdFromLink(activeBanner?.linkUrl || activeBanner?.DuongDanLienKet);

  const leadSlides = useMemo(() => {
    if (!articles.length) return [];
    const eligible = bannerArticleId
      ? articles.filter((a) => Number(a.id) !== Number(bannerArticleId))
      : articles;
    const pool = eligible.length > 0 ? eligible : articles;
    const sorted = [...pool]
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
        if (pinDiff !== 0) return pinDiff;
        const tsDiff =
          parseTimestamp(b.publishedAt || b.createdAt) -
          parseTimestamp(a.publishedAt || a.createdAt);
        if (tsDiff !== 0) return tsDiff;
        return Number(b.id || 0) - Number(a.id || 0);
      })
      .slice(0, 4);

    return sorted.map((art) => ({
      id: art.id,
      title: art.title,
      summary: art.summary || '',
      image: resolveArticleImage(art),
      category: art.categoryName || 'Hoạt động & Phong trào',
      date: formatViDate(art.publishedAt || art.createdAt),
      isPinned: Boolean(art.isPinned),
      href: `/bai-viet?id=${art.id}`
    }));
  }, [articles, bannerArticleId]);

  const activeLead = leadSlides[stageIndex % Math.max(leadSlides.length, 1)] || null;

  const latestDispatches = useMemo(() => {
    return articles
      .filter((a) => {
        if (activeLead && Number(a.id) === Number(activeLead.id)) return false;
        if (bannerArticleId && Number(a.id) === Number(bannerArticleId)) return false;
        return true;
      })
      .slice(0, 4);
  }, [articles, activeLead, bannerArticleId]);

  const highlightArticles = useMemo(() => {
    const excludeIds = new Set(
      [activeLead?.id, bannerArticleId, ...latestDispatches.map((a) => a.id)]
        .filter(Boolean)
        .map(Number)
    );
    const fresh = articles.filter((a) => !excludeIds.has(Number(a.id)) && !isAllCapsPoster(a.title));
    if (fresh.length >= 4) return fresh.slice(0, 4);
    const nonPoster = articles.filter(
      (a) =>
        Number(a.id) !== Number(activeLead?.id) &&
        (!bannerArticleId || Number(a.id) !== Number(bannerArticleId)) &&
        !isAllCapsPoster(a.title)
    );
    if (nonPoster.length >= 4) return nonPoster.slice(0, 4);
    return articles
      .filter(
        (a) =>
          Number(a.id) !== Number(activeLead?.id) &&
          (!bannerArticleId || Number(a.id) !== Number(bannerArticleId))
      )
      .slice(0, 4);
  }, [articles, activeLead, bannerArticleId, latestDispatches]);

  const featuredWelfare = useMemo(() => {
    return [...welfareList]
      .sort((a, b) => {
        const tsDiff = parseTimestamp(b.date || b.publish_date || b.created_at) - parseTimestamp(a.date || a.publish_date || a.created_at);
        if (tsDiff !== 0) return tsDiff;
        return Number(b.id || 0) - Number(a.id || 0);
      })
      .slice(0, 3);
  }, [welfareList]);
  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => matchesDocTab(doc, docTab)).slice(0, 5);
  }, [documents, docTab]);
  const quickTemplates = templates.slice(0, 5);

  const handlePrevSlide = () => {
    if (leadSlides.length <= 1) return;
    setStageIndex((prev) => (prev - 1 + leadSlides.length) % leadSlides.length);
  };

  const handleNextSlide = () => {
    if (leadSlides.length <= 1) return;
    setStageIndex((prev) => (prev + 1) % leadSlides.length);
  };

  const handlePrevBanner = () => {
    if (banners.length <= 1) return;
    setBannerIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const handleNextBanner = () => {
    if (banners.length <= 1) return;
    setBannerIndex((prev) => (prev + 1) % banners.length);
  };

  return (
    <>
      {/* Band 1: Hero & Office Notices (8:4 Above the Fold) */}
      <section className="home-hero-band" aria-label="Tin tiêu điểm và thông báo văn phòng">
        <div className="container">
          {loading ? (
            <div className="home-hero-grid" aria-busy="true" aria-label="Đang tải tin tiêu điểm">
              <div className="home-hero-lead">
                <div className="home-skeleton-block mb-3" style={{ width: '100%', aspectRatio: '16 / 9.6', borderRadius: '8px' }} />
                <div className="home-skeleton-block mb-2" style={{ width: '210px', height: '14px' }} />
                <div className="home-skeleton-block mb-2" style={{ width: '92%', height: '30px' }} />
                <div className="home-skeleton-block" style={{ width: '74%', height: '18px' }} />
              </div>
              <div className="home-hero-rail d-flex flex-column gap-3">
                <div className="home-skeleton-block" style={{ width: '100%', height: '150px', borderRadius: '8px' }} />
                <div className="home-skeleton-block" style={{ width: '100%', height: '270px', borderRadius: '8px' }} />
              </div>
            </div>
          ) : (
            <div className="home-hero-grid">
              <article className="home-hero-lead">
                {activeLead ? (
                  <>
                    <Link to={activeLead.href} className="home-hero-photo">
                      <img
                        src={activeLead.image}
                        alt={activeLead.title}
                        width="760"
                        height="456"
                        loading="eager"
                        fetchPriority="high"
                        style={{ objectPosition: 'center 35%' }}
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = '/uploads/thumbs/art_5_cover.jpg';
                        }}
                      />
                    </Link>

                    <div className="home-hero-meta">
                      <div className="d-flex align-items-center flex-wrap gap-2">
                        {activeLead.isPinned && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              fontSize: '13px',
                              fontWeight: 600,
                              color: 'var(--tdmu-navy)'
                            }}
                          >
                            <i className="fa-solid fa-thumbtack me-1" aria-hidden="true" />
                            Tiêu điểm ghim
                          </span>
                        )}
                        <span
                          className="home-hero-kicker"
                          style={{ textTransform: 'none', letterSpacing: 0, fontSize: '13px' }}
                        >
                          {activeLead.category}
                        </span>
                        {activeLead.date && (
                          <time
                            className="home-hero-date"
                            style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {activeLead.date}
                          </time>
                        )}
                      </div>

                      {leadSlides.length > 1 && (
                        <div className="home-hero-pager" aria-label="Chuyển tin tiêu điểm">
                          <span
                            className="home-hero-pager-label"
                            style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {String(stageIndex + 1).padStart(2, '0')}/{String(leadSlides.length).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            className="home-hero-pager-btn"
                            onClick={handlePrevSlide}
                            aria-label="Tin tiêu điểm trước"
                          >
                            <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="home-hero-pager-btn"
                            onClick={handleNextSlide}
                            aria-label="Tin tiêu điểm tiếp theo"
                          >
                            <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h1 className="home-hero-h1">
                      <Link to={activeLead.href}>{activeLead.title}</Link>
                    </h1>

                    {activeLead.summary && (
                      <p className="home-hero-sapo">{activeLead.summary}</p>
                    )}
                  </>
                ) : (
                  <div className="py-4">
                    <h1 className="home-hero-h1">Công đoàn Trường Đại học Thủ Dầu Một</h1>
                    <p className="home-hero-sapo mt-2">
                      Cổng thông tin chính thức tổng hợp tin tức hoạt động, chính sách chăm lo phúc lợi, văn bản chỉ đạo và biểu mẫu nghiệp vụ cho đoàn viên.
                    </p>
                  </div>
                )}
              </article>

              <aside className="home-hero-rail" aria-label="Thông báo Văn phòng và tin mới nhất">
                <div className="home-notice-box">
                  <div className="home-notice-head" style={{ textTransform: 'none', letterSpacing: 0 }}>
                    <h2
                      className="home-rail-title"
                      style={{ textTransform: 'none', letterSpacing: 0, fontSize: '15px' }}
                    >
                      Thông báo Văn phòng
                    </h2>
                    <i className="fa-solid fa-bullhorn" style={{ color: 'var(--tdmu-blue)', fontSize: '13px' }} aria-hidden="true" />
                  </div>
                  {quickNotices.length > 0 ? (
                    <ul className="home-notice-list list-unstyled mb-0">
                      {quickNotices.slice(0, 3).map((notice, idx) => {
                        const parsed = parseQuickNotice(notice);
                        const link = (notice.linkUrl || '').trim();
                        const isExt = /^https?:\/\//i.test(link);
                        const noticeNode =
                          parsed.title && parsed.content ? (
                            <>
                              <strong style={{ fontWeight: 700, color: 'var(--tdmu-navy)' }}>{parsed.title}:</strong>{' '}
                              {parsed.content}
                            </>
                          ) : (
                            parsed.content
                          );

                        return (
                          <li key={notice.id || idx} className="home-notice-item">
                            {link ? (
                              isExt ? (
                                <a href={link} target="_blank" rel="noopener noreferrer" className="home-notice-link">
                                  {noticeNode}
                                </a>
                              ) : (
                                <Link to={link} className="home-notice-link">
                                  {noticeNode}
                                </Link>
                              )
                            ) : (
                              <span>{noticeNode}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mb-0" style={{ color: 'var(--ink-secondary)', fontSize: '13.5px' }}>
                      Cập nhật thông báo mới từ Văn phòng Công đoàn Trường Đại học Thủ Dầu Một.
                    </p>
                  )}
                </div>

                <div className="home-latest-box">
                  <div className="home-latest-head">
                    <h2
                      className="home-rail-title"
                      style={{ textTransform: 'none', letterSpacing: 0, fontSize: '15px' }}
                    >
                      Tin mới nhất
                    </h2>
                    <Link to="/tin-tuc" className="home-section-more">
                      Tất cả tin →
                    </Link>
                  </div>
                  <ul className="home-latest-list list-unstyled mb-0">
                    {latestDispatches.map((art) => (
                      <li key={art.id} className="home-latest-item">
                        <time
                          className="home-latest-date"
                          style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatViDate(art.publishedAt || art.createdAt)}
                        </time>
                        <Link to={`/bai-viet?id=${art.id}`} className="home-latest-title">
                          {art.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            </div>
          )}
        </div>
      </section>

      {/* Band 2a: Campaign Banner BELOW Hero (0 CLS) */}
      {activeBanner && (() => {
        const bannerTitle = activeBanner.title || activeBanner.TieuDe || 'Thông điệp Công đoàn Trường Đại học Thủ Dầu Một';
        const bannerSub = activeBanner.subtitle || activeBanner.PhuDe || '';
        const bannerLink = (activeBanner.linkUrl || activeBanner.DuongDanLienKet || '').trim();
        const isExternal = /^https?:\/\//i.test(bannerLink);
        const hasLink = Boolean(bannerLink && bannerLink !== '#');

        return (
          <section className="home-campaign-band" aria-label="Chuyên đề nổi bật">
            <div className="container">
              <div className="home-campaign-card">
                <div className="home-campaign-copy">
                  <h2 className="home-campaign-title">{bannerTitle}</h2>
                  {bannerSub && <p className="home-campaign-subtitle">{bannerSub}</p>}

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
                      <div className="home-campaign-pager" aria-label="Chuyển chuyên đề nổi bật">
                        <span
                          className="home-campaign-counter"
                          style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}
                        >
                          {String((bannerIndex % banners.length) + 1).padStart(2, '0')}/{String(banners.length).padStart(2, '0')}
                        </span>
                        <button
                          type="button"
                          className="home-campaign-nav-btn"
                          onClick={handlePrevBanner}
                          aria-label="Chuyên đề trước"
                        >
                          <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="home-campaign-nav-btn"
                          onClick={handleNextBanner}
                          aria-label="Chuyên đề tiếp theo"
                        >
                          <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="home-campaign-media">
                  <img
                    src={resolveBannerImage(activeBanner)}
                    alt={bannerTitle}
                    width="680"
                    height="270"
                    loading="lazy"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/uploads/thumbs/art_3_cover.jpg';
                    }}
                  />
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Band 2b: Highlights Grid */}
      {(loading || highlightArticles.length > 0) && (
        <section className="home-highlights-band" aria-label="Hoạt động Công đoàn và sự kiện">
          <div className="container">
            <div className="home-section-head">
              <h2 className="home-section-h2">Hoạt động Công đoàn &amp; Sự kiện</h2>
              <Link to="/tin-tuc" className="home-section-more">
                Xem tất cả tin tức →
              </Link>
            </div>

            {loading ? (
              <div className="home-highlights-grid" aria-hidden="true">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="home-highlight-card">
                    <div className="home-skeleton-block" style={{ width: '100%', aspectRatio: '16 / 10', borderRadius: '6px' }} />
                    <div className="home-skeleton-block mt-2" style={{ width: '60%', height: '12px' }} />
                    <div className="home-skeleton-block mt-2" style={{ width: '92%', height: '18px' }} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="home-highlights-grid">
                {highlightArticles.map((art) => (
                  <article key={art.id} className="home-highlight-card">
                    <Link to={`/bai-viet?id=${art.id}`} className="home-highlight-thumb">
                      <img
                        src={resolveArticleImage(art)}
                        alt={art.title}
                        width="400"
                        height="250"
                        loading="lazy"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = '/uploads/thumbs/art_5_cover.jpg';
                        }}
                      />
                    </Link>
                    <div className="home-highlight-meta">
                      <span
                        className="home-hero-kicker"
                        style={{ textTransform: 'none', letterSpacing: 0, fontSize: '12.5px' }}
                      >
                        {art.categoryName || 'Hoạt động'}
                      </span>
                      <time
                        className="home-hero-date"
                        style={{ fontFamily: 'var(--font-sans)', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatViDate(art.publishedAt || art.createdAt)}
                      </time>
                    </div>
                    <h3 className="home-highlight-title">
                      <Link to={`/bai-viet?id=${art.id}`}>{art.title}</Link>
                    </h3>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Band 3: Welfare (Unified TDMU V9 palette) */}
      <section className="home-welfare-band" aria-label="Chăm lo và phúc lợi đoàn viên">
        <div className="container">
          <div className="home-section-head">
            <div>
              <h2 className="home-section-h2">Chăm lo &amp; Phúc lợi đoàn viên</h2>
              <p className="mb-0 mt-1" style={{ fontSize: '14px', color: 'var(--ink-secondary)' }}>
                Báo cáo tổng hợp và các thông báo chương trình phúc lợi lưu trữ từ Công đoàn Trường và Liên đoàn Lao động.
              </p>
            </div>
            <Link to="/phuc-loi-doan-vien" className="home-section-more">
              Xem tất cả chương trình →
            </Link>
          </div>

          <div className="home-welfare-grid">
            {featuredWelfare.map((item) => {
              const rawDate = item.date || item.publish_date || item.created_at;
              const itemYear = parseItemYear(rawDate);
              const isArchive = Boolean(itemYear && itemYear < 2023);

              return (
                <article key={item.id} className="home-welfare-card">
                  <div>
                    <div className="home-welfare-top">
                      <span
                        style={{
                          fontFamily: 'var(--font-sans)',
                          fontSize: '13px',
                          fontWeight: 600,
                          color: 'var(--tdmu-blue)',
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        {item.code || 'Thông báo'}
                      </span>
                      {isArchive ? (
                        <span
                          style={{
                            fontFamily: 'var(--font-sans)',
                            fontSize: '12.5px',
                            color: 'var(--ink-muted)',
                            fontVariantNumeric: 'tabular-nums'
                          }}
                        >
                          Lưu trữ tham khảo · {itemYear}
                        </span>
                      ) : (
                        <time
                          style={{
                            fontFamily: 'var(--font-sans)',
                            fontSize: '12.5px',
                            color: 'var(--ink-muted)',
                            fontVariantNumeric: 'tabular-nums'
                          }}
                        >
                          {formatViDate(rawDate)}
                        </time>
                      )}
                    </div>
                    <h3 className="home-welfare-title">{item.title}</h3>
                    <p className="home-welfare-meta">
                      {(item.target || item.target_audience) && (
                        <span className="d-block text-truncate mb-1" title={item.target || item.target_audience}>
                          <strong>Đối tượng:</strong> {item.target || item.target_audience}
                        </span>
                      )}
                      {(item.benefit_amount || item.issuer) && (
                        <span className="d-block text-truncate" title={item.benefit_amount || item.issuer}>
                          <strong>{item.benefit_amount ? 'Hỗ trợ:' : 'Ban hành:'}</strong> {item.benefit_amount || item.issuer}
                        </span>
                      )}
                    </p>
                  </div>

                  <Link to={`/phuc-loi-doan-vien?open=${item.id}`} className="home-welfare-link">
                    <span>{isArchive ? 'Xem tài liệu lưu trữ' : 'Xem báo cáo & chi tiết'}</span>
                    <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Band 4: Directives (7 cols w/ filter tabs) & Forms (5 cols) */}
      <section className="home-docs-band" aria-label="Văn bản chỉ đạo và biểu mẫu nghiệp vụ">
        <div className="container">
          <div className="home-docs-grid">
            <div className="home-docs-col">
              <div className="home-section-head mb-3">
                <h2 className="home-section-h2">Văn bản chỉ đạo &amp; Điều hành</h2>
                <Link to="/van-ban" className="home-section-more">
                  Kho văn bản →
                </Link>
              </div>

              <div className="home-doc-tabs" role="tablist" aria-label="Lọc nhanh loại văn bản">
                {DOC_FILTER_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={docTab === tab.key}
                    className={`home-doc-tab ${docTab === tab.key ? 'active' : ''}`}
                    onClick={() => setDocTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="home-doc-list">
                {filteredDocs.length > 0 ? (
                  filteredDocs.map((doc) => {
                    const docCode = doc.so_hieu || doc.SoHieuVanBan || doc.code || 'Văn bản';
                    const docTitle = doc.tieu_de || doc.TenVanBan || doc.title || '';
                    const docIssuer = doc.co_quan_ban_hanh || doc.CoQuanBanHanh || doc.issuer || '';
                    const docDate = formatViDate(doc.ngay_ban_hanh || doc.NgayBanHanh || doc.date || doc.created_at || doc.createdAt);
                    return (
                      <Link key={doc.id || doc.MaVanBan} to="/van-ban" className="home-doc-row">
                        <span
                          className="home-doc-code"
                          style={{ fontFamily: 'var(--font-sans)', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}
                        >
                          {docCode}
                        </span>
                        <div className="home-doc-body">
                          <div className="home-doc-title">{docTitle}</div>
                          {docIssuer && <div className="home-doc-issuer">{docIssuer}</div>}
                        </div>
                        <time
                          className="home-doc-date"
                          style={{ fontFamily: 'var(--font-sans)', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}
                        >
                          {docDate}
                        </time>
                      </Link>
                    );
                  })
                ) : (
                  <div className="home-doc-empty">
                    Hiện chưa có văn bản thuộc nhóm này.{' '}
                    <Link to="/van-ban" style={{ color: 'var(--tdmu-blue)', fontWeight: 600 }}>
                      Xem toàn bộ kho văn bản
                    </Link>.
                  </div>
                )}
              </div>
            </div>

            <aside className="home-forms-box" aria-label="Biểu mẫu nghiệp vụ tải nhanh">
              <div className="home-forms-head">
                <h2 className="home-forms-title">Biểu mẫu nghiệp vụ</h2>
                <span
                  className="home-forms-range"
                  style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', fontVariantNumeric: 'tabular-nums' }}
                >
                  {templates.length > 0 ? `${templates.length} tệp gốc` : 'Biểu mẫu'}
                </span>
              </div>

              <div className="home-forms-list">
                {quickTemplates.length > 0 ? (
                  quickTemplates.map((tpl) => {
                    const fileType = String(tpl.file_type || 'PDF').trim().toUpperCase();
                    const isPdf = fileType === 'PDF';
                    const metaText = [tpl.file_size ? String(tpl.file_size).trim() : '', fileType].filter(Boolean).join(' · ');
                    return (
                      <a
                        key={tpl.id}
                        href={`/api/templates/download/${tpl.id}`}
                        className="home-form-row"
                        title={`Tải nhanh ${tpl.title || 'biểu mẫu'}`}
                      >
                        <span className={`home-file-badge ${isPdf ? 'is-pdf' : 'is-archive'}`} aria-hidden="true">
                          <i className={`fa-regular ${isPdf ? 'fa-file-pdf' : 'fa-file-zipper'}`} />
                        </span>
                        <span className="home-form-label">
                          <span className="home-form-title">{tpl.title}</span>
                          <span
                            className="home-form-meta"
                            style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {metaText}
                          </span>
                        </span>
                        <i className="fa-solid fa-download home-form-icon" aria-hidden="true" />
                      </a>
                    );
                  })
                ) : (
                  <p className="mb-2" style={{ color: 'var(--ink-secondary)', fontSize: '13.5px' }}>
                    Đang tải danh sách biểu mẫu nghiệp vụ chính thức...
                  </p>
                )}
              </div>

              <div className="home-forms-foot">
                <Link to="/bieu-mau" className="home-section-more">
                  Xem toàn bộ kho biểu mẫu →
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
