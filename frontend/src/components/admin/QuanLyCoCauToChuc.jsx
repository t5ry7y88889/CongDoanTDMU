import React, { useState, useEffect } from 'react';
import RowActionMenu from '../common/RowActionMenu';
import { notify, confirmAction } from '../../utils/dialog';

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

const MODAL_FIELD_STYLE = {
  width: '100%',
  padding: '8px 12px',
  border: '1px solid #CBD3DE',
  borderRadius: '6px',
  fontSize: '13px',
  color: '#182230',
  background: '#FFFFFF',
  boxSizing: 'border-box'
};

const MODAL_LABEL_STYLE = {
  fontSize: '12px',
  fontWeight: '600',
  color: '#475569',
  display: 'block',
  marginBottom: '4px'
};

export default function QuanLyCoCauToChuc() {
  const [cadres, setCadres] = useState([]);
  const [units, setUnits] = useState([]);
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'btv' | 'bch' | 'ubkt' | 'boards' | 'units'
  const [search, setSearch] = useState('');

  // Modal State
  const [editingCadre, setEditingCadre] = useState(null); // null = closed, {} = add, { id, ... } = edit
  const [editingUnit, setEditingUnit] = useState(null);   // null = closed, {} = add, { id, ... } = edit
  const [editingBoard, setEditingBoard] = useState(null); // null = closed, {} = add, { id, ... } = edit
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Form State: Cán Bộ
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

  // Form State: Ban
  const [formBoard, setFormBoard] = useState({
    name: '',
    tenure: 'Nhiệm kỳ 2023 - 2028',
    description: '',
    orderIndex: 1
  });

  // Form State: Tổ Công Đoàn / Công đoàn bộ phận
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

  const fetchOrgData = async () => {
    try {
      const res = await fetch('/api/org-full-tree').then(r => r.json());
      if (res.success && res.data) {
        setCadres(res.data.cadres || []);
        setUnits(res.data.units || []);
        setBoards(res.data.boards || []);
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu cơ cấu tổ chức:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadOrgData = () => {
    setLoading(true);
    return fetchOrgData();
  };

  useEffect(() => {
    const t = setTimeout(() => { fetchOrgData(); }, 0);
    return () => clearTimeout(t);
  }, []);

  // CADRE ACTIONS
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
        await loadOrgData();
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

  // ─── BOARD (BAN) ACTIONS ────────────────────────────────────────────────────
  const openAddBoardModal = () => {
    setFormBoard({
      name: '',
      tenure: 'Nhiệm kỳ 2023 - 2028',
      description: '',
      orderIndex: boards.length + 1
    });
    setEditingBoard({});
  };

  const openEditBoardModal = (b) => {
    setFormBoard({
      name: b.name || b.TenToChuc || '',
      tenure: b.tenure || b.NhiemKy || 'Nhiệm kỳ 2023 - 2028',
      description: b.description || b.MoTaChucNang || '',
      orderIndex: b.orderIndex !== undefined ? b.orderIndex : (b.ThuTuHienThi || 0)
    });
    setEditingBoard(b);
  };

  const handleSaveBoard = async (e) => {
    e.preventDefault();
    if (!formBoard.name.trim()) {
      notify('Vui lòng nhập Tên Ban / Bộ phận!');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(editingBoard && (editingBoard.id || editingBoard.MaToChuc));
      const boardId = editingBoard.id || editingBoard.MaToChuc;
      const url = isEdit ? `/api/organizations/${boardId}` : '/api/organizations';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formBoard)
      }).then(r => r.json());

      if (res.success) {
        notify(`${res.message || 'Đã lưu thông tin Ban thành công!'}`);
        setEditingBoard(null);
        await loadOrgData();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể lưu Ban'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBoard = async (id, name) => {
    if (!await confirmAction(`Bạn có chắc chắn muốn xóa "${name}" khỏi cơ cấu tổ chức? Các cán bộ thuộc Ban này sẽ được giữ lại nhưng không thuộc ban nào.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/organizations/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        notify('Đã xóa Ban thành công!');
        await loadOrgData();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa Ban'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  // UNIT (TỔ CÔNG ĐOÀN / CÔNG ĐOÀN BỘ PHẬN) ACTIONS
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
        await loadOrgData();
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
        await loadOrgData();
      } else {
        notify('Lỗi: ' + (res.error || 'Không thể xóa tổ công đoàn'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    }
  };

  // LỌC CÁN BỘ THEO BAN (Hỗ trợ đa ban N:N từ dbo.MEMBER_BOARDS)
  const belongsToBoard = (c, targetBoardId, nameKeyword) => {
    if (Number(c.board_id || c.MaToChuc) === targetBoardId) return true;
    if (Array.isArray(c.boards)) {
      return c.boards.some(b => {
        const bId = Number(b.boardId || b.MaToChuc || b.id);
        const bName = (b.boardName || b.name || '').toLowerCase();
        return bId === targetBoardId || (nameKeyword && bName.includes(nameKeyword));
      });
    }
    return false;
  };

  const countBTV = cadres.filter(c => {
    const r = (c.role || c.ChucVuCongDoan || '').toLowerCase();
    return r.includes('chủ tịch') || r.includes('thường vụ') || belongsToBoard(c, 1, 'thường vụ');
  }).length;

  const countBCH = cadres.filter(c => {
    const r = (c.role || c.ChucVuCongDoan || '').toLowerCase();
    return belongsToBoard(c, 1, 'chấp hành') || r.includes('bch') || r.includes('chấp hành') || r.includes('chủ tịch');
  }).length;

  const countUBKT = cadres.filter(c => {
    const r = (c.role || c.ChucVuCongDoan || '').toLowerCase();
    return belongsToBoard(c, 2, 'kiểm tra') || r.includes('ubkt') || r.includes('kiểm tra');
  }).length;

  const filteredCadres = cadres.filter(c => {
    const r = (c.role || c.ChucVuCongDoan || '').toLowerCase();
    const matchTab =
      filterTab === 'all' ? true :
      filterTab === 'btv' ? (r.includes('chủ tịch') || r.includes('thường vụ') || belongsToBoard(c, 1, 'thường vụ')) :
      filterTab === 'bch' ? (belongsToBoard(c, 1, 'chấp hành') || r.includes('bch') || r.includes('chấp hành') || r.includes('chủ tịch')) :
      filterTab === 'ubkt' ? (belongsToBoard(c, 2, 'kiểm tra') || r.includes('ubkt') || r.includes('kiểm tra')) : true;

    const q = search.trim().toLowerCase();
    const matchSearch = !q ? true :
      (c.name || c.HoVaTen || '').toLowerCase().includes(q) ||
      (c.role || c.ChucVuCongDoan || '').toLowerCase().includes(q) ||
      (c.unit || c.unit_name || c.ChucVuChuyenMon || '').toLowerCase().includes(q) ||
      (c.email || c.Email || '').toLowerCase().includes(q);

    return matchTab && matchSearch;
  });

  return (
    <div className="admin-page">
      <header className="admin-gazette-header">
        <div>
          <h1 style={{ fontSize: '21px', fontWeight: '700', color: '#182230', margin: '0 0 4px 0' }}>
            Quản Lý Cơ Cấu Tổ Chức &amp; Cán Bộ Công Đoàn
          </h1>
          <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>
            Quản trị Ban Thường vụ, Ban Chấp hành, Ủy ban Kiểm tra, các Ban chuyên đề và Tổ Công đoàn cơ sở.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={loadOrgData}
            className="action-btn studio-btn-secondary"
          >
            <i className="fa-solid fa-rotate" aria-hidden="true" /> Làm mới
          </button>
          {filterTab === 'boards' ? (
            <button
              type="button"
              onClick={openAddBoardModal}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm Ban mới
            </button>
          ) : filterTab === 'units' ? (
            <button
              type="button"
              onClick={openAddUnitModal}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm Tổ Công đoàn
            </button>
          ) : (
            <button
              type="button"
              onClick={openAddCadreModal}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-user-plus" aria-hidden="true" /> Thêm cán bộ
            </button>
          )}
        </div>
      </header>

      <div className="admin-ledger-strip" aria-label="Thống kê cơ cấu tổ chức">
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tổng số cán bộ</span>
          <span className="admin-ledger-value">{cadres.length}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Ban Thường vụ</span>
          <span className="admin-ledger-value">{countBTV}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Ban Chấp hành</span>
          <span className="admin-ledger-value">{countBCH}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Ủy ban Kiểm tra</span>
          <span className="admin-ledger-value">{countUBKT}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Các Ban chuyên đề</span>
          <span className="admin-ledger-value">{boards.length}</span>
        </div>
        <div className="admin-ledger-cell">
          <span className="admin-ledger-label">Tổ Công đoàn cơ sở</span>
          <span className="admin-ledger-value">{units.length}</span>
        </div>
      </div>

      {/* Thanh Bộ Lọc & Tìm Kiếm */}
      <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', padding: '16px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: `Tất cả (${cadres.length})` },
            { id: 'btv', label: `Ban Thường vụ (${countBTV})` },
            { id: 'bch', label: `Ban Chấp hành (${countBCH})` },
            { id: 'ubkt', label: `Ủy ban Kiểm tra (${countUBKT})` },
            { id: 'boards', label: `Các ban chuyên đề (${boards.length})` },
            { id: 'units', label: `Tổ Công đoàn cơ sở (${units.length})` }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              style={{
                padding: '6px 13px',
                borderRadius: '5px',
                fontSize: '13px',
                fontWeight: filterTab === tab.id ? '600' : '500',
                border: filterTab === tab.id ? '1px solid #0B4F9C' : '1px solid #E2E7EE',
                background: filterTab === tab.id ? '#0B4F9C' : '#FFF',
                color: filterTab === tab.id ? '#FFF' : '#475569',
                cursor: 'pointer',
                transition: 'background-color 0.14s ease, border-color 0.14s ease'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filterTab !== 'units' && filterTab !== 'boards' && (
          <div style={{ display: 'flex', alignItems: 'center', background: '#F8FAFC', border: '1px solid #CBD3DE', borderRadius: '8px', padding: '6px 12px', width: '300px', maxWidth: '100%' }}>
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" style={{ color: '#64748B', marginRight: '8px' }} />
            <input
              type="text"
              aria-label="Tìm cán bộ theo họ tên, chức vụ, đơn vị"
              placeholder="Tìm theo họ tên, chức vụ, đơn vị..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ border: 'none', background: 'transparent', width: '100%', fontSize: '13px', color: '#1E293B' }}
            />
            {search && (
              <button type="button" aria-label="Xóa từ khóa tìm kiếm" onClick={() => setSearch('')} style={{ border: 'none', background: 'transparent', color: '#64748B', cursor: 'pointer', padding: 0 }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── NỘI DUNG 1: BẢNG CÁN BỘ CÔNG ĐOÀN ───────────────────────────── */}
      {filterTab !== 'units' && filterTab !== 'boards' && (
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
      )}

      {/* NỘI DUNG 2: BẢNG CÁC BAN */}
      {filterTab === 'boards' && (
        <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #E2E7EE', overflowX: 'auto', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <div style={{ padding: '14px 20px', background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: '600', color: '#0B4F9C', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <i className="fa-solid fa-shield-halved" style={{ color: '#0B4F9C' }} />
              Danh sách các ban / hội đồng Công đoàn
            </div>
            <button
              type="button"
              onClick={openAddBoardModal}
              style={{ background: '#0B4F9C', color: 'white', border: 'none', padding: '7px 14px', borderRadius: '6px', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <i className="fa-solid fa-plus" /> Thêm Ban Mới
            </button>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', color: '#475569', fontWeight: '600' }}>
                <th style={{ padding: '14px 16px', width: '60px', textAlign: 'center' }}>STT</th>
                <th style={{ padding: '14px 16px', minWidth: '220px' }}>Tên Ban / Cơ Quan</th>
                <th style={{ padding: '14px 16px', width: '180px' }}>Nhiệm Kỳ</th>
                <th style={{ padding: '14px 16px', minWidth: '260px' }}>Chức Năng &amp; Quyền Hạn</th>
                <th style={{ padding: '14px 16px', width: '90px', textAlign: 'center' }}>Thứ Tự</th>
                <th style={{ padding: '14px 16px', width: '130px', textAlign: 'center' }}>Trạng Thái</th>
                <th style={{ padding: '14px 16px', width: '140px', textAlign: 'center' }}>Thao Tác</th>
              </tr>
            </thead>
            <tbody>
              {boards.map((b, index) => (
                <tr
                  key={b.id || b.MaToChuc}
                  style={{ borderBottom: '1px solid #F1F5F9', transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                  onMouseLeave={e => e.currentTarget.style.background = '#FFF'}
                >
                  <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '600', color: '#52627A' }}>
                    {index + 1}
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-shield-halved" style={{ color: '#0B4F9C' }} />
                      <strong style={{ color: '#0B4F9C', fontSize: '14px', fontWeight: '600' }}>{b.name || b.TenToChuc}</strong>
                    </div>
                  </td>
                  <td style={{ padding: '14px 16px', fontSize: '12.5px', color: '#475569' }}>
                    <span style={{ background: '#F1F5F9', padding: '3px 8px', borderRadius: '4px', fontWeight: '600' }}>
                      {b.tenure || b.NhiemKy || 'Nhiệm kỳ 2023 - 2028'}
                    </span>
                  </td>
                  <td style={{ padding: '14px 16px', fontSize: '12.5px', color: '#334155' }}>
                    {b.description || b.MoTaChucNang || 'Chức năng, quyền hạn theo Điều lệ Công đoàn.'}
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '600', color: '#0B4F9C' }}>
                    {b.orderIndex !== undefined ? b.orderIndex : (b.ThuTuHienThi || (index + 1))}
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                    <span style={{ background: '#DEF7EC', color: '#03543F', padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <i className="fa-solid fa-circle-check" /> Hoạt động
                    </span>
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                    <RowActionMenu
                      label={`Tác vụ ban ${b.name || b.TenToChuc}`}
                      items={[
                        {
                          label: 'Chỉnh sửa Ban',
                          icon: 'fa-solid fa-pen-to-square',
                          onClick: () => openEditBoardModal(b)
                        },
                        { divider: true },
                        {
                          label: 'Xóa Ban',
                          icon: 'fa-solid fa-trash',
                          danger: true,
                          onClick: () => handleDeleteBoard(b.id || b.MaToChuc, b.name || b.TenToChuc)
                        }
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* NỘI DUNG 3: BẢNG TỔ CÔNG ĐOÀN & CÔNG ĐOÀN BỘ PHẬN (2 CẤP) */}
      {filterTab === 'units' && (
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
      )}

      {/* MODAL THÊM / CHỈNH SỬA CÁN BỘ */}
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

      {/* MODAL THÊM / CHỈNH SỬA BAN */}
      {editingBoard && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '12px', width: '100%', maxWidth: '540px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
            <div style={{ padding: '16px 20px', background: '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: '600' }}>
                <i className="fa-solid fa-shield-halved me-2" aria-hidden="true" />
                {editingBoard.id ? `Chỉnh Sửa Ban: ${formBoard.name}` : 'Thêm Ban / Hội Đồng Mới'}
              </div>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setEditingBoard(null)} style={{ background: 'none', border: 'none', color: '#E2E7EE', fontSize: '18px', cursor: 'pointer', padding: '4px 6px' }}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveBoard} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Tên Ban / Cơ Quan (*):</label>
                  <input
                    type="text"
                    required
                    value={formBoard.name}
                    onChange={e => setFormBoard({ ...formBoard, name: e.target.value })}
                    placeholder="Nhập tên ban chuyên môn"
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
                <div>
                  <label style={MODAL_LABEL_STYLE}>Thứ Tự:</label>
                  <input
                    type="number"
                    value={formBoard.orderIndex}
                    onChange={e => setFormBoard({ ...formBoard, orderIndex: parseInt(e.target.value, 10) || 0 })}
                    style={MODAL_FIELD_STYLE}
                  />
                </div>
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Nhiệm Kỳ Hoạt Động:</label>
                <input
                  type="text"
                  value={formBoard.tenure}
                  onChange={e => setFormBoard({ ...formBoard, tenure: e.target.value })}
                  placeholder="Nhiệm kỳ 2023 - 2028"
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div>
                <label style={MODAL_LABEL_STYLE}>Chức Năng &amp; Quyền Hạn:</label>
                <textarea
                  rows="3"
                  value={formBoard.description}
                  onChange={e => setFormBoard({ ...formBoard, description: e.target.value })}
                  placeholder="Mô tả chức năng, quyền hạn hoạt động của Ban..."
                  style={MODAL_FIELD_STYLE}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setEditingBoard(null)}
                  style={{ padding: '8px 16px', border: '1px solid #CBD3DE', borderRadius: '6px', background: 'white', color: '#475569', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ padding: '8px 20px', border: 'none', borderRadius: '6px', background: '#0B4F9C', color: 'white', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  {saving ? 'Đang lưu...' : (editingBoard.id ? 'Lưu Thay Đổi' : 'Thêm Ban Mới')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL THÊM / CHỈNH SỬA TỔ CÔNG ĐOÀN & CÔNG ĐOÀN BỘ PHẬN (2 CẤP) */}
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
    </div>
  );
}
