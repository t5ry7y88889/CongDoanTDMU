import React, { useState, useEffect } from 'react';
import QuanLyNhatKyTacNghiep from './QuanLyNhatKyTacNghiep';
import { notify, confirmAction } from '../../utils/dialog';

export default function QuanLyCanBo({ currentUser: _currentUser, initialTab = 'users' }) {
  const [activeTab, setActiveTab] = useState(initialTab); // 'users' | 'audits'
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'active' | 'locked'

  // Modal thêm cán bộ mới
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    unit: 'Viện Công Nghệ Số',
    position: 'Cán bộ Công đoàn',
    role: 'Editor',
    phone: '',
    avatar: ''
  });

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/users').then(r => r.json());
      if (res.success && Array.isArray(res.data)) {
        setUsers(res.data);
      }
    } catch (err) {
      console.error('Lỗi nạp cán bộ:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = () => {
    setLoading(true);
    return fetchUsers();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchUsers(); }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen]);

  // 1. Phân quyền thực tế: Gọi API cập nhật vai trò vào hệ thống
  const handleUpdateRole = async (userId, newRole) => {
    try {
      const res = await fetch(`/api/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole })
      }).then(r => r.json());

      if (res.success) {
        setUsers(prev => prev.map(u => (u.id === userId || u.UserId === userId) ? { ...u, role: newRole } : u));
        notify(`${res.message || 'Cập nhật phân quyền cán bộ thành công!'}`);
      } else {
        notify('' + (res.message || 'Không thể cập nhật phân quyền!'));
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    }
  };

  // 2. Chuẩn hóa quy tắc: Không xóa tài khoản, chỉ bật/tắt kích hoạt hoặc khóa
  const handleToggleStatus = async (user) => {
    const isCurrentlyActive = (user.is_active !== undefined ? user.is_active : (user.active !== undefined ? user.active : (user.TrangThai !== 0)));
    const newActive = isCurrentlyActive ? 0 : 1;
    const actionText = isCurrentlyActive ? 'KHÓA / VÔ HIỆU HÓA' : 'KÍCH HOẠT MỞ LẠI';

    if (!await confirmAction(`Bạn có chắc chắn muốn ${actionText} tài khoản cán bộ "${user.ho_ten || user.name}" không?\n(Dữ liệu lịch sử và vết kiểm duyệt của cán bộ vẫn được bảo toàn nguyên vẹn)`)) {
      return;
    }

    try {
      const res = await fetch(`/api/users/${user.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: newActive })
      }).then(r => r.json());

      if (res.success) {
        setUsers(prev => prev.map(u => (u.id === user.id) ? { ...u, is_active: newActive, active: newActive, TrangThai: newActive } : u));
        notify(`${res.message || 'Cập nhật trạng thái tài khoản thành công!'}`);
      } else {
        notify('' + (res.message || 'Không thể đổi trạng thái tài khoản!'));
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    }
  };

  // 3. Tải ảnh đại diện cán bộ từ máy tính
  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const res = await fetch('/api/upload/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: ev.target.result, filename: file.name })
          }).then(r => r.json());

          if (res.success && res.url) {
            setNewUserForm(p => ({ ...p, avatar: res.url }));
          } else {
            notify(res.message || 'Lỗi tải ảnh đại diện');
          }
        } catch (fetchErr) {
          notify('Lỗi tải tệp: ' + fetchErr.message);
        } finally {
          setUploadingAvatar(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notify('Lỗi đọc tệp: ' + err.message);
      setUploadingAvatar(false);
    }
  };

  // 4. Tạo cán bộ & phân quyền mới
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUserForm.name.trim() || !newUserForm.email.trim()) {
      notify('Vui lòng nhập họ tên và email công vụ!');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUserForm)
      }).then(r => r.json());

      if (res.success) {
        notify('Đã tạo mới tài khoản cán bộ và cấp quyền thành công!');
        setIsModalOpen(false);
        setNewUserForm({
          name: '',
          email: '',
          unit: 'Viện Công Nghệ Số',
          position: 'Cán bộ Công đoàn',
          role: 'Editor',
          phone: '',
          avatar: ''
        });
        loadUsers();
      } else {
        notify('' + (res.message || 'Không thể tạo cán bộ mới!'));
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setCreating(false);
    }
  };

  const filteredUsers = users.map(u => {
    const rawRole = (u.role || 'Editor').toLowerCase();
    const isActive = (u.is_active !== undefined ? u.is_active : (u.active !== undefined ? u.active : (u.TrangThai !== 0)));
    return {
      ...u,
      normalizedRole: rawRole,
      isActiveBool: Boolean(isActive && isActive !== 0 && isActive !== '0')
    };
  }).filter(u => {
    const matchesSearch = !search ||
      (u.ho_ten || u.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.unit || u.department || '').toLowerCase().includes(search.toLowerCase());

    const matchesRole = filterRole === 'all' ||
      (filterRole === 'member'
        ? ['member', 'doanvien', 'doan_vien'].includes(u.normalizedRole)
        : u.normalizedRole === filterRole.toLowerCase());
    const matchesStatus = filterStatus === 'all' || (filterStatus === 'active' ? u.isActiveBool : !u.isActiveBool);

    return matchesSearch && matchesRole && matchesStatus;
  });

  const totalUsers = users.length;
  const adminCount = users.filter(u => (u.role || '').toLowerCase() === 'admin').length;
  const editorCount = users.filter(u => (u.role || '').toLowerCase() === 'editor').length;
  const contributorCount = users.filter(u => (u.role || '').toLowerCase() === 'contributor').length;
  const memberCount = users.filter(u => ['member', 'doanvien', 'doan_vien'].includes((u.role || '').toLowerCase())).length;

  const roleFilters = [
    { id: 'all', label: 'Tổng tài khoản', count: totalUsers, color: '#0B4F9C' },
    { id: 'admin', label: 'Quản trị viên', count: adminCount, color: '#B91C1C' },
    { id: 'editor', label: 'Biên tập viên', count: editorCount, color: '#0B4F9C' },
    { id: 'contributor', label: 'Cộng tác viên', count: contributorCount, color: '#9A4A12' },
    { id: 'member', label: 'Đoàn viên', count: memberCount, color: '#475569' }
  ];

  const getRoleSelectStyle = (roleLower) => {
    if (roleLower === 'admin') {
      return { border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C' };
    }
    if (roleLower === 'editor') {
      return { border: '1px solid #CBD3DE', background: '#F8FAFC', color: '#0B4F9C' };
    }
    if (roleLower === 'contributor') {
      return { border: '1px solid #FDE68A', background: '#FFFBEB', color: '#9A4A12' };
    }
    return { border: '1px solid #E2E7EE', background: '#F8FAFC', color: '#475569' };
  };

  const getAvatarBg = (roleLower) => {
    if (roleLower === 'admin') return '#0B4F9C';
    if (roleLower === 'editor') return '#1E3A5F';
    if (roleLower === 'contributor') return '#9A4A12';
    return '#52627A';
  };

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
      <header className="admin-gazette-header">
        <div>
          <span className="admin-domain-kicker">Tổ chức &amp; phân quyền hệ thống</span>
          <h1 style={{ fontSize: '25px', fontWeight: '600', color: '#182230', margin: '0 0 4px' }}>
            Quản lý tài khoản &amp; phân quyền cán bộ
          </h1>
          <p style={{ fontSize: '13.5px', color: '#475569', margin: 0 }}>
            Phân cấp 4 vai trò (Quản trị viên, Biên tập viên, Cộng tác viên, Đoàn viên). Chỉ bật/tắt trạng thái hoạt động để bảo toàn vết kiểm duyệt.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="action-btn studio-btn-primary"
        >
          <i className="fa-solid fa-user-plus" aria-hidden="true" /> Thêm cán bộ / Cấp quyền
        </button>
      </header>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {[
          { id: 'users', label: 'Tài khoản & phân quyền', icon: 'fa-users-gear', count: users.length },
          { id: 'audits', label: 'Nhật ký tác nghiệp', icon: 'fa-clock-rotate-left' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '8px 14px',
              borderRadius: '6px',
              border: activeTab === tab.id ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
              background: activeTab === tab.id ? '#0B4F9C' : '#FFFFFF',
              color: activeTab === tab.id ? '#FFFFFF' : '#475569',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              whiteSpace: 'nowrap'
            }}
          >
            <i className={`fa-solid ${tab.icon}`} style={{ color: activeTab === tab.id ? '#A5C9F2' : '#52627A' }} aria-hidden="true" />
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span style={{
                background: activeTab === tab.id ? 'rgba(255,255,255,0.2)' : '#F8FAFC',
                color: activeTab === tab.id ? '#FFFFFF' : '#0B4F9C',
                border: activeTab === tab.id ? '1px solid rgba(255,255,255,0.18)' : '1px solid #E2E7EE',
                padding: '1px 7px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '600',
                fontVariantNumeric: 'tabular-nums'
              }}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {activeTab === 'audits' ? (
        <QuanLyNhatKyTacNghiep embedded />
      ) : (
      <>
      {/* Interactive Role Filter Ledger Strip (consolidated single source of role filtering) */}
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

      {/* Unified Panel: Filter Toolbar + Users Table */}
      <div className="admin-panel">
        <div style={{
          padding: '14px 18px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E7EE',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', fontWeight: '600', color: '#182230' }}>
              Danh sách cán bộ
            </span>
            <span style={{
              fontSize: '12px',
              color: '#52627A',
              background: '#F8FAFC',
              border: '1px solid #E2E7EE',
              borderRadius: '4px',
              padding: '2px 8px',
              fontVariantNumeric: 'tabular-nums'
            }}>
              {filteredUsers.length} / {totalUsers} tài khoản
            </span>
            {(filterRole !== 'all' || filterStatus !== 'all' || search.trim()) && (
              <button
                type="button"
                onClick={() => { setFilterRole('all'); setFilterStatus('all'); setSearch(''); }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#0B4F9C',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  padding: '2px 4px'
                }}
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <select
              aria-label="Lọc theo trạng thái tài khoản"
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              style={{
                height: '36px',
                padding: '6px 12px',
                borderRadius: '5px',
                border: '1px solid #CBD3DE',
                fontSize: '12.5px',
                fontWeight: '600',
                color: '#334155',
                background: '#FFFFFF',
                cursor: 'pointer'
              }}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="locked">Đã khóa / Tắt</option>
            </select>

            <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
              <i
                className="fa-solid fa-magnifying-glass"
                aria-hidden="true"
                style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#52627A', fontSize: '12px' }}
              />
              <input
                type="text"
                aria-label="Tìm kiếm cán bộ theo tên, email, đơn vị"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Tìm theo tên, email, đơn vị..."
                style={{
                  width: '100%',
                  height: '36px',
                  padding: '6px 28px 6px 32px',
                  border: '1px solid #CBD3DE',
                  borderRadius: '5px',
                  fontSize: '13px',
                  color: '#182230',
                  background: '#FFFFFF',
                  boxSizing: 'border-box'
                }}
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
                    color: '#52627A',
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

        {/* Users Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 12px', width: '52px', whiteSpace: 'nowrap', textAlign: 'center' }}>STT</th>
                <th style={{ padding: '12px 12px', minWidth: '210px', whiteSpace: 'nowrap' }}>Cán bộ &amp; chức vụ</th>
                <th style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>Email công vụ</th>
                <th style={{ padding: '12px 12px', minWidth: '150px', whiteSpace: 'nowrap' }}>Đơn vị / Tổ CĐ</th>
                <th style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>Vai trò</th>
                <th style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>Trạng thái</th>
                <th style={{ padding: '12px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A', fontSize: '13px' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải danh sách cán bộ...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A', fontSize: '13px' }}>
                    Không tìm thấy cán bộ nào phù hợp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u, idx) => {
                  const stt = String(idx + 1).padStart(2, '0');
                  const roleLower = (u.role || 'Editor').toLowerCase();
                  const isActive = u.isActiveBool;
                  const roleStyle = getRoleSelectStyle(roleLower);

                  return (
                    <tr key={u.id || idx} style={{ borderBottom: '1px solid #E2E7EE', background: !isActive ? '#F8FAFC' : '#FFFFFF', opacity: !isActive ? 0.78 : 1 }}>
                      <td style={{ padding: '12px', fontWeight: '600', color: '#52627A', textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {stt}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '50%',
                            background: getAvatarBg(roleLower),
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '12px',
                            fontWeight: '600',
                            overflow: 'hidden',
                            flexShrink: 0
                          }}>
                            {u.avatar ? (
                              <img src={u.avatar} alt="" width="36" height="36" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { e.target.onerror = null; e.target.src = '/images/default-avatar.svg'; }} />
                            ) : (
                              (u.ho_ten || u.name || 'CB').split(' ').slice(-1)[0].slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: '600', color: '#182230', fontSize: '13.5px', lineHeight: 1.35 }}>
                              {u.ho_ten || u.name}
                            </div>
                            <div style={{ fontSize: '12px', color: '#52627A', marginTop: '2px' }}>
                              {u.position || 'Cán bộ Công đoàn'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px', color: '#334155', whiteSpace: 'nowrap' }}>
                        <span style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '12.5px' }}>{u.email}</span>
                      </td>
                      <td style={{ padding: '12px', color: '#475569', fontSize: '13px' }}>
                        {u.unit || u.department || 'ĐH Thủ Dầu Một'}
                      </td>

                      <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                        <select
                          aria-label={`Phân quyền vai trò cho ${u.ho_ten || u.name || 'cán bộ'}`}
                          value={roleLower}
                          onChange={(e) => handleUpdateRole(u.id, e.target.value)}
                          style={{
                            padding: '5px 10px',
                            minHeight: '32px',
                            borderRadius: '5px',
                            fontSize: '12px',
                            fontWeight: '600',
                            border: roleStyle.border,
                            background: roleStyle.background,
                            color: roleStyle.color,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <option value="admin">Quản trị viên</option>
                          <option value="editor">Biên tập viên</option>
                          <option value="contributor">Cộng tác viên</option>
                          <option value="member">Đoàn viên</option>
                        </select>
                      </td>

                      {/* Trạng thái Bật / Tắt */}
                      <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '4px 10px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '600',
                          whiteSpace: 'nowrap',
                          background: isActive ? '#F0FDF4' : '#FEF2F2',
                          color: isActive ? '#166534' : '#991B1B',
                          border: `1px solid ${isActive ? '#BBF7D0' : '#FECACA'}`
                        }}>
                          {isActive ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </td>

                      {/* Thao tác: Bật / Tắt (Khóa / Kích hoạt) - KHÔNG XÓA */}
                      <td style={{ padding: '12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u)}
                          title={isActive ? 'Khóa tài khoản này' : 'Mở lại kích hoạt tài khoản'}
                          style={{
                            background: isActive ? '#FEF2F2' : '#F0FDF4',
                            color: isActive ? '#B91C1C' : '#15803D',
                            border: `1px solid ${isActive ? '#FECACA' : '#BBF7D0'}`,
                            borderRadius: '5px',
                            padding: '5px 11px',
                            minHeight: '32px',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <i className={`fa-solid ${isActive ? 'fa-lock' : 'fa-lock-open'}`} aria-hidden="true" />
                          <span>{isActive ? 'Khóa' : 'Mở khóa'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
      </div>

      {/* MODAL THÊM CÁN BỘ & CẤP QUYỀN MỚI */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.52)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div style={{
            background: '#FFFFFF',
            borderRadius: '8px',
            width: '100%',
            maxWidth: '540px',
            overflow: 'hidden',
            boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.18)',
            border: '1px solid #E2E7EE'
          }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-user-shield" style={{ color: '#A5C9F2' }} aria-hidden="true" />
                <span>Thêm cán bộ &amp; cấp quyền hệ thống</span>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thoại"
                onClick={() => setIsModalOpen(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#FFFFFF',
                  fontSize: '18px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '4px'
                }}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Họ và tên cán bộ (*)
                </label>
                <input
                  type="text"
                  required
                  value={newUserForm.name}
                  onChange={e => setNewUserForm({ ...newUserForm, name: e.target.value })}
                  placeholder="Nhập họ và tên cán bộ"
                  style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '5px', fontSize: '13px', color: '#182230', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Email công vụ (*)
                </label>
                <input
                  type="email"
                  required
                  value={newUserForm.email}
                  onChange={e => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  placeholder="email@tdmu.edu.vn"
                  style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '5px', fontSize: '13px', color: '#182230', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Đơn vị công tác
                  </label>
                  <input
                    type="text"
                    value={newUserForm.unit}
                    onChange={e => setNewUserForm({ ...newUserForm, unit: e.target.value })}
                    placeholder="Nhập tên đơn vị công tác"
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '5px', fontSize: '13px', color: '#182230', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Chức danh / vị trí
                  </label>
                  <input
                    type="text"
                    value={newUserForm.position}
                    onChange={e => setNewUserForm({ ...newUserForm, position: e.target.value })}
                    placeholder="Nhập chức vụ"
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '5px', fontSize: '13px', color: '#182230', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Cấp quyền ban đầu (*)
                  </label>
                  <select
                    value={newUserForm.role}
                    onChange={e => setNewUserForm({ ...newUserForm, role: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '5px', fontSize: '13px', boxSizing: 'border-box', fontWeight: '600', color: '#0B4F9C', background: '#FFFFFF' }}
                  >
                    <option value="Admin">Quản trị viên (toàn quyền)</option>
                    <option value="Editor">Biên tập viên (viết &amp; duyệt bài)</option>
                    <option value="Contributor">Cộng tác viên (viết bài nháp)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={newUserForm.phone}
                    onChange={e => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                    placeholder="0274.3815.184"
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '5px', fontSize: '13px', color: '#182230', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* Tải ảnh đại diện từ máy tính */}
              <div>
                <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Ảnh đại diện cán bộ
                </label>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <label style={{
                    background: '#F8FAFC',
                    border: '1px solid #CBD3DE',
                    padding: '8px 14px',
                    borderRadius: '5px',
                    fontSize: '12.5px',
                    fontWeight: '600',
                    color: '#334155',
                    cursor: uploadingAvatar ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap'
                  }}>
                    <i className={uploadingAvatar ? "fa-solid fa-spinner fa-spin" : "fa-solid fa-cloud-arrow-up"} aria-hidden="true" />
                    <span>{uploadingAvatar ? 'Đang tải...' : 'Chọn ảnh từ máy'}</span>
                    <input type="file" accept="image/*" onChange={handleAvatarUpload} disabled={uploadingAvatar} style={{ display: 'none' }} />
                  </label>
                  <input
                    type="text"
                    value={newUserForm.avatar}
                    onChange={e => setNewUserForm({ ...newUserForm, avatar: e.target.value })}
                    placeholder="Đường dẫn ảnh hoặc chọn từ máy..."
                    style={{ flex: 1, padding: '8px 12px', border: '1px solid #CBD3DE', borderRadius: '5px', fontSize: '12.5px', color: '#182230', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 18px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
                >
                  {creating ? 'Đang lưu...' : 'Tạo tài khoản & cấp quyền'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
