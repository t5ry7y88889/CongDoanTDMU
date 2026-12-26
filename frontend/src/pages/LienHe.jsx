import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SubpageHeader from '../components/SubpageHeader';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { getStoredToken, getStoredUser } from '../utils/authFetch';

const FALLBACK_EXTERNAL_LINKS = [
  { id: 1, title: 'Đại học Thủ Dầu Một', url: 'https://tdmu.edu.vn/' },
  { id: 2, title: 'Đảng Bộ ĐH Thủ Dầu Một', url: 'https://danguy.tdmu.edu.vn/' },
  { id: 3, title: 'Tổng Liên đoàn Lao động Việt Nam', url: 'https://congdoanvietnam.vn/' },
  { id: 4, title: 'Liên đoàn Lao động TP. Hồ Chí Minh', url: 'https://congdoantphochiminh.org.vn/' },
  { id: 5, title: 'Trung tâm Học liệu ĐH Thủ Dầu Một', url: 'https://lib.tdmu.edu.vn/' },
  { id: 6, title: 'Phần mềm quản lý công đoàn viên', url: 'http://doanvien.congdoan.vn/' }
];

function isCdbpBranch(b) {
  const loai = String(b.LoaiTo || b.loaiTo || b.type || '').toUpperCase();
  const name = String(b.name || b.TenToCongDoan || '').toUpperCase();
  const code = String(b.code || b.MaDinhDanh || '').toUpperCase();
  return (
    loai === 'CĐBP' ||
    loai === 'CDBP' ||
    name.includes('CĐBP') ||
    name.includes('CÔNG ĐOÀN BỘ PHẬN') ||
    code.startsWith('CDBP')
  );
}

function formatTelHref(phone) {
  return String(phone || '').replace(/[^0-9+]/g, '');
}

