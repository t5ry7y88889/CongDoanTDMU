import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import SubpageHeader from '../components/SubpageHeader';
import { getSiteSettings } from '../utils/siteSettingsCache';

const FALLBACK_EXTERNAL_LINKS = [
  { id: 1, title: 'Đại học Thủ Dầu Một', url: 'https://tdmu.edu.vn/' },
  { id: 2, title: 'Đảng Bộ ĐH Thủ Dầu Một', url: 'https://danguy.tdmu.edu.vn/' },
  { id: 3, title: 'Tổng Liên đoàn Lao động Việt Nam', url: 'https://congdoanvietnam.vn/' },
  { id: 4, title: 'Liên đoàn Lao động TP. Hồ Chí Minh', url: 'https://congdoantphochiminh.org.vn/' },
  { id: 5, title: 'Trung tâm Học liệu ĐH Thủ Dầu Một', url: 'https://lib.tdmu.edu.vn/' },
  { id: 6, title: 'Phần mềm quản lý công đoàn viên', url: 'http://doanvien.congdoan.vn/' }
];

const DEFAULT_ABOUT = {
  heading: 'Quá trình hình thành và phát triển',
  introParagraph:
    'Công đoàn cơ sở Trường Đại học Thủ Dầu Một tiền thân là Công đoàn Trường Cao đẳng Sư phạm tỉnh Bình Dương, chính thức được thành lập vào ngày 24/06/2009 cùng dấu mốc thành lập Trường Đại học Thủ Dầu Một (giai đoạn trước năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương). Công đoàn Trường là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động nhà trường, hoạt động dưới sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo trực tiếp của Liên đoàn Lao động TP. Hồ Chí Minh.',
  photoUrl: '/uploads/cadres/gioi-thieu-dai-hoi.jpg',
  photoCaption: 'Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một',
  facts: [
    { val: '24/06/2009', key: 'Ngày thành lập' },
    { val: '700+', key: 'Công đoàn viên' },
    { val: '13 BCH · 3 UBKT', key: 'Cơ cấu lãnh đạo' },
    { val: '3 CĐBP · 13 Tổ CĐ', key: 'Mạng lưới trực thuộc' }
  ],
  scaleParagraph:
    'Trải qua quá trình xây dựng và trưởng thành, Công đoàn cơ sở Trường Đại học Thủ Dầu Một hiện quy tụ hơn 700 công đoàn viên là giảng viên, viên chức và người lao động. Bộ máy tổ chức gồm Ban Chấp hành 13 thành viên (1 Chủ tịch, 2 Phó Chủ tịch, 10 Ủy viên), Ủy ban Kiểm tra 3 thành viên, cùng 3 Công đoàn bộ phận và 13 Tổ Công đoàn trực thuộc tại các khoa, viện, trung tâm và phòng ban chức năng.',
  missionParagraph:
    'Đại diện, chăm lo và bảo vệ quyền, lợi ích hợp pháp, chính đáng của đoàn viên và người lao động; tham gia quản lý, kiểm tra, giám sát hoạt động tại cơ sở; tuyên truyền, vận động cán bộ, viên chức học tập nâng cao trình độ chuyên môn, kỹ năng nghề nghiệp, chấp hành pháp luật, đồng hành xây dựng Trường Đại học Thủ Dầu Một phát triển bền vững.',
  highlights: [
    'Hoạt động dưới sự lãnh đạo của Đảng ủy Trường và chỉ đạo của Liên đoàn Lao động TP. Hồ Chí Minh (trước năm 2025 trực thuộc Liên đoàn Lao động tỉnh Bình Dương).',
    'Công đoàn cơ sở hoàn thành xuất sắc nhiệm vụ năm học 2022 - 2023 theo Quyết định số 16 ngày 25/10/2023.',
    'Phối hợp 3 Công đoàn bộ phận và 13 Tổ Công đoàn trực thuộc chăm lo thiết thực đời sống vật chất, tinh thần cho hơn 700 công đoàn viên toàn trường.'
  ],
  mottoLabel: 'Phương châm hành động nhiệm kỳ 2023 - 2028',
  mottoQuote: 'Đổi mới - Dân chủ - Đoàn kết - Phát triển',
  mottoSub: 'Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một.'
};

