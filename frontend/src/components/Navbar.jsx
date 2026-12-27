import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import PortalSmartSearch from './PortalSmartSearch';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { confirmAction } from '../utils/dialog';
import { getStoredUser, clearAuthSession } from '../utils/authFetch';

function formatTelHref(phone) {
  const firstNumber = String(phone || '').split(/[/,;|]/)[0] || '';
  return firstNumber.replace(/[^0-9+]/g, '');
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

const Navbar = ({ onOpenBookmarks, bookmarkCount = 0 }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [docDropdownOpen, setDocDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [topNotice, setTopNotice] = useState(null);

  const orgDropdownRef = useRef(null);
  const docDropdownRef = useRef(null);
  const userDropdownRef = useRef(null);

  const [settings, setSettings] = useState({
    brandTitle: 'Công đoàn Trường Đại học Thủ Dầu Một',
    brandSub: 'Thu Dau Mot University Trade Union · Nhiệm kỳ 2023 - 2028',
    hotline: '(0274) 3.815.184',
    logoUnion: '/images/logo_cong_doan.png',
    logoUniversity: '/images/tdmu_mark.png'
  });

  const [currentUser, setCurrentUser] = useState(() => getStoredUser());

  useEffect(() => {
    const syncUser = () => {
      setCurrentUser(getStoredUser());
    };

    window.addEventListener('tdmu_auth_change', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('tdmu_auth_change', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadSettings = () => {
      getSiteSettings()
        .then((res) => {
          if (!active) return;
          if (res && res.success && res.data) {
            const d = res.data;
            const rawTitle = (d.siteName || d.brandTitle || '').trim();
            const normalizedTitle =
              rawTitle === 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT'
                ? 'Công đoàn Trường Đại học Thủ Dầu Một'
                : (rawTitle || 'Công đoàn Trường Đại học Thủ Dầu Một');
            const rawSub = (d.brandSub || '').trim() || 'Thu Dau Mot University Trade Union';
            const rawTenure = (d.tenure || '').trim() || 'Nhiệm kỳ 2023 - 2028';
            const combinedSub = rawSub.includes(rawTenure)
              ? rawSub
              : `${rawSub} · ${rawTenure}`;
            setSettings({
              brandTitle: normalizedTitle,
              brandSub: combinedSub,
              hotline: (d.hotline || '').trim() || '(0274) 3.815.184',
              logoUnion: (d.logoUnion || '').trim() || '/images/logo_cong_doan.png',
              logoUniversity: (d.logoUniversity || '').trim() || '/images/tdmu_mark.png'
            });
          }
        })
        .catch(() => {});
    };

    loadSettings();
    window.addEventListener('tdmu_settings_updated', loadSettings);

    fetch('/api/quick-notices')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data && Array.isArray(data.data) && data.data.length > 0) {
          setTopNotice(data.data[0]);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      window.removeEventListener('tdmu_settings_updated', loadSettings);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (orgDropdownRef.current && !orgDropdownRef.current.contains(e.target)) {
        setOrgDropdownOpen(false);
      }
      if (docDropdownRef.current && !docDropdownRef.current.contains(e.target)) {
        setDocDropdownOpen(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(e.target)) {
        setUserDropdownOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setOrgDropdownOpen(false);
        setDocDropdownOpen(false);
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMobileMenuOpen(false);
      setOrgDropdownOpen(false);
      setDocDropdownOpen(false);
      setUserDropdownOpen(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  const isActive = (path) => {
    const p = location.pathname.toLowerCase();
    if (path === '/' && (p === '/' || p === '/index')) return true;
    if (path === '/') return false;
    const compactPath = path.replace(/-/g, '');
    return p.startsWith(path) || p.startsWith(compactPath);
  };

  const handleLogout = async () => {
    if (await confirmAction('Bạn có chắc chắn muốn đăng xuất tài khoản?')) {
      clearAuthSession();
      setCurrentUser(null);
      navigate('/', { replace: true });
    }
  };

  const role = (currentUser?.role || '').toLowerCase();
  const isCadre = role === 'admin' || role === 'editor' || role === 'contributor';
  const roleTitle =
    role === 'admin'
      ? 'Quản trị viên'
      : role === 'editor'
        ? 'Biên tập viên'
        : role === 'contributor'
          ? 'Cộng tác viên'
          : 'Đoàn viên';

  const parsedNotice = parseQuickNotice(topNotice);
  const fallbackNotice = 'Cổng thông tin chính thức Công đoàn Trường Đại học Thủ Dầu Một';
  const noticeFullText = parsedNotice.title
    ? `${parsedNotice.title}: ${parsedNotice.content}`
    : (parsedNotice.content || fallbackNotice);
  const noticeLink = (topNotice?.linkUrl || '/tin-tuc').trim() || '/tin-tuc';
  const isNoticeExternal = /^https?:\/\//i.test(noticeLink);
  const telHref = formatTelHref(settings.hotline);

  const renderNoticeContent = () => {
    if (parsedNotice.title && parsedNotice.content) {
      return (
        <>
          <strong style={{ fontWeight: 600 }}>{parsedNotice.title}:</strong> {parsedNotice.content}
        </>
      );
    }
    return parsedNotice.content || fallbackNotice;
  };

  return (
    <>
      {/* Tier 1: Topbar (light slate --tdmu-topbar-bg) */}
      <div className="portal-topbar">
        <div className="container portal-topbar-inner flex-nowrap">
          <div className="portal-topbar-notice" style={{ flex: '1 1 0%', minWidth: 0 }}>
            <span className="portal-topbar-notice-tag d-none d-sm-inline-flex">Thông báo</span>
            <i
              className="fa-solid fa-bullhorn d-inline-flex d-sm-none flex-shrink-0"
              style={{ color: 'var(--tdmu-blue)', fontSize: '12px' }}
              aria-hidden="true"
            />
            {isNoticeExternal ? (
              <a
                href={noticeLink}
                target="_blank"
                rel="noopener noreferrer"
                className="portal-topbar-notice-link"
                title={noticeFullText}
              >
                {renderNoticeContent()}
              </a>
            ) : (
              <Link className="portal-topbar-notice-link" to={noticeLink} title={noticeFullText}>
                {renderNoticeContent()}
              </Link>
            )}
          </div>

          <div className="portal-topbar-utils w-auto">
            <a
              href={telHref ? `tel:${telHref}` : '#'}
              className="portal-topbar-link d-none d-md-inline-flex align-items-center gap-1"
            >
              <i className="fa-solid fa-phone" aria-hidden="true" />
              <span>{settings.hotline}</span>
            </a>
            <a
              href="https://tdmu.edu.vn/"
              target="_blank"
              rel="noopener noreferrer"
              className="portal-topbar-link d-none d-sm-inline-flex align-items-center gap-1"
            >
              <span>tdmu.edu.vn</span>
              <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '12px' }} aria-hidden="true" />
            </a>

            {onOpenBookmarks && (
              <button
                type="button"
                className="btn-topbar-util"
                onClick={onOpenBookmarks}
                aria-label={`Mở tủ sách đọc sau (${bookmarkCount} bài đã lưu)`}
              >
                <i className="fa-regular fa-bookmark" aria-hidden="true" />
                <span className="d-none d-lg-inline">Đọc sau ({bookmarkCount})</span>
                <span className="d-inline d-lg-none">({bookmarkCount})</span>
              </button>
            )}

            {isCadre && (
              <Link to="/admin" className="btn-topbar-admin d-none d-md-inline-flex align-items-center gap-1">
                <i className="fa-solid fa-pen-nib" aria-hidden="true" />
                <span>Phòng Biên Tập</span>
              </Link>
            )}

            {currentUser ? (
              <div className="dropdown position-relative" ref={userDropdownRef}>
                <button
                  type="button"
                  className="btn-topbar-util dropdown-toggle"
                  aria-label={`Tài khoản: ${currentUser.ho_ten || currentUser.name || 'Đoàn viên'}`}
                  aria-expanded={userDropdownOpen}
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                >
                  <img
                    src={currentUser.avatar || '/images/default-avatar.svg'}
                    alt=""
                    width="18"
                    height="18"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/images/default-avatar.svg';
                    }}
                    style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <span className="d-none d-lg-inline text-truncate" style={{ maxWidth: '120px' }}>
                    {currentUser.ho_ten || currentUser.name || 'Đoàn viên'}
                  </span>
                </button>
                <ul className={`dropdown-menu dropdown-menu-end py-1 ${userDropdownOpen ? 'show' : ''}`} style={{ minWidth: '224px' }}>
                  <li className="px-3 py-2 border-bottom" style={{ background: 'var(--tdmu-tint)' }}>
                    <div className="fw-semibold text-truncate" style={{ color: 'var(--ink-primary)' }}>
                      {currentUser.ho_ten || currentUser.name}
                    </div>
                    <div className="small" style={{ color: 'var(--ink-secondary)' }}>{roleTitle}</div>
                  </li>
                  <li>
                    <Link className="dropdown-item py-2" to="/ho-so" onClick={() => setUserDropdownOpen(false)}>
                      Hồ sơ cá nhân
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="dropdown-item py-2"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        if (onOpenBookmarks) onOpenBookmarks();
                      }}
                    >
                      Đọc sau ({bookmarkCount})
                    </button>
                  </li>
                  {isCadre && (
                    <li>
                      <Link className="dropdown-item py-2" to="/admin" onClick={() => setUserDropdownOpen(false)}>
                        Phòng Biên Tập &amp; Quản trị
                      </Link>
                    </li>
                  )}
                  <li><hr className="dropdown-divider my-1" /></li>
                  <li>
                    <button type="button" className="dropdown-item py-2 fw-semibold" style={{ color: '#B91C1C' }} onClick={handleLogout}>
                      Đăng xuất
                    </button>
                  </li>
                </ul>
              </div>
            ) : (
              <Link to="/dang-nhap" className="btn-topbar-login">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Tier 2: Masthead (#FFFFFF) */}
      <header className="top-brand-header tdmu-masthead">
        <div className="container d-flex justify-content-between align-items-center gap-3 flex-wrap flex-lg-nowrap">
          <div className="masthead-brand d-flex align-items-center gap-2 gap-sm-3 min-w-0">
            <Link to="/" className="brand-dual-logos text-decoration-none flex-shrink-0" aria-label={`Trang chủ ${settings.brandTitle}`}>
              <img
                src={settings.logoUnion || '/images/logo_cong_doan.png'}
                alt="Logo Công đoàn Việt Nam"
                width="46"
                height="46"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = '/images/logo_cong_doan.png';
                }}
                style={{ height: '46px', width: '46px', objectFit: 'contain' }}
              />
              <span className="brand-logo-divider d-none d-sm-inline-block" aria-hidden="true" />
              <img
                src={settings.logoUniversity || '/images/tdmu_mark.png'}
                alt="Biểu trưng Trường Đại học Thủ Dầu Một"
                width="50"
                height="42"
                className="d-none d-sm-inline-block"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = '/images/tdmu_mark.png';
                }}
                style={{ height: '42px', width: 'auto', objectFit: 'contain' }}
              />
            </Link>
            <div className="min-w-0 pe-1">
              <Link to="/" className="brand-title-main text-decoration-none d-block">
                {settings.brandTitle}
              </Link>
              <span className="brand-sub-main">{settings.brandSub}</span>
            </div>
          </div>

          <div className="masthead-search flex-shrink-0">
            <PortalSmartSearch variant="header" />
          </div>
        </div>
      </header>

      {/* Tier 3: Main Navbar (--tdmu-navy, sticky, exact 8 items) */}
      <nav className="navbar navbar-expand-lg navbar-tdmu sticky-top" aria-label="Điều hướng chính">
        <div className="container">
          <div className="d-flex d-lg-none align-items-center justify-content-between w-100 py-1">
            <button
              className="navbar-toggler-swiss d-inline-flex align-items-center gap-2"
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-controls="tdmuNavbar"
            >
              <i className={`fa-solid ${mobileMenuOpen ? 'fa-xmark' : 'fa-bars'}`} aria-hidden="true" />
              <span>Danh mục</span>
            </button>
            <span
              className="nav-mono-tag"
              style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}
            >
              3 CĐBP · 13 Tổ CĐ
            </span>
          </div>

          <div className={`collapse navbar-collapse ${mobileMenuOpen ? 'show' : ''}`} id="tdmuNavbar">
            <ul className="navbar-nav me-auto">
              <li className="nav-item">
                <Link className={`nav-link ${isActive('/') ? 'active' : ''}`} to="/">
                  Trang chủ
                </Link>
              </li>
              <li className="nav-item">
                <Link className={`nav-link ${isActive('/gioi-thieu') ? 'active' : ''}`} to="/gioi-thieu">
                  Giới thiệu
                </Link>
              </li>

              <li className="nav-item dropdown position-relative" ref={orgDropdownRef}>
                <button
                  type="button"
                  className={`nav-link dropdown-toggle bg-transparent border-0 ${isActive('/co-cau-to-chuc') ? 'active' : ''}`}
                  aria-expanded={orgDropdownOpen}
                  onClick={() => {
                    setOrgDropdownOpen(!orgDropdownOpen);
                    setDocDropdownOpen(false);
                    setUserDropdownOpen(false);
                  }}
                >
                  Cơ cấu tổ chức
                </button>
                <ul className={`dropdown-menu ${orgDropdownOpen ? 'show' : ''}`}>
                  <li>
                    <Link className="dropdown-item py-2" to="/co-cau-to-chuc?tab=ban-thuong-vu" onClick={() => setOrgDropdownOpen(false)}>
                      Ban Thường vụ
                    </Link>
                  </li>
                  <li>
                    <Link className="dropdown-item py-2" to="/co-cau-to-chuc?tab=ban-chap-hanh" onClick={() => setOrgDropdownOpen(false)}>
                      Ban Chấp hành
                    </Link>
                  </li>
                  <li>
                    <Link className="dropdown-item py-2" to="/co-cau-to-chuc?tab=uy-ban-kiem-tra" onClick={() => setOrgDropdownOpen(false)}>
                      Ủy ban Kiểm tra
                    </Link>
                  </li>
                  <li>
                    <Link className="dropdown-item py-2" to="/co-cau-to-chuc?tab=16-to-cong-doan" onClick={() => setOrgDropdownOpen(false)}>
                      3 CĐBP &amp; 13 Tổ Công đoàn
                    </Link>
                  </li>
                </ul>
              </li>

              <li className="nav-item">
                <Link className={`nav-link ${isActive('/tin-tuc') ? 'active' : ''}`} to="/tin-tuc">
                  Tin tức
                </Link>
              </li>
              <li className="nav-item">
                <Link className={`nav-link ${isActive('/phuc-loi') ? 'active' : ''}`} to="/phuc-loi-doan-vien">
                  Phúc lợi đoàn viên
                </Link>
              </li>

              <li className="nav-item dropdown position-relative" ref={docDropdownRef}>
                <button
                  type="button"
                  className={`nav-link dropdown-toggle bg-transparent border-0 ${isActive('/van-ban') ? 'active' : ''}`}
                  aria-expanded={docDropdownOpen}
                  onClick={() => {
                    setDocDropdownOpen(!docDropdownOpen);
                    setOrgDropdownOpen(false);
                    setUserDropdownOpen(false);
                  }}
                >
                  Văn bản
                </button>
                <ul className={`dropdown-menu ${docDropdownOpen ? 'show' : ''}`}>
                  <li>
                    <Link className="dropdown-item py-2" to="/van-ban#tuyen-truyen" onClick={() => setDocDropdownOpen(false)}>
                      Công văn tuyên truyền
                    </Link>
                  </li>
                  <li>
                    <Link className="dropdown-item py-2" to="/van-ban#ke-hoach" onClick={() => setDocDropdownOpen(false)}>
                      Kế hoạch hoạt động
                    </Link>
                  </li>
                  <li>
                    <Link className="dropdown-item py-2" to="/van-ban#luat" onClick={() => setDocDropdownOpen(false)}>
                      Văn bản pháp luật
                    </Link>
                  </li>
                  <li>
                    <Link className="dropdown-item py-2" to="/van-ban#quyet-dinh" onClick={() => setDocDropdownOpen(false)}>
                      Quyết định
                    </Link>
                  </li>
                </ul>
              </li>

              <li className="nav-item">
                <Link className={`nav-link ${isActive('/bieu-mau') ? 'active' : ''}`} to="/bieu-mau">
                  Biểu mẫu
                </Link>
              </li>
              <li className="nav-item">
                <Link className={`nav-link ${isActive('/lien-he') ? 'active' : ''}`} to="/lien-he">
                  Liên hệ &amp; Góp ý
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </nav>
    </>
  );
};

export default Navbar;
