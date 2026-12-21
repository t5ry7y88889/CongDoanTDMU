import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getSiteSettings } from '../utils/siteSettingsCache';

const LienHe = () => {
  const [unionBranches, setUnionBranches] = useState([]);
  const [branchSearch, setBranchSearch] = useState('');
  const [externalLinks, setExternalLinks] = useState([]);
  const [siteSettings, setSiteSettings] = useState({
    hotline: '(0274) 3.815.184',
    email: 'congdoan@tdmu.edu.vn',
    address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'
  });

  const [formData, setFormData] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem('tdmu_user') || '{}');
      return {
        sender_name: u.ho_ten || u.name || '',
        unit: u.unit_name || u.don_vi || u.unit || '',
        email: u.email || '',
        phone: u.phone || '',
        category: 'Góp ý chế độ chính sách',
        title: '',
        content: ''
      };
    } catch {
      return {
        sender_name: '',
        unit: '',
        email: '',
        phone: '',
        category: 'Góp ý chế độ chính sách',
        title: '',
        content: ''
      };
    }
  });

  const [loading, setLoading] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(null);
  const [feedbackError, setFeedbackError] = useState(null);
  const [publicFeedbacks, setPublicFeedbacks] = useState([]);
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(true);
  const [filterFeedbackTab, setFilterFeedbackTab] = useState('all');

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
    fetch('/api/to-cong-doan')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setUnionBranches(res.data);
        }
      })
      .catch(() => {});

    fetch('/api/external-links')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setExternalLinks(res.data);
        }
      })
      .catch(() => {});

    getSiteSettings()
      .then((res) => {
        if (res.success && res.data) {
          setSiteSettings((prev) => ({ ...prev, ...res.data }));
        }
      })
      .catch(() => {});

    const t = setTimeout(() => {
      loadPublicFeedbacks();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedbackSuccess(null);
    setFeedbackError(null);

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();

      if (data.success) {
        setFeedbackSuccess(`Đã tiếp nhận ý kiến của bạn gửi tới Ban Thường vụ. Mã hồ sơ: #FB-${data.data?.id || 'NEW'}`);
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
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Liên hệ &amp; Hộp thư góp ý</span>
      </div>

      <div className="row g-4">
        <div className="col-lg-9">
          <div className="portal-surface p-3 p-md-4 mb-4">
            <div className="subpage-header">
              <h1 className="page-header-clean">Danh bạ 16 Tổ Công đoàn bộ phận TDMU</h1>
              <div style={{ minWidth: '240px' }}>
                <label htmlFor="contactBranchSearch" className="visually-hidden">
                  Tìm nhanh Tổ Công đoàn
                </label>
                <input
                  id="contactBranchSearch"
                  type="search"
                  className="form-control form-control-sm"
                  style={{ minHeight: '38px', borderColor: '#CBD3DE', borderRadius: '6px' }}
                  placeholder="Tìm tên tổ, tổ trưởng, đơn vị..."
                  value={branchSearch}
                  onChange={(e) => setBranchSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="table-responsive mt-2">
              <table className="table table-bordered table-hover align-middle mb-0" style={{ fontSize: '13px' }}>
                <thead className="table-light">
                  <tr>
                    <th className="d-none d-md-table-cell" style={{ width: '50px', textAlign: 'center' }}>STT</th>
                    <th>Tên Tổ Công đoàn</th>
                    <th className="d-none d-lg-table-cell">Đơn vị trực thuộc</th>
                    <th>Tổ trưởng / Đại diện</th>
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
                          String(b.units || b.DonViThanhPhan || '').toLowerCase().includes(q)
                        );
                      })
                      .map((b, idx) => (
                      <tr key={b.id || b.MaToCongDoan || idx}>
                        <td className="text-center fw-bold d-none d-md-table-cell" style={{ color: '#475569' }}>{idx + 1}</td>
                        <td>
                          <div className="d-flex flex-column gap-1">
                            <strong style={{ color: '#182230', fontWeight: 600 }}>{b.name || b.TenToCongDoan}</strong>
                            {(b.code || b.MaDinhDanh) && (
                              <span className="font-mono-code" style={{ fontSize: '11.5px', color: '#5F6D7E', width: 'fit-content' }}>
                                {b.code || b.MaDinhDanh}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="d-none d-lg-table-cell">
                          <small style={{ color: '#475569' }}>{b.units || b.DonViThanhPhan || b.KhoiTrucThuoc || 'Đơn vị trực thuộc trường'}</small>
                        </td>
                        <td>
                          <strong>{b.leader || b.ToTruong || 'Đang kiện toàn'}</strong>
                          {b.ChucVu && <div style={{ fontSize: '11.5px', color: '#475569' }}>{b.ChucVu}</div>}
                        </td>
                        <td>
                          <div>
                            <i className="fa-regular fa-envelope me-1" aria-hidden="true" style={{ color: '#0B4F9C' }} />
                            <a href={`mailto:${b.email || b.EmailLienHe || 'congdoan@tdmu.edu.vn'}`} style={{ textDecoration: 'none', color: '#0B4F9C' }}>
                              {b.email || b.EmailLienHe || 'congdoan@tdmu.edu.vn'}
                            </a>
                          </div>
                          {(b.phone || b.SoDienThoai) && (
                            <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
                              <i className="fa-solid fa-phone me-1" aria-hidden="true" />
                              {b.phone || b.SoDienThoai}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="5" className="text-center py-4" style={{ color: '#475569' }}>
                        <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true" />
                        Đang tải danh bạ 16 Tổ Công đoàn...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <section id="hop-thu-gop-y" className="portal-surface p-3 p-md-4 mb-4">
            <h2 className="section-header-clean mb-2">Hộp thư góp ý và phản ánh nguyện vọng đoàn viên</h2>
            <p className="small mb-4" style={{ color: '#475569' }}>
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

            <form onSubmit={handleSubmit}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="fbSenderName" className="form-label small fw-bold">
                    Họ và tên đoàn viên / viên chức <span className="required-mark">*</span>
                  </label>
                  <input
                    id="fbSenderName"
                    type="text"
                    className="form-control"
                    name="sender_name"
                    value={formData.sender_name}
                    onChange={handleChange}
                    placeholder="Nhập họ và tên đầy đủ"
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label htmlFor="fbUnit" className="form-label small fw-bold">
                    Tổ Công đoàn / Đơn vị công tác <span className="required-mark">*</span>
                  </label>
                  <input
                    id="fbUnit"
                    type="text"
                    className="form-control"
                    name="unit"
                    value={formData.unit}
                    onChange={handleChange}
                    placeholder="Khoa, Viện, Phòng ban..."
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label htmlFor="fbEmail" className="form-label small fw-bold">
                    Email nhận phản hồi <span className="required-mark">*</span>
                  </label>
                  <input
                    id="fbEmail"
                    type="email"
                    className="form-control"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="email@tdmu.edu.vn"
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label htmlFor="fbPhone" className="form-label small fw-bold">
                    Số điện thoại liên hệ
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
          </section>

          <section id="phan-hoi-cong-khai" className="portal-surface p-3 p-md-4">
            <h2 className="section-header-clean mb-2">Ý kiến và phản hồi công khai</h2>
            <p className="small mb-3" style={{ color: '#475569' }}>
              Các câu hỏi, kiến nghị chung và nội dung giải đáp chính thức từ Ban Thường vụ Công đoàn Trường (thông tin cá nhân như email, số điện thoại được ẩn bảo mật).
            </p>

            <div className="d-flex flex-wrap gap-2 mb-3">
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

            {loadingFeedbacks ? (
              <div className="text-center py-4" style={{ color: '#475569' }}>
                <div className="spinner-border spinner-border-sm mb-2" style={{ color: '#0B4F9C' }} role="status" />
                <div className="small">Đang tải danh sách ý kiến...</div>
              </div>
            ) : publicFeedbacks.length === 0 ? (
              <div className="text-center py-5 rounded border" style={{ background: '#F8FAFC', color: '#475569' }}>
                <div className="fw-bold mb-1" style={{ color: '#182230' }}>Chưa có ý kiến công khai nào</div>
                <div className="small">Bạn có thể sử dụng biểu mẫu phía trên để gửi câu hỏi hoặc đề xuất tới Ban Thường vụ Công đoàn.</div>
              </div>
            ) : (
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
                      <article key={item.id || item.MaGopY || idx} className="p-3 border rounded bg-white">
                        <div className="d-flex justify-content-between align-items-start mb-2 flex-wrap gap-2">
                          <div className="d-flex gap-2 align-items-center flex-wrap">
                            <span className="badge bg-light text-dark border">
                              {item.category || item.ChuDe || 'Góp ý chung'}
                            </span>
                            <span
                              style={{
                                fontSize: '11.5px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                background: hasReply ? '#F0FDF4' : '#FFFBEB',
                                color: hasReply ? '#15803D' : '#B45309',
                                border: `1px solid ${hasReply ? '#BBF7D0' : '#FDE68A'}`
                              }}
                            >
                              <i className={`fa-solid ${hasReply ? 'fa-circle-check' : 'fa-clock'}`} aria-hidden="true" />
                              <span>{hasReply ? 'Đã có phản hồi chính thức' : 'Ban Thường vụ đang thụ lý'}</span>
                            </span>
                          </div>
                          {date && (
                            <small style={{ color: '#475569' }}>
                              {new Date(date).toLocaleString('vi-VN')}
                            </small>
                          )}
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                          <span className="fw-bold text-dark" style={{ fontSize: '13.5px' }}>{sender}</span>
                          <span className="small" style={{ color: '#475569' }}>({unit})</span>
                        </div>

                        <h3 className="fw-bold mb-2" style={{ fontSize: '15px', color: '#182230' }}>
                          {title}
                        </h3>
                        <div className="small mb-2" style={{ whiteSpace: 'pre-line', lineHeight: 1.6, background: '#F8FAFC', border: '1px solid #E2E7EE', padding: '10px 14px', borderRadius: '6px', color: '#334155' }}>
                          {content}
                        </div>

                        {hasReply ? (
                          <div className="mt-2 p-3 rounded" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                            <div className="fw-bold small mb-1" style={{ color: '#15803D' }}>
                              Phản hồi chính thức từ Ban Thường vụ Công đoàn TDMU:
                            </div>
                            <div className="small text-dark" style={{ whiteSpace: 'pre-line', lineHeight: 1.65 }}>
                              {reply}
                            </div>
                          </div>
                        ) : (
                          <div className="small fst-italic mt-1" style={{ color: '#475569' }}>
                            Ban Thường vụ đang xem xét và sẽ cập nhật phản hồi trong thời gian sớm nhất.
                          </div>
                        )}
                      </article>
                    );
                  })}
              </div>
            )}
          </section>
        </div>

        <aside className="col-lg-3" aria-label="Thông tin liên hệ trực tiếp">
          <div className="panel-tdmu mb-4">
            <h2 className="panel-heading-tdmu m-0">Liên kết đơn vị</h2>
            <div className="list-group-tdmu">
              {externalLinks.length > 0 ? (
                externalLinks.map((l) => (
                  <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="list-group-item">
                    {l.title}
                  </a>
                ))
              ) : (
                <>
                  <a href="https://tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Trường Đại học Thủ Dầu Một
                  </a>
                  <a href="https://danguy.tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Đảng bộ ĐH Thủ Dầu Một
                  </a>
                  <a href="https://congdoanvietnam.vn" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Tổng LĐLĐ Việt Nam
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="panel-tdmu">
            <h2 className="panel-heading-tdmu m-0">Văn phòng Công đoàn</h2>
            <div className="p-3" style={{ fontSize: '13px', color: '#334155' }}>
              <p className="mb-2"><strong>Điện thoại:</strong> {siteSettings.hotline}</p>
              <p className="mb-2"><strong>Email:</strong> {siteSettings.email}</p>
              <p className="mb-0"><strong>Địa chỉ:</strong> {siteSettings.address}</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default LienHe;
