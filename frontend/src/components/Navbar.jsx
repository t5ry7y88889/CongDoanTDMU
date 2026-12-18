import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { confirmAction } from '../utils/dialog';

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
    brandTitle: 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT',
    brandSub: 'THU DAU MOT UNIVERSITY TRADE UNION',
    hotline: '(0274) 3.815.184'
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('tdmu_user') || 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const syncUser = () => {
      try {
        const u = JSON.parse(localStorage.getItem('tdmu_user') || 'null');
        setCurrentUser(u);
      } catch {
        setCurrentUser(null);
      }
    };

    window.addEventListener('tdmu_auth_change', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('tdmu_auth_change', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  useEffect(() => {
    getSiteSettings()
      .then((res) => {
        if (res.success && res.data) {
          setSettings((prev) => ({
            ...prev,
            brandTitle: res.data.siteName || res.data.brandTitle || prev.brandTitle,
            brandSub: res.data.brandSub || prev.brandSub,
            hotline: res.data.hotline || prev.hotline
          }));
        }
      })
      .catch(() => {});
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
      localStorage.removeItem('tdmu_token');
      localStorage.removeItem('tdmu_user');
      localStorage.removeItem('tdmu_user_id');
      localStorage.removeItem('tdmu_user_name');
      setCurrentUser(null);
      window.dispatchEvent(new Event('tdmu_auth_change'));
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
      <header className="top-brand-header">
        <div className="container d-flex justify-content-between align-items-center gap-2">
          <div className="d-flex align-items-center gap-2 gap-md-3 min-w-0">
            <Link to="/" className="d-flex align-items-center text-decoration-none flex-shrink-0">
              <img
                src="/images/logo_cong_doan.png"
                alt="Logo Công đoàn Trường Đại học Thủ Dầu Một"
                width="52"
                height="52"
                style={{ height: '52px', width: '52px', objectFit: 'contain' }}
              />
            </Link>
            <div className="min-w-0">
              <div className="brand-title-main">{settings.brandTitle}</div>
              <span className="brand-sub-main">{settings.brandSub}</span>
            </div>
          </div>
          <div className="d-none d-lg-flex align-items-center gap-2 flex-shrink-0">
            <span className="badge-hotline">
              <i className="fa-solid fa-phone me-2" aria-hidden="true" />
              <span>Đường dây nóng: {settings.hotline}</span>
            </span>
            <Link to="/admin" className="btn-portal-access">
              <i className="fa-solid fa-pen-nib me-2" aria-hidden="true" />
              <span>Phòng Biên Tập</span>
            </Link>
          </div>
        </div>
      </header>

      <nav className="navbar navbar-expand-lg navbar-tdmu sticky-top" aria-label="Điều hướng chính">
        <div className="container">
          <button
            className="navbar-toggler text-white d-lg-none d-inline-flex align-items-center gap-2 px-3 py-2 my-1"
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-controls="tdmuNavbar"
            style={{ border: '1px solid rgba(255,255,255,0.35)', borderRadius: '6px', minHeight: '44px', fontSize: '13px', fontWeight: 700 }}
          >
            <i className={`fa-solid ${mobileMenuOpen ? 'fa-xmark' : 'fa-bars'}`} aria-hidden="true" />
            <span>Danh mục</span>
          </button>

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

            <div className="d-flex align-items-center gap-2 py-2 py-lg-0">
              {onOpenBookmarks && (
                <button
                  type="button"
                  className="btn-nav-utility"
                  onClick={onOpenBookmarks}
                  aria-label={`Mở tủ sách đọc sau (${bookmarkCount} bài đã lưu)`}
                >
                  <i className="fa-regular fa-bookmark" aria-hidden="true" />
                  <span className="d-lg-none d-xl-inline">Đọc sau</span>
                  <span className="nav-count-tag">{bookmarkCount}</span>
                </button>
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
                      width="24"
                      height="24"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/images/default-avatar.svg';
                      }}
                      style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover' }}
                    />
                    <span className="d-none d-lg-inline text-truncate" style={{ maxWidth: '125px' }}>
                      {currentUser.ho_ten || currentUser.name || 'Đoàn viên'}
                    </span>
                  </button>
                  <ul className={`dropdown-menu dropdown-menu-end py-1 ${userDropdownOpen ? 'show' : ''}`} style={{ minWidth: '220px' }}>
                    <li className="px-3 py-2 border-bottom" style={{ background: '#F8FAFC' }}>
                      <div className="fw-bold text-dark text-truncate">{currentUser.ho_ten || currentUser.name}</div>
                      <div className="small" style={{ color: '#475569' }}>{roleTitle}</div>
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
                      <button type="button" className="dropdown-item py-2 text-danger fw-semibold" onClick={handleLogout}>
                        Đăng xuất
                      </button>
                    </li>
                  </ul>
                </div>
              ) : (
                <Link to="/dang-nhap" className="btn-nav-login">
                  <i className="fa-solid fa-right-to-bracket" aria-hidden="true" />
                  <span>Đăng nhập</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </nav>
    </>
  );
};

export default Navbar;
