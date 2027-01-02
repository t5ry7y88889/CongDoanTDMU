import { useState, useImperativeHandle } from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import {
  AdminModal,
  AdminLoadingState,
  AdminEmptyState
} from '../common';
import { notify, confirmAction } from '../../../utils/dialog';

const DEGREE_OPTIONS = [
  'GS.TS',
  'PGS.TS',
  'Tiến sĩ',
  'Thạc sĩ',
  'Cử nhân',
  'Kỹ sư',
  'Cao đẳng',
  'Khác'
];

export default function CadresTab({ ref, filteredCadres, setCadres, units, boards, loading, onReload }) {
  const [editingCadre, setEditingCadre] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [formCadre, setFormCadre] = useState({
    name: '',
    degree: 'Thạc sĩ',
    role: 'Ủy viên Ban Chấp hành',
    unit: '',
    unit_id: 1,
    board_id: 1,
    board_ids: [],
    email: '',
    phone: '',
    photo: '/images/default-avatar.svg',
    duties: ''
  });

  const openAddCadreModal = () => {
    const defaultBoardId = Number(boards[0]?.id || boards[0]?.MaToChuc || 1);
    setFormCadre({
      name: '',
      degree: 'Thạc sĩ',
      role: 'Ủy viên Ban Chấp hành',
      unit: '',
      unit_id: units[0]?.id || units[0]?.MaToCongDoan || 1,
      board_id: defaultBoardId,
      board_ids: defaultBoardId ? [defaultBoardId] : [],
      email: '',
      phone: '',
      photo: '/images/default-avatar.svg',
      duties: ''
    });
    setEditingCadre({});
  };

  const openEditCadreModal = (c) => {
    const fallbackBoardId = Number(c.board_id || c.MaToChuc || boards[0]?.id || 1);
    const mappedBoardIds = Array.isArray(c.boards) && c.boards.length > 0
      ? Array.from(new Set(c.boards.map((b) => Number(b.boardId || b.MaToChuc || b.id)).filter(Boolean)))
      : (fallbackBoardId ? [fallbackBoardId] : []);

    setFormCadre({
      name: c.name || c.HoVaTen || '',
      degree: c.degree || c.HocHamHocVi || 'Thạc sĩ',
      role: c.role || c.ChucVuCongDoan || 'Ủy viên Ban Chấp hành',
      unit: c.unit || c.unit_name || c.ChucVuChuyenMon || '',
      unit_id: c.unit_id || c.MaToCongDoan || units[0]?.id || 1,
      board_id: mappedBoardIds[0] || fallbackBoardId,
      board_ids: mappedBoardIds,
      email: c.email || c.Email || '',
      phone: c.phone || c.SoDienThoai || '',
      photo: c.photo || c.HinhAnh || '/images/default-avatar.svg',
      duties: c.duties || c.NhiemVuPhanCong || ''
    });
    setEditingCadre(c);
  };

  const handleToggleCadreBoard = (boardId) => {
    const numId = Number(boardId);
    if (!numId) return;
    setFormCadre((prev) => {
      const current = Array.isArray(prev.board_ids) ? prev.board_ids.map(Number) : [];
      const exists = current.includes(numId);
      const nextIds = exists ? current.filter((id) => id !== numId) : [...current, numId];
      return {
        ...prev,
        board_ids: nextIds,
        board_id: nextIds[0] || prev.board_id
      };
    });
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const res = await fetch('/api/upload/image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: ev.target.result, filename: file.name })
        }).then((r) => r.json());
        if (res.success && res.url) {
          setFormCadre((prev) => ({ ...prev, photo: res.url }));
        } else {
          notify(res.message || 'Lỗi tải ảnh cán bộ!');
        }
      } catch (fetchErr) {
        notify('Lỗi kết nối tải ảnh: ' + fetchErr.message);
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.onerror = () => {
      notify('Không thể đọc tệp ảnh đã chọn.');
      setUploadingPhoto(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCadre = async (e) => {
    e.preventDefault();
    if (!formCadre.name.trim()) {
      notify('Vui lòng nhập họ và tên cán bộ!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingCadre && (editingCadre.id || editingCadre.MaNhanSu));
      const cadreId = editingCadre.id || editingCadre.MaNhanSu;
      const url = isEdit ? `/api/members/${cadreId}` : '/api/members';
      const method = isEdit ? 'PUT' : 'POST';
      const normalizedBoardIds = Array.from(
        new Set((formCadre.board_ids || []).map(Number).filter(Boolean))
      );
      const primaryBoardId = normalizedBoardIds[0] || Number(formCadre.board_id) || Number(boards[0]?.id || 1);
      const payload = {
        ...formCadre,
        board_id: primaryBoardId,
        board_ids: normalizedBoardIds.length > 0 ? normalizedBoardIds : [primaryBoardId]
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then((r) => r.json());

      if (res.success) {
        notify(`${res.message || (isEdit ? 'Cập nhật hồ sơ cán bộ thành công!' : 'Thêm cán bộ mới thành công!')}`);
        setEditingCadre(null);
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu thông tin cán bộ'));
      }
    } catch (err) {
      notify('Lỗi kết nối máy chủ: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCadre = async (id, name) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa cán bộ "${name}" khỏi cơ cấu tổ chức Công đoàn?`)) return;
    try {
      const res = await fetch(`/api/members/${id}`, { method: 'DELETE' }).then((r) => r.json());
      if (res.success) {
        setCadres((prev) => prev.filter((c) => c.id !== id && c.MaNhanSu !== id));
        notify('Đã xóa cán bộ thành công!');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa cán bộ'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  useImperativeHandle(ref, () => ({
    openAdd: openAddCadreModal
  }));

  const currentDegree = String(formCadre.degree || '').trim();
  const degreeList = currentDegree && !DEGREE_OPTIONS.includes(currentDegree)
    ? [currentDegree, ...DEGREE_OPTIONS]
    : DEGREE_OPTIONS;
  const isEditMode = Boolean(editingCadre && (editingCadre.id || editingCadre.MaNhanSu));

  return (
    <>
      <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '20px' }}>
            <AdminLoadingState message="Đang tải danh sách cơ cấu cán bộ..." rows={5} />
          </div>
        ) : filteredCadres.length === 0 ? (
          <div style={{ padding: '20px' }}>
            <AdminEmptyState
              title="Không tìm thấy cán bộ nào"
              description="Chưa có hồ sơ cán bộ phù hợp với bộ lọc hoặc từ khóa tìm kiếm hiện tại."
            />
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: '600' }}>
                <th style={{ padding: '12px 16px', width: '56px', textAlign: 'center' }}>STT</th>
                <th style={{ padding: '12px 16px', width: '64px', textAlign: 'center' }}>Ảnh</th>
                <th style={{ padding: '12px 16px' }}>Họ và tên / Học vị</th>
                <th style={{ padding: '12px 16px', width: '230px' }}>Chức vụ Công đoàn</th>
                <th style={{ padding: '12px 16px', width: '220px' }}>Đơn vị chuyên môn</th>
                <th style={{ padding: '12px 16px', width: '215px' }}>Liên hệ</th>
                <th style={{ padding: '12px 16px', width: '88px', textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredCadres.map((c, index) => {
                const roleStr = c.role || c.ChucVuCongDoan || 'Ủy viên';
                const isPresident = roleStr.toLowerCase().includes('chủ tịch') && !roleStr.toLowerCase().includes('phó');
                const isVice = roleStr.toLowerCase().includes('phó chủ tịch');
                return (
                  <tr
                    key={c.id || c.MaNhanSu || index}
                    style={{ borderBottom: '1px solid #DCE6F2', transition: 'background 0.12s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#F4F7FB'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; }}
                  >
                    <td style={{ padding: '13px 16px', textAlign: 'center', fontWeight: '500', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
                      {String(index + 1).padStart(2, '0')}
                    </td>
                    <td style={{ padding: '13px 16px', textAlign: 'center' }}>
                      <img
                        width="40"
                        height="40"
                        src={c.photo || c.HinhAnh || '/images/default-avatar.svg'}
                        onError={(e) => { e.target.onerror = null; e.target.src = '/images/default-avatar.svg'; }}
                        alt={c.name || c.HoVaTen || c.HoTen || 'Cán bộ Công đoàn'}
                        style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '1px solid #DCE6F2' }}
                      />
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <div style={{ fontWeight: '600', color: '#1E293B', fontSize: '14px' }}>
                        {c.name || c.HoVaTen || c.HoTen || 'Chưa cập nhật tên'}
                      </div>
                      <div style={{ fontSize: '12px', color: '#526277', marginTop: '2px' }}>
                        <span style={{ color: '#475569', fontWeight: '500' }}>{c.degree || c.HocHamHocVi || c.HocVi || 'Cử nhân'}</span>
                        <span style={{ margin: '0 6px', color: '#526277' }} aria-hidden="true">·</span>
                        <span className="admin-mono-code" style={{ fontSize: '12px' }}>
                          {c.code || c.MaCanBo || `CB_${String(c.id || c.MaNhanSu || (index + 1)).padStart(2, '0')}`}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: '13px 16px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 9px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '600',
                          background: isPresident ? '#EAF2FB' : '#F4F7FB',
                          color: isPresident ? '#154E8A' : isVice ? '#0F3D6E' : '#334155',
                          border: isPresident ? '1px solid #BFDBFE' : '1px solid #DCE6F2'
                        }}
                      >
                        {roleStr}
                      </span>
                      {Array.isArray(c.boards) && c.boards.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                          {c.boards.map((mb, mbIdx) => (
                            <span
                              key={`${c.id || index}-b-${mb.boardId || mbIdx}`}
                              style={{
                                display: 'inline-block',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                fontSize: '12px',
                                fontWeight: '500',
                                background: '#F4F7FB',
                                color: '#475569',
                                border: '1px solid #DCE6F2'
                              }}
                            >
                              {mb.boardName || `Ban #${mb.boardId}`}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: '13px', color: '#334155' }}>
                      <div style={{ fontWeight: '500' }}>
                        {c.unit || c.unit_name || c.ChucVuChuyenMon || c.ChucVuChinhQuyen || 'Công đoàn Trường TDMU'}
                      </div>
                      {(c.duties || c.NhiemVuPhanCong) && (
                        <div style={{ fontSize: '12px', color: '#526277', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px', marginTop: '2px' }} title={c.duties || c.NhiemVuPhanCong}>
                          {c.duties || c.NhiemVuPhanCong}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '13px 16px', fontSize: '12.5px', color: '#475569' }}>
                      <div>
                        <i className="fa-regular fa-envelope me-1" style={{ color: '#526277' }} aria-hidden="true" />
                        <span>{c.email || c.Email || 'Chưa cập nhật'}</span>
                      </div>
                      {c.phone && (
                        <div style={{ marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                          <i className="fa-solid fa-phone me-1" style={{ color: '#526277' }} aria-hidden="true" />
                          <span>{c.phone}</span>
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '13px 16px', textAlign: 'center' }}>
                      <RowActionMenu
                        label={`Tác vụ cán bộ ${c.name || c.HoVaTen || c.HoTen || ''}`}
                        items={[
                          {
                            label: 'Chỉnh sửa thông tin',
                            icon: 'fa-solid fa-pen-to-square',
                            onClick: () => openEditCadreModal(c)
                          },
                          { divider: true },
                          {
                            label: 'Xóa cán bộ',
                            icon: 'fa-solid fa-trash',
                            danger: true,
                            onClick: () => handleDeleteCadre(c.id || c.MaNhanSu, c.name || c.HoVaTen || c.HoTen)
                          }
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <AdminModal
        isOpen={Boolean(editingCadre)}
        onClose={() => setEditingCadre(null)}
        title={isEditMode ? 'Cập nhật hồ sơ cán bộ' : 'Thêm cán bộ vào cơ cấu tổ chức'}
        subtitle="Điền thông tin học vị, chức vụ Công đoàn, ban chuyên đề và liên hệ công vụ."
        width={680}
        footer={(
          <>
            <button type="button" onClick={() => setEditingCadre(null)} className="admin-btn admin-btn--secondary">
              Hủy bỏ
            </button>
            <button type="submit" form="cadre-editor-form" disabled={saving || uploadingPhoto} className="admin-btn admin-btn--primary">
              {saving ? 'Đang lưu...' : (isEditMode ? 'Cập nhật hồ sơ' : 'Thêm cán bộ')}
            </button>
          </>
        )}
      >
        <form id="cadre-editor-form" onSubmit={handleSaveCadre} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="cadre-name" className="admin-label">Họ và tên (*)</label>
              <input
                id="cadre-name"
                type="text"
                required
                value={formCadre.name}
                onChange={(e) => setFormCadre({ ...formCadre, name: e.target.value })}
                placeholder="Nhập họ và tên cán bộ"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="cadre-degree" className="admin-label">Học hàm / Học vị</label>
              <select
                id="cadre-degree"
                value={formCadre.degree}
                onChange={(e) => setFormCadre({ ...formCadre, degree: e.target.value })}
                className="admin-select"
              >
                {degreeList.map((deg) => (
                  <option key={deg} value={deg}>{deg}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="cadre-role" className="admin-label">Chức vụ Công đoàn (*)</label>
            <input
              id="cadre-role"
              type="text"
              required
              value={formCadre.role}
              onChange={(e) => setFormCadre({ ...formCadre, role: e.target.value })}
              placeholder="Ví dụ: Ủy viên Ban Chấp hành"
              className="admin-input"
            />
          </div>

          <div style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '12px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
              <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#1E293B' }}>
                Thuộc ban / cơ quan lãnh đạo (chọn một hoặc nhiều ban):
              </span>
              <span style={{ fontSize: '12px', color: '#526277' }}>
                Đã chọn: {(formCadre.board_ids || []).length} ban
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '8px' }}>
              {boards.map((b) => {
                const bId = Number(b.id || b.MaToChuc);
                const isChecked = (formCadre.board_ids || []).map(Number).includes(bId);
                return (
                  <label
                    key={bId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 10px',
                      borderRadius: '6px',
                      border: isChecked ? '1px solid #154E8A' : '1px solid #DCE6F2',
                      background: isChecked ? '#EAF2FB' : '#FFFFFF',
                      color: isChecked ? '#0F3D6E' : '#1E293B',
                      fontSize: '12.5px',
                      fontWeight: isChecked ? '600' : '500',
                      cursor: 'pointer',
                      boxSizing: 'border-box'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleCadreBoard(bId)}
                      style={{ accentColor: '#154E8A', width: '15px', height: '15px', margin: 0, flexShrink: 0 }}
                    />
                    <span style={{ lineHeight: 1.3 }}>{b.name || b.TenToChuc}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="cadre-unit" className="admin-label">Đơn vị chuyên môn / Khoa / Phòng</label>
              <input
                id="cadre-unit"
                type="text"
                value={formCadre.unit}
                onChange={(e) => setFormCadre({ ...formCadre, unit: e.target.value })}
                placeholder="Nhập tên khoa, phòng hoặc trung tâm"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="cadre-unit-id" className="admin-label">Thuộc Tổ Công đoàn cơ sở</label>
              <select
                id="cadre-unit-id"
                value={formCadre.unit_id}
                onChange={(e) => setFormCadre({ ...formCadre, unit_id: parseInt(e.target.value, 10) })}
                className="admin-select"
              >
                {units.map((u) => (
                  <option key={u.id || u.MaToCongDoan} value={u.id || u.MaToCongDoan}>
                    {u.name || u.TenToCongDoan}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="cadre-email" className="admin-label">Email liên hệ</label>
              <input
                id="cadre-email"
                type="email"
                value={formCadre.email}
                onChange={(e) => setFormCadre({ ...formCadre, email: e.target.value })}
                placeholder="email@tdmu.edu.vn"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="cadre-phone" className="admin-label">Số điện thoại</label>
              <input
                id="cadre-phone"
                type="text"
                value={formCadre.phone}
                onChange={(e) => setFormCadre({ ...formCadre, phone: e.target.value })}
                placeholder="09xx xxx xxx"
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="cadre-photo-url" className="admin-label">Ảnh chân dung cán bộ</label>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                id="cadre-photo-file"
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                disabled={uploadingPhoto}
                className="sr-only admin-image-field__file-input"
              />
              <label
                htmlFor="cadre-photo-file"
                className={`admin-btn admin-btn--secondary admin-btn--sm admin-image-field__upload-label${uploadingPhoto ? ' is-disabled' : ''}`}
              >
                <i className={uploadingPhoto ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-cloud-arrow-up'} aria-hidden="true" />
                <span>{uploadingPhoto ? 'Đang tải...' : 'Chọn ảnh từ máy'}</span>
              </label>
              <input
                id="cadre-photo-url"
                type="text"
                value={formCadre.photo}
                onChange={(e) => setFormCadre({ ...formCadre, photo: e.target.value })}
                placeholder="URL ảnh hoặc chọn tệp từ máy..."
                className="admin-input"
                style={{ flex: '1 1 220px', fontSize: '12.5px' }}
              />
              {formCadre.photo && (
                <img
                  width="36"
                  height="36"
                  src={formCadre.photo}
                  alt="Ảnh xem trước chân dung cán bộ"
                  style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '1px solid #94A3B8', flexShrink: 0 }}
                  onError={(e) => { e.target.onerror = null; e.target.src = '/images/default-avatar.svg'; }}
                />
              )}
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="cadre-duties" className="admin-label">Nhiệm vụ phân công</label>
            <textarea
              id="cadre-duties"
              rows={2}
              value={formCadre.duties}
              onChange={(e) => setFormCadre({ ...formCadre, duties: e.target.value })}
              placeholder="Nhập phân công nhiệm vụ cụ thể (để trống nếu chưa phân công)..."
              className="admin-textarea"
              style={{ minHeight: '68px' }}
            />
          </div>
        </form>
      </AdminModal>
    </>
  );
}