function parseAboutSettings(settingsData) {
  const data = settingsData || {};
  let parsed = {};
  if (data.aboutPageJson) {
    if (typeof data.aboutPageJson === 'object' && !Array.isArray(data.aboutPageJson)) {
      parsed = data.aboutPageJson;
    } else if (typeof data.aboutPageJson === 'string') {
      try {
        const obj = JSON.parse(data.aboutPageJson);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          parsed = obj;
        }
      } catch {
        parsed = {};
      }
    }
  }

  const rawFacts = Array.isArray(parsed.facts) && parsed.facts.length > 0
    ? parsed.facts.slice(0, 4).map((item, idx) => ({
        val: (item && String(item.val || '').trim()) || DEFAULT_ABOUT.facts[idx]?.val || '',
        key: (item && String(item.key || '').trim()) || DEFAULT_ABOUT.facts[idx]?.key || ''
      }))
    : DEFAULT_ABOUT.facts;

  const rawHighlights = Array.isArray(parsed.highlights)
    ? parsed.highlights
        .map((item) => {
          if (typeof item === 'string') return item.trim();
          if (item && typeof item === 'object') {
            return String(item.text || item.content || item.title || '').trim();
          }
          return '';
        })
        .filter(Boolean)
    : [];

  const rawTenure = String(data.tenure || '').trim();
  const computedMottoLabel = rawTenure
    ? (rawTenure.toLowerCase().includes('nhiệm kỳ')
        ? `Phương châm hành động ${rawTenure.charAt(0).toLowerCase()}${rawTenure.slice(1)}`
        : `Phương châm hành động nhiệm kỳ ${rawTenure}`)
    : DEFAULT_ABOUT.mottoLabel;

  const rawQuote = String(parsed.mottoQuote || data.slogan || DEFAULT_ABOUT.mottoQuote)
    .trim()
    .replace(/^["“]|["”]$/g, '');

  return {
    heading: String(parsed.heading || '').trim() || DEFAULT_ABOUT.heading,
    introParagraph: String(parsed.introParagraph || '').trim() || DEFAULT_ABOUT.introParagraph,
    photoUrl: String(parsed.photoUrl || '').trim() || DEFAULT_ABOUT.photoUrl,
    photoCaption: String(parsed.photoCaption || '').trim() || DEFAULT_ABOUT.photoCaption,
    facts: rawFacts,
    scaleParagraph: String(parsed.scaleParagraph || '').trim() || DEFAULT_ABOUT.scaleParagraph,
    missionParagraph: String(parsed.missionParagraph || '').trim() || DEFAULT_ABOUT.missionParagraph,
    highlights: rawHighlights.length > 0 ? rawHighlights : DEFAULT_ABOUT.highlights,
    mottoLabel: String(parsed.mottoLabel || '').trim() || computedMottoLabel,
    mottoQuote: rawQuote || DEFAULT_ABOUT.mottoQuote,
    mottoSub: String(parsed.mottoSub || '').trim() || DEFAULT_ABOUT.mottoSub
  };
}

