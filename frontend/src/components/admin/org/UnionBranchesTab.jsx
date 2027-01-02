import { useState, useImperativeHandle } from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import {
  AdminModal,
  AdminLoadingState,
  AdminEmptyState,
  AdminStatusBadge
} from '../common';
import { notify, confirmAction } from '../../../utils/dialog';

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

export default function UnionBranchesTab({ ref, units, allUnitsCount, loading = false, onReload }) {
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
    const nextNum = (allUnitsCount ?? units.length) + 1;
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
    setFormUnit((prev) => ({
      ...prev,
      BanChapHanhBoPhan: [
        ...(prev.BanChapHanhBoPhan || []),
        { hoTen: '', chucVu: 'Ủy viên BCH', soDienThoai: '' }
      ]
    }));
  };

  const handleUpdateBchMember = (idx, field, value) => {
    setFormUnit((prev) => ({
      ...prev,
      BanChapHanhBoPhan: (prev.BanChapHanhBoPhan || []).map((row, i) =>
        i === idx ? { ...row, [field]: value } : row
      )
    }));
  };

  const handleRemoveBchMember = (idx) => {
    setFormUnit((prev) => ({
      ...prev,
      BanChapHanhBoPhan: (prev.BanChapHanhBoPhan || []).filter((_, i) => i !== idx)
    }));
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    if (!formUnit.name.trim()) {
      notify('Vui lòng nhập tên Tổ Công đoàn hoặc Công đoàn bộ phận!');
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
            .map((row) => ({
              hoTen: String(row.hoTen || '').trim(),
              chucVu: String(row.chucVu || '').trim(),
              soDienThoai: String(row.soDienThoai || '').trim()
            }))
            .filter((row) => row.hoTen || row.chucVu || row.soDienThoai)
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
      }).then((r) => r.json());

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
      const res = await fetch(`/api/to-cong-doan/${id}`, { method: 'DELETE' }).then((r) => r.json());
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

  const isEditMode = Boolean(editingUnit && (editingUnit.id || editingUnit.MaToCongDoan));

  return (
    <>
      <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', overflowX: 'auto' }}>
        <div style={{ padding: '14px 18px', background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-users-rectangle" style={{ color: '#154E8A' }} aria-hidden="true" />
            <span>Danh sách Công đoàn bộ phận và Tổ Công đoàn cơ sở</span>
          </div>
          <span style={{ fontSize: '12px', color: '#526277', fontVariantNumeric: 'tabular-nums' }}>
            Hiển thị {units.length} đơn vị
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '20px' }}>
            <AdminLoadingState message="Đang tải danh sách Tổ Công đoàn cơ sở..." rows={5} />
          </div>
        ) : units.length === 0 ? (
          <div style={{ padding: '20px' }}>
            <AdminEmptyState
              title="Không tìm thấy Tổ Công đoàn nào"
              description="Chưa có đơn vị nào phù hợp với cấp đơn vị hoặc từ khóa tìm kiếm hiện tại."
              actionLabel={(allUnitsCount ?? 0) === 0 ? 'Thêm Tổ Công đoàn' : undefined}
              onAction={(allUnitsCount ?? 0) === 0 ? openAddUnitModal : undefined}
            />
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: '600' }}>
                <th style={{ padding: '12px 16px', width: '110px', textAlign: 'center' }}>Mã và cấp</th>
                <th style={{ padding: '12px 16px', minWidth: '240px' }}>Tên đơn vị và bộ phận thành phần</th>
                <th style={{ padding: '12px 16px', width: '230px' }}>Tổ trưởng / Tổ phó</th>
                <th style={{ padding: '12px 16px', width: '210px' }}>Email liên hệ</th>
                <th style={{ padding: '12px 16px', width: '150px' }}>Số điện thoại</th>
                <th style={{ padding: '12px 16px', width: '90px', textAlign: 'center' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u, index) => {
                const loaiTo = normalizeLoaiTo(u.LoaiTo || u.loaiTo);
                const isCdbp = loaiTo === 'CĐBP';
                const bchList = parseBanChapHanhBoPhan(u.BanChapHanhBoPhan);
                const toPho = u.ToPho || u.toPho || '';
                const donViThanhPhan = u.DonViThanhPhan || u.donViThanhPhan || u.units || '';
                const rawMemberCount = u.TongDoanVien ?? u.member_count ?? u.members;
                const memberCount = rawMemberCount !== undefined && rawMemberCount !== null && rawMemberCount !== ''
                  ? Number(rawMemberCount)
                  : null;

                return (
                  <tr
                    key={u.id || u.MaToCongDoan || index}
                    style={{ borderBottom: '1px solid #DCE6F2', transition: 'background 0.12s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#F4F7FB'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; }}
                  >
                    <td style={{ padding: '13px 16px', textAlign: 'center', verticalAlign: 'top' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '600', color: '#154E8A', background: '#EAF2FB', padding: '2px 7px', borderRadius: '4px', fontSize: '12px', border: '1px solid #BFDBFE' }}>
                          {u.code || u.MaDinhDanh || `TCD_${String(index + 1).padStart(2, '0')}`}
                        </span>
                        <AdminStatusBadge tone={isCdbp ? 'info' : 'neutral'}>
                          {isCdbp ? 'CĐBP' : 'Tổ CĐ'}
                        </AdminStatusBadge>
                      </div>
                    </td>
                    <td style={{ padding: '13px 16px', verticalAlign: 'top' }}>
                      <div style={{ fontWeight: '600', color: '#1E293B', fontSize: '13.5px', lineHeight: 1.35 }}>
                        {u.name || u.TenToCongDoan}
                      </div>
                      {donViThanhPhan && (
                        <div style={{ fontSize: '12px', color: '#526277', marginTop: '4px', lineHeight: 1.4 }}>
                          {donViThanhPhan}
                        </div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '5px' }}>
                        {Number.isFinite(memberCount) && memberCount > 0 && (
                          <AdminStatusBadge tone="success">
                            {memberCount} đoàn viên
                          </AdminStatusBadge>
                        )}
                        {isCdbp && bchList.length > 0 && (
                          <span style={{ fontSize: '12px', color: '#154E8A', fontWeight: '600' }}>
                            BCH bộ phận: {bchList.length} ủy viên
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '13px 16px', color: '#1E293B', verticalAlign: 'top' }}>
                      <div style={{ fontWeight: '600', fontSize: '13px' }}>{u.leader || u.ToTruong || 'Ban Chấp hành Tổ'}</div>
                      {toPho && (
                        <div style={{ fontSize: '12px', color: '#526277', marginTop: '3px' }}>
                          Phó: {toPho}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '13px 16px', color: '#154E8A', fontSize: '12.5px', verticalAlign: 'top' }}>
                      <i className="fa-solid fa-envelope me-1" style={{ color: '#526277' }} aria-hidden="true" />
                      <span>{u.email || u.EmailLienHe || 'Chưa cập nhật'}</span>
                    </td>
                    <td style={{ padding: '13px 16px', color: '#475569', fontSize: '12.5px', verticalAlign: 'top', fontVariantNumeric: 'tabular-nums' }}>
                      <i className="fa-solid fa-phone me-1" style={{ color: '#15803D' }} aria-hidden="true" />
                      <span>{u.phone || u.SoDienThoai || 'Chưa cập nhật'}</span>
                    </td>
                    <td style={{ padding: '13px 16px', textAlign: 'center', verticalAlign: 'top' }}>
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
        )}
      </div>

      <AdminModal
        isOpen={Boolean(editingUnit)}
        onClose={() => setEditingUnit(null)}
        title={isEditMode ? `Cập nhật đơn vị: ${formUnit.name}` : 'Thêm Tổ Công đoàn / Công đoàn bộ phận'}
        subtitle="Cập nhật mã định danh, cấp tổ chức, người phụ trách và danh sách BCH bộ phận."
        width={680}
        footer={(
          <>
            <button type="button" onClick={() => setEditingUnit(null)} className="admin-btn admin-btn--secondary">
              Hủy bỏ
            </button>
            <button type="submit" form="unit-editor-form" disabled={saving} className="admin-btn admin-btn--primary">
              {saving ? 'Đang lưu...' : (isEditMode ? 'Lưu thay đổi' : 'Thêm đơn vị mới')}
            </button>
          </>
        )}
      >
        <form id="unit-editor-form" onSubmit={handleSaveUnit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="unit-code" className="admin-label">Mã tổ (*)</label>
              <input
                id="unit-code"
                type="text"
                required
                value={formUnit.code}
                onChange={(e) => setFormUnit({ ...formUnit, code: e.target.value })}
                placeholder="TCD_01"
                className="admin-input"
                style={{ fontFamily: 'var(--font-mono)' }}
              />
            </div>
            <div className="admin-field">
              <label htmlFor="unit-type" className="admin-label">Phân loại đơn vị (*)</label>
              <select
                id="unit-type"
                value={formUnit.LoaiTo}
                onChange={(e) => setFormUnit({ ...formUnit, LoaiTo: e.target.value })}
                className="admin-select"
              >
                <option value="TCD">Tổ Công đoàn trực thuộc</option>
                <option value="CĐBP">Công đoàn bộ phận</option>
              </select>
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="unit-name" className="admin-label">
              {formUnit.LoaiTo === 'CĐBP' ? 'Tên Công đoàn bộ phận (*)' : 'Tên Tổ Công đoàn (*)'}
            </label>
            <input
              id="unit-name"
              type="text"
              required
              value={formUnit.name}
              onChange={(e) => setFormUnit({ ...formUnit, name: e.target.value })}
              placeholder={formUnit.LoaiTo === 'CĐBP' ? 'Ví dụ: Công đoàn bộ phận Trường Kinh tế Tài chính' : 'Nhập tên Tổ Công đoàn'}
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="unit-components" className="admin-label">Các khoa / phòng / bộ môn thành phần</label>
            <input
              id="unit-components"
              type="text"
              value={formUnit.DonViThanhPhan}
              onChange={(e) => setFormUnit({ ...formUnit, DonViThanhPhan: e.target.value })}
              placeholder="Liệt kê các khoa, phòng, trung tâm hoặc bộ môn thành phần..."
              className="admin-input"
            />
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="unit-leader" className="admin-label">
                {formUnit.LoaiTo === 'CĐBP' ? 'Chủ tịch CĐBP / Người phụ trách' : 'Tổ trưởng / Người phụ trách'}
              </label>
              <input
                id="unit-leader"
                type="text"
                value={formUnit.leader}
                onChange={(e) => setFormUnit({ ...formUnit, leader: e.target.value })}
                placeholder="Nhập họ và tên người phụ trách"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="unit-deputy" className="admin-label">Tổ phó và số điện thoại (nếu có)</label>
              <input
                id="unit-deputy"
                type="text"
                value={formUnit.ToPho}
                onChange={(e) => setFormUnit({ ...formUnit, ToPho: e.target.value })}
                placeholder="Ví dụ: Nguyễn Văn A (090x xxx xxx)"
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label htmlFor="unit-email" className="admin-label">Email liên hệ</label>
              <input
                id="unit-email"
                type="email"
                value={formUnit.email}
                onChange={(e) => setFormUnit({ ...formUnit, email: e.target.value })}
                placeholder="tcd01@tdmu.edu.vn"
                className="admin-input"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="unit-phone" className="admin-label">Số điện thoại</label>
              <input
                id="unit-phone"
                type="text"
                value={formUnit.phone}
                onChange={(e) => setFormUnit({ ...formUnit, phone: e.target.value })}
                placeholder="(0274) 3.815.184"
                className="admin-input"
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="unit-office" className="admin-label">Văn phòng / địa điểm sinh hoạt</label>
            <input
              id="unit-office"
              type="text"
              value={formUnit.office}
              onChange={(e) => setFormUnit({ ...formUnit, office: e.target.value })}
              placeholder="Ví dụ: Phòng A1.204, Khu hiệu bộ TDMU"
              className="admin-input"
            />
          </div>

          {formUnit.LoaiTo === 'CĐBP' && (
            <div style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '600', color: '#1E293B' }}>
                    Ban Chấp hành Công đoàn bộ phận
                  </div>
                  <div style={{ fontSize: '12px', color: '#526277' }}>
                    Danh sách Chủ tịch, Phó Chủ tịch và các Ủy viên BCH bộ phận.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddBchMember}
                  className="admin-btn admin-btn--secondary admin-btn--sm"
                >
                  <i className="fa-solid fa-plus" aria-hidden="true" />
                  <span>Thêm ủy viên</span>
                </button>
              </div>

              {(formUnit.BanChapHanhBoPhan || []).length === 0 ? (
                <div style={{ padding: '14px', textAlign: 'center', fontSize: '12.5px', color: '#526277', background: '#FFFFFF', border: '1px dashed #94A3B8', borderRadius: '6px' }}>
                  Chưa có ủy viên nào. Nhấn &ldquo;Thêm ủy viên&rdquo; để bổ sung Ban Chấp hành bộ phận.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(formUnit.BanChapHanhBoPhan || []).map((member, idx) => (
                    <div
                      key={`bch-row-${idx}`}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                        gap: '8px',
                        alignItems: 'center',
                        background: '#FFFFFF',
                        border: '1px solid #DCE6F2',
                        borderRadius: '6px',
                        padding: '8px'
                      }}
                    >
                      <input
                        type="text"
                        aria-label={`Họ tên ủy viên ${idx + 1}`}
                        value={member.hoTen}
                        onChange={(e) => handleUpdateBchMember(idx, 'hoTen', e.target.value)}
                        placeholder="Họ và tên"
                        className="admin-input"
                        style={{ minHeight: '34px', padding: '6px 9px', fontSize: '12.5px' }}
                      />
                      <input
                        type="text"
                        aria-label={`Chức vụ ủy viên ${idx + 1}`}
                        value={member.chucVu}
                        onChange={(e) => handleUpdateBchMember(idx, 'chucVu', e.target.value)}
                        placeholder="Chức vụ"
                        className="admin-input"
                        style={{ minHeight: '34px', padding: '6px 9px', fontSize: '12.5px' }}
                      />
                      <input
                        type="text"
                        aria-label={`Số điện thoại ủy viên ${idx + 1}`}
                        value={member.soDienThoai}
                        onChange={(e) => handleUpdateBchMember(idx, 'soDienThoai', e.target.value)}
                        placeholder="Số điện thoại"
                        className="admin-input"
                        style={{ minHeight: '34px', padding: '6px 9px', fontSize: '12.5px' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveBchMember(idx)}
                        title="Xóa dòng"
                        aria-label={`Xóa dòng ủy viên ${idx + 1}`}
                        className="admin-btn admin-btn--danger admin-btn--sm"
                        style={{ minHeight: '34px', justifyContent: 'center' }}
                      >
                        Xóa dòng
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>
      </AdminModal>
    </>
  );
}
