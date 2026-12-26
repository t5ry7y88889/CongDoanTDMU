import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { notify } from '../utils/dialog';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { setAuthSession, isStaffUser, getStoredToken } from '../utils/authFetch';

function getSafeRedirect(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '';
  }
  return trimmed;
}

const DangNhap = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState(
    location.pathname.includes('dang-ky') || location.pathname.includes('dangky') ? 'register' : 'login'
  );
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState({ show: false, message: '', isSuccess: false });

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regBranch, setRegBranch] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [branches, setBranches] = useState([]);
  const [siteInfo, setSiteInfo] = useState({
    hotline: '(0274) 3.815.184',
    address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'
  });

  useEffect(() => {
    const token = getStoredToken();
    if (token) {
      const params = new URLSearchParams(location.search);
      const redirect = getSafeRedirect(params.get('redirect')) || '/ho-so';
      navigate(redirect, { replace: true });
      return;
    }

    fetch('/api/auth/branches')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && Array.isArray(res.data)) {
          setBranches(res.data);
        }
      })
      .catch(() => {});

    getSiteSettings()
      .then((res) => {
        if (res.success && res.data) {
          setSiteInfo((prev) => ({
            hotline: res.data.hotline || prev.hotline,
            address: res.data.address || prev.address
          }));
        }
      })
      .catch(() => {});
  }, [navigate, location.search]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginEmail.trim()) {
      return setAlert({ show: true, message: 'Vui lòng nhập Email cán bộ hoặc đoàn viên.', isSuccess: false });
    }
    if (!loginPassword) {
      return setAlert({ show: true, message: 'Vui lòng nhập mật khẩu truy cập.', isSuccess: false });
    }

    setLoading(true);
    setAlert({ show: false, message: '', isSuccess: false });

    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword })
      });
      const res = await resp.json();

      if (res.success && res.token) {
        setAlert({ show: true, message: res.message || 'Đăng nhập thành công. Đang chuyển hướng...', isSuccess: true });
        setAuthSession(res.token, res.user);

        const params = new URLSearchParams(location.search);
        const redirect = getSafeRedirect(params.get('redirect'));

        setTimeout(() => {
          if (redirect) {
            navigate(redirect);
          } else if (isStaffUser(res.user)) {
            navigate('/admin');
          } else {
            navigate('/ho-so');
          }
        }, 450);
      } else {
        setAlert({ show: true, message: res.error || 'Đăng nhập không thành công. Vui lòng kiểm tra lại email và mật khẩu.', isSuccess: false });
      }
    } catch (err) {
      setAlert({ show: true, message: 'Lỗi kết nối máy chủ xác thực: ' + err.message, isSuccess: false });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regFullName.trim() || !regEmail.trim() || !regBranch || !regPassword) {
      return setAlert({ show: true, message: 'Vui lòng điền đầy đủ các trường bắt buộc (*).', isSuccess: false });
    }
    if (regPassword !== regPasswordConfirm) {
      return setAlert({ show: true, message: 'Mật khẩu xác nhận không trùng khớp.', isSuccess: false });
    }
    if (regPassword.length < 6) {
      return setAlert({ show: true, message: 'Mật khẩu phải từ 6 ký tự trở lên.', isSuccess: false });
    }

    setLoading(true);
    setAlert({ show: false, message: '', isSuccess: false });
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ho_ten: regFullName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim(),
          unit: regBranch,
          password: regPassword
        })
      });
      const res = await resp.json();

      if (res.success && res.token) {
        setAlert({ show: true, message: res.message || 'Đăng ký thành công. Đang mở hồ sơ đoàn viên...', isSuccess: true });
        setAuthSession(res.token, res.user);
        setTimeout(() => navigate('/ho-so'), 450);
      } else {
        setAlert({ show: true, message: res.error || 'Đăng ký không thành công.', isSuccess: false });
      }
    } catch (err) {
      setAlert({ show: true, message: 'Lỗi kết nối: ' + err.message, isSuccess: false });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <header className="auth-masthead">
        <div className="container d-flex justify-content-between align-items-center gap-3">
          <Link to="/" className="d-flex align-items-center gap-3 text-decoration-none">
            <img
              src="/images/logo_cong_doan.png"
              alt="Logo Công đoàn Trường Đại học Thủ Dầu Một"
              width="44"
              height="44"
              style={{ width: '44px', height: '44px', objectFit: 'contain' }}
            />
            <div>
              <div className="auth-masthead-title">CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT</div>
              <div className="auth-masthead-sub">Cổng định danh cán bộ, đoàn viên &amp; Tòa soạn nội bộ</div>
            </div>
          </Link>
          <Link to="/" className="btn-auth-back">
            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
            <span>Về Cổng thông tin</span>
          </Link>
        </div>
      </header>

      <main className="auth-main">
        <div className="auth-card">
          <aside className="auth-editorial-panel" aria-label="Thông tin cổng đoàn viên">
            <div>
              <div className="auth-panel-kicker">CÔNG ĐOÀN CƠ SỞ TDMU</div>
              <h2 className="auth-panel-heading">
                Không gian số kết nối đoàn viên, quyền lợi phúc lợi và truyền thông công đoàn
              </h2>
              <div className="auth-gazette-rule" aria-hidden="true" />
              <p className="auth-panel-lead">
                Sử dụng tài khoản thư điện tử công vụ của Trường Đại học Thủ Dầu Một để quản lý hồ sơ sinh hoạt công đoàn, theo dõi phản hồi ý kiến và truy cập Phòng Biên tập tin bài.
              </p>

              <ul className="auth-service-list">
                <li>
                  <i className="fa-solid fa-id-card" aria-hidden="true" />
                  <div>
                    <strong>Hồ sơ đoàn viên &amp; sinh hoạt 3 CĐBP · 13 Tổ CĐ</strong>
                    <span>Tra cứu mã thẻ đoàn viên, đơn vị trực thuộc và lịch sử bài viết đã lưu.</span>
                  </div>
                </li>
                <li>
                  <i className="fa-solid fa-file-shield" aria-hidden="true" />
                  <div>
                    <strong>Theo dõi văn bản phúc lợi &amp; phản hồi góp ý</strong>
                    <span>Nhận thông báo xử lý chính thức từ Ban Thường vụ và tải biểu mẫu nghiệp vụ.</span>
                  </div>
                </li>
                <li>
                  <i className="fa-solid fa-newspaper" aria-hidden="true" />
                  <div>
                    <strong>Phòng Biên tập &amp; Xuất bản truyền thông</strong>
                    <span>Dành cho Cán bộ, Biên tập viên và Cộng tác viên các CĐBP &amp; Tổ Công đoàn.</span>
                  </div>
                </li>
              </ul>
            </div>

            <div className="auth-panel-footer">
              <span>Văn phòng Công đoàn TDMU</span>
              <strong>Hotline: {siteInfo.hotline}</strong>
            </div>
          </aside>

          <section className="auth-form-panel">
            <div>
              <div className="auth-tabs" role="tablist" aria-label="Chế độ xác thực">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'login'}
                  className={`auth-tab-btn ${activeTab === 'login' ? 'is-active' : ''}`}
                  onClick={() => { setActiveTab('login'); setAlert({ show: false, message: '', isSuccess: false }); }}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'register'}
                  className={`auth-tab-btn ${activeTab === 'register' ? 'is-active' : ''}`}
                  onClick={() => { setActiveTab('register'); setAlert({ show: false, message: '', isSuccess: false }); }}
                >
                  Đăng ký đoàn viên
                </button>
              </div>

              <h1 className="auth-form-title">
                {activeTab === 'login' ? 'Đăng nhập tài khoản công đoàn' : 'Đăng ký tài khoản đoàn viên mới'}
              </h1>
              <p className="auth-form-subtitle">
                {activeTab === 'login'
                  ? 'Nhập email công vụ (@tdmu.edu.vn) và mật khẩu đã cấp để tiếp tục.'
                  : 'Điền thông tin cán bộ, giảng viên hoặc người lao động đang công tác tại trường.'}
              </p>

              {alert.show && (
                <div
                  role="alert"
                  className={`alert ${alert.isSuccess ? 'alert-success' : 'alert-danger'} py-2 px-3 mb-3 small`}
                  style={{ borderRadius: '6px' }}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(alert.message) }}
                />
              )}

              {activeTab === 'login' ? (
                <form onSubmit={handleLogin}>
                  <div className="mb-3">
                    <label htmlFor="loginEmail" className="auth-label">
                      Email cán bộ / đoàn viên <span className="required-mark">*</span>
                    </label>
                    <input
                      id="loginEmail"
                      type="email"
                      className="form-control auth-input"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="ten.donvi@tdmu.edu.vn"
                      autoComplete="username"
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <label htmlFor="loginPassword" className="auth-label mb-0">
                        Mật khẩu <span className="required-mark">*</span>
                      </label>
                      <button
                        type="button"
                        className="auth-link-btn"
                        onClick={() =>
                          notify(`Liên hệ Văn phòng Công đoàn Trường (Hotline: ${siteInfo.hotline}, Email: congdoan@tdmu.edu.vn) để được xác minh và cấp lại mật khẩu.`)
                        }
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                    <div className="position-relative">
                      <input
                        id="loginPassword"
                        type={showPassword ? 'text' : 'password'}
                        className="form-control auth-input pe-5"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Nhập mật khẩu truy cập"
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        className="auth-pwd-toggle"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="d-flex justify-content-between align-items-center mb-4">
                    <div className="form-check">
                      <input
                        id="rememberMeCheck"
                        type="checkbox"
                        className="form-check-input"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                      />
                      <label htmlFor="rememberMeCheck" className="form-check-label small" style={{ color: '#334155' }}>
                        Duy trì phiên làm việc trên thiết bị này
                      </label>
                    </div>
                  </div>

                  <button type="submit" className="btn-auth-submit" disabled={loading}>
                    {loading ? (
                      <>
                        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                        <span>Đang xác thực...</span>
                      </>
                    ) : (
                      <span>Đăng nhập vào hệ thống</span>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister}>
                  <div className="row g-3 mb-2">
                    <div className="col-md-6">
                      <label htmlFor="regFullName" className="auth-label">
                        Họ và tên <span className="required-mark">*</span>
                      </label>
                      <input
                        id="regFullName"
                        type="text"
                        className="form-control auth-input"
                        value={regFullName}
                        onChange={(e) => setRegFullName(e.target.value)}
                        placeholder="Nhập họ và tên đầy đủ"
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="regEmail" className="auth-label">
                        Email công vụ TDMU <span className="required-mark">*</span>
                      </label>
                      <input
                        id="regEmail"
                        type="email"
                        className="form-control auth-input"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="email@tdmu.edu.vn"
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="regPhone" className="auth-label">Số điện thoại</label>
                      <input
                        id="regPhone"
                        type="tel"
                        className="form-control auth-input"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="09xxxxxxxx"
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="regBranch" className="auth-label">
                        Tổ Công đoàn cơ sở <span className="required-mark">*</span>
                      </label>
                      <select
                        id="regBranch"
                        className="form-select auth-input"
                        value={regBranch}
                        onChange={(e) => setRegBranch(e.target.value)}
                        required
                      >
                        <option value="">Chọn Tổ Công đoàn trực thuộc</option>
                        {branches.map((b, idx) => (
                          <option key={idx} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="regPassword" className="auth-label">
                        Mật khẩu <span className="required-mark">*</span>
                      </label>
                      <input
                        id="regPassword"
                        type="password"
                        className="form-control auth-input"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        minLength={6}
                        autoComplete="new-password"
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="regPasswordConfirm" className="auth-label">
                        Nhập lại mật khẩu <span className="required-mark">*</span>
                      </label>
                      <input
                        id="regPasswordConfirm"
                        type="password"
                        className="form-control auth-input"
                        value={regPasswordConfirm}
                        onChange={(e) => setRegPasswordConfirm(e.target.value)}
                        placeholder="Xác nhận mật khẩu"
                        minLength={6}
                        autoComplete="new-password"
                        required
                      />
                    </div>
                  </div>

                  <div className="mt-3">
                    <button type="submit" className="btn-auth-submit" disabled={loading}>
                      {loading ? (
                        <>
                          <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                          <span>Đang khởi tạo hồ sơ...</span>
                        </>
                      ) : (
                        <span>Hoàn tất đăng ký đoàn viên</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="auth-form-note">
              Tài khoản cán bộ biên tập do Ban Thường vụ Công đoàn phân quyền theo quy chế quản trị nội bộ.
            </div>
          </section>
        </div>
      </main>

      <footer className="auth-footer">
        &copy; 2026 Công đoàn cơ sở Trường Đại học Thủ Dầu Một &middot; Địa chỉ: {siteInfo.address}
      </footer>
    </div>
  );
};

export default DangNhap;
