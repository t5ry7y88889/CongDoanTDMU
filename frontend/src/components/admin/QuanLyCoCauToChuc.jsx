import { useState, useEffect, useRef } from 'react';
import CadresTab from './org/CadresTab';
import BoardsTab from './org/BoardsTab';
import UnionBranchesTab from './org/UnionBranchesTab';
import { belongsToBoard } from './org/orgShared';

export default function QuanLyCoCauToChuc() {
  const [cadres, setCadres] = useState([]);
  const [units, setUnits] = useState([]);
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState('all');
  const [search, setSearch] = useState('');

  const cadresTabRef = useRef(null);
  const boardsTabRef = useRef(null);
  const unitsTabRef = useRef(null);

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
              onClick={() => boardsTabRef.current?.openAdd()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm Ban mới
            </button>
          ) : filterTab === 'units' ? (
            <button
              type="button"
              onClick={() => unitsTabRef.current?.openAdd()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm Tổ Công đoàn
            </button>
          ) : (
            <button
              type="button"
              onClick={() => cadresTabRef.current?.openAdd()}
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
          boards={boards}
          onReload={loadOrgData}
        />
      )}

      {filterTab === 'units' && (
        <UnionBranchesTab
          ref={unitsTabRef}
          units={units}
          onReload={loadOrgData}
        />
      )}
    </div>
  );
}
