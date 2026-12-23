import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { confirmAction } from '../utils/dialog';
import { getStoredUser, clearAuthSession } from '../utils/authFetch';

const Navbar = ({ onOpenBookmarks, bookmarkCount = 0 }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [docDropdownOpen, setDocDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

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
    if (path === '/' && location.pathname === '/') return true;
    if (path !== '/' && location.pathname.startsWith(path)) return true;
    return false;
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

  return (
    <>
      <header className="top-brand-header tdmu-masthead">
        <div className="container d-flex justify-content-between align-items-center gap-3">
          <div className="d-flex align-items-center gap-3 min-w-0">
            <Link to="/" className="brand-dual-logos text-decoration-none flex-shrink-0" aria-label={`Trang chủ ${settings.brandTitle}`}>
              <img
                src={settings.logoUnion || '/images/logo_cong_doan.png'}
                alt="Logo Công đoàn Việt Nam"
                width="44"
                height="44"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = '/images/logo_cong_doan.png';
                }}
                style={{ height: '44px', width: '44px', objectFit: 'contain' }}
              />
              <span className="brand-logo-divider d-none d-sm-inline-block" aria-hidden="true" />
              <img
                src={settings.logoUniversity || '/images/tdmu_mark.png'}
                alt="Biểu trưng Trường Đại học Thủ Dầu Một"
                width="48"
                height="40"
                className="d-none d-sm-inline-block"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = '/images/tdmu_mark.png';
                }}
                style={{ height: '40px', width: 'auto', objectFit: 'contain' }}
              />
            </Link>
            <div className="min-w-0">
              <span className="brand-sub-main">{settings.brandSub}</span>
              <Link to="/" className="brand-title-main text-decoration-none d-block">
                {settings.brandTitle}
              </Link>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2 flex-shrink-0">
            <span className="badge-hotline d-none d-xl-inline-flex">
              <i className="fa-solid fa-phone me-2" aria-hidden="true" />
              <span>{settings.hotline}</span>
            </span>

            {currentUser && onOpenBookmarks && (
              <button
                type="button"
                className="btn-nav-utility"
                onClick={onOpenBookmarks}
                aria-label={`Mở tủ sách đọc sau (${bookmarkCount} bài đã lưu)`}
              >
                <i className="fa-regular fa-bookmark" aria-hidden="true" />
                <span className="d-none d-md-inline">Đọc sau</span>
                <span className="nav-count-tag">({bookmarkCount})</span>
              </button>
            )}

            {isCadre && (
              <Link to="/admin" className="btn-portal-access d-none d-md-inline-flex">
                <i className="fa-solid fa-pen-nib me-2" aria-hidden="true" />
                <span>Phòng Biên Tập</span>
              </Link>
            )}

            {currentUser ? (
              <div className="dropdown position-relative" ref={userDropdownRef}>
                <button
                  type="button"
                  className="btn-nav-utility dropdown-toggle"
                  aria-expanded={userDropdownOpen}
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                >
                  <img
                    src={currentUser.avatar || '/images/default-avatar.svg'}
                    alt=""
                    width="22"
                    height="22"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/images/default-avatar.svg';
                    }}
                    style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <span className="d-none d-lg-inline text-truncate" style={{ maxWidth: '130px' }}>
                    {currentUser.ho_ten || currentUser.name || 'Đoàn viên'}
                  </span>
                </button>
                <ul className={`dropdown-menu dropdown-menu-end py-1 ${userDropdownOpen ? 'show' : ''}`} style={{ minWidth: '224px' }}>
                  <li className="px-3 py-2 border-bottom" style={{ background: '#F4F6F9' }}>
                    <div className="fw-bold text-dark text-truncate">{currentUser.ho_ten || currentUser.name}</div>
                    <div className="small" style={{ color: '#424750' }}>{roleTitle}</div>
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
                      Tủ sách đọc sau ({bookmarkCount})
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
                    <button type="button" className="dropdown-item py-2 fw-semibold" style={{ color: '#BA1A1A' }} onClick={handleLogout}>
                      Đăng xuất
                    </button>
                  </li>
                </ul>
              </div>
            ) : (
              <Link to="/dang-nhap" className="btn-portal-access">
                <i className="fa-solid fa-right-to-bracket me-2" aria-hidden="true" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>
      </header>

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
            <span className="nav-mono-tag">16 Tổ Công đoàn</span>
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
                      16 Tổ Công đoàn cơ sở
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

            <span className="nav-mono-tag d-none d-xl-inline-block">
              16 Tổ Công đoàn bộ phận
            </span>
          </div>
        </div>
      </nav>
    </>
  );
};

export default Navbar;
