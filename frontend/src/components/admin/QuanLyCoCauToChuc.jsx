import { useState, useEffect, useRef } from 'react';
import CadresTab from './org/CadresTab';
import BoardsTab from './org/BoardsTab';
import UnionBranchesTab from './org/UnionBranchesTab';
import { isBTV, isBCH, isUBKT } from './org/orgShared';
import { AdminPageHeader, AdminErrorState } from './common';

const normalizeUnitType = (val) => {
  const s = String(val || '').trim().toUpperCase();
  return (s === 'CĐBP' || s === 'CDBP') ? 'CĐBP' : 'TCD';
};

export default function QuanLyCoCauToChuc() {
  const [cadres, setCadres] = useState([]);
  const [units, setUnits] = useState([]);
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [filterTab, setFilterTab] = useState('all');
  const [unitTypeFilter, setUnitTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const cadresTabRef = useRef(null);
  const boardsTabRef = useRef(null);
  const unitsTabRef = useRef(null);

  const fetchOrgData = async () => {
    setFetchError('');
    try {
      const response = await fetch('/api/org-full-tree');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const res = await response.json();
      if (res.success && res.data) {
        setCadres(res.data.cadres || []);
        setUnits(res.data.units || []);
        setBoards(res.data.boards || []);
      } else {
        setFetchError(res.error || 'Không thể tải dữ liệu cơ cấu tổ chức.');
      }
    } catch (err) {
      console.error('Lỗi tải dữ liệu cơ cấu tổ chức:', err);
      setFetchError('Không thể kết nối máy chủ để tải dữ liệu cơ cấu tổ chức.');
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

  const countBTV = cadres.filter(isBTV).length;
  const countBCH = cadres.filter(isBCH).length;
  const countUBKT = cadres.filter(isUBKT).length;
  const countCdbp = units.filter((u) => normalizeUnitType(u.LoaiTo || u.loaiTo) === 'CĐBP').length;
  const countTcd = units.length - countCdbp;

  const q = search.trim().toLowerCase();

  const filteredCadres = cadres.filter((c) => {
    const matchTab =
      filterTab === 'all' ? true :
      filterTab === 'btv' ? isBTV(c) :
      filterTab === 'bch' ? isBCH(c) :
      filterTab === 'ubkt' ? isUBKT(c) : true;

    const matchSearch = !q ? true :
      (c.name || c.HoVaTen || '').toLowerCase().includes(q) ||
      (c.role || c.ChucVuCongDoan || '').toLowerCase().includes(q) ||
      (c.unit || c.unit_name || c.ChucVuChuyenMon || '').toLowerCase().includes(q) ||
      (c.email || c.Email || '').toLowerCase().includes(q);

    return matchTab && matchSearch;
  });

  const filteredBoards = boards.filter((b) => {
    if (!q) return true;
    return (
      (b.name || b.TenToChuc || '').toLowerCase().includes(q) ||
      (b.tenure || b.NhiemKy || '').toLowerCase().includes(q) ||
      (b.description || b.MoTaChucNang || '').toLowerCase().includes(q)
    );
  });

  const filteredUnits = units.filter((u) => {
    const uType = normalizeUnitType(u.LoaiTo || u.loaiTo);
    const matchType = unitTypeFilter === 'all' || uType === unitTypeFilter;
    if (!matchType) return false;
    if (!q) return true;
    return (
      (u.code || u.MaDinhDanh || '').toLowerCase().includes(q) ||
      (u.name || u.TenToCongDoan || '').toLowerCase().includes(q) ||
      (u.leader || u.ToTruong || '').toLowerCase().includes(q) ||
      (u.ToPho || u.toPho || '').toLowerCase().includes(q) ||
      (u.DonViThanhPhan || u.donViThanhPhan || u.units || '').toLowerCase().includes(q) ||
      (u.email || u.EmailLienHe || '').toLowerCase().includes(q) ||
      (u.phone || u.SoDienThoai || '').toLowerCase().includes(q)
    );
  });

  const searchPlaceholder =
    filterTab === 'boards'
      ? 'Tìm theo tên ban, nhiệm kỳ, chức năng...'
      : filterTab === 'units'
        ? 'Tìm theo mã tổ, tên đơn vị, tổ trưởng...'
        : 'Tìm theo họ tên, chức vụ, đơn vị...';

  const searchAriaLabel =
    filterTab === 'boards'
      ? 'Tìm ban chuyên đề theo tên ban, nhiệm kỳ, chức năng'
      : filterTab === 'units'
        ? 'Tìm Tổ Công đoàn theo mã, tên đơn vị, tổ trưởng'
        : 'Tìm cán bộ theo họ tên, chức vụ, đơn vị';

  return (
    <div className="admin-page">
      <div style={{ maxWidth: '1260px', margin: '0 auto' }}>
        <AdminPageHeader
          title="Cơ cấu tổ chức và cán bộ Công đoàn"
          subtitle="Quản trị Ban Thường vụ, Ban Chấp hành, Ủy ban Kiểm tra, các ban chuyên đề và Tổ Công đoàn cơ sở."
          actions={(
            <>
              <button
                type="button"
                onClick={loadOrgData}
                className="admin-btn admin-btn--secondary"
              >
                <i className="fa-solid fa-rotate" aria-hidden="true" />
                <span>Làm mới</span>
              </button>
              {filterTab === 'boards' ? (
                <button
                  type="button"
                  onClick={() => boardsTabRef.current?.openAdd()}
                  className="admin-btn admin-btn--primary"
                >
                  <i className="fa-solid fa-plus" aria-hidden="true" />
                  <span>Thêm ban mới</span>
                </button>
              ) : filterTab === 'units' ? (
                <button
                  type="button"
                  onClick={() => unitsTabRef.current?.openAdd()}
                  className="admin-btn admin-btn--primary"
                >
                  <i className="fa-solid fa-plus" aria-hidden="true" />
                  <span>Thêm Tổ Công đoàn</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => cadresTabRef.current?.openAdd()}
                  className="admin-btn admin-btn--primary"
                >
                  <i className="fa-solid fa-user-plus" aria-hidden="true" />
                  <span>Thêm cán bộ</span>
                </button>
              )}
            </>
          )}
        />

        {/* Thanh Bộ lọc & Tìm kiếm hiển thị trên mọi tab */}
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '8px',
            border: '1px solid #DCE6F2',
            padding: '14px 18px',
            marginBottom: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: `Tất cả cán bộ (${cadres.length})` },
                { id: 'btv', label: `Ban Thường vụ (${countBTV})` },
                { id: 'bch', label: `Ban Chấp hành (${countBCH})` },
                { id: 'ubkt', label: `Ủy ban Kiểm tra (${countUBKT})` },
                { id: 'boards', label: `Các ban chuyên đề (${boards.length})` },
                { id: 'units', label: `Tổ Công đoàn cơ sở (${units.length})` }
              ].map((tab) => {
                const isActive = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      fontSize: '13px',
                      fontWeight: isActive ? '600' : '500',
                      border: isActive ? '1px solid #154E8A' : '1px solid #DCE6F2',
                      background: isActive ? '#154E8A' : '#FFFFFF',
                      color: isActive ? '#FFFFFF' : '#475569',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div style={{ position: 'relative', width: '300px', maxWidth: '100%' }}>
              <i
                className="fa-solid fa-magnifying-glass"
                aria-hidden="true"
                style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#526277', fontSize: '12px' }}
              />
              <input
                type="text"
                aria-label={searchAriaLabel}
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  height: '36px',
                  padding: '6px 30px 6px 32px',
                  border: '1px solid #94A3B8',
                  borderRadius: '6px',
                  fontSize: '13px',
                  color: '#1E293B',
                  background: '#FFFFFF',
                  boxSizing: 'border-box'
                }}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => setSearch('')}
                  style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: '#526277', cursor: 'pointer', padding: '2px' }}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {filterTab === 'units' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid #DCE6F2' }}>
              <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#475569' }}>Lọc theo cấp đơn vị:</span>
              {[
                { id: 'all', label: `Tất cả (${units.length})` },
                { id: 'CĐBP', label: `CĐBP (${countCdbp})` },
                { id: 'TCD', label: `Tổ CĐ (${countTcd})` }
              ].map((opt) => {
                const isSelected = unitTypeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUnitTypeFilter(opt.id)}
                    style={{
                      padding: '4px 11px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontWeight: '600',
                      border: isSelected ? '1px solid #154E8A' : '1px solid #DCE6F2',
                      background: isSelected ? '#EAF2FB' : '#F4F7FB',
                      color: isSelected ? '#154E8A' : '#475569',
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {fetchError && !loading ? (
          <AdminErrorState
            title="Không thể tải dữ liệu cơ cấu tổ chức"
            message={fetchError}
            onRetry={loadOrgData}
            retryLabel="Thử tải lại"
          />
        ) : (
          <>
            {filterTab !== 'units' && filterTab !== 'boards' && (
              <CadresTab
                ref={cadresTabRef}
                filteredCadres={filteredCadres}
                setCadres={setCadres}
                units={units}
                boards={boards}
                loading={loading}
                onReload={loadOrgData}
              />
            )}

            {filterTab === 'boards' && (
              <BoardsTab
                ref={boardsTabRef}
                boards={filteredBoards}
                allBoardsCount={boards.length}
                cadres={cadres}
                loading={loading}
                onReload={loadOrgData}
              />
            )}

            {filterTab === 'units' && (
              <UnionBranchesTab
                ref={unitsTabRef}
                units={filteredUnits}
                allUnitsCount={units.length}
                loading={loading}
                onReload={loadOrgData}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