const LienHe = () => {
  const location = useLocation();
  const [unionBranches, setUnionBranches] = useState([]);
  const [branchSearch, setBranchSearch] = useState('');
  const [externalLinks, setExternalLinks] = useState([]);
  const [siteSettings, setSiteSettings] = useState({
    hotline: '(0274) 3.815.184 / 0918.154.609',
    email: 'congdoan@tdmu.edu.vn',
    officeEmail: 'vpcongdoan@tdmu.edu.vn',
    address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'
  });

  const [authUser, setAuthUser] = useState(() => (getStoredToken() ? getStoredUser() : null));
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [formData, setFormData] = useState(() => ({
    phone: getStoredUser()?.phone || '',
    category: 'Góp ý chế độ chính sách',
    title: '',
    content: ''
  }));

  const [loading, setLoading] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(null);
  const [feedbackError, setFeedbackError] = useState(null);
  const [publicFeedbacks, setPublicFeedbacks] = useState([]);
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(true);
  const [filterFeedbackTab, setFilterFeedbackTab] = useState('all');
  const [activeJumpSection, setActiveJumpSection] = useState(() => {
    const hash = location.hash.replace('#', '');
    return ['hop-thu-gop-y', 'phan-hoi-cong-khai', 'danh-ba-to-cong-doan'].includes(hash) ? hash : 'hop-thu-gop-y';
  });

  const loadPublicFeedbacks = () => {
    setLoadingFeedbacks(true);
    fetch('/api/feedback/public')
      .then((r) => (r.ok ? r.json() : { success: false, data: [] }))
      .then((res) => {
        if (res.success && Array.isArray(res.data)) {
          setPublicFeedbacks(res.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingFeedbacks(false));
  };

  useEffect(() => {
    let active = true;

    const loadDynamicSettings = () => {
      fetch('/api/external-links')
        .then((r) => r.json())
        .then((res) => {
          if (active && res && res.success && Array.isArray(res.data) && res.data.length > 0) {
            setExternalLinks(res.data);
          }
        })
        .catch(() => {});

      getSiteSettings()
        .then((res) => {
          if (active && res && res.success && res.data) {
            const d = res.data;
            setSiteSettings((prev) => ({
              ...prev,
              hotline: (d.hotline || '').trim() || prev.hotline,
              email: (d.email || '').trim() || prev.email,
              officeEmail: (d.officeEmail || '').trim() || 'vpcongdoan@tdmu.edu.vn',
              address: (d.address || '').trim() || prev.address
            }));
          }
        })
        .catch(() => {});
    };

    loadDynamicSettings();
    window.addEventListener('tdmu_settings_updated', loadDynamicSettings);

    fetch('/api/to-cong-doan')
      .then((r) => r.json())
      .then((res) => {
        if (active && res && res.success && Array.isArray(res.data) && res.data.length > 0) {
          setUnionBranches(res.data);
        }
      })
      .catch(() => {});

    const syncAuth = () => {
      setAuthUser(getStoredToken() ? getStoredUser() : null);
    };
    window.addEventListener('tdmu_auth_change', syncAuth);
    window.addEventListener('storage', syncAuth);

    const t = setTimeout(() => {
      loadPublicFeedbacks();
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
      window.removeEventListener('tdmu_settings_updated', loadDynamicSettings);
      window.removeEventListener('tdmu_auth_change', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.replace('#', '');
    const t = setTimeout(() => {
      if (['hop-thu-gop-y', 'phan-hoi-cong-khai', 'danh-ba-to-cong-doan'].includes(targetId)) {
        setActiveJumpSection(targetId);
      }
      const el = document.getElementById(targetId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => clearTimeout(t);
  }, [location.hash]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!authUser || !getStoredToken()) {
      setFeedbackError('Vui lòng đăng nhập tài khoản đoàn viên / cán bộ để gửi ý kiến.');
      return;
    }

    setLoading(true);
    setFeedbackSuccess(null);
    setFeedbackError(null);

    try {
      const payload = {
        ...formData,
        is_anonymous: isAnonymous
      };
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        setFeedbackSuccess(
          isAnonymous
            ? `Đã tiếp nhận ý kiến (chế độ ẩn danh công khai). Mã hồ sơ: #FB-${data.data?.id || 'NEW'} - theo dõi tại Phản hồi công khai hoặc Hồ sơ cá nhân.`
            : `Đã tiếp nhận ý kiến gửi tới Ban Thường vụ. Mã hồ sơ: #FB-${data.data?.id || 'NEW'}.`
        );
        setFormData((prev) => ({ ...prev, title: '', content: '' }));
        loadPublicFeedbacks();
      } else {
        setFeedbackError(data.error || 'Không thể gửi ý kiến, vui lòng kiểm tra lại thông tin.');
      }
    } catch {
      setFeedbackError('Lỗi kết nối máy chủ. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SubpageHeader
        breadcrumbs={[{ label: 'Liên hệ & Góp ý' }]}
        title="Liên hệ & Hộp thư góp ý"
        description="Kênh tiếp nhận ý kiến chính thức của Ban Thường vụ và danh bạ liên hệ 3 Công đoàn bộ phận, 13 Tổ Công đoàn."
      />

      <div className="subpage-content">
        <div className="container">
          <nav className="doc-filter-bar contact-jump-bar mb-4" aria-label="Điều hướng nhanh trong trang liên hệ">
            <a
              href="#hop-thu-gop-y"
              className={`doc-tab-btn ${activeJumpSection === 'hop-thu-gop-y' ? 'active' : ''}`}
              onClick={() => setActiveJumpSection('hop-thu-gop-y')}
            >
              Gửi góp ý
            </a>
            <a
              href="#phan-hoi-cong-khai"
              className={`doc-tab-btn ${activeJumpSection === 'phan-hoi-cong-khai' ? 'active' : ''}`}
              onClick={() => setActiveJumpSection('phan-hoi-cong-khai')}
            >
              Phản hồi công khai ({publicFeedbacks.length})
            </a>
            <a
              href="#danh-ba-to-cong-doan"
              className={`doc-tab-btn ${activeJumpSection === 'danh-ba-to-cong-doan' ? 'active' : ''}`}
              onClick={() => setActiveJumpSection('danh-ba-to-cong-doan')}
            >
              Danh bạ CĐBP &amp; Tổ CĐ
            </a>
          </nav>

          <div className="row g-4 align-items-start">
            <div className="col-lg-8">

              <section id="hop-thu-gop-y" className="portal-surface p-3 p-md-4 mb-4">
                <h2 className="section-header-clean mb-2">Hộp thư góp ý và phản ánh nguyện vọng đoàn viên</h2>
                <p className="small mb-4" style={{ color: 'var(--ink-secondary)' }}>
                  Ý kiến đóng góp về chế độ chính sách, điều kiện làm việc và hoạt động phong trào được Ban Thường vụ và Ủy ban Kiểm tra Công đoàn tiếp nhận, xử lý và phản hồi chính thức.
                </p>

                {feedbackSuccess && (
                  <div className="alert alert-success d-flex align-items-center gap-2 mb-4" role="alert">
                    <i className="fa-solid fa-circle-check fs-5" aria-hidden="true" />
                    <div>{feedbackSuccess}</div>
                  </div>
                )}

                {feedbackError && (
                  <div className="alert alert-danger d-flex align-items-center gap-2 mb-4" role="alert">
                    <i className="fa-solid fa-triangle-exclamation fs-5" aria-hidden="true" />
                    <div>{feedbackError}</div>
                  </div>
                )}

                {!authUser ? (
                  <div
                    className="portal-callout p-3 p-md-4"
                    style={{ background: 'var(--tdmu-tint)', boxShadow: 'none' }}
                  >
                    <div className="d-flex align-items-start gap-3">
                      <i className="fa-solid fa-user-shield mt-1" style={{ color: 'var(--tdmu-blue)', fontSize: '20px' }} aria-hidden="true" />
                      <div>
                        <h3 className="fw-bold mb-1" style={{ fontSize: '15.5px', color: 'var(--ink-primary)' }}>
                          Đăng nhập tài khoản để gửi góp ý
                        </h3>
                        <p className="small mb-3" style={{ color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
                          Để hạn chế thư rác tự động và giúp Ban Thường vụ theo dõi xử lý từng kiến nghị, hệ thống yêu cầu đăng nhập tài khoản trước khi gửi thư. Sau khi đăng nhập, bạn vẫn có thể chọn <strong>ẩn danh hiển thị công khai</strong>.
                        </p>
                        <Link to="/dang-nhap?redirect=/lien-he" className="btn-portal-access text-decoration-none d-inline-flex align-items-center gap-2">
                          <i className="fa-solid fa-right-to-bracket" aria-hidden="true" />
                          <span>Đăng nhập để gửi góp ý</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                ) : (
                <form onSubmit={handleSubmit}>
                  <div className="row g-3">
                    <div className="col-12">
                      <div
                        className="px-3 py-2 rounded border d-flex flex-wrap justify-content-between align-items-center gap-2 small"
                        style={{ background: '#F8FAFC', borderColor: 'var(--line-subtle)', color: 'var(--ink-secondary)' }}
                      >
                        <span>
                          <i className="fa-solid fa-circle-user me-2" style={{ color: 'var(--tdmu-blue)' }} aria-hidden="true" />
                          Tài khoản gửi: <strong style={{ color: 'var(--ink-primary)' }}>{authUser.ho_ten || authUser.name || authUser.email}</strong>
                          {authUser.email ? ` (${authUser.email})` : ''}
                        </span>
                        <span style={{ color: 'var(--ink-muted)' }}>Hệ thống lưu tài khoản nội bộ để chống spam &amp; phản hồi kết quả</span>
                      </div>
                    </div>
                    <div className="col-12">
                      <div
                        className="p-3 rounded border d-flex align-items-start gap-2"
                        style={{ background: 'var(--tdmu-tint)', borderColor: 'var(--line-subtle)' }}
                      >
                        <input
                          id="fbAnonymous"
                          type="checkbox"
                          className="form-check-input mt-1 flex-shrink-0"
                          checked={isAnonymous}
                          onChange={(e) => setIsAnonymous(e.target.checked)}
                        />
                        <label htmlFor="fbAnonymous" className="form-check-label" style={{ cursor: 'pointer' }}>
                          <span className="fw-bold d-block" style={{ color: 'var(--ink-primary)', fontSize: '14px' }}>
                            Ẩn danh tên &amp; đơn vị khi hiển thị tại mục Phản hồi công khai
                          </span>
                          <span className="small d-block" style={{ color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                            Người xem bên ngoài chỉ thấy &ldquo;Đoàn viên ẩn danh&rdquo;. Ban Thường vụ vẫn theo dõi theo tài khoản nội bộ để bảo vệ chống spam và phản hồi trực tiếp cho bạn.
                          </span>
                        </label>
                      </div>
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="fbCategory" className="form-label small fw-bold">
                        Lĩnh vực góp ý
                      </label>
                      <select
                        id="fbCategory"
                        className="form-select"
                        name="category"
                        value={formData.category}
                        onChange={handleChange}
                      >
                        <option value="Góp ý chế độ chính sách">Chế độ chính sách, bảo hiểm &amp; phúc lợi</option>
                        <option value="Cơ sở vật chất & điều kiện làm việc">Cơ sở vật chất &amp; điều kiện làm việc</option>
                        <option value="Hoạt động phong trào & văn thể mỹ">Hoạt động phong trào văn hóa, thể thao</option>
                        <option value="Xét duyệt hồ sơ chăm lo trợ cấp">Thủ tục chăm lo, trợ cấp khó khăn</option>
                        <option value="Ý kiến khác">Ý kiến xây dựng tổ chức Công đoàn</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="fbPhone" className="form-label small fw-bold">
                        Số điện thoại liên hệ bổ sung (tùy chọn)
                      </label>
                      <input
                        id="fbPhone"
                        type="tel"
                        className="form-control"
                        name="phone"
                        value={formData.phone}
                        onChange={handleChange}
                        placeholder="09xxxxxxxx"
                      />
                    </div>
                    <div className="col-12">
                      <label htmlFor="fbTitle" className="form-label small fw-bold">
                        Tiêu đề ý kiến <span className="required-mark">*</span>
                      </label>
                      <input
                        id="fbTitle"
                        type="text"
                        className="form-control"
                        name="title"
                        value={formData.title}
                        onChange={handleChange}
                        placeholder="Tóm tắt ngắn gọn nội dung cần phản ánh..."
                        required
                      />
                    </div>
                    <div className="col-12">
                      <label htmlFor="fbContent" className="form-label small fw-bold">
                        Nội dung chi tiết <span className="required-mark">*</span>
                      </label>
                      <textarea
                        id="fbContent"
                        className="form-control"
                        rows="4"
                        name="content"
                        value={formData.content}
                        onChange={handleChange}
                        placeholder="Trình bày cụ thể nội dung phản ánh, nguyện vọng hoặc đề xuất..."
                        required
                      />
                    </div>
                    <div className="col-12 text-end">
                      <button
                        type="submit"
                        className="btn-portal-access border-0"
                        disabled={loading}
                      >
                        {loading ? (
                          <>
                            <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true" />
                            <span>Đang gửi ý kiến...</span>
                          </>
                        ) : (
                          <>
                            <i className="fa-solid fa-paper-plane me-2" aria-hidden="true" />
                            <span>Gửi ý kiến tới Ban Thường vụ</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
                )}
              </section>

              <section id="phan-hoi-cong-khai" className="portal-surface p-3 p-md-4 mb-4">
                <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-2">
                  <h2 className="section-header-clean mb-0 border-0 pb-0">Ý kiến và phản hồi công khai</h2>
                  <Link
                    to="/dang-nhap?redirect=/admin#feedback"
                    className="small fw-semibold text-decoration-none"
                    style={{ color: 'var(--tdmu-blue)' }}
                  >
                    Cán bộ xem hộp thư góp ý
                  </Link>
                </div>
                <p className="small mb-3" style={{ color: 'var(--ink-secondary)' }}>
                  Ý kiến gửi đi được chuyển tới Hộp thư nội bộ Ban Thường vụ; nội dung giải đáp chung sẽ hiển thị tại đây (ẩn email và số điện thoại người gửi).
                </p>

                {loadingFeedbacks ? (
                  <div className="text-center py-4" style={{ color: 'var(--ink-secondary)' }}>
                    <div className="spinner-border spinner-border-sm mb-2" style={{ color: 'var(--tdmu-blue)' }} role="status" />
                    <div className="small">Đang tải danh sách ý kiến...</div>
                  </div>
                ) : publicFeedbacks.length === 0 ? (
                  <div className="portal-callout" style={{ background: 'var(--tdmu-tint)' }}>
                    Hiện chưa có kiến nghị công khai nào được đăng tải. Sau khi bạn gửi ý kiến ở biểu mẫu phía trên, Ban Thường vụ sẽ tiếp nhận trong{' '}
                    <Link to="/dang-nhap?redirect=/admin#feedback" className="fw-semibold" style={{ color: 'var(--tdmu-blue)' }}>
                      Hộp thư góp ý
                    </Link>{' '}
                    và cập nhật phản hồi tại đây hoặc qua email cá nhân.
                  </div>
                ) : (
                  <>
                    <div className="doc-filter-bar mb-3">
                      {[
                        { id: 'all', label: `Tất cả (${publicFeedbacks.length})` },
                        { id: 'resolved', label: `Đã phản hồi (${publicFeedbacks.filter((f) => f.response || f.reply || f.TraLoi).length})` },
                        { id: 'pending', label: `Đang thụ lý (${publicFeedbacks.filter((f) => !f.response && !f.reply && !f.TraLoi).length})` }
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={`doc-tab-btn ${filterFeedbackTab === t.id ? 'active' : ''}`}
                          onClick={() => setFilterFeedbackTab(t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                      <div className="d-flex flex-column gap-3">
                        {publicFeedbacks
                          .filter((item) => {
                            const hasReply = Boolean(item.response || item.reply || item.TraLoi);
                            if (filterFeedbackTab === 'resolved') return hasReply;
                            if (filterFeedbackTab === 'pending') return !hasReply;
                            return true;
                          })
                          .map((item, idx) => {
                            const reply = item.response || item.reply || item.TraLoi;
                            const hasReply = Boolean(reply);
                            const sender = item.sender_name || item.fullname || item.HoTen || 'Đoàn viên';
                            const unit = item.unit || item.DonVi || 'Đoàn viên TDMU';
                            const title = item.title || item.TieuDe || 'Ý kiến đóng góp';
                            const content = item.content || item.NoiDung || '';
                            const date = item.submitted_at || item.created_at || item.NgayGui;

                            return (
                              <article key={item.id || item.MaGopY || idx} className="p-3 border rounded bg-white" style={{ borderColor: 'var(--line-subtle)' }}>
                                <div className="d-flex justify-content-between align-items-start mb-2 flex-wrap gap-2">
                                  <div className="d-flex gap-2 align-items-center flex-wrap">
                                    <span style={{ color: 'var(--ink-secondary)', fontSize: '12.5px', fontWeight: 600 }}>
                                      {item.category || item.ChuDe || 'Góp ý chung'}
                                    </span>
                                    <span
                                      className={`feedback-status-badge ${hasReply ? 'feedback-status-badge--resolved' : 'feedback-status-badge--pending'}`}
                                      style={{
                                        fontSize: '12.5px',
                                        fontWeight: 600,
                                        padding: '2px 8px',
                                        borderRadius: '4px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        background: hasReply ? '#F0FDF4' : 'var(--tdmu-accent-soft)',
                                        color: hasReply ? '#15803D' : 'var(--tdmu-blue)',
                                        border: `1px solid ${hasReply ? '#BBF7D0' : '#BFDBFE'}`
                                      }}
                                    >
                                      <i className={`fa-solid ${hasReply ? 'fa-circle-check' : 'fa-clock'}`} aria-hidden="true" />
                                      <span>{hasReply ? 'Đã có phản hồi chính thức' : 'Ban Thường vụ đang thụ lý'}</span>
                                    </span>
                                  </div>
                                  {date && (
                                    <span style={{ color: 'var(--ink-muted)', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
                                      {new Date(date).toLocaleString('vi-VN')}
                                    </span>
                                  )}
                                </div>

                                <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                                  <span className="fw-bold" style={{ fontSize: '13.5px', color: 'var(--ink-primary)' }}>{sender}</span>
                                  {unit && unit !== 'Ẩn danh' && unit !== sender && (
                                    <span className="small" style={{ color: 'var(--ink-muted)' }}>({unit})</span>
                                  )}
                                </div>

                                <h3 className="fw-bold mb-2" style={{ fontSize: '15px', color: 'var(--ink-primary)' }}>
                                  {title}
                                </h3>
                                <div className="small mb-2" style={{ whiteSpace: 'pre-line', lineHeight: 1.6, background: 'var(--tdmu-tint)', border: '1px solid var(--line-subtle)', padding: '10px 14px', borderRadius: '6px', color: 'var(--ink-secondary)' }}>
                                  {content}
                                </div>

                                {hasReply ? (
                                  <div className="mt-2 p-3 rounded" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                                    <div className="fw-bold small mb-1" style={{ color: '#15803D' }}>
                                      Phản hồi chính thức từ Ban Thường vụ Công đoàn TDMU:
                                    </div>
                                    <div className="small" style={{ whiteSpace: 'pre-line', lineHeight: 1.65, color: 'var(--ink-primary)' }}>
                                      {reply}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="small fst-italic mt-1" style={{ color: 'var(--ink-muted)' }}>
                                    Ban Thường vụ đang xem xét và sẽ cập nhật phản hồi trong thời gian sớm nhất.
                                  </div>
                                )}
                              </article>
                            );
                          })}
                      </div>
                  </>
                )}
              </section>

              <section id="danh-ba-to-cong-doan" className="portal-surface p-3 p-md-4">
                <div className="subpage-header d-flex flex-wrap justify-content-between align-items-end gap-3">
                  <h2 className="section-header-clean mb-0">Danh bạ Công đoàn bộ phận &amp; Tổ Công đoàn</h2>
                  <div style={{ minWidth: '250px', flex: '0 1 280px' }}>
                    <label htmlFor="contactBranchSearch" className="visually-hidden">
                      Tìm nhanh Công đoàn bộ phận, Tổ Công đoàn
                    </label>
                    <input
                      id="contactBranchSearch"
                      type="search"
                      className="form-control form-control-sm"
                      style={{ minHeight: '38px', borderColor: 'var(--line-control)', borderRadius: '6px', width: '100%' }}
                      placeholder="Tìm CĐBP, tên tổ, SĐT..."
                      value={branchSearch}
                      onChange={(e) => setBranchSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="table-responsive mt-2">
                  <table className="table table-bordered table-hover align-middle mb-0" style={{ fontSize: '13.5px' }}>
                    <thead className="table-light">
                      <tr>
                        <th className="d-none d-md-table-cell" style={{ width: '50px', textAlign: 'center' }}>STT</th>
                        <th>Công đoàn bộ phận / Tổ Công đoàn</th>
                        <th className="d-none d-lg-table-cell">Đơn vị trực thuộc</th>
                        <th>Đại diện / Tổ trưởng</th>
                        <th>Liên hệ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unionBranches.length > 0 ? (
                        unionBranches
                          .filter((b) => {
                            const q = branchSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              String(b.name || b.TenToCongDoan || '').toLowerCase().includes(q) ||
                              String(b.code || b.MaDinhDanh || '').toLowerCase().includes(q) ||
                              String(b.leader || b.ToTruong || '').toLowerCase().includes(q) ||
                              String(b.ToPho || b.deputy || '').toLowerCase().includes(q) ||
                              String(b.phone || b.SoDienThoai || '').toLowerCase().includes(q) ||
                              String(b.units || b.DonViThanhPhan || '').toLowerCase().includes(q)
                            );
                          })
                          .map((b, idx) => {
                            const cdbp = isCdbpBranch(b);
                            const phone = String(b.phone || b.SoDienThoai || '').trim();
                            const email = String(b.EmailLienHe ?? b.email ?? '').trim();
                            const deputy = b.ToPho || b.deputy;

                            return (
                              <tr key={b.id || b.MaToCongDoan || idx}>
                                <td className="text-center fw-semibold d-none d-md-table-cell" style={{ color: 'var(--ink-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                                  {idx + 1}
                                </td>
                                <td>
                                  <div className="d-flex flex-wrap align-items-center gap-2">
                                    <span className={`union-tier-badge ${cdbp ? 'union-tier-badge--cdbp' : ''}`}>
                                      {cdbp ? 'CĐBP' : 'Tổ CĐ'}
                                    </span>
                                    <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                                      {b.name || b.TenToCongDoan}
                                    </strong>
                                  </div>
                                </td>
                                <td className="d-none d-lg-table-cell">
                                  <span style={{ color: 'var(--ink-secondary)', fontSize: '12.5px' }}>
                                    {b.units || b.DonViThanhPhan || b.KhoiTrucThuoc || 'Đơn vị trực thuộc trường'}
                                  </span>
                                </td>
                                <td>
                                  <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                                    {b.leader || b.ToTruong || 'Đang kiện toàn'}
                                  </strong>
                                  {b.ChucVu && <div style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>{b.ChucVu}</div>}
                                  {deputy && <div style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>Phó / Tổ phó: {deputy}</div>}
                                </td>
                                <td>
                                  {email && (
                                    <div>
                                      <a
                                        className="contact-email-link"
                                        href={`mailto:${email}`}
                                      >
                                        <i className="fa-regular fa-envelope" aria-hidden="true" />
                                        <span>{email}</span>
                                      </a>
                                    </div>
                                  )}
                                  {phone && (
                                    <div style={{ fontSize: '13px', marginTop: email ? '3px' : '0' }}>
                                      <a href={`tel:${formatTelHref(phone)}`} className="union-phone-link">
                                        <i className="fa-solid fa-phone me-1" aria-hidden="true" />
                                        {phone}
                                      </a>
                                    </div>
                                  )}
                                  {!email && !phone && (
                                    <span style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>Liên hệ Văn phòng CĐ</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                      ) : (
                        <tr>
                          <td colSpan="5" className="text-center py-4" style={{ color: 'var(--ink-secondary)' }}>
                            <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true" />
                            Đang tải danh bạ Công đoàn bộ phận và Tổ Công đoàn...
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            <aside className="col-lg-4 d-flex flex-column gap-4" aria-label="Thông tin liên hệ trực tiếp">
              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Văn phòng Công đoàn</h2>
                <div className="portal-sidebar-body" style={{ fontSize: '13.5px', color: 'var(--ink-secondary)' }}>
                  <p className="mb-2">
                    <strong style={{ color: 'var(--ink-primary)' }}>Điện thoại:</strong>{' '}
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {String(siteSettings.hotline || '(0274) 3.815.184 / 0918.154.609')
                        .split('/')
                        .map((seg, idx, arr) => {
                          const clean = seg.trim();
                          return (
                            <React.Fragment key={clean || idx}>
                              <a href={`tel:${formatTelHref(clean)}`} className="union-phone-link">
                                {clean}
                              </a>
                              {idx < arr.length - 1 ? ' / ' : ''}
                            </React.Fragment>
                          );
                        })}
                    </span>
                  </p>
                  <p className="mb-2">
                    <strong style={{ color: 'var(--ink-primary)' }}>Email Công đoàn:</strong>{' '}
                    <a
                      className="contact-email-link"
                      href={`mailto:${siteSettings.email || 'congdoan@tdmu.edu.vn'}`}
                      style={{ color: 'var(--tdmu-blue)', textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                      {siteSettings.email || 'congdoan@tdmu.edu.vn'}
                    </a>
                  </p>
                  <p className="mb-2">
                    <strong style={{ color: 'var(--ink-primary)' }}>Email Văn phòng:</strong>{' '}
                    <a
                      className="contact-email-link"
                      href={`mailto:${siteSettings.officeEmail || 'vpcongdoan@tdmu.edu.vn'}`}
                      style={{ color: 'var(--tdmu-blue)', textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                      {siteSettings.officeEmail || 'vpcongdoan@tdmu.edu.vn'}
                    </a>
                  </p>
                  <p className="mb-0"><strong style={{ color: 'var(--ink-primary)' }}>Địa chỉ:</strong> {siteSettings.address}</p>
                </div>
              </div>

              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Liên kết website</h2>
                <div className="portal-sidebar-body">
                  <ul className="quiet-link-list">
                    {(externalLinks.length > 0 ? externalLinks : FALLBACK_EXTERNAL_LINKS).map((l) => (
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

export default LienHe;
