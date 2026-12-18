import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { notify, confirmAction } from '../utils/dialog';

const HoSoCaNhan = () => {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', isSuccess: true });

  const [activeTab, setActiveTab] = useState('info'); // 'info' | 'security' | 'bookmarks' | 'feedback'
  const [branches, setBranches] = useState([]);

  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editBio, setEditBio] = useState('');

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [activity, setActivity] = useState({
    bookmarks: [],
    feedback: [],
    articles: []
  });

  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [customAvatarUrl, setCustomAvatarUrl] = useState('');

  const showNotification = (message, isSuccess = true) => {
    setToast({ show: true, message, isSuccess });
    setTimeout(() => {
      setToast({ show: false, message: '', isSuccess: true });
    }, 4000);
  };

  useEffect(() => {
    if (!showAvatarModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowAvatarModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAvatarModal]);

  useEffect(() => {
    const token = localStorage.getItem('tdmu_token');
    if (!token) {
      navigate('/dang-nhap?redirect=/ho-so', { replace: true });
      return;
    }

    fetch('/api/auth/branches')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) setBranches(res.data);
      })
      .catch(() => {});

    fetch('/api/auth/me', {
      headers: { Authorization: 'Bearer ' + token }
    })
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.user) {
          setUser(res.user);
          setEditFullName(res.user.ho_ten || '');
          setEditPhone(res.user.phone || '');
          setEditPosition(res.user.position || '');
          setEditBranch(res.user.unit || '');
          setEditBio(res.user.bio || '');
          setLoading(false);
        } else {
          localStorage.removeItem('tdmu_token');
          navigate('/dang-nhap');
        }
      })
      .catch(() => {
        setLoading(false);
      });

    fetch('/api/auth/activity', {
      headers: { Authorization: 'Bearer ' + token }
    })
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) {
          setActivity({
            bookmarks: res.data.bookmarks || [],
            feedback: res.data.feedback || [],
            articles: res.data.articles || []
          });
        }
      })
      .catch(() => {});
  }, [navigate]);

  const handleUpdateProfile = async (e) => {
    if (e) e.preventDefault();
    const token = localStorage.getItem('tdmu_token');
    setSaving(true);

    try {
      const resp = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({
          ho_ten: editFullName.trim(),
          phone: editPhone.trim(),
          position: editPosition.trim(),
          unit: editBranch,
          bio: editBio.trim()
        })
      });
      const res = await resp.json();

      if (res.success && res.user) {
        setUser(res.user);
        localStorage.setItem('tdmu_user', JSON.stringify(res.user));
        localStorage.setItem('tdmu_user_name', res.user.ho_ten);
        window.dispatchEvent(new Event('tdmu_auth_change'));
        showNotification(res.message || 'Đã lưu cập nhật hồ sơ đoàn viên.');
      } else {
        showNotification(res.message || 'Không thể cập nhật hồ sơ.', false);
      }
    } catch (err) {
      showNotification('Lỗi kết nối máy chủ: ' + err.message, false);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    if (e) e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      return showNotification('Mật khẩu mới và xác nhận mật khẩu không trùng khớp.', false);
    }
    const token = localStorage.getItem('tdmu_token');
    setSaving(true);

    try {
      const resp = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({ oldPassword, newPassword })
      });
      const res = await resp.json();

      if (res.success) {
        showNotification('Đã đổi mật khẩu thành công.');
        setOldPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      } else {
        showNotification(res.message || 'Không thể đổi mật khẩu.', false);
      }
    } catch (err) {
      showNotification('Lỗi kết nối: ' + err.message, false);
    } finally {
      setSaving(false);
    }
  };

  const updateAvatar = async (url) => {
    const token = localStorage.getItem('tdmu_token');
    try {
      const resp = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify({ avatar: url })
      });
      const res = await resp.json();
      if (res.success && res.user) {
        setUser(res.user);
        localStorage.setItem('tdmu_user', JSON.stringify(res.user));
        window.dispatchEvent(new Event('tdmu_auth_change'));
        setShowAvatarModal(false);
        showNotification('Đã cập nhật ảnh đại diện.');
      }
    } catch (e) {
      showNotification('Lỗi cập nhật ảnh: ' + e.message, false);
    }
  };

  const handleUploadAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const token = localStorage.getItem('tdmu_token');
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const resp = await fetch('/api/upload-image', {
        method: 'POST',
        headers: token ? { Authorization: 'Bearer ' + token } : {},
        body: fd
      });
      const data = await resp.json();
      if (data.success && (data.url || data.imageUrl)) {
        await updateAvatar(data.url || data.imageUrl);
      } else {
        notify(data.error || 'Không thể tải ảnh lên máy chủ.');
      }
    } catch (err) {
      notify('Lỗi tải ảnh lên: ' + err.message);
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const removeBookmarkItem = async (articleId) => {
    const token = localStorage.getItem('tdmu_token');
    try {
      const resp = await fetch('/api/auth/bookmarks/' + articleId, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + token }
      });
      const res = await resp.json();
      if (res.success) {
        showNotification('Đã bỏ lưu bài viết khỏi tủ sách đọc sau.');
        setActivity((prev) => ({
          ...prev,
          bookmarks: prev.bookmarks.filter((b) => b.article_id != articleId && b.id != articleId)
        }));
      }
    } catch (err) {
      showNotification('Lỗi khi xóa bài viết đã lưu: ' + err.message, false);
    }
  };

  const handleLogout = async () => {
    if (await confirmAction('Bạn có chắc chắn muốn đăng xuất tài khoản?')) {
      localStorage.removeItem('tdmu_token');
      localStorage.removeItem('tdmu_user');
      localStorage.removeItem('tdmu_user_id');
      localStorage.removeItem('tdmu_user_name');
      window.dispatchEvent(new Event('tdmu_auth_change'));
      navigate('/', { replace: true });
    }
  };

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <i className="fa-solid fa-spinner fa-spin fa-2x text-primary mb-2" aria-hidden="true" />
        <p className="text-muted">Đang tải hồ sơ cán bộ và đoàn viên...</p>
      </div>
    );
  }

  if (!user) return null;

  const role = (user.role || 'member').toLowerCase();
  const isCadre = role === 'admin' || role === 'editor' || role === 'contributor';
  const roleName =
    user.roleName ||
    (role === 'admin'
      ? 'Quản trị viên'
      : role === 'editor'
        ? 'Biên tập viên'
        : role === 'contributor'
          ? 'Cộng tác viên'
          : 'Đoàn viên Công đoàn');

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Hồ sơ đoàn viên</span>
      </div>

      {toast.show && (
        <div className={`alert ${toast.isSuccess ? 'alert-success' : 'alert-danger'} mb-3 py-2 px-3 small`} role="alert">
          {toast.message}
        </div>
      )}

      <div className="row g-4">
        {/* CỘT TRÁI: THẺ ĐOÀN VIÊN SỐ */}
        <div className="col-lg-4">
          <div className="content-box p-0 overflow-hidden mb-3">
            <div style={{ background: '#002855', height: '76px', borderBottom: '3px solid #D97706' }} />
            <div className="px-4 pb-4 text-center">
              <div style={{ marginTop: '-44px', position: 'relative', display: 'inline-block' }}>
                <img
                  src={user.avatar || '/images/default-avatar.svg'}
                  alt={`Ảnh đại diện ${user.ho_ten || 'Đoàn viên'}`}
                  width="92"
                  height="92"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = '/images/default-avatar.svg';
                  }}
                  style={{
                    width: '92px',
                    height: '92px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '3px solid #FFFFFF',
                    background: '#FFFFFF'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowAvatarModal(true)}
                  aria-label="Đổi ảnh đại diện"
                  title="Đổi ảnh đại diện"
                  style={{
                    position: 'absolute',
                    right: '-4px',
                    bottom: '-2px',
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: '#002855',
                    color: '#FFFFFF',
                    border: '2px solid #FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <i className="fa-solid fa-camera fa-xs" aria-hidden="true" />
                </button>
              </div>

              <h2 className="mt-3 mb-1 fw-bold" style={{ fontSize: '18px', color: '#0F172A' }}>
                {user.ho_ten}
              </h2>
              <div className="mb-2">
                <span
                  style={{
                    display: 'inline-block',
                    background: '#EFF6FF',
                    color: '#002855',
                    border: '1px solid #BFDBFE',
                    borderRadius: '4px',
                    padding: '2px 10px',
                    fontSize: '12px',
                    fontWeight: 700
                  }}
                >
                  {roleName}
                </span>
              </div>
              <p className="small mb-3" style={{ color: '#475569' }}>
                {user.unit || 'Trường Đại học Thủ Dầu Một'}
              </p>

              <div className="text-start small border-top pt-3" style={{ color: '#334155' }}>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span style={{ color: '#475569' }}>Mã đoàn viên</span>
                  <strong>DV-TDMU-{String(user.id).padStart(3, '0')}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom gap-2">
                  <span style={{ color: '#475569' }}>Email công vụ</span>
                  <strong className="text-truncate">{user.email}</strong>
                </div>
                <div className="d-flex justify-content-between py-2 border-bottom">
                  <span style={{ color: '#475569' }}>Điện thoại</span>
                  <strong>{user.phone || 'Chưa cập nhật'}</strong>
                </div>
                <div className="d-flex justify-content-between py-2">
                  <span style={{ color: '#475569' }}>Ngày ghi nhận</span>
                  <strong>{user.created_at ? user.created_at.substring(0, 10) : '-'}</strong>
                </div>
              </div>

              <div className="mt-3 d-grid gap-2">
                {isCadre && (
                  <Link to="/admin" className="btn-portal-access justify-content-center">
                    <i className="fa-solid fa-pen-nib me-2" aria-hidden="true" />
                    <span>Mở Phòng Biên Tập</span>
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm fw-semibold py-2"
                  style={{ borderRadius: '6px' }}
                  onClick={handleLogout}
                >
                  <i className="fa-solid fa-arrow-right-from-bracket me-1" aria-hidden="true" />
                  <span>Đăng xuất tài khoản</span>
                </button>
              </div>
            </div>
          </div>

          <div className="panel-tdmu">
            <div className="panel-heading-tdmu">Tóm tắt sinh hoạt số</div>
            <div className="p-3 small">
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Bài viết lưu đọc sau</span>
                <strong>{activity.bookmarks.length}</strong>
              </div>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Ý kiến đã gửi Ban Thường vụ</span>
                <strong>{activity.feedback.length}</strong>
              </div>
              <div className="d-flex justify-content-between py-1">
                <span>Tin bài đã đóng góp</span>
                <strong>{activity.articles.length}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI: QUẢN LÝ HỒ SƠ & TƯƠNG TÁC */}
        <div className="col-lg-8">
          <div className="content-box">
            <h1 className="tieudelon mb-3">HỒ SƠ CÁ NHÂN &amp; TÀI KHOẢN ĐOÀN VIÊN</h1>

            <div className="doc-filter-bar mb-4" role="tablist" aria-label="Các mục hồ sơ cá nhân">
              {[
                { id: 'info', label: 'Thông tin cá nhân', icon: 'fa-user-pen' },
                { id: 'security', label: 'Đổi mật khẩu', icon: 'fa-key' },
                { id: 'bookmarks', label: `Tủ sách đọc sau (${activity.bookmarks.length})`, icon: 'fa-bookmark' },
                { id: 'feedback', label: `Ý kiến đã gửi (${activity.feedback.length})`, icon: 'fa-envelope-open-text' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === t.id}
                  className={`doc-tab-btn ${activeTab === t.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  <i className={`fa-solid ${t.icon} me-1`} aria-hidden="true" />
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'info' && (
              <form onSubmit={handleUpdateProfile}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label htmlFor="profileFullName" className="form-label fw-semibold small">
                      Họ và tên <span className="text-danger">*</span>
                    </label>
                    <input
                      id="profileFullName"
                      type="text"
                      className="form-control"
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="profileEmail" className="form-label fw-semibold small">
                      Email công vụ (không thay đổi)
                    </label>
                    <input
                      id="profileEmail"
                      type="email"
                      className="form-control bg-light"
                      value={user.email}
                      readOnly
                    />
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="profilePhone" className="form-label fw-semibold small">
                      Số điện thoại liên hệ
                    </label>
                    <input
                      id="profilePhone"
                      type="tel"
                      className="form-control"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="09xxxxxxxx"
                    />
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="profilePosition" className="form-label fw-semibold small">
                      Chức danh công đoàn / chuyên môn
                    </label>
                    <input
                      id="profilePosition"
                      type="text"
                      className="form-control"
                      value={editPosition}
                      onChange={(e) => setEditPosition(e.target.value)}
                      placeholder="Giảng viên, Đoàn viên Công đoàn"
                    />
                  </div>
                  <div className="col-12">
                    <label htmlFor="profileBranch" className="form-label fw-semibold small">
                      Tổ Công đoàn trực thuộc <span className="text-danger">*</span>
                    </label>
                    <select
                      id="profileBranch"
                      className="form-select"
                      value={editBranch}
                      onChange={(e) => setEditBranch(e.target.value)}
                      required
                    >
                      <option value="">Chọn Tổ Công đoàn cơ sở</option>
                      {branches.map((b, i) => (
                        <option key={i} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12">
                    <label htmlFor="profileBio" className="form-label fw-semibold small">
                      Ghi chú công tác
                    </label>
                    <textarea
                      id="profileBio"
                      className="form-control"
                      rows="3"
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder="Ghi chú chuyên môn hoặc lĩnh vực tham gia phong trào công đoàn..."
                    />
                  </div>
                </div>

                <div className="mt-4 text-end">
                  <button type="submit" className="btn-portal-access border-0" disabled={saving}>
                    {saving ? (
                      <span><i className="fa-solid fa-spinner fa-spin me-1" aria-hidden="true" /> Đang lưu...</span>
                    ) : (
                      <span><i className="fa-solid fa-floppy-disk me-2" aria-hidden="true" /> Lưu cập nhật hồ sơ</span>
                    )}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'security' && (
              <form onSubmit={handleChangePassword} style={{ maxWidth: '480px' }}>
                <div className="mb-3">
                  <label htmlFor="secOldPwd" className="form-label fw-semibold small">
                    Mật khẩu hiện tại <span className="text-danger">*</span>
                  </label>
                  <input
                    id="secOldPwd"
                    type="password"
                    className="form-control"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>
                <div className="mb-3">
                  <label htmlFor="secNewPwd" className="form-label fw-semibold small">
                    Mật khẩu mới <span className="text-danger">*</span>
                  </label>
                  <input
                    id="secNewPwd"
                    type="password"
                    className="form-control"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    autoComplete="new-password"
                    required
                  />
                  <div className="form-text small">Sử dụng tối thiểu 6 ký tự.</div>
                </div>
                <div className="mb-3">
                  <label htmlFor="secConfirmPwd" className="form-label fw-semibold small">
                    Nhập lại mật khẩu mới <span className="text-danger">*</span>
                  </label>
                  <input
                    id="secConfirmPwd"
                    type="password"
                    className="form-control"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    minLength={6}
                    autoComplete="new-password"
                    required
                  />
                </div>

                <button type="submit" className="btn-portal-access border-0" disabled={saving}>
                  {saving ? (
                    <span><i className="fa-solid fa-spinner fa-spin me-1" aria-hidden="true" /> Đang xử lý...</span>
                  ) : (
                    <span><i className="fa-solid fa-shield-halved me-2" aria-hidden="true" /> Cập nhật mật khẩu</span>
                  )}
                </button>
              </form>
            )}

            {activeTab === 'bookmarks' && (
              <div>
                {activity.bookmarks.length === 0 ? (
                  <div className="text-center py-5" style={{ color: '#475569' }}>
                    <p className="fw-semibold mb-1" style={{ color: '#0F172A' }}>Chưa có bài viết nào trong tủ sách đọc sau</p>
                    <p className="small mb-3">Bấm biểu tượng đánh dấu trên các bản tin để lưu đọc lại khi cần.</p>
                    <Link to="/tin-tuc" className="btn-portal-access">Xem chuyên trang Tin tức</Link>
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {activity.bookmarks.map((item, idx) => (
                      <div key={idx} className="d-flex align-items-center justify-content-between p-3 border rounded bg-white gap-3 flex-wrap">
                        <div className="d-flex align-items-center gap-3 min-w-0 flex-grow-1">
                          <img
                            src={item.thumbnail || '/images/banner.jpg'}
                            alt=""
                            width="72"
                            height="50"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = '/images/banner.jpg';
                            }}
                            style={{ width: '72px', height: '50px', objectFit: 'cover', borderRadius: '4px', flexShrink: 0 }}
                          />
                          <div className="min-w-0">
                            <Link to={`/bai-viet?id=${item.article_id || item.id}`} className="text-decoration-none fw-bold d-block" style={{ color: '#002855', fontSize: '14.5px' }}>
                              {item.title}
                            </Link>
                            <div className="small mt-1" style={{ color: '#475569' }}>
                              Đã lưu: {item.saved_at || 'Gần đây'}
                            </div>
                          </div>
                        </div>
                        <div className="d-flex gap-2">
                          <Link to={`/bai-viet?id=${item.article_id || item.id}`} className="btn btn-sm btn-outline-primary">
                            Đọc bài
                          </Link>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            aria-label={`Bỏ lưu ${item.title}`}
                            onClick={() => removeBookmarkItem(item.article_id || item.id)}
                          >
                            <i className="fa-solid fa-trash-can" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'feedback' && (
              <div>
                <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                  <span className="small" style={{ color: '#475569' }}>
                    Danh sách ý kiến đóng góp gắn với tài khoản của bạn
                  </span>
                  <Link to="/lien-he" className="btn btn-sm btn-outline-primary fw-semibold">
                    + Gửi ý kiến mới
                  </Link>
                </div>

                {activity.feedback.length === 0 ? (
                  <div className="text-center py-5" style={{ color: '#475569' }}>
                    <p className="fw-semibold mb-1" style={{ color: '#0F172A' }}>Bạn chưa gửi ý kiến phản ánh nào</p>
                    <p className="small mb-3">Mọi tâm tư, đề xuất chính sách phúc lợi sẽ được Ban Thường vụ tiếp nhận và phản hồi chính thức.</p>
                    <Link to="/lien-he" className="btn-portal-access">Mở Hộp thư góp ý</Link>
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-3">
                    {activity.feedback.map((item, idx) => {
                      const replyContent = item.reply || item.response || item.TraLoi;
                      const isResolved = Boolean(replyContent) || item.status === 'Đã phản hồi' || item.status === 'Đã xử lý' || item.status === 'resolved';

                      return (
                        <div key={idx} className="p-3 border rounded bg-white">
                          <div className="d-flex justify-content-between align-items-start mb-2 flex-wrap gap-2">
                            <div className="d-flex gap-2 align-items-center">
                              <span className="badge bg-light text-dark border">{item.topic || item.category || 'Góp ý chung'}</span>
                              <span
                                style={{
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  background: isResolved ? '#F0FDF4' : '#FFFBEB',
                                  color: isResolved ? '#15803D' : '#B45309',
                                  border: `1px solid ${isResolved ? '#BBF7D0' : '#FDE68A'}`
                                }}
                              >
                                {isResolved ? 'Đã phản hồi' : (item.status || 'Đang thụ lý')}
                              </span>
                            </div>
                            <small style={{ color: '#475569' }}>{item.created_at || item.submitted_at || ''}</small>
                          </div>
                          <h3 className="fw-bold mb-1" style={{ fontSize: '15px', color: '#002855' }}>{item.title}</h3>
                          <p className="small mb-2" style={{ color: '#334155', whiteSpace: 'pre-line' }}>{item.content}</p>

                          {replyContent ? (
                            <div className="p-3 rounded mt-2" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                              <div className="fw-bold small mb-1" style={{ color: '#15803D' }}>
                                Phản hồi chính thức từ Ban Thường vụ Công đoàn TDMU:
                              </div>
                              <div className="small text-dark" style={{ whiteSpace: 'pre-line', lineHeight: 1.6 }}>{replyContent}</div>
                            </div>
                          ) : (
                            <div className="small fst-italic" style={{ color: '#475569' }}>
                              Ban Thường vụ đang thụ lý và sẽ phản hồi qua hệ thống và email công vụ.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {showAvatarModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="avatarModalTitle"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            zIndex: 1055,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div style={{ background: '#FFFFFF', borderRadius: '10px', width: '100%', maxWidth: '460px', border: '1px solid #E2E8F0', overflow: 'hidden', boxShadow: '0 20px 40px rgba(15, 23, 42, 0.22)' }}>
            <div style={{ background: '#002855', color: '#FFFFFF', padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 id="avatarModalTitle" style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
                Cập nhật ảnh đại diện đoàn viên
              </h2>
              <button
                type="button"
                aria-label="Đóng hộp thoại"
                onClick={() => setShowAvatarModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#CBD5E1', fontSize: '18px' }}
              >
                ✕
              </button>
            </div>
            <div className="p-4">
              <div className="mb-3">
                <label className="form-label small fw-bold d-block">1. Tải ảnh chân dung từ máy tính</label>
                <label
                  className="btn-portal-access"
                  style={{ cursor: uploadingAvatar ? 'wait' : 'pointer' }}
                >
                  <i className={`fa-solid ${uploadingAvatar ? 'fa-spinner fa-spin' : 'fa-upload'} me-2`} aria-hidden="true" />
                  <span>{uploadingAvatar ? 'Đang tải ảnh lên...' : 'Chọn tệp ảnh (.jpg, .png, .webp)'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadAvatarFile}
                    disabled={uploadingAvatar}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>

              <div className="mb-3 border-top pt-3">
                <label htmlFor="customAvatarUrlInput" className="form-label small fw-bold">
                  2. Hoặc nhập đường dẫn ảnh nội bộ / HTTPS
                </label>
                <div className="d-flex gap-2">
                  <input
                    id="customAvatarUrlInput"
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="/uploads/anh-chan-dung.jpg"
                    value={customAvatarUrl}
                    onChange={(e) => setCustomAvatarUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary text-nowrap"
                    style={{ background: '#002855', borderColor: '#002855' }}
                    onClick={() => {
                      if (!customAvatarUrl.trim()) return notify('Vui lòng nhập đường dẫn hình ảnh hợp lệ.');
                      updateAvatar(customAvatarUrl.trim());
                    }}
                  >
                    Áp dụng
                  </button>
                </div>
              </div>

              <div className="border-top pt-3 d-flex justify-content-between align-items-center">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => updateAvatar('/images/default-avatar.svg')}
                >
                  Dùng biểu tượng mặc định
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-light border"
                  onClick={() => setShowAvatarModal(false)}
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HoSoCaNhan;
