import React, { useState, useEffect, useCallback, useId } from 'react';
import QuanLyNhatKyTacNghiep from './QuanLyNhatKyTacNghiep';
import AdminPageHeader from './common/AdminPageHeader';
import AdminModal from './common/AdminModal';
import AdminStatusBadge from './common/AdminStatusBadge';
import { AdminLoadingState, AdminErrorState, AdminEmptyState } from './common/AdminDataState';
import { notify, confirmAction } from '../../utils/dialog';
import { getStoredUser } from '../../utils/authFetch';

const ROLE_LABELS = {
  admin: 'Quản trị viên',
  editor: 'Biên tập viên',
  contributor: 'Cộng tác viên',
  member: 'Đoàn viên'
};

const ROLE_CAPABILITIES = [
  {
    role: 'Quản trị viên (Admin)',
    tone: 'danger',
    articles: 'Toàn quyền biên tập, duyệt, xuất bản, xóa vĩnh viễn',
    docs: 'Quản lý văn bản, biểu mẫu, phúc lợi, cơ cấu tổ chức',
    settings: 'Thay đổi cấu hình chung, trang Giới thiệu, banner, Media',
    governance: 'Cấp tài khoản, phân quyền, khóa/mở khóa, xem nhật ký kiểm toán'
  },
  {
    role: 'Biên tập viên (Editor)',
    tone: 'info',
    articles: 'Soạn thảo, kiểm duyệt, xuất bản tin bài và lên lịch đa kênh',
    docs: 'Cập nhật văn bản, biểu mẫu, chương trình phúc lợi, phản hồi góp ý',
    settings: 'Quản lý thông báo nhanh, liên kết, chuyên mục, tải lên Media',
    governance: 'Không cấp quyền tài khoản, chỉ xem cấu hình chung'
  },
  {
    role: 'Cộng tác viên (Contributor)',
    tone: 'info',
    articles: 'Tạo bản nháp bài viết và gửi Ban biên tập chờ duyệt',
    docs: 'Xem kho văn bản, biểu mẫu và tải lên ảnh minh họa bài viết',
    settings: 'Không chỉnh sửa cấu hình hệ thống',
    governance: 'Không truy cập quản lý tài khoản và nhật ký tác nghiệp'
  },
  {
    role: 'Đoàn viên (Member)',
    tone: 'neutral',
    articles: 'Đọc tin bài công khai, lưu bài vào tủ sách cá nhân',
    docs: 'Tra cứu, tải văn bản và biểu mẫu công khai, gửi góp ý',
    settings: 'Không truy cập khu vực quản trị',
    governance: 'Quản lý hồ sơ cá nhân tại Cổng công khai'
  }
];

function getRoleLabel(roleRaw) {
  const r = String(roleRaw || 'member').trim().toLowerCase();
  return ROLE_LABELS[r] || roleRaw || 'Đoàn viên';
}

function getRoleSelectStyle(roleLower) {
  if (roleLower === 'admin') {
    return { border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C' };
  }
  if (roleLower === 'editor') {
    return { border: '1px solid #BFDBFE', background: '#EAF2FB', color: '#0F3D6E' };
  }
  if (roleLower === 'contributor') {
    return { border: '1px solid #BFDBFE', background: '#EAF2FB', color: '#154E8A' };
  }
  return { border: '1px solid #CBD5E1', background: '#F1F5F9', color: '#334155' };
}

function getAvatarBg(roleLower) {
  if (roleLower === 'admin') return '#0F3D6E';
  if (roleLower === 'editor') return '#154E8A';
  if (roleLower === 'contributor') return '#1E3A5F';
  return '#475569';
}

async function copySecret(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return;
  }
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  document.body.removeChild(el);
}

