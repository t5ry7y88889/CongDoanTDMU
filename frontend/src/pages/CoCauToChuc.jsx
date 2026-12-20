import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CadreAvatar from '../components/CadreAvatar';

function normalizeVi(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

const CoCauToChuc = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState(tabParam || 'ban-thuong-vu');
  const [selectedCadre, setSelectedCadre] = useState(null);
  const [units, setUnits] = useState([]);
  const [unitSearch, setUnitSearch] = useState('');
  const [bchMembers, setBchMembers] = useState([]);
  const [btvMembers, setBtvMembers] = useState([]);
  const [ubktMembers, setUbktMembers] = useState([]);

  useEffect(() => {
    if (!tabParam) return;
    const t = setTimeout(() => setActiveTab(tabParam), 0);
    return () => clearTimeout(t);
  }, [tabParam]);

  useEffect(() => {
    if (!selectedCadre) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedCadre(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCadre]);

  useEffect(() => {
    let isMounted = true;
    fetch('/api/org-full-tree')
      .then((r) => r.json())
      .then((res) => {
        if (!isMounted) return;
        if (res && res.success && res.data) {
          const { cadres = [], units: rawUnits = [] } = res.data;

          if (Array.isArray(cadres) && cadres.length > 0) {
            const mappedCadres = cadres
              .filter((c) => {
                const email = String(c.email || c.Email || '').toLowerCase();
                return email !== 'cb9701@tdmu.edu.vn';
              })
              .map((c) => {
                const roleName = c.role || c.ChucVuCongDoan || 'Ủy viên';
                let tag = 'tag-executive';
                let tagText = roleName;
                if (roleName.includes('Chủ tịch') && !roleName.includes('Phó')) {
                  tag = 'tag-president';
                  tagText = 'Chủ tịch';
                } else if (roleName.includes('Phó Chủ tịch')) {
                  tag = 'tag-vice-president';
                  tagText = roleName.includes('UBKT') ? 'Phó Chủ tịch, Chủ nhiệm UBKT' : 'Phó Chủ tịch';
                } else if (roleName.includes('UBKT') || roleName.includes('Chủ nhiệm')) {
                  tag = 'tag-vice-president';
                }

                return {
                  id: c.id || c.MaNhanSu,
                  name: c.name || c.HoVaTen || c.HoTen || 'Cán bộ Công đoàn',
                  photo: c.photo || c.AvatarUrl || c.HinhAnh || '/images/default-avatar.svg',
                  title: roleName,
                  degree: c.degree || c.HocHamHocVi || c.HocVi || 'Cử nhân',
                  unit: c.unit_name || c.unit || c.ChucVuChuyenMon || c.ChucVuChinhQuyen || 'Công đoàn Trường ĐH Thủ Dầu Một',
                  email: c.email || c.Email || 'congdoan@tdmu.edu.vn',
                  duties: c.duties || c.NhiemVuPhanCong || 'Tham gia công tác phong trào và thực hiện các nhiệm vụ do Ban Thường vụ phân công.',
                  board_id: c.board_id || c.MaToChuc,
                  tag,
                  tagText
                };
              });

            // Only include actual executive/committee roles in BCH (exclude plain "Đoàn viên")
            const executiveOnly = mappedCadres.filter((c) => {
              const t = c.title || '';
              return !t.startsWith('Đoàn viên');
            });

            setBchMembers(executiveOnly.length > 0 ? executiveOnly : mappedCadres);

            const btv = executiveOnly.filter(
              (c) =>
                c.board_id === 1 ||
                (c.title && (c.title.includes('Chủ tịch') || c.title.includes('Thường vụ')))
            );
            setBtvMembers(btv.length > 0 ? btv : executiveOnly.slice(0, 3));

            const ubkt = executiveOnly.filter(
              (c) => c.board_id === 3 || (c.title && (c.title.includes('UBKT') || c.title.includes('Kiểm tra')))
            );
            setUbktMembers(ubkt.length > 0 ? ubkt : executiveOnly.slice(1, 4));
          }

          if (Array.isArray(rawUnits) && rawUnits.length > 0) {
            setUnits(rawUnits);
          }
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  const president = btvMembers.find((c) => c.title.includes('Chủ tịch') && !c.title.includes('Phó')) || btvMembers[0] || null;
  const standingOthers = president ? btvMembers.filter((c) => c.id !== president.id) : [];

  const filteredUnits = useMemo(() => {
    const q = normalizeVi(unitSearch.trim());
    if (!q) return units;
    return units.filter(
      (u) =>
        normalizeVi(u.code || u.MaDinhDanh).includes(q) ||
        normalizeVi(u.name || u.TenToCongDoan).includes(q) ||
        normalizeVi(u.leader || u.ToTruong).includes(q) ||
        normalizeVi(u.email || u.EmailLienHe).includes(q)
    );
  }, [units, unitSearch]);

  const renderGridCard = (c) => (
    <button
      key={c.id}
      type="button"
      className="cadre-grid-card"
      onClick={() => setSelectedCadre(c)}
    >
      <div className="d-flex align-items-start gap-3 min-w-0">
        <CadreAvatar photo={c.photo} name={c.name} role={c.title} size={52} />
        <div className="min-w-0 flex-grow-1">
          <span className={`cadre-role-tag ${c.tag} mb-1`}>{c.tagText}</span>
          <h3 className="fw-bold mb-1" style={{ fontSize: '15.5px', color: '#002855', lineHeight: 1.35 }}>
            {c.name}
          </h3>
          <div className="small text-truncate" style={{ color: '#334155' }}>
            {c.unit}
          </div>
        </div>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top w-100" style={{ fontSize: '12.5px' }}>
        <span style={{ color: '#475569' }} className="text-truncate">
          <i className="fa-regular fa-envelope me-1" aria-hidden="true" />
          {c.email}
        </span>
        <span className="fw-semibold" style={{ color: '#002855', whiteSpace: 'nowrap' }}>
          Xem phân công
        </span>
      </div>
    </button>
  );

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Cơ cấu tổ chức Công đoàn</span>
      </div>

      <div className="portal-surface p-3 p-md-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-3 mb-3">
          <h1 className="page-header-clean mb-0 flex-grow-1">Cơ cấu tổ chức Công đoàn TDMU</h1>
          <div className="d-flex flex-wrap gap-3" style={{ color: '#475569', fontSize: '13.5px', fontVariantNumeric: 'tabular-nums' }}>
            <span>Nhiệm kỳ 2023 - 2028</span>
            <span>{bchMembers.length} ủy viên</span>
            <span>{units.length} tổ cơ sở</span>
          </div>
        </div>

        <div className="doc-filter-bar mb-4" role="tablist" aria-label="Các ban và tổ công đoàn">
          {[
            { id: 'ban-thuong-vu', label: `Ban Thường vụ (${btvMembers.length})` },
            { id: 'ban-chap-hanh', label: `Ban Chấp hành (${bchMembers.length})` },
            { id: 'uy-ban-kiem-tra', label: `Ủy ban Kiểm tra (${ubktMembers.length})` },
            { id: '16-to-cong-doan', label: `Tổ Công đoàn cơ sở (${units.length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`doc-tab-btn ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'ban-thuong-vu' && (
          <div>
            <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: '#002855' }}>
              Ban Thường vụ Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
            </h2>
            <p className="small mb-4" style={{ color: '#475569', maxWidth: '70ch' }}>
              Ban Thường vụ trực tiếp điều hành các hoạt động giữa hai kỳ họp Ban Chấp hành và chỉ đạo hoạt động của các Tổ Công đoàn bộ phận.
            </p>

            {president && (
              <button
                type="button"
                className="cadre-president-card"
                onClick={() => setSelectedCadre(president)}
              >
                <div className="d-flex align-items-center gap-3 min-w-0">
                  <CadreAvatar photo={president.photo} name={president.name} role={president.title} size={76} />
                  <div className="min-w-0">
                    <span className={`cadre-role-tag ${president.tag} mb-1`}>{president.title}</span>
                    <h3 className="fw-bold mb-1" style={{ fontFamily: "'Merriweather', Georgia, serif", fontSize: '19px', color: '#002855' }}>
                      {president.name}
                    </h3>
                    <div className="small mb-1" style={{ color: '#334155' }}>
                      {president.degree} | {president.unit}
                    </div>
                    <div className="small" style={{ color: '#475569' }}>
                      <i className="fa-regular fa-envelope me-1" aria-hidden="true" />
                      {president.email}
                    </div>
                  </div>
                </div>
                <span className="btn-tdmu-outline flex-shrink-0">Xem hồ sơ</span>
              </button>
            )}

            {standingOthers.length > 0 && (
              <div className="cadre-grid-2">
                {standingOthers.map(renderGridCard)}
              </div>
            )}
          </div>
        )}

        {activeTab === 'ban-chap-hanh' && (
          <div>
            <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: '#002855' }}>
              Ban Chấp hành Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
            </h2>
            <p className="small mb-4" style={{ color: '#475569', maxWidth: '70ch' }}>
              Các ủy viên đại diện cho các khoa, viện và phòng chức năng, phụ trách các ban chuyên đề chăm lo quyền lợi đoàn viên.
            </p>
            <div className="cadre-grid-2">
              {bchMembers.map(renderGridCard)}
            </div>
          </div>
        )}

        {activeTab === 'uy-ban-kiem-tra' && (
          <div>
            <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: '#002855' }}>
              Ủy ban Kiểm tra Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
            </h2>
            <p className="small mb-4" style={{ color: '#475569', maxWidth: '70ch' }}>
              Giám sát thu chi tài chính công đoàn, giải quyết kiến nghị và kiểm tra việc chấp hành Điều lệ Công đoàn Việt Nam.
            </p>
            <div className="cadre-grid-2">
              {ubktMembers.map(renderGridCard)}
            </div>
          </div>
        )}

        {activeTab === '16-to-cong-doan' && (
          <div>
            <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
              <div>
                <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: '#002855' }}>
                  Mạng lưới các Tổ Công đoàn cơ sở trực thuộc
                </h2>
                <p className="small mb-0" style={{ color: '#475569' }}>
                  Tra cứu Tổ Công đoàn tại các Khoa, Viện, Trung tâm và Phòng ban chức năng.
                </p>
              </div>
              <div style={{ minWidth: '260px' }}>
                <label htmlFor="unitFilterInput" className="visually-hidden">
                  Tìm Tổ Công đoàn, tổ trưởng
                </label>
                <input
                  id="unitFilterInput"
                  type="search"
                  className="form-control form-control-sm"
                  style={{ minHeight: '38px', borderColor: '#CBD5E1', borderRadius: '6px' }}
                  placeholder="Tìm tên tổ, mã tổ, tổ trưởng..."
                  value={unitSearch}
                  onChange={(e) => setUnitSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr style={{ fontSize: '13.5px' }}>
                    <th style={{ width: '96px' }}>Mã tổ</th>
                    <th>Tên Tổ Công đoàn cơ sở</th>
                    <th style={{ width: '240px' }}>Tổ trưởng / Đại diện</th>
                    <th style={{ width: '240px' }}>Email liên hệ</th>
                  </tr>
                </thead>
                <tbody style={{ fontSize: '13.5px' }}>
                  {filteredUnits.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center py-4" style={{ color: '#475569' }}>
                        Không tìm thấy Tổ Công đoàn khớp từ khóa.
                      </td>
                    </tr>
                  ) : (
                    filteredUnits.map((u, i) => (
                      <tr key={u.id || i}>
                        <td className="fw-bold" style={{ color: '#002855', fontVariantNumeric: 'tabular-nums' }}>
                          {u.code || u.MaDinhDanh || `TCD${String(i + 1).padStart(2, '0')}`}
                        </td>
                        <td><strong>{u.name || u.TenToCongDoan}</strong></td>
                        <td>{u.leader || u.ToTruong || 'Ban Chấp hành Tổ'}</td>
                        <td style={{ color: '#334155' }}>
                          <a href={`mailto:${u.email || u.EmailLienHe || 'congdoan@tdmu.edu.vn'}`} className="text-decoration-none">
                            {u.email || u.EmailLienHe || 'congdoan@tdmu.edu.vn'}
                          </a>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {selectedCadre && (
        <div className="tdmu-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cadreModalTitle">
          <button
            type="button"
            className="tdmu-modal-scrim"
            aria-label="Đóng hồ sơ cán bộ"
            onClick={() => setSelectedCadre(null)}
          />
          <div className="tdmu-modal-dialog" style={{ maxWidth: '500px' }}>
            <div className="profile-modal-header d-flex justify-content-between align-items-center">
              <h2 id="cadreModalTitle" className="fw-bold mb-0 text-white" style={{ fontSize: '15px' }}>
                Hồ sơ cán bộ Công đoàn TDMU
              </h2>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Đóng"
                onClick={() => setSelectedCadre(null)}
              />
            </div>
            <div className="p-4" style={{ background: '#F8F7F4' }}>
              <div className="text-center mb-3">
                <div className="d-flex justify-content-center">
                  <CadreAvatar photo={selectedCadre.photo} name={selectedCadre.name} role={selectedCadre.title} size={84} />
                </div>
                <h3 className="fw-bold mt-3 mb-1" style={{ color: '#002855', fontSize: '18px' }}>
                  {selectedCadre.name}
                </h3>
                <span className={`cadre-role-tag ${selectedCadre.tag}`}>{selectedCadre.title}</span>
              </div>

              <div className="bg-white p-3 rounded border">
                <div className="profile-info-row">
                  <span className="profile-info-label">Học hàm / Học vị</span>
                  <span className="profile-info-val">{selectedCadre.degree}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">Đơn vị công tác</span>
                  <span className="profile-info-val">{selectedCadre.unit}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">Email công vụ</span>
                  <span className="profile-info-val fw-bold" style={{ color: '#002855' }}>{selectedCadre.email}</span>
                </div>
                <div className="profile-info-row border-bottom-0">
                  <span className="profile-info-label">Phân công nhiệm vụ</span>
                  <span className="profile-info-val" style={{ color: '#334155' }}>{selectedCadre.duties}</span>
                </div>
              </div>
            </div>
            <div className="px-4 py-2 bg-white border-top text-end">
              <button type="button" className="btn-tdmu-outline" onClick={() => setSelectedCadre(null)}>
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoCauToChuc;
