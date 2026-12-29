import { useState, useImperativeHandle } from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import { notify, confirmAction } from '../../../utils/dialog';
import { MODAL_FIELD_STYLE, MODAL_LABEL_STYLE } from './orgShared';

const parseBanChapHanhBoPhan = (raw) => {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list.map((item) => ({
    hoTen: String(item?.hoTen || item?.ho_ten || item?.name || '').trim(),
    chucVu: String(item?.chucVu || item?.chuc_vu || item?.role || '').trim(),
    soDienThoai: String(item?.soDienThoai || item?.so_dien_thoai || item?.phone || '').trim()
  }));
};

const normalizeLoaiTo = (val) => {
  const s = String(val || '').trim().toUpperCase();
  return (s === 'CĐBP' || s === 'CDBP') ? 'CĐBP' : 'TCD';
};

export default function UnionBranchesTab({ ref, units, onReload }) {
  const [editingUnit, setEditingUnit] = useState(null);
  const [saving, setSaving] = useState(false);

  const [formUnit, setFormUnit] = useState({
    code: '',
    name: '',
    LoaiTo: 'TCD',
    DonViThanhPhan: '',
    leader: '',
    ToPho: '',
    email: '',
    phone: '',
    office: '',
    BanChapHanhBoPhan: []
  });

  const openAddUnitModal = () => {
    const nextNum = units.length + 1;
    setFormUnit({
      code: 'TCD_' + String(nextNum).padStart(2, '0'),
      name: '',
      LoaiTo: 'TCD',
      DonViThanhPhan: '',
      leader: '',
      ToPho: '',
      email: '',
      phone: '',
      office: '',
      BanChapHanhBoPhan: []
    });
    setEditingUnit({});
  };

  const openEditUnitModal = (u) => {
    setFormUnit({
      code: u.code || u.MaDinhDanh || '',
      name: u.name || u.TenToCongDoan || '',
      LoaiTo: normalizeLoaiTo(u.LoaiTo || u.loaiTo),
      DonViThanhPhan: u.DonViThanhPhan || u.donViThanhPhan || u.units || '',
      leader: u.leader || u.ToTruong || '',
      ToPho: u.ToPho || u.toPho || '',
      email: u.email || u.EmailLienHe || '',
      phone: u.phone || u.SoDienThoai || '',
      office: u.office || u.DiaChiVanPhong || '',
      BanChapHanhBoPhan: parseBanChapHanhBoPhan(u.BanChapHanhBoPhan)
    });
    setEditingUnit(u);
  };

  const handleAddBchMember = () => {
    setFormUnit(prev => ({
      ...prev,
      BanChapHanhBoPhan: [
        ...(prev.BanChapHanhBoPhan || []),
        { hoTen: '', chucVu: 'Ủy viên BCH', soDienThoai: '' }
      ]
    }));
  };

  const handleUpdateBchMember = (idx, field, value) => {
    setFormUnit(prev => ({
      ...prev,
      BanChapHanhBoPhan: (prev.BanChapHanhBoPhan || []).map((row, i) =>
        i === idx ? { ...row, [field]: value } : row
      )
    }));
  };

  const handleRemoveBchMember = (idx) => {
    setFormUnit(prev => ({
      ...prev,
      BanChapHanhBoPhan: (prev.BanChapHanhBoPhan || []).filter((_, i) => i !== idx)
    }));
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    if (!formUnit.name.trim()) {
      notify('Vui lòng nhập Tên Tổ Công Đoàn / Công đoàn bộ phận!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingUnit && (editingUnit.id || editingUnit.MaToCongDoan));
      const unitId = editingUnit.id || editingUnit.MaToCongDoan;
      const url = isEdit ? `/api/to-cong-doan/${unitId}` : '/api/to-cong-doan';
      const method = isEdit ? 'PUT' : 'POST';

      const cleanedBch = formUnit.LoaiTo === 'CĐBP'
        ? (formUnit.BanChapHanhBoPhan || [])
            .map(row => ({
              hoTen: String(row.hoTen || '').trim(),
              chucVu: String(row.chucVu || '').trim(),
              soDienThoai: String(row.soDienThoai || '').trim()
            }))
            .filter(row => row.hoTen || row.chucVu || row.soDienThoai)
        : [];

      const payload = {
        ...formUnit,
        LoaiTo: normalizeLoaiTo(formUnit.LoaiTo),
        DonViThanhPhan: String(formUnit.DonViThanhPhan || '').trim(),
        ToPho: String(formUnit.ToPho || '').trim(),
        BanChapHanhBoPhan: cleanedBch
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(r => r.json());

      if (res.success) {
        notify(`${res.message || 'Đã lưu thông tin đơn vị Công đoàn thành công!'}`);
        setEditingUnit(null);
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu Tổ Công đoàn'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUnit = async (id, name) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa "${name}"? Hành động này sẽ gỡ liên kết các đoàn viên thuộc tổ này.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/to-cong-doan/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        notify('Đã xóa Tổ Công đoàn thành công!');
        await onReload();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa tổ công đoàn'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  useImperativeHandle(ref, () => ({
    openAdd: openAddUnitModal
  }));

  return (
    <>
      <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', overflowX: 'auto', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
        <div style={{ padding: '14px 20px', background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontWeight: '600', color: '#0B4F9C', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-users-rectangle" style={{ color: '#0B4F9C' }} aria-hidden="true" />
            Danh sách Công đoàn bộ phận &amp; Tổ Công đoàn cơ sở
          </div>
          <button
            type="button"
            onClick={openAddUnitModal}
            style={{ background: '#0B4F9C', color: 'white', border: 'none', padding: '7px 14px', borderRadius: '6px', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm Tổ Công đoàn
          </button>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
          <thead>
            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', color: '#475569', fontWeight: '600' }}>
              <th style={{ padding: '14px 16px', width: '105px', textAlign: 'center' }}>Mã &amp; Cấp</th>
              <th style={{ padding: '14px 16px', minWidth: '240px' }}>Tên đơn vị &amp; Bộ phận thành phần</th>
              <th style={{ padding: '14px 16px', width: '240px' }}>Tổ trưởng / Tổ phó</th>
              <th style={{ padding: '14px 16px', width: '210px' }}>Email Liên Hệ</th>
              <th style={{ padding: '14px 16px', width: '150px' }}>Số Điện Thoại</th>
              <th style={{ padding: '14px 16px', width: '100px', textAlign: 'center' }}>Thao Tác</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u, index) => {
              const loaiTo = normalizeLoaiTo(u.LoaiTo || u.loaiTo);
              const isCdbp = loaiTo === 'CĐBP';
              const bchList = parseBanChapHanhBoPhan(u.BanChapHanhBoPhan);
              const toPho = u.ToPho || u.toPho || '';
              const donViThanhPhan = u.DonViThanhPhan || u.donViThanhPhan || u.units || '';

              return (
                <tr
                  key={u.id || u.MaToCongDoan || index}
                  style={{ borderBottom: '1px solid #F1F5F9', transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                  onMouseLeave={e => e.currentTarget.style.background = '#FFF'}
                >
                  <td style={{ padding: '14px 16px', textAlign: 'center', verticalAlign: 'top' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '600', color: '#0B4F9C', background: '#EEF4FB', padding: '2px 7px', borderRadius: '4px', fontSize: '12px', border: '1px solid #D4E3F5' }}>
                        {u.code || u.MaDinhDanh || `TCD_${String(index + 1).padStart(2, '0')}`}
                      </span>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '600',
                          background: isCdbp ? '#FEF3C7' : '#F1F5F9',
                          color: isCdbp ? '#9A4A12' : '#475569',
                          border: isCdbp ? '1px solid #FDE68A' : '1px solid #E2E7EE',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {isCdbp ? 'CĐBP' : 'Tổ CĐ'}
                      </span>
                    </div>
                  </td>
                  <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                    <div style={{ fontWeight: '600', color: '#182230', fontSize: '13.5px', lineHeight: 1.35 }}>
                      {u.name || u.TenToCongDoan}
                    </div>
                    {donViThanhPhan && (
                      <div style={{ fontSize: '12px', color: '#52627A', marginTop: '4px', lineHeight: 1.4 }}>
                        {donViThanhPhan}
                      </div>
                    )}
                    {isCdbp && bchList.length > 0 && (
                      <div style={{ fontSize: '12px', color: '#0B4F9C', marginTop: '4px', fontWeight: '600' }}>
                        BCH bộ phận: {bchList.length} ủy viên
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '14px 16px', color: '#182230', verticalAlign: 'top' }}>
                    <div style={{ fontWeight: '600', fontSize: '13px' }}>{u.leader || u.ToTruong || 'Ban Chấp Hành Tổ'}</div>
                    {toPho && (
                      <div style={{ fontSize: '12px', color: '#52627A', marginTop: '3px' }}>
                        Phó: {toPho}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '14px 16px', color: '#0B4F9C', fontSize: '12.5px', verticalAlign: 'top' }}>
                    <i className="fa-solid fa-envelope me-1" style={{ color: '#52627A' }} aria-hidden="true" /> {u.email || u.EmailLienHe || 'Chưa cập nhật'}
                  </td>
                  <td style={{ padding: '14px 16px', color: '#475569', fontSize: '12.5px', verticalAlign: 'top' }}>
                    <i className="fa-solid fa-phone me-1" style={{ color: '#15803D' }} aria-hidden="true" /> {u.phone || u.SoDienThoai || 'Chưa cập nhật'}
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'center', verticalAlign: 'top' }}>
                    <RowActionMenu
                      label={`Tác vụ tổ ${u.name || u.TenToCongDoan}`}
                      items={[
                        {
                          label: 'Chỉnh sửa đơn vị',
                          icon: 'fa-solid fa-pen-to-square',
                          onClick: () => openEditUnitModal(u)
                        },
                        { divider: true },
                        {
                          label: 'Xóa Tổ Công đoàn',
                          icon: 'fa-solid fa-trash',
                          danger: true,
                          onClick: () => handleDeleteUnit(u.id || u.MaToCongDoan, u.name || u.TenToCongDoan)
                        }
                      ]}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editingUnit && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '660px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
            <div style={{ padding: '16px 20px', background: '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: '600' }}>
                <i className="fa-solid fa-users-rectangle me-2" aria-hidden="true" />
                {editingUnit.id || editingUnit.MaToCongDoan ? `Cập Nhật Đơn Vị: ${formUnit.name}` : 'Thêm Tổ Công Đoàn / Công Đoàn Bộ Phận'}
              </div>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingUnit(null)} style={{ background: 'none', border: 'none', color: '#E2E7EE', fontSize: '18px', cursor: 'pointer', padding: '4px 6px' }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveUnit} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '78vh', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Mã Tổ (*):</label>
                  <input
                    type="text"
                    required
                    value={formUnit.code}
                    onChange={e => setFormUnit({ ...formUnit, code: e.target.value })}
                    placeholder="TCD_01"
                    style={{ ...MODAL_FIELD_STYLE, fontFamily: 'monospace' }}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Phân Loại Đơn Vị (*):</label>
                  <select
                    value={formUnit.LoaiTo}
                    onChange={e => setFormUnit({ ...formUnit, LoaiTo: e.target.value })}
                    style={MODAL_FIELD_STYLE}
                  >
                    <option value="TCD">Tổ Công đoàn trực thuộc</option>
                    <option value="CĐBP">Công đoàn bộ phận</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>
                  {formUnit.LoaiTo === 'CĐBP' ? 'Tên Công Đoàn Bộ Phận (*):' : 'Tên Tổ Công Đoàn (*):'}
                </label>
                <input
                  type="text"
                  required
                  value={formUnit.name}
                  onChange={e => setFormUnit({ ...formUnit, name: e.target.value })}
                  placeholder={formUnit.LoaiTo === 'CĐBP' ? 'Ví dụ: Công đoàn bộ phận Trường Kinh tế Tài chính' : 'Nhập tên tổ công đoàn'}
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Các khoa / phòng / bộ môn thành phần:</label>
                <input
                  type="text"
                  value={formUnit.DonViThanhPhan}
                  onChange={e => setFormUnit({ ...formUnit, DonViThanhPhan: e.target.value })}
                  placeholder="Liệt kê các khoa, phòng, trung tâm hoặc bộ môn thành phần..."
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>
                    {formUnit.LoaiTo === 'CĐBP' ? 'Chủ Tịch CĐBP / Người Phụ Trách:' : 'Tổ Trưởng / Người Phụ Trách:'}
                  </label>
                  <input
                    type="text"
                    value={formUnit.leader}
                    onChange={e => setFormUnit({ ...formUnit, leader: e.target.value })}
                    placeholder="Nhập họ và tên người phụ trách"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Tổ phó &amp; số điện thoại (nếu có):</label>
                  <input
                    type="text"
                    value={formUnit.ToPho}
                    onChange={e => setFormUnit({ ...formUnit, ToPho: e.target.value })}
                    placeholder="Ví dụ: Nguyễn Văn A (090x xxx xxx)"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Email Liên Hệ:</label>
                  <input
                    type="email"
                    value={formUnit.email}
                    onChange={e => setFormUnit({ ...formUnit, email: e.target.value })}
                    placeholder="tcd01@tdmu.edu.vn"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Số Điện Thoại:</label>
                  <input
                    type="text"
                    value={formUnit.phone}
                    onChange={e => setFormUnit({ ...formUnit, phone: e.target.value })}
                    placeholder="(0274) 3.815.184"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Văn Phòng / Địa Điểm Sinh Hoạt:</label>
                <input
                  type="text"
                  value={formUnit.office}
                  onChange={e => setFormUnit({ ...formUnit, office: e.target.value })}
                  placeholder="Phòng A1.204, Khu hiệu bộ TDMU"
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              {formUnit.LoaiTo === 'CĐBP' && (
                <div style={{ background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '8px', padding: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: '600', color: '#182230' }}>
                        Ban Chấp hành Công đoàn bộ phận
                      </div>
                      <div style={{ fontSize: '12px', color: '#52627A' }}>
                        Danh sách Chủ tịch, Phó Chủ tịch và các Ủy viên BCH bộ phận.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBchMember}
                      style={{
                        background: '#FFFFFF',
                        border: '1px solid #0B4F9C',
                        color: '#0B4F9C',
                        borderRadius: '6px',
                        padding: '6px 11px',
                        fontSize: '12px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true" />
                      <span>Thêm ủy viên</span>
                    </button>
                  </div>

                  {(formUnit.BanChapHanhBoPhan || []).length === 0 ? (
                    <div style={{ padding: '14px', textAlign: 'center', fontSize: '12.5px', color: '#52627A', background: '#FFFFFF', border: '1px dashed #CBD3DE', borderRadius: '6px' }}>
                      Chưa có ủy viên nào. Nhấn &ldquo;Thêm ủy viên&rdquo; để bổ sung Ban Chấp hành bộ phận.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {(formUnit.BanChapHanhBoPhan || []).map((member, idx) => (
                        <div
                          key={`bch-row-${idx}`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1.1fr) minmax(0, 0.9fr) auto',
                            gap: '8px',
                            alignItems: 'center',
                            background: '#FFFFFF',
                            border: '1px solid #E2E7EE',
                            borderRadius: '6px',
                            padding: '8px'
                          }}
                        >
                          <input
                            type="text"
                            aria-label={`Họ tên ủy viên ${idx + 1}`}
                            value={member.hoTen}
                            onChange={e => handleUpdateBchMember(idx, 'hoTen', e.target.value)}
                            placeholder="Họ và tên"
                            style={{ ...MODAL_FIELD_STYLE, padding: '6px 9px', fontSize: '12.5px' }}
                          />
                          <input
                            type="text"
                            aria-label={`Chức vụ ủy viên ${idx + 1}`}
                            value={member.chucVu}
                            onChange={e => handleUpdateBchMember(idx, 'chucVu', e.target.value)}
                            placeholder="Chức vụ"
                            style={{ ...MODAL_FIELD_STYLE, padding: '6px 9px', fontSize: '12.5px' }}
                          />
                          <input
                            type="text"
                            aria-label={`Số điện thoại ủy viên ${idx + 1}`}
                            value={member.soDienThoai}
                            onChange={e => handleUpdateBchMember(idx, 'soDienThoai', e.target.value)}
                            placeholder="Số điện thoại"
                            style={{ ...MODAL_FIELD_STYLE, padding: '6px 9px', fontSize: '12.5px' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveBchMember(idx)}
                            title="Xóa dòng"
                            aria-label={`Xóa dòng ủy viên ${idx + 1}`}
                            style={{
                              background: '#FFFFFF',
                              border: '1px solid #FECACA',
                              color: '#B91C1C',
                              borderRadius: '6px',
                              padding: '6px 9px',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            Xóa dòng
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setEditingUnit(null)}
                  style={{ padding: '8px 16px', border: '1px solid #CBD3DE', borderRadius: '6px', background: 'white', color: '#475569', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ padding: '8px 20px', border: 'none', borderRadius: '6px', background: '#0B4F9C', color: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  {saving ? 'Đang lưu...' : (editingUnit.id || editingUnit.MaToCongDoan ? 'Lưu Thay Đổi' : 'Thêm Đơn Vị Mới')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