const GioiThieu = () => {
  const [externalLinks, setExternalLinks] = useState([]);
  const [about, setAbout] = useState(DEFAULT_ABOUT);
  const [showPhoto, setShowPhoto] = useState(true);

  useEffect(() => {
    let active = true;

    const loadDynamicData = () => {
      getSiteSettings()
        .then((res) => {
          if (!active) return;
          if (res && res.success && res.data) {
            const nextAbout = parseAboutSettings(res.data);
            setAbout(nextAbout);
            setShowPhoto(true);
          }
        })
        .catch(() => {});

      fetch('/api/external-links')
        .then((res) => res.json())
        .then((data) => {
          if (active && data && data.success && Array.isArray(data.data) && data.data.length > 0) {
            setExternalLinks(data.data);
          }
        })
        .catch(() => {});
    };

    loadDynamicData();
    window.addEventListener('tdmu_settings_updated', loadDynamicData);

    return () => {
      active = false;
      window.removeEventListener('tdmu_settings_updated', loadDynamicData);
    };
  }, []);

  const linksToRender = externalLinks.length > 0 ? externalLinks : FALLBACK_EXTERNAL_LINKS;

  return (
    <>
      <SubpageHeader
        breadcrumbs={[{ label: 'Giới thiệu' }]}
        title={about.heading || 'Quá trình hình thành và phát triển'}
        description="Tổ chức chính trị - xã hội của hơn 700 cán bộ, giảng viên và người lao động Trường Đại học Thủ Dầu Một."
      />

      <div className="subpage-content">
        <div className="container">
          <div className="row g-4 align-items-start">
            <div className="col-lg-8">
              <div className="portal-surface p-4">
                <p className="article-reading-measure" style={{ fontSize: '15.5px', color: 'var(--ink-primary)', fontWeight: 500, lineHeight: 1.7 }}>
                  {about.introParagraph}
                </p>

                {showPhoto && about.photoUrl && (
                  <figure className="gioi-thieu-figure my-4">
                    <img
                      src={about.photoUrl}
                      alt={about.photoCaption}
                      onError={() => setShowPhoto(false)}
                    />
                    {about.photoCaption && <figcaption>{about.photoCaption}</figcaption>}
                  </figure>
                )}

                <div className="gioi-thieu-facts my-4" aria-label="Thông tin khái quát Công đoàn Trường">
                  {about.facts.map((fact, idx) => (
                    <div key={`${fact.key}-${idx}`} className="gioi-thieu-fact-cell">
                      <span className="gioi-thieu-fact-val font-mono-code">{fact.val}</span>
                      <span className="gioi-thieu-fact-key">{fact.key}</span>
                    </div>
                  ))}
                </div>

                <h2 className="section-header-clean mt-4">Quy mô và cơ cấu tổ chức</h2>
                <p className="article-reading-measure">
                  {about.scaleParagraph}
                </p>
                <p className="mb-0" style={{ fontSize: '14px' }}>
                  <Link to="/co-cau-to-chuc" className="fw-semibold text-decoration-none" style={{ color: 'var(--tdmu-blue)' }}>
                    Xem chi tiết Ban Chấp hành, Công đoàn bộ phận và các Tổ Công đoàn
                  </Link>
                </p>

                <h2 className="section-header-clean mt-4">Tôn chỉ và mục đích hoạt động</h2>
                <p className="article-reading-measure">
                  {about.missionParagraph}
                </p>

                <h2 className="section-header-clean mt-4">Dấu ấn phong trào tiêu biểu</h2>
                <ul className="article-reading-measure ps-3 mb-4">
                  {about.highlights.map((item, idx) => (
                    <li key={idx} className={idx < about.highlights.length - 1 ? 'mb-2' : undefined}>
                      {item}
                    </li>
                  ))}
                </ul>

                <div className="motto-banner mt-4" style={{ background: 'var(--tdmu-navy)', color: '#FFFFFF' }}>
                  <div className="small fw-semibold" style={{ color: '#E2E8F0' }}>
                    {about.mottoLabel}
                  </div>
                  <div className="motto-banner-quote" style={{ color: '#FFFFFF' }}>
                    &ldquo;{about.mottoQuote}&rdquo;
                  </div>
                  <div className="small" style={{ color: '#CBD5E1' }}>
                    {about.mottoSub}
                  </div>
                </div>
              </div>
            </div>

            <aside className="col-lg-4 d-flex flex-column gap-4">
              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Liên kết website</h2>
                <div className="portal-sidebar-body">
                  <ul className="quiet-link-list">
                    {linksToRender.map((l) => (
                      <li key={l.id || l.url}>
                        <a href={l.url} target="_blank" rel="noopener noreferrer">
                          {l.title}
                        </a>
                      </li>
                    ))}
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

export default GioiThieu;
