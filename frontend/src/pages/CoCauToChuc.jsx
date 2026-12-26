import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import CadreAvatar from '../components/CadreAvatar';
import SubpageHeader from '../components/SubpageHeader';

function normalizeVi(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function isCdbpUnit(u) {
  const loai = String(u.LoaiTo || u.loaiTo || u.type || '').toUpperCase();
  const name = String(u.name || u.TenToCongDoan || '').toUpperCase();
  const code = String(u.code || u.MaDinhDanh || '').toUpperCase();
  return (
    loai === 'CĐBP' ||
    loai === 'CDBP' ||
    name.includes('CĐBP') ||
    name.includes('CÔNG ĐOÀN BỘ PHẬN') ||
    code.startsWith('CDBP')
  );
}

function formatTelHref(phone) {
  return String(phone || '').replace(/[^0-9+]/g, '');
}

function hasBoardMembership(cadre, targetBoardId) {
  if (Number(cadre.board_id) === targetBoardId) return true;
  if (Array.isArray(cadre.boards)) {
    return cadre.boards.some((b) => Number(b.boardId || b.MaToChuc) === targetBoardId);
  }
  return false;
}

function isPureUbktOnly(cadre) {
  const t = (cadre.title || '').toLowerCase();
  const hasExecutiveRole =
    t.includes('chủ tịch') ||
    t.includes('thường vụ') ||
    t.includes('ban chấp hành') ||
    t.includes('bch');
  if (hasExecutiveRole) return false;
  if (hasBoardMembership(cadre, 1) || hasBoardMembership(cadre, 2)) return false;
  return hasBoardMembership(cadre, 3) || t.includes('ubkt') || t.includes('kiểm tra');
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
                  boards: Array.isArray(c.boards) ? c.boards : [],
                  tag,
                  tagText
                };
              });

            // Only include actual executive/committee roles (exclude plain "Đoàn viên")
            const executiveOnly = mappedCadres.filter((c) => {
              const t = c.title || '';
              return !t.startsWith('Đoàn viên');
            });

            // BCH = 13 members (BTV + UV BCH), excluding pure UV UBKT (board_id === 3 only)
            const bch = executiveOnly.filter((c) => !isPureUbktOnly(c));
            setBchMembers(bch.length > 0 ? bch : executiveOnly);

            const btv = executiveOnly.filter(
              (c) =>
                hasBoardMembership(c, 1) ||
                (c.title && (c.title.includes('Chủ tịch') || c.title.includes('Thường vụ')))
            );
            setBtvMembers(btv.length > 0 ? btv : bch.slice(0, 3));

            const ubkt = executiveOnly.filter(
              (c) =>
                hasBoardMembership(c, 3) ||
                (c.title && (c.title.includes('UBKT') || c.title.includes('Kiểm tra')))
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

  const cdbpTotal = useMemo(() => units.filter(isCdbpUnit).length, [units]);
  const toCdTotal = units.length - cdbpTotal;

  const filteredUnits = useMemo(() => {
    const q = normalizeVi(unitSearch.trim());
    if (!q) return units;
    return units.filter((u) => {
      const bchList = Array.isArray(u.BanChapHanhBoPhan) ? u.BanChapHanhBoPhan : [];
      const bchMatch = bchList.some(
        (m) =>
          normalizeVi(m.hoTen || m.HoTen || m.name).includes(q) ||
          normalizeVi(m.chucVu || m.ChucVu || m.role).includes(q) ||
          normalizeVi(m.soDienThoai || m.SoDienThoai || m.phone).includes(q)
      );
      return (
        bchMatch ||
        normalizeVi(u.code || u.MaDinhDanh).includes(q) ||
        normalizeVi(u.name || u.TenToCongDoan).includes(q) ||
        normalizeVi(u.units || u.DonViThanhPhan || u.KhoiTrucThuoc).includes(q) ||
        normalizeVi(u.leader || u.ToTruong).includes(q) ||
        normalizeVi(u.ToPho || u.deputy).includes(q) ||
        normalizeVi(u.phone || u.SoDienThoai).includes(q) ||
        normalizeVi(u.email || u.EmailLienHe).includes(q)
      );
    });
  }, [units, unitSearch]);

  const filteredCdbpUnits = useMemo(() => filteredUnits.filter(isCdbpUnit), [filteredUnits]);
  const filteredToCdUnits = useMemo(() => filteredUnits.filter((u) => !isCdbpUnit(u)), [filteredUnits]);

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
          <h3 className="fw-bold mb-1" style={{ fontSize: '15.5px', color: 'var(--ink-primary)', lineHeight: 1.35 }}>
            {c.name}
          </h3>
          <div className="small text-truncate" style={{ color: 'var(--ink-secondary)' }}>
            {c.unit}
          </div>
        </div>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top w-100" style={{ fontSize: '12.5px', borderColor: 'var(--line-subtle)' }}>
        <span style={{ color: 'var(--ink-secondary)' }} className="text-truncate">
          <i className="fa-regular fa-envelope me-1" aria-hidden="true" />
          {c.email}
        </span>
        <span className="fw-semibold" style={{ color: 'var(--tdmu-blue)', whiteSpace: 'nowrap' }}>
          Xem phân công
        </span>
      </div>
    </button>
  );

  return (
    <>
      <SubpageHeader
        breadcrumbs={[{ label: 'Cơ cấu tổ chức' }]}
        title="Cơ cấu tổ chức Công đoàn TDMU"
        description="Ban Thường vụ, Ban Chấp hành, Ủy ban Kiểm tra và mạng lưới Công đoàn cơ sở khóa X."
        rightSlot={
          <div
            className="d-flex flex-wrap gap-3"
            style={{ color: 'var(--ink-secondary)', fontSize: '13.5px', fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}
          >
            <span>Nhiệm kỳ 2023 - 2028</span>
            <span>{bchMembers.length} Ủy viên BCH</span>
            <span>
              {cdbpTotal > 0 ? `${cdbpTotal} CĐBP · ${toCdTotal} Tổ CĐ` : `${units.length} đơn vị cơ sở`}
            </span>
          </div>
        }
      />

      <div className="subpage-content">
        <div className="container">
          <div className="doc-filter-bar mb-4" role="tablist" aria-label="Các ban và tổ công đoàn">
            {[
              { id: 'ban-thuong-vu', label: `Ban Thường vụ (${btvMembers.length})` },
              { id: 'ban-chap-hanh', label: `Ban Chấp hành (${bchMembers.length})` },
              { id: 'uy-ban-kiem-tra', label: `Ủy ban Kiểm tra (${ubktMembers.length})` },
              { id: '16-to-cong-doan', label: `Công đoàn bộ phận & Tổ CĐ (${units.length})` }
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
              <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: 'var(--ink-primary)' }}>
                Ban Thường vụ Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
              </h2>
              <p className="small mb-4" style={{ color: 'var(--ink-secondary)', maxWidth: '70ch' }}>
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
                      <h3 className="fw-bold mb-1" style={{ fontFamily: "'Be Vietnam Pro', sans-serif", fontSize: '19px', color: 'var(--ink-primary)' }}>
                        {president.name}
                      </h3>
                      <div className="small mb-1" style={{ color: 'var(--ink-secondary)' }}>
                        {president.degree} | {president.unit}
                      </div>
                      <div className="small" style={{ color: 'var(--tdmu-blue)' }}>
                        <i className="fa-regular fa-envelope me-1" aria-hidden="true" />
                        {president.email}
                      </div>
                    </div>
                  </div>
                  <div className="cadre-president-duties d-flex flex-column gap-2">
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Phân công nhiệm vụ
                    </span>
                    <p className="mb-0" style={{ fontSize: '13.5px', lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
                      {president.duties}
                    </p>
                    <span className="btn-tdmu-outline align-self-start">Xem hồ sơ</span>
                  </div>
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
              <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: 'var(--ink-primary)' }}>
                Ban Chấp hành Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
              </h2>
              <p className="small mb-4" style={{ color: 'var(--ink-secondary)', maxWidth: '70ch' }}>
                Các ủy viên đại diện cho các khoa, viện và phòng chức năng, phụ trách các ban chuyên đề chăm lo quyền lợi đoàn viên.
              </p>
              <div className="cadre-grid-2">
                {bchMembers.map(renderGridCard)}
              </div>
            </div>
          )}

          {activeTab === 'uy-ban-kiem-tra' && (
            <div>
              <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: 'var(--ink-primary)' }}>
                Ủy ban Kiểm tra Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
              </h2>
              <p className="small mb-4" style={{ color: 'var(--ink-secondary)', maxWidth: '70ch' }}>
                Giám sát thu chi tài chính công đoàn, giải quyết kiến nghị và kiểm tra việc chấp hành Điều lệ Công đoàn Việt Nam.
              </p>
              <div className="cadre-grid-2">
                {ubktMembers.map(renderGridCard)}
              </div>
            </div>
          )}

          {activeTab === '16-to-cong-doan' && (
            <div>
              <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
                <div>
                  <h2 className="fw-bold mb-1" style={{ fontSize: '17px', color: 'var(--ink-primary)' }}>
                    Hệ thống Công đoàn bộ phận và Tổ Công đoàn trực thuộc
                  </h2>
                  <p className="small mb-0" style={{ color: 'var(--ink-secondary)' }}>
                    Tra cứu danh bạ 2 cấp gồm các Công đoàn bộ phận và Tổ Công đoàn tại các Khoa, Viện, Trung tâm và Phòng ban.
                  </p>
                </div>
                <div style={{ minWidth: '280px' }}>
                  <label htmlFor="unitFilterInput" className="visually-hidden">
                    Tìm Công đoàn bộ phận, Tổ Công đoàn, cán bộ, số điện thoại
                  </label>
                  <input
                    id="unitFilterInput"
                    type="search"
                    className="form-control form-control-sm"
                    style={{ minHeight: '38px', borderColor: 'var(--line-control)', borderRadius: '6px', fontSize: '13.5px', color: 'var(--ink-primary)' }}
                    placeholder="Tìm CĐBP, Tổ CĐ, cán bộ, SĐT..."
                    value={unitSearch}
                    onChange={(e) => setUnitSearch(e.target.value)}
                  />
                </div>
              </div>

              {filteredCdbpUnits.length === 0 && filteredToCdUnits.length === 0 ? (
                <div className="text-center py-4 rounded-3 bg-white p-4" style={{ color: 'var(--ink-secondary)', boxShadow: 'var(--shadow-card)' }}>
                  Không tìm thấy Công đoàn bộ phận hoặc Tổ Công đoàn khớp từ khóa.
                </div>
              ) : (
                <div className="d-flex flex-column gap-4">
                  {filteredCdbpUnits.length > 0 && (
                    <section className="union-tier-section" aria-label="Công đoàn bộ phận">
                      <div className="union-tier-heading">
                        <h3 className="mb-0" style={{ fontSize: '15.5px', fontWeight: 700, color: 'var(--ink-primary)' }}>
                          I. Công đoàn bộ phận ({filteredCdbpUnits.length})
                        </h3>
                        <span className="union-tier-badge union-tier-badge--cdbp">Cấp Công đoàn bộ phận</span>
                      </div>

                      <div className="cdbp-grid">
                        {filteredCdbpUnits.map((u, idx) => {
                          const code = u.code || u.MaDinhDanh || `CDBP${String(idx + 1).padStart(2, '0')}`;
                          const name = u.name || u.TenToCongDoan;
                          const subUnits = u.units || u.DonViThanhPhan || u.KhoiTrucThuoc;
                          const email = (u.email || u.EmailLienHe || '').trim();
                          const phone = u.phone || u.SoDienThoai;
                          const deputy = u.ToPho || u.deputy;
                          const bchList = Array.isArray(u.BanChapHanhBoPhan) ? u.BanChapHanhBoPhan : [];

                          return (
                            <article key={u.id || u.MaToCongDoan || code} className="cdbp-card">
                              <div className="cdbp-card-head">
                                <div className="min-w-0">
                                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                    <span className="union-tier-badge union-tier-badge--cdbp">CĐBP</span>
                                    <span className="font-mono-code" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                                      {code}
                                    </span>
                                  </div>
                                  <h4 className="mb-1" style={{ fontSize: '15.5px', fontWeight: 700, color: 'var(--ink-primary)' }}>
                                    {name}
                                  </h4>
                                  {subUnits && (
                                    <div style={{ fontSize: '13px', color: 'var(--ink-muted)' }}>{subUnits}</div>
                                  )}
                                </div>
                                {email && (
                                  <div className="cdbp-card-contact">
                                    <a href={`mailto:${email}`} className="text-decoration-none" style={{ color: 'var(--tdmu-blue)', fontSize: '13px', fontWeight: 500 }}>
                                      <i className="fa-regular fa-envelope me-1" aria-hidden="true" />
                                      {email}
                                    </a>
                                  </div>
                                )}
                              </div>

                              {bchList.length > 0 ? (
                                <div className="table-responsive">
                                  <table className="table table-sm align-middle mb-0 cdbp-bch-table">
                                    <thead>
                                      <tr>
                                        <th>Họ và tên</th>
                                        <th>Chức vụ</th>
                                        <th style={{ width: '170px' }}>Điện thoại</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {bchList.map((member, mIdx) => {
                                        const memberName = member.hoTen || member.HoTen || member.name || 'Cán bộ CĐBP';
                                        const memberRole = member.chucVu || member.ChucVu || member.role || 'Ủy viên BCH';
                                        const memberPhone = member.soDienThoai || member.SoDienThoai || member.phone;
                                        return (
                                          <tr key={`${code}-bch-${mIdx}`}>
                                            <td className="fw-semibold" style={{ color: 'var(--ink-primary)' }}>{memberName}</td>
                                            <td style={{ color: 'var(--ink-secondary)' }}>{memberRole}</td>
                                            <td>
                                              {memberPhone ? (
                                                <a href={`tel:${formatTelHref(memberPhone)}`} className="union-phone-link font-mono-code">
                                                  <i className="fa-solid fa-phone me-1" aria-hidden="true" />
                                                  {memberPhone}
                                                </a>
                                              ) : (
                                                <span style={{ color: 'var(--ink-muted)' }}>-</span>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <div className="cdbp-summary-row">
                                  <div>
                                    <span style={{ color: 'var(--ink-muted)', fontSize: '12.5px' }}>Đại diện / Chủ tịch CĐBP: </span>
                                    <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                                      {u.leader || u.ToTruong || 'Ban Chấp hành CĐBP'}
                                    </strong>
                                    {deputy && (
                                      <span style={{ color: 'var(--ink-secondary)', fontSize: '13px' }}> · Phó CT: {deputy}</span>
                                    )}
                                  </div>
                                  {phone && (
                                    <a href={`tel:${formatTelHref(phone)}`} className="union-phone-link font-mono-code">
                                      <i className="fa-solid fa-phone me-1" aria-hidden="true" />
                                      {phone}
                                    </a>
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {filteredToCdUnits.length > 0 && (
                    <section className="union-tier-section" aria-label="Các Tổ Công đoàn trực thuộc">
                      <div className="union-tier-heading">
                        <h3 className="mb-0" style={{ fontSize: '15.5px', fontWeight: 700, color: 'var(--ink-primary)' }}>
                          II. Các Tổ Công đoàn trực thuộc ({filteredToCdUnits.length})
                        </h3>
                        <span className="union-tier-badge">Tổ Công đoàn trực thuộc</span>
                      </div>

                      <div className="table-responsive">
                        <table className="table table-hover align-middle mb-0">
                          <thead>
                            <tr style={{ fontSize: '13px' }}>
                              <th style={{ width: '96px' }}>Mã tổ</th>
                              <th>Tên Tổ Công đoàn</th>
                              <th style={{ width: '230px' }}>Tổ trưởng / Tổ phó</th>
                              <th style={{ width: '160px' }}>Điện thoại</th>
                              <th style={{ width: '210px' }}>Email liên hệ</th>
                            </tr>
                          </thead>
                          <tbody style={{ fontSize: '13.5px' }}>
                            {filteredToCdUnits.map((u, i) => {
                              const code = u.code || u.MaDinhDanh || `TCD${String(i + 1).padStart(2, '0')}`;
                              const name = u.name || u.TenToCongDoan;
                              const subUnits = u.units || u.DonViThanhPhan;
                              const leader = u.leader || u.ToTruong || 'Ban Chấp hành Tổ';
                              const deputy = u.ToPho || u.deputy;
                              const phone = u.phone || u.SoDienThoai;
                              const email = (u.email || u.EmailLienHe || '').trim();

                              return (
                                <tr key={u.id || u.MaToCongDoan || i}>
                                  <td className="font-mono-code" style={{ color: 'var(--ink-muted)', fontSize: '12.5px', fontWeight: 500 }}>
                                    {code}
                                  </td>
                                  <td>
                                    <div className="fw-semibold" style={{ color: 'var(--ink-primary)' }}>{name}</div>
                                    {subUnits && (
                                      <div style={{ fontSize: '12.5px', color: 'var(--ink-muted)', marginTop: '2px' }}>
                                        {subUnits}
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    <div className="fw-medium" style={{ color: 'var(--ink-primary)' }}>{leader}</div>
                                    {deputy && (
                                      <div style={{ fontSize: '12.5px', color: 'var(--ink-muted)', marginTop: '2px' }}>
                                        Tổ phó: {deputy}
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    {phone ? (
                                      <a href={`tel:${formatTelHref(phone)}`} className="union-phone-link font-mono-code">
                                        {phone}
                                      </a>
                                    ) : (
                                      <span style={{ color: 'var(--ink-muted)' }}>-</span>
                                    )}
                                  </td>
                                  <td style={{ color: 'var(--ink-secondary)' }}>
                                    {email ? (
                                      <a href={`mailto:${email}`} className="text-decoration-none" style={{ color: 'var(--tdmu-blue)' }}>
                                        {email}
                                      </a>
                                    ) : (
                                      <span style={{ color: 'var(--ink-muted)' }}>-</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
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
            <div className="profile-modal-header d-flex justify-content-between align-items-center" style={{ background: 'var(--tdmu-navy)' }}>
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
            <div className="p-4" style={{ background: 'var(--tdmu-tint)' }}>
              <div className="text-center mb-3">
                <div className="d-flex justify-content-center">
                  <CadreAvatar photo={selectedCadre.photo} name={selectedCadre.name} role={selectedCadre.title} size={84} />
                </div>
                <h3 className="fw-bold mt-3 mb-1" style={{ color: 'var(--ink-primary)', fontSize: '18px' }}>
                  {selectedCadre.name}
                </h3>
                <span className={`cadre-role-tag ${selectedCadre.tag}`}>{selectedCadre.title}</span>
              </div>

              <div className="bg-white p-3 rounded" style={{ border: '1px solid var(--line-subtle)' }}>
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
                  <span className="profile-info-val fw-semibold" style={{ color: 'var(--tdmu-blue)' }}>{selectedCadre.email}</span>
                </div>
                <div className="profile-info-row border-bottom-0">
                  <span className="profile-info-label">Phân công nhiệm vụ</span>
                  <span className="profile-info-val" style={{ color: 'var(--ink-secondary)' }}>{selectedCadre.duties}</span>
                </div>
              </div>
            </div>
            <div className="px-4 py-2 bg-white border-top text-end" style={{ borderColor: 'var(--line-subtle)' }}>
              <button type="button" className="btn-tdmu-outline" onClick={() => setSelectedCadre(null)}>
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CoCauToChuc;
