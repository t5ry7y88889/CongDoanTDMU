import { useState, useImperativeHandle } from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import { notify, confirmAction } from '../../../utils/dialog';
import { MODAL_FIELD_STYLE, MODAL_LABEL_STYLE } from './orgShared';

export default function CadresTab({ ref, filteredCadres, setCadres, units, boards, loading, onReload }) {
  const [editingCadre, setEditingCadre] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [formCadre, setFormCadre] = useState({
    name: '',
    degree: 'Thạc sĩ',
    role: 'Ủy viên Ban Chấp hành',
    unit: 'Công đoàn Trường TDMU',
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
      unit: 'Khoa Công nghệ Thông tin',
      unit_id: units[0]?.id || 1,
      board_id: defaultBoardId,
      board_ids: defaultBoardId ? [defaultBoardId] : [],
      email: '',
      phone: '',
      photo: '/images/default-avatar.svg',
      duties: 'Phụ trách công tác chuyên môn và phong trào đoàn viên.'
    });
    setEditingCadre({});
  };

  const openEditCadreModal = (c) => {
    const fallbackBoardId = Number(c.board_id || c.MaToChuc || boards[0]?.id || 1);
    const mappedBoardIds = Array.isArray(c.boards) && c.boards.length > 0
      ? Array.from(new Set(c.boards.map(b => Number(b.boardId || b.MaToChuc || b.id)).filter(Boolean)))
      : (fallbackBoardId ? [fallbackBoardId] : []);

    setFormCadre({
      name: c.name || c.HoVaTen || '',
      degree: c.degree || c.HocHamHocVi || 'Thạc sĩ',
      role: c.role || c.ChucVuCongDoan || 'Ủy viên Ban Chấp hành',
      unit: c.unit || c.unit_name || c.ChucVuChuyenMon || 'Công đoàn Trường TDMU',
      unit_id: c.unit_id || c.MaToCongDoan || 1,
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
    setFormCadre(prev => {
      const current = Array.isArray(prev.board_ids) ? prev.board_ids.map(Number) : [];
      const exists = current.includes(numId);
      const nextIds = exists ? current.filter(id => id !== numId) : [...current, numId];
      return {
        ...prev,
        board_ids: nextIds,
        board_id: nextIds[0] || prev.board_id
      };
    });
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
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
            setFormCadre(prev => ({ ...prev, photo: res.url }));
          } else {
            notify(res.message || 'Lỗi tải ảnh cán bộ!');
          }
        } catch (fetchErr) {
          notify('Lỗi kết nối upload: ' + fetchErr.message);
        } finally {
          setUploadingPhoto(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notify('Lỗi đọc file: ' + err.message);
      setUploadingPhoto(false);
    }
  };

  const handleSaveCadre = async (e) => {
    e.preventDefault();
    if (!formCadre.name.trim()) {
      notify('Vui lòng nhập họ và tên cán bộ!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingCadre && editingCadre.id);
      const url = isEdit ? `/api/members/${editingCadre.id}` : '/api/members';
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
      }).then(r => r.json());

      if (res.success) {
        notify(`${res.message || (isEdit ? 'Cập nhật thành công!' : 'Thêm cán bộ mới thành công!')}`);
        setEditingCadre(null);
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu thông tin'));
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
      const res = await fetch(`/api/members/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        setCadres(prev => prev.filter(c => c.id !== id && c.MaNhanSu !== id));
        notify('Đã xóa cán bộ thành công!');
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  useImperativeHandle(ref, () => ({
    openAdd: openAddCadreModal
  }));

  return (
    <>
      <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#475569' }}>
            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '24px', marginBottom: '10px', color: '#0B4F9C' }} />
            <div>Đang tải danh sách cơ cấu cán bộ...</div>
          </div>
        ) : filteredCadres.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>
            <i className="fa-regular fa-folder-open" style={{ fontSize: '32px', marginBottom: '10px', color: '#CBD3DE' }} />
            <div>Không tìm thấy cán bộ nào</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F1F5F9', borderBottom: '1px solid #E2E7EE', color: '#475569', fontWeight: '700' }}>
                <th style={{ padding: '12px 16px', width: '56px', textAlign: 'center' }}>STT</th>
                <th style={{ padding: '12px 16px', width: '64px', textAlign: 'center' }}>Ảnh</th>
                <th style={{ padding: '12px 16px' }}>Họ và tên / Học vị</th>
                <th style={{ padding: '12px 16px', width: '220px' }}>Chức vụ công đoàn</th>
                <th style={{ padding: '12px 16px', width: '220px' }}>Đơn vị chuyên môn</th>
                <th style={{ padding: '12px 16px', width: '210px' }}>Liên hệ</th>
                <th style={{ padding: '12px 16px', width: '90px', textAlign: 'center' }}>Thao tác</th>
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
                    style={{ borderBottom: '1px solid #E2E7EE', transition: 'background 0.12s' }}
                    onMouseEnter={e => e.currentTarget.style.background = '#F4F6F9'}
                    onMouseLeave={e => e.currentTarget.style.background = '#FFF'}
                  >
                    <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '500', color: '#5F6D7E' }}>
                      {String(index + 1).padStart(2, '0')}
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                      <img
                        width="40"
                        height="40"
                        src={c.photo || c.HinhAnh || '/images/default-avatar.svg'}
                        onError={(e) => { e.target.onerror = null; e.target.src = '/images/default-avatar.svg'; }}
                        alt={c.name || c.HoVaTen || c.HoTen || 'Cán bộ Công đoàn'}
                        style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '1px solid #E2E7EE' }}
                      />
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: '600', color: '#182230', fontSize: '14px' }}>{c.name || c.HoVaTen || c.HoTen || 'Chưa cập nhật tên'}</div>
                      <div style={{ fontSize: '12px', color: '#5F6D7E', marginTop: '2px' }}>
                        <span style={{ color: '#475569', fontWeight: '500' }}>{c.degree || c.HocHamHocVi || c.HocVi || 'Cử nhân'}</span>
                        <span style={{ margin: '0 6px', color: '#CBD3DE' }}>·</span>
                        <span className="admin-mono-code">{c.code || c.MaCanBo || `CB_${String(c.id || c.MaNhanSu || (index + 1)).padStart(2, '0')}`}</span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 9px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '600',
                          background: isPresident ? '#EEF4FB' : isVice ? '#F8FAFC' : '#F8FAFC',
                          color: isPresident ? '#0B4F9C' : isVice ? '#182230' : '#475569',
                          border: isPresident ? '1px solid #D4E3F5' : '1px solid #E2E7EE'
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
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontSize: '12px',
                                fontWeight: '500',
                                background: '#F8FAFC',
                                color: '#52627A',
                                border: '1px solid #E2E7EE'
                              }}
                            >
                              {mb.boardName || `Ban #${mb.boardId}`}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: '13px', color: '#334155' }}>
                      <div style={{ fontWeight: '500' }}>{c.unit || c.unit_name || c.ChucVuChuyenMon || c.ChucVuChinhQuyen || 'Công đoàn Trường TDMU'}</div>
                      {(c.duties || c.NhiemVuPhanCong) && (
                        <div style={{ fontSize: '12px', color: '#5F6D7E', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }} title={c.duties || c.NhiemVuPhanCong}>
                          {c.duties || c.NhiemVuPhanCong}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: '12.5px', color: '#475569' }}>
                      <div><i className="fa-regular fa-envelope me-1" style={{ color: '#5F6D7E' }} /> {c.email || c.Email || 'Chưa cập nhật'}</div>
                      {c.phone && <div><i className="fa-solid fa-phone me-1" style={{ color: '#5F6D7E' }} /> {c.phone}</div>}
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'center' }}>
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

      {editingCadre && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '660px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
            <div style={{ padding: '16px 20px', background: '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: '600' }}>
                <i className="fa-solid fa-user-pen me-2" aria-hidden="true" /> {editingCadre.id ? 'Cập Nhật Hồ Sơ Cán Bộ' : 'Thêm Cán Bộ Vào Cơ Cấu Tổ Chức'}
              </div>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingCadre(null)} style={{ background: 'none', border: 'none', color: '#E2E7EE', fontSize: '18px', cursor: 'pointer', padding: '4px 6px' }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveCadre} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '78vh', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Họ Và Tên (*):</label>
                  <input
                    type="text"
                    required
                    value={formCadre.name}
                    onChange={e => setFormCadre({ ...formCadre, name: e.target.value })}
                    placeholder="Nhập họ và tên"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Học Hàm / Học Vị:</label>
                  <select
                    value={formCadre.degree}
                    onChange={e => setFormCadre({ ...formCadre, degree: e.target.value })}
                    style={MODAL_FIELD_STYLE}
                  >
                    <option value="Tiến sĩ">Tiến sĩ</option>
                    <option value="Thạc sĩ">Thạc sĩ</option>
                    <option value="Cử nhân">Cử nhân</option>
                    <option value="Kỹ sư">Kỹ sư</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Chức Vụ Công Đoàn (*):</label>
                <input
                  type="text"
                  required
                  value={formCadre.role}
                  onChange={e => setFormCadre({ ...formCadre, role: e.target.value })}
                  placeholder="Nhập chức vụ công đoàn"
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div style={{ background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '8px', padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#182230' }}>
                    Thuộc Ban / Cơ Quan Lãnh Đạo (chọn một hoặc nhiều ban):
                  </span>
                  <span style={{ fontSize: '12px', color: '#52627A' }}>
                    Đã chọn: {(formCadre.board_ids || []).length} ban
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                  {boards.map(b => {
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
                          border: isChecked ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                          background: isChecked ? '#EEF4FB' : '#FFFFFF',
                          color: isChecked ? '#0B4F9C' : '#182230',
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
                          style={{ accentColor: '#0B4F9C', width: '15px', height: '15px', margin: 0, flexShrink: 0 }}
                        />
                        <span style={{ lineHeight: 1.3 }}>{b.name || b.TenToChuc}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Đơn Vị Chuyên Môn / Khoa:</label>
                  <input
                    type="text"
                    value={formCadre.unit}
                    onChange={e => setFormCadre({ ...formCadre, unit: e.target.value })}
                    placeholder="Nhập tên đơn vị công tác"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Thuộc Tổ Công Đoàn Cơ Sở:</label>
                  <select
                    value={formCadre.unit_id}
                    onChange={e => setFormCadre({ ...formCadre, unit_id: parseInt(e.target.value, 10) })}
                    style={MODAL_FIELD_STYLE}
                  >
                    {units.map(u => (
                      <option key={u.id || u.MaToCongDoan} value={u.id || u.MaToCongDoan}>
                        {u.name || u.TenToCongDoan}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Email Liên Hệ:</label>
                  <input
                    type="email"
                    value={formCadre.email}
                    onChange={e => setFormCadre({ ...formCadre, email: e.target.value })}
                    placeholder="email@tdmu.edu.vn"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Số Điện Thoại:</label>
                  <input
                    type="text"
                    value={formCadre.phone}
                    onChange={e => setFormCadre({ ...formCadre, phone: e.target.value })}
                    placeholder="09xx xxx xxx"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Ảnh Chân Dung Cán Bộ (Chọn từ máy tính):</label>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <label style={{
                    background: '#F8FAFC',
                    border: '1px solid #CBD3DE',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: '600',
                    color: '#182230',
                    cursor: uploadingPhoto ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    flexShrink: 0
                  }}>
                    <i className={uploadingPhoto ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-cloud-arrow-up'} />
                    <span>{uploadingPhoto ? 'Đang tải...' : 'Chọn ảnh từ máy'}</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} disabled={uploadingPhoto} style={{ display: 'none' }} />
                  </label>
                  <input
                    type="text"
                    value={formCadre.photo}
                    onChange={e => setFormCadre({ ...formCadre, photo: e.target.value })}
                    placeholder="URL ảnh hoặc chọn tệp..."
                    style={{ ...MODAL_FIELD_STYLE, flex: 1, fontSize: '12.5px' }}
                  />
                  {formCadre.photo && (
                    <img
                      width="36"
                      height="36"
                      src={formCadre.photo}
                      alt=""
                      style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '1px solid #CBD3DE', flexShrink: 0 }}
                      onError={e => { e.target.style.display = 'none'; }}
                    />
                  )}
                </div>
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Nhiệm Vụ Phân Công:</label>
                <textarea
                  rows="2"
                  value={formCadre.duties}
                  onChange={e => setFormCadre({ ...formCadre, duties: e.target.value })}
                  placeholder="Ghi chú phân công nhiệm vụ chi tiết..."
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setEditingCadre(null)}
                  style={{ padding: '8px 16px', border: '1px solid #CBD3DE', borderRadius: '6px', background: 'white', color: '#475569', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ padding: '8px 20px', border: 'none', borderRadius: '6px', background: '#0B4F9C', color: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  {saving ? 'Đang lưu...' : (editingCadre.id ? 'Cập Nhật Hồ Sơ' : 'Thêm Cán Bộ')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