export default function QuanLyCanBo({ currentUser: currentUserProp, initialTab = 'users' }) {
  const activeCurrentUser = currentUserProp || getStoredUser();
  const currentUserId = Number(activeCurrentUser?.id);

  const createAvatarInputId = useId();
  const editAvatarInputId = useId();

  const [activeTab, setActiveTab] = useState(initialTab); // 'users' | 'audits'
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'active' | 'locked'
  const [showRoleMatrix, setShowRoleMatrix] = useState(false);

  // Create Modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uploadingCreateAvatar, setUploadingCreateAvatar] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    unit: '',
    position: 'Cán bộ Công đoàn',
    role: 'Editor',
    phone: '',
    password: '',
    avatar: ''
  });

  // Edit Profile Modal state
  const [editingUser, setEditingUser] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingEditAvatar, setUploadingEditAvatar] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: '',
    unit: '',
    position: '',
    phone: '',
    avatarUrl: ''
  });

  // One-time Temporary Password Modal state
  const [tempPwdModal, setTempPwdModal] = useState(null); // { title, fullName, email, password }
  const [pwdCopied, setPwdCopied] = useState(false);
  const [busyUserId, setBusyUserId] = useState(null);

  const fetchUsers = useCallback(async () => {
    setFetchError('');
    try {
      const response = await fetch('/api/users');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setUsers(res.data);
      } else {
        setUsers([]);
        setFetchError(res.message || res.error || 'Không thể tải danh sách cán bộ.');
      }
    } catch (err) {
      console.error('Lỗi nạp cán bộ:', err);
      setFetchError('Không thể kết nối máy chủ để tải danh sách tài khoản cán bộ.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBranches = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/branches');
      if (!response.ok) return;
      const res = await response.json();
      if (res.success && Array.isArray(res.data)) {
        setBranches(res.data);
      }
    } catch {
      // non-fatal; user can still type or choose fallback
    }
  }, []);

  const loadUsers = () => {
    setLoading(true);
    return fetchUsers();
  };

  useEffect(() => {
    const t = setTimeout(() => {
      fetchUsers();
      fetchBranches();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchUsers, fetchBranches]);

  const openCreateModal = () => {
    setNewUserForm({
      name: '',
      email: '',
      unit: branches[0] || '',
      position: 'Cán bộ Công đoàn',
      role: 'Editor',
      phone: '',
      password: '',
      avatar: ''
    });
    setIsCreateOpen(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setEditForm({
      fullName: user.ho_ten || user.name || '',
      unit: user.unit || user.department || '',
      position: user.position || 'Cán bộ Công đoàn',
      phone: user.phone || '',
      avatarUrl: user.avatar || ''
    });
  };

  // 1. Update role with confirmation & error rollback
  const handleUpdateRole = async (user, nextRoleLower) => {
    const userId = user.id;
    const prevRoleLower = String(user.role || 'member').trim().toLowerCase();
    if (nextRoleLower === prevRoleLower) return;

    if (Number(userId) === currentUserId) {
      notify('Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.');
      return;
    }

    const userName = user.ho_ten || user.name || user.email;
    const ok = await confirmAction(
      `Xác nhận thay đổi vai trò tài khoản "${userName}" từ ${getRoleLabel(prevRoleLower)} sang ${getRoleLabel(nextRoleLower)}?`
    );
    if (!ok) return;

    setBusyUserId(userId);
    try {
      const response = await fetch(`/api/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRoleLower })
      });
      const res = await response.json().catch(() => ({}));

      if (response.ok && res.success) {
        const confirmedRole = res.data?.role || nextRoleLower;
        setUsers((prev) =>
          prev.map((u) => (Number(u.id) === Number(userId) ? { ...u, role: confirmedRole } : u))
        );
        notify(res.message || 'Cập nhật phân quyền cán bộ thành công.');
      } else {
        setUsers((prev) =>
          prev.map((u) => (Number(u.id) === Number(userId) ? { ...u, role: user.role } : u))
        );
        notify(res.message || 'Không thể cập nhật phân quyền tài khoản.');
      }
    } catch (err) {
      setUsers((prev) =>
        prev.map((u) => (Number(u.id) === Number(userId) ? { ...u, role: user.role } : u))
      );
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setBusyUserId(null);
    }
  };

  // 2. Lock / Unlock user (no hard delete)
  const handleToggleStatus = async (user) => {
    if (Number(user.id) === currentUserId) {
      notify('Không thể tự khóa tài khoản đang đăng nhập.');
      return;
    }
    const isCurrentlyActive = user.isActiveBool;
    const newActive = isCurrentlyActive ? 0 : 1;
    const actionPhrase = isCurrentlyActive ? 'khóa tài khoản' : 'mở khóa tài khoản';

    const ok = await confirmAction(
      `Bạn có chắc chắn muốn ${actionPhrase} của cán bộ "${user.ho_ten || user.name}"?\nDữ liệu lịch sử và nhật ký kiểm duyệt của cán bộ vẫn được bảo toàn.`
    );
    if (!ok) return;

    setBusyUserId(user.id);
    try {
      const response = await fetch(`/api/users/${user.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: newActive })
      });
      const res = await response.json().catch(() => ({}));

      if (response.ok && res.success) {
        setUsers((prev) =>
          prev.map((u) =>
            Number(u.id) === Number(user.id)
              ? { ...u, is_active: newActive, active: newActive, TrangThai: newActive }
              : u
          )
        );
        notify(res.message || 'Đã cập nhật trạng thái tài khoản.');
      } else {
        notify(res.message || 'Không thể đổi trạng thái tài khoản.');
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setBusyUserId(null);
    }
  };

  // 3. Reset Password -> show copyable one-time temporaryPassword
  const handleResetPassword = async (user) => {
    const userName = user.ho_ten || user.name || user.email;
    const ok = await confirmAction(
      `Đặt lại mật khẩu ngẫu nhiên mới cho tài khoản "${userName}" (${user.email})? Mật khẩu tạm sẽ hiển thị một lần để bàn giao.`
    );
    if (!ok) return;

    setBusyUserId(user.id);
    try {
      const response = await fetch(`/api/users/${user.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const res = await response.json().catch(() => ({}));
      if (response.ok && res.success) {
        if (res.temporaryPassword) {
          setPwdCopied(false);
          setTempPwdModal({
            title: 'Đã đặt lại mật khẩu tài khoản',
            fullName: userName,
            email: user.email,
            password: res.temporaryPassword
          });
        } else {
          notify(res.message || 'Đã đặt lại mật khẩu thành công.');
        }
      } else {
        notify(res.message || 'Không thể đặt lại mật khẩu tài khoản.');
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setBusyUserId(null);
    }
  };

  // 4. Avatar upload helper (sr-only + e.target.value = '' + reader.onerror)
  const uploadAvatarFile = (e, setUploading, onUrl) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const response = await fetch('/api/upload/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: ev.target?.result, filename: file.name })
          });
          const res = await response.json().catch(() => ({}));
          if (response.ok && res.success && res.url) {
            onUrl(res.url);
            notify('Đã tải ảnh đại diện thành công.');
          } else {
            notify(res.message || 'Không thể tải ảnh đại diện.');
          }
        } catch (fetchErr) {
          notify('Lỗi tải tệp: ' + fetchErr.message);
        } finally {
          setUploading(false);
        }
      };
      reader.onerror = () => {
        notify('Không thể đọc tệp ảnh đại diện đã chọn.');
        setUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notify('Lỗi đọc tệp: ' + err.message);
      setUploading(false);
    }
  };

  // 5. Create User
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUserForm.name.trim() || !newUserForm.email.trim()) {
      notify('Vui lòng nhập họ tên và email công vụ.');
      return;
    }
    if (newUserForm.password && newUserForm.password.length < 8) {
      notify('Mật khẩu khởi tạo phải có tối thiểu 8 ký tự, hoặc để trống để tự sinh.');
      return;
    }
    setCreating(true);
    try {
      const payload = {
        name: newUserForm.name.trim(),
        email: newUserForm.email.trim(),
        unit: newUserForm.unit.trim() || branches[0] || 'Trường Đại học Thủ Dầu Một',
        position: newUserForm.position.trim() || 'Cán bộ Công đoàn',
        role: newUserForm.role,
        phone: newUserForm.phone.trim(),
        avatar: newUserForm.avatar.trim()
      };
      if (newUserForm.password.trim()) {
        payload.password = newUserForm.password;
      }

      const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const res = await response.json().catch(() => ({}));

      if (response.ok && res.success) {
        setIsCreateOpen(false);
        loadUsers();
        if (res.temporaryPassword) {
          setPwdCopied(false);
          setTempPwdModal({
            title: 'Đã tạo tài khoản và sinh mật khẩu tạm',
            fullName: payload.name,
            email: payload.email,
            password: res.temporaryPassword
          });
        } else {
          notify('Đã tạo mới tài khoản cán bộ và cấp quyền thành công.');
        }
      } else {
        notify(res.message || 'Không thể tạo tài khoản cán bộ mới.');
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setCreating(false);
    }
  };

  // 6. Edit User Profile
  const handleSaveEditProfile = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editForm.fullName.trim()) {
      notify('Họ và tên cán bộ không được để trống.');
      return;
    }
    setSavingEdit(true);
    try {
      const response = await fetch(`/api/users/${editingUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editForm.fullName.trim(),
          unit: editForm.unit.trim(),
          position: editForm.position.trim(),
          phone: editForm.phone.trim(),
          avatarUrl: editForm.avatarUrl.trim() || null
        })
      });
      const res = await response.json().catch(() => ({}));
      if (response.ok && res.success) {
        const updated = res.data || {};
        setUsers((prev) =>
          prev.map((u) =>
            Number(u.id) === Number(editingUser.id)
              ? {
                ...u,
                name: updated.fullName || editForm.fullName.trim(),
                ho_ten: updated.fullName || editForm.fullName.trim(),
                unit: updated.unit ?? editForm.unit.trim(),
                position: updated.position ?? editForm.position.trim(),
                phone: updated.phone ?? editForm.phone.trim(),
                avatar: updated.avatarUrl !== undefined ? updated.avatarUrl : (editForm.avatarUrl.trim() || null)
              }
              : u
          )
        );
        setEditingUser(null);
        notify(res.message || 'Đã cập nhật hồ sơ cán bộ thành công.');
      } else {
        notify(res.message || 'Không thể cập nhật hồ sơ cán bộ.');
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCopyTempPassword = async () => {
    if (!tempPwdModal?.password) return;
    try {
      await copySecret(tempPwdModal.password);
      setPwdCopied(true);
      setTimeout(() => setPwdCopied(false), 2500);
    } catch {
      notify('Không thể sao chép tự động. Vui lòng chọn và sao chép thủ công.');
    }
  };

  const normalizedUsers = users.map((u) => {
    const rawRole = String(u.role || 'member').trim().toLowerCase();
    const isActive =
      u.is_active !== undefined
        ? u.is_active
        : (u.active !== undefined ? u.active : (u.TrangThai !== 0));
    return {
      ...u,
      normalizedRole: rawRole,
      isActiveBool: Boolean(isActive && isActive !== 0 && isActive !== '0')
    };
  });

  const filteredUsers = normalizedUsers.filter((u) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (u.ho_ten || u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.unit || u.department || '').toLowerCase().includes(q);

    const matchesRole =
      filterRole === 'all' ||
      (filterRole === 'member'
        ? ['member', 'doanvien', 'doan_vien'].includes(u.normalizedRole)
        : u.normalizedRole === filterRole.toLowerCase());
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'active' ? u.isActiveBool : !u.isActiveBool);

    return matchesSearch && matchesRole && matchesStatus;
  });

  const totalUsers = normalizedUsers.length;
  const adminCount = normalizedUsers.filter((u) => u.normalizedRole === 'admin').length;
  const editorCount = normalizedUsers.filter((u) => u.normalizedRole === 'editor').length;
  const contributorCount = normalizedUsers.filter((u) => u.normalizedRole === 'contributor').length;
  const memberCount = normalizedUsers.filter((u) =>
    ['member', 'doanvien', 'doan_vien'].includes(u.normalizedRole)
  ).length;

  const roleFilters = [
    { id: 'all', label: 'Tổng tài khoản', count: totalUsers, color: '#0F3D6E' },
    { id: 'admin', label: 'Quản trị viên', count: adminCount, color: '#B91C1C' },
    { id: 'editor', label: 'Biên tập viên', count: editorCount, color: '#154E8A' },
    { id: 'contributor', label: 'Cộng tác viên', count: contributorCount, color: '#154E8A' },
    { id: 'member', label: 'Đoàn viên', count: memberCount, color: '#475569' }
  ];

  const editBranchOptions = branches.includes(editForm.unit) || !editForm.unit
    ? branches
    : [editForm.unit, ...branches];

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
        <AdminPageHeader
          title="Quản lý tài khoản & phân quyền cán bộ"
          subtitle="Phân cấp 4 vai trò (Quản trị viên, Biên tập viên, Cộng tác viên, Đoàn viên). Bảo toàn lịch sử kiểm duyệt, chỉ khóa hoặc mở khóa tài khoản."
          actions={
            activeTab === 'users' && (
              <button
                type="button"
                onClick={openCreateModal}
                className="admin-btn admin-btn--primary"
              >
                <i className="fa-solid fa-user-plus" aria-hidden="true" />
                <span>Thêm cán bộ / Cấp quyền</span>
              </button>
            )
          }
        />

        {/* Sub-tabs: Users vs Audit Logs */}
        <div role="tablist" aria-label="Quản trị tài khoản và nhật ký" style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
          {[
            { id: 'users', label: 'Tài khoản & phân quyền', icon: 'fa-users-gear', count: users.length },
            { id: 'audits', label: 'Nhật ký tác nghiệp', icon: 'fa-clock-rotate-left' }
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`admin-btn ${isActive ? 'admin-btn--primary' : 'admin-btn--secondary'}`}
                style={{
                  borderColor: isActive ? '#154E8A' : '#DCE6F2',
                  background: isActive ? '#154E8A' : '#FFFFFF',
                  color: isActive ? '#FFFFFF' : '#334155'
                }}
              >
                <i className={`fa-solid ${tab.icon}`} style={{ color: isActive ? '#A5C9F2' : '#475569' }} aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    style={{
                      background: isActive ? 'rgba(255,255,255,0.2)' : '#F4F7FB',
                      color: isActive ? '#FFFFFF' : '#154E8A',
                      border: isActive ? '1px solid rgba(255,255,255,0.2)' : '1px solid #DCE6F2',
                      padding: '1px 7px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeTab === 'audits' ? (
          <QuanLyNhatKyTacNghiep embedded />
        ) : (
          <>
            {/* Interactive Role Filter Ledger Strip */}
            <div className="admin-ledger-strip" role="tablist" aria-label="Lọc tài khoản theo vai trò">
              {roleFilters.map((item) => {
                const isActive = filterRole === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setFilterRole(item.id)}
                    className={`admin-ledger-cell ${isActive ? 'is-active' : ''}`}
                  >
                    <span className="admin-ledger-label">{item.label}</span>
                    <span className="admin-ledger-value" style={{ color: item.color }}>{item.count}</span>
                  </button>
                );
              })}
            </div>

            {/* Collapsible 4-Role Capability Matrix */}
            <div className="admin-panel" style={{ marginBottom: '16px' }}>
              <button
                type="button"
                aria-expanded={showRoleMatrix}
                onClick={() => setShowRoleMatrix((v) => !v)}
                style={{
                  width: '100%',
                  padding: '12px 18px',
                  background: '#F4F7FB',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  color: '#0F3D6E',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-shield-halved" style={{ color: '#154E8A' }} aria-hidden="true" />
                  <span>Bảng mô tả 4 nhóm quyền hệ thống</span>
                </span>
                <span style={{ fontSize: '12px', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span>{showRoleMatrix ? 'Thu gọn' : 'Xem chi tiết'}</span>
                  <i className={`fa-solid ${showRoleMatrix ? 'fa-chevron-up' : 'fa-chevron-down'}`} aria-hidden="true" />
                </span>
              </button>

              {showRoleMatrix && (
                <div style={{ overflowX: 'auto', borderTop: '1px solid #DCE6F2' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: '#FFFFFF', borderBottom: '1px solid #DCE6F2', color: '#475569' }}>
                        <th style={{ padding: '10px 14px', width: '190px' }}>Nhóm quyền</th>
                        <th style={{ padding: '10px 14px' }}>Tin bài &amp; phát hành</th>
                        <th style={{ padding: '10px 14px' }}>Văn bản &amp; phúc lợi</th>
                        <th style={{ padding: '10px 14px' }}>Cấu hình &amp; Media</th>
                        <th style={{ padding: '10px 14px' }}>Tài khoản &amp; kiểm toán</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ROLE_CAPABILITIES.map((row) => (
                        <tr key={row.role} style={{ borderBottom: '1px solid #DCE6F2' }}>
                          <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                            <AdminStatusBadge tone={row.tone}>{row.role}</AdminStatusBadge>
                          </td>
                          <td style={{ padding: '10px 14px', color: '#1E293B', lineHeight: 1.45 }}>{row.articles}</td>
                          <td style={{ padding: '10px 14px', color: '#475569', lineHeight: 1.45 }}>{row.docs}</td>
                          <td style={{ padding: '10px 14px', color: '#475569', lineHeight: 1.45 }}>{row.settings}</td>
                          <td style={{ padding: '10px 14px', color: '#475569', lineHeight: 1.45 }}>{row.governance}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Unified Panel: Filter Toolbar + Users Table */}
            <div className="admin-panel">
              <div
                style={{
                  padding: '14px 18px',
                  background: '#FFFFFF',
                  borderBottom: '1px solid #DCE6F2',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: '#1E293B' }}>
                    Danh sách cán bộ
                  </span>
                  <span
                    style={{
                      fontSize: '12px',
                      color: '#475569',
                      background: '#F4F7FB',
                      border: '1px solid #DCE6F2',
                      borderRadius: '4px',
                      padding: '2px 8px',
                      fontFamily: 'var(--font-mono)',
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {filteredUsers.length} / {totalUsers} tài khoản
                  </span>
                  {(filterRole !== 'all' || filterStatus !== 'all' || search.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterRole('all');
                        setFilterStatus('all');
                        setSearch('');
                      }}
                      className="admin-btn admin-btn--ghost admin-btn--sm"
                      style={{ color: '#154E8A' }}
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <select
                    aria-label="Lọc theo trạng thái tài khoản"
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="admin-select"
                    style={{ width: 'auto', minWidth: '170px', minHeight: '36px' }}
                  >
                    <option value="all">Tất cả trạng thái</option>
                    <option value="active">Đang hoạt động</option>
                    <option value="locked">Đã khóa</option>
                  </select>

                  <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
                    <i
                      className="fa-solid fa-magnifying-glass"
                      aria-hidden="true"
                      style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#475569', fontSize: '12px' }}
                    />
                    <input
                      type="text"
                      aria-label="Tìm kiếm cán bộ theo tên, email, đơn vị"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tìm theo tên, email, đơn vị..."
                      className="admin-input"
                      style={{ paddingLeft: '32px', paddingRight: '28px', minHeight: '36px' }}
                    />
                    {search && (
                      <button
                        type="button"
                        aria-label="Xóa từ khóa tìm kiếm"
                        onClick={() => setSearch('')}
                        style={{
                          position: 'absolute',
                          right: '8px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          border: 'none',
                          background: 'transparent',
                          color: '#475569',
                          cursor: 'pointer',
                          padding: '2px'
                        }}
                      >
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Users Table / States */}
              {loading ? (
                <div style={{ padding: '24px' }}>
                  <AdminLoadingState message="Đang tải danh sách cán bộ..." rows={5} />
                </div>
              ) : fetchError ? (
                <div style={{ padding: '24px' }}>
                  <AdminErrorState
                    title="Không thể tải danh sách cán bộ"
                    message={fetchError}
                    onRetry={loadUsers}
                  />
                </div>
              ) : filteredUsers.length === 0 ? (
                <div style={{ padding: '24px' }}>
                  <AdminEmptyState
                    title="Không tìm thấy tài khoản phù hợp"
                    description="Hãy thử thay đổi bộ lọc vai trò, trạng thái hoặc từ khóa tìm kiếm."
                    actionLabel={(filterRole !== 'all' || filterStatus !== 'all' || search.trim()) ? 'Đặt lại bộ lọc' : undefined}
                    onAction={
                      (filterRole !== 'all' || filterStatus !== 'all' || search.trim())
                        ? () => {
                          setFilterRole('all');
                          setFilterStatus('all');
                          setSearch('');
                        }
                        : undefined
                    }
                    icon="fa-solid fa-users-slash"
                  />
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: 600 }}>
                        <th style={{ padding: '10px 8px', width: '44px', textAlign: 'center', whiteSpace: 'nowrap' }}>STT</th>
                        <th style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>Cán bộ &amp; email</th>
                        <th style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>Đơn vị / Tổ CĐ</th>
                        <th style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>Vai trò</th>
                        <th style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>Trạng thái</th>
                        <th style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u, idx) => {
                        const stt = String(idx + 1).padStart(2, '0');
                        const roleLower = u.normalizedRole;
                        const isActive = u.isActiveBool;
                        const roleStyle = getRoleSelectStyle(roleLower);
                        const isSelf = Number.isFinite(currentUserId) && Number(u.id) === currentUserId;
                        const isBusy = busyUserId === u.id;

                        return (
                          <tr
                            key={u.id || idx}
                            style={{
                              borderBottom: '1px solid #DCE6F2',
                              background: !isActive ? '#F1F5F9' : '#FFFFFF'
                            }}
                          >
                            <td style={{ padding: '12px', fontWeight: 600, color: '#526277', textAlign: 'center', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                              {stt}
                            </td>
                            <td style={{ padding: '12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div
                                  style={{
                                    width: '36px',
                                    height: '36px',
                                    borderRadius: '50%',
                                    background: getAvatarBg(roleLower),
                                    color: '#FFFFFF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    overflow: 'hidden',
                                    flexShrink: 0
                                  }}
                                >
                                  {u.avatar ? (
                                    <img
                                      src={u.avatar}
                                      alt=""
                                      width="36"
                                      height="36"
                                      style={{ width: '36px', height: '36px', objectFit: 'cover' }}
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = '/images/default-avatar.svg';
                                      }}
                                    />
                                  ) : (
                                    (u.ho_ten || u.name || 'CB').split(' ').slice(-1)[0].slice(0, 2).toUpperCase()
                                  )}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 600, color: '#1E293B', fontSize: '13.5px', lineHeight: 1.35 }}>
                                      {u.ho_ten || u.name}
                                    </span>
                                    {isSelf && (
                                      <AdminStatusBadge tone="info">
                                        Tài khoản đang đăng nhập
                                      </AdminStatusBadge>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                                    {u.position || 'Cán bộ Công đoàn'}
                                  </div>
                                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: '#526277', marginTop: '2px', wordBreak: 'break-all' }}>
                                    {u.email}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '10px', color: '#475569', fontSize: '13px' }}>
                              {u.unit || u.department || 'Trường ĐH Thủ Dầu Một'}
                            </td>

                            <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                              <select
                                aria-label={`Phân quyền vai trò cho ${u.ho_ten || u.name || 'cán bộ'}`}
                                value={roleLower}
                                disabled={isSelf || isBusy}
                                title={
                                  isSelf
                                    ? 'Không thể tự thay đổi vai trò của tài khoản đang đăng nhập'
                                    : 'Chọn vai trò phân quyền'
                                }
                                onChange={(e) => handleUpdateRole(u, e.target.value)}
                                style={{
                                  padding: '5px 10px',
                                  minHeight: '34px',
                                  borderRadius: '6px',
                                  fontSize: '12.5px',
                                  fontWeight: 600,
                                  border: roleStyle.border,
                                  background: isSelf ? '#F1F5F9' : roleStyle.background,
                                  color: isSelf ? '#526277' : roleStyle.color,
                                  cursor: (isSelf || isBusy) ? 'not-allowed' : 'pointer',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                <option value="admin">Quản trị viên</option>
                                <option value="editor">Biên tập viên</option>
                                <option value="contributor">Cộng tác viên</option>
                                <option value="member">Đoàn viên</option>
                              </select>
                            </td>

                            <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                              <AdminStatusBadge tone={isActive ? 'success' : 'danger'}>
                                {isActive ? 'Hoạt động' : 'Đã khóa'}
                              </AdminStatusBadge>
                            </td>

                            <td style={{ padding: '12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(u)}
                                  disabled={isBusy}
                                  className="admin-btn admin-btn--secondary admin-btn--sm"
                                  title="Chỉnh sửa thông tin hồ sơ cán bộ"
                                >
                                  <i className="fa-solid fa-pen" style={{ color: '#154E8A' }} aria-hidden="true" />
                                  <span>Sửa</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleResetPassword(u)}
                                  disabled={isBusy}
                                  className="admin-btn admin-btn--secondary admin-btn--sm"
                                  aria-label={`Đặt lại mật khẩu cho ${u.ho_ten || u.name || 'cán bộ'}`}
                                  title="Đặt lại mật khẩu mới một lần cho tài khoản"
                                >
                                  <i className="fa-solid fa-key" style={{ color: '#154E8A' }} aria-hidden="true" />
                                  <span>Đặt lại MK</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(u)}
                                  disabled={isSelf || isBusy}
                                  title={
                                    isSelf
                                      ? 'Không thể tự khóa tài khoản đang đăng nhập'
                                      : (isActive ? 'Khóa tài khoản này' : 'Mở khóa lại tài khoản này')
                                  }
                                  className={`admin-btn admin-btn--sm ${isActive ? 'admin-btn--danger' : 'admin-btn--secondary'}`}
                                  style={
                                    !isActive && !isSelf
                                      ? { background: '#F0FDF4', color: '#15803D', borderColor: '#BBF7D0' }
                                      : undefined
                                  }
                                >
                                  <i className={`fa-solid ${isActive ? 'fa-lock' : 'fa-lock-open'}`} aria-hidden="true" />
                                  <span>{isActive ? 'Khóa' : 'Mở khóa'}</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* CREATE USER MODAL */}
      <AdminModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Thêm cán bộ & cấp quyền hệ thống"
        subtitle="Tạo tài khoản mới và gán nhóm quyền phù hợp. Nếu để trống mật khẩu, hệ thống sẽ tự sinh mật khẩu tạm một lần."
        width={580}
        footer={(
          <>
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="admin-btn admin-btn--secondary"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              form="create-user-form"
              disabled={creating}
              className="admin-btn admin-btn--primary"
            >
              {creating ? 'Đang lưu...' : 'Tạo tài khoản & cấp quyền'}
            </button>
          </>
        )}
      >
        <form id="create-user-form" onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="create-user-name" className="admin-label">
                Họ và tên cán bộ (*)
              </label>
              <input
                id="create-user-name"
                type="text"
                required
                value={newUserForm.name}
                onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                placeholder="Nhập họ và tên cán bộ"
                className="admin-input"
              />
            </div>

            <div className="admin-field">
              <label htmlFor="create-user-email" className="admin-label">
                Email công vụ (*)
              </label>
              <input
                id="create-user-email"
                type="email"
                required
                value={newUserForm.email}
                onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                placeholder="email@tdmu.edu.vn"
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="create-user-unit" className="admin-label">
                Đơn vị / Tổ Công đoàn
              </label>
              {branches.length > 0 ? (
                <select
                  id="create-user-unit"
                  value={newUserForm.unit}
                  onChange={(e) => setNewUserForm({ ...newUserForm, unit: e.target.value })}
                  className="admin-select"
                >
                  {branches.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="create-user-unit"
                  type="text"
                  value={newUserForm.unit}
                  onChange={(e) => setNewUserForm({ ...newUserForm, unit: e.target.value })}
                  placeholder="Nhập tên đơn vị hoặc Tổ Công đoàn"
                  className="admin-input"
                />
              )}
            </div>

            <div className="admin-field">
              <label htmlFor="create-user-position" className="admin-label">
                Chức danh / vị trí
              </label>
              <input
                id="create-user-position"
                type="text"
                value={newUserForm.position}
                onChange={(e) => setNewUserForm({ ...newUserForm, position: e.target.value })}
                placeholder="Nhập chức vụ"
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="create-user-role" className="admin-label">
                Cấp quyền ban đầu (*)
              </label>
              <select
                id="create-user-role"
                value={newUserForm.role}
                onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                className="admin-select"
              >
                <option value="Admin">Quản trị viên (toàn quyền)</option>
                <option value="Editor">Biên tập viên (viết &amp; duyệt bài)</option>
                <option value="Contributor">Cộng tác viên (viết bài nháp)</option>
                <option value="Member">Đoàn viên (member)</option>
              </select>
            </div>

            <div className="admin-field">
              <label htmlFor="create-user-phone" className="admin-label">
                Số điện thoại
              </label>
              <input
                id="create-user-phone"
                type="text"
                value={newUserForm.phone}
                onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                placeholder="0274.3815.184"
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="create-user-password" className="admin-label">
              Mật khẩu khởi tạo (tùy chọn)
            </label>
            <input
              id="create-user-password"
              type="password"
              minLength={8}
              value={newUserForm.password}
              onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
              placeholder="Để trống để hệ thống tự sinh mật khẩu tạm một lần"
              className="admin-input"
            />
            <p className="admin-help">
              Nếu nhập thủ công, cần tối thiểu 8 ký tự. Nếu bỏ trống, hệ thống sẽ tạo mật khẩu tạm và hiển thị để bạn sao chép.
            </p>
          </div>

          <div className="admin-field">
            <label htmlFor="create-user-avatar-url" className="admin-label">
              Ảnh đại diện cán bộ
            </label>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                id={createAvatarInputId}
                type="file"
                accept="image/*"
                onChange={(e) =>
                  uploadAvatarFile(e, setUploadingCreateAvatar, (url) =>
                    setNewUserForm((p) => ({ ...p, avatar: url }))
                  )
                }
                disabled={uploadingCreateAvatar}
                className="sr-only"
              />
              <label
                htmlFor={createAvatarInputId}
                className={`admin-btn admin-btn--secondary admin-btn--sm${uploadingCreateAvatar ? ' is-disabled' : ''}`}
                style={{ margin: 0 }}
              >
                <i className={uploadingCreateAvatar ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-cloud-arrow-up'} aria-hidden="true" />
                <span>{uploadingCreateAvatar ? 'Đang tải...' : 'Chọn ảnh từ máy'}</span>
              </label>
              <input
                id="create-user-avatar-url"
                type="text"
                value={newUserForm.avatar}
                onChange={(e) => setNewUserForm({ ...newUserForm, avatar: e.target.value })}
                placeholder="Đường dẫn ảnh hoặc chọn từ máy..."
                className="admin-input"
                style={{ flex: '1 1 220px' }}
              />
            </div>
          </div>
        </form>
      </AdminModal>

      {/* EDIT PROFILE MODAL */}
      <AdminModal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Chỉnh sửa hồ sơ tài khoản"
        subtitle={editingUser ? `Tài khoản: ${editingUser.email}` : undefined}
        width={560}
        footer={(
          <>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="admin-btn admin-btn--secondary"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              form="edit-user-profile-form"
              disabled={savingEdit}
              className="admin-btn admin-btn--primary"
            >
              {savingEdit ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}
            </button>
          </>
        )}
      >
        <form id="edit-user-profile-form" onSubmit={handleSaveEditProfile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="admin-field">
            <label htmlFor="edit-user-fullname" className="admin-label">
              Họ và tên cán bộ (*)
            </label>
            <input
              id="edit-user-fullname"
              type="text"
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
              className="admin-input"
            />
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="edit-user-unit" className="admin-label">
                Đơn vị / Tổ Công đoàn
              </label>
              {editBranchOptions.length > 0 ? (
                <select
                  id="edit-user-unit"
                  value={editForm.unit}
                  onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                  className="admin-select"
                >
                  {editBranchOptions.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="edit-user-unit"
                  type="text"
                  value={editForm.unit}
                  onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                  className="admin-input"
                />
              )}
            </div>

            <div className="admin-field">
              <label htmlFor="edit-user-position" className="admin-label">
                Chức danh / vị trí
              </label>
              <input
                id="edit-user-position"
                type="text"
                value={editForm.position}
                onChange={(e) => setEditForm({ ...editForm, position: e.target.value })}
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="edit-user-phone" className="admin-label">
              Số điện thoại
            </label>
            <input
              id="edit-user-phone"
              type="text"
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="edit-user-avatar-url" className="admin-label">
              Ảnh đại diện
            </label>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                id={editAvatarInputId}
                type="file"
                accept="image/*"
                onChange={(e) =>
                  uploadAvatarFile(e, setUploadingEditAvatar, (url) =>
                    setEditForm((p) => ({ ...p, avatarUrl: url }))
                  )
                }
                disabled={uploadingEditAvatar}
                className="sr-only"
              />
              <label
                htmlFor={editAvatarInputId}
                className={`admin-btn admin-btn--secondary admin-btn--sm${uploadingEditAvatar ? ' is-disabled' : ''}`}
                style={{ margin: 0 }}
              >
                <i className={uploadingEditAvatar ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-cloud-arrow-up'} aria-hidden="true" />
                <span>{uploadingEditAvatar ? 'Đang tải...' : 'Tải ảnh mới'}</span>
              </label>
              <input
                id="edit-user-avatar-url"
                type="text"
                value={editForm.avatarUrl}
                onChange={(e) => setEditForm({ ...editForm, avatarUrl: e.target.value })}
                placeholder="Đường dẫn ảnh đại diện..."
                className="admin-input"
                style={{ flex: '1 1 220px' }}
              />
            </div>
          </div>
        </form>
      </AdminModal>

      {/* ONE-TIME TEMPORARY PASSWORD MODAL */}
      <AdminModal
        isOpen={Boolean(tempPwdModal)}
        onClose={() => setTempPwdModal(null)}
        title={tempPwdModal?.title || 'Mật khẩu tạm một lần'}
        subtitle="Mật khẩu tạm chỉ hiển thị một lần duy nhất. Vui lòng sao chép và gửi an toàn cho cán bộ."
        width={480}
        footer={(
          <>
            <button
              type="button"
              onClick={handleCopyTempPassword}
              className="admin-btn admin-btn--secondary"
              style={pwdCopied ? { background: '#F0FDF4', borderColor: '#BBF7D0', color: '#15803D' } : undefined}
            >
              <i className={pwdCopied ? 'fa-solid fa-check' : 'fa-regular fa-copy'} aria-hidden="true" />
              <span>{pwdCopied ? 'Đã sao chép!' : 'Sao chép mật khẩu'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTempPwdModal(null)}
              className="admin-btn admin-btn--primary"
            >
              Đã lưu và đóng
            </button>
          </>
        )}
      >
        {tempPwdModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontSize: '13.5px', color: '#1E293B' }}>
              <div><strong>Cán bộ:</strong> {tempPwdModal.fullName}</div>
              <div style={{ marginTop: '4px' }}>
                <strong>Email đăng nhập:</strong>{' '}
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '13px' }}>{tempPwdModal.email}</span>
              </div>
            </div>

            <div
              style={{
                padding: '14px 16px',
                borderRadius: '8px',
                background: '#EAF2FB',
                border: '1px solid #BFDBFE',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px'
              }}
            >
              <div>
                <div style={{ fontSize: '12px', color: '#475569', marginBottom: '4px' }}>Mật khẩu tạm thời</div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '18px',
                    fontWeight: 700,
                    color: '#0F3D6E',
                    letterSpacing: '0.04em',
                    userSelect: 'all'
                  }}
                >
                  {tempPwdModal.password}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyTempPassword}
                className="admin-btn admin-btn--secondary admin-btn--sm"
              >
                <i className={pwdCopied ? 'fa-solid fa-check' : 'fa-regular fa-copy'} aria-hidden="true" />
                <span>{pwdCopied ? 'Đã chép' : 'Sao chép'}</span>
              </button>
            </div>

            <p style={{ margin: 0, fontSize: '12.5px', color: '#475569', lineHeight: 1.5 }}>
              Khuyến nghị cán bộ đổi mật khẩu mới ngay tại trang Hồ sơ cá nhân sau lần đăng nhập đầu tiên.
            </p>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
