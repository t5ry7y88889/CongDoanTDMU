import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

const VanBan = () => {
  const location = useLocation();
  const initialCat = location.hash.replace('#', '').replace('-', '') || 'all';

  const [documents, setDocuments] = useState([]);
  const [externalLinks, setExternalLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const hash = location.hash.replace('#', '').replace('-', '');
    if (!hash) return;
    const t = setTimeout(() => setSelectedCategory(hash), 0);
    return () => clearTimeout(t);
  }, [location.hash]);

  useEffect(() => {
    let active = true;
    fetch('/api/documents')
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.data)) {
          setDocuments(res.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch('/api/external-links')
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.data)) {
          setExternalLinks(res.data);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const strip = (str) =>
    (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();

  const filteredDocs = documents.filter((d) => {
    const cat = d.loai_van_ban || d.LoaiVanBan;
    const matchCat = selectedCategory === 'all' || cat === selectedCategory;
    const q = strip(searchQuery.trim());
    const matchSearch =
      !q ||
      strip(d.so_hieu || d.SoHieuVanBan).includes(q) ||
      strip(d.tieu_de || d.TenVanBan).includes(q) ||
      strip(d.co_quan_ban_hanh || d.CoQuanBanHanh).includes(q) ||
      strip(d.nguoi_ky || d.NguoiKy).includes(q);

    return matchCat && matchSearch;
  });

  const getCount = (cat) => {
    if (cat === 'all') return documents.length;
    return documents.filter((d) => d.loai_van_ban === cat || d.LoaiVanBan === cat).length;
  };

  const catLabels = {
    tuyentruyen: 'Tuyên truyền',
    kehoach: 'Kế hoạch',
    luat: 'Văn bản pháp luật',
    quyetdinh: 'Quyết định',
    huongdan: 'Hướng dẫn',
    thongbao: 'Thông báo'
  };

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Văn bản chỉ đạo &amp; điều hành</span>
      </div>

      <div className="row g-4">
        <div className="col-lg-9">
          <div className="content-box">
            <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
              <h1 className="tieudelon m-0 flex-grow-1">VĂN BẢN CHỈ ĐẠO &amp; ĐIỀU HÀNH</h1>
            </div>

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4 pb-3 border-bottom">
              <div className="d-flex flex-wrap gap-2">
                {[
                  { id: 'all', label: `Tất cả (${getCount('all')})` },
                  { id: 'tuyentruyen', label: `Tuyên truyền (${getCount('tuyentruyen')})` },
                  { id: 'kehoach', label: `Kế hoạch (${getCount('kehoach')})` },
                  { id: 'luat', label: `Pháp luật (${getCount('luat')})` },
                  { id: 'quyetdinh', label: `Quyết định (${getCount('quyetdinh')})` }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`doc-tab-btn ${selectedCategory === cat.id ? 'active' : ''}`}
                    onClick={() => setSelectedCategory(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="position-relative" style={{ minWidth: '250px' }}>
                <label htmlFor="docSearchInput" className="visually-hidden">
                  Tìm số hiệu, trích yếu, người ký
                </label>
                <i
                  className="fa-solid fa-magnifying-glass position-absolute"
                  aria-hidden="true"
                  style={{ left: '11px', top: '10px', color: '#64748B', fontSize: '12.5px' }}
                />
                <input
                  id="docSearchInput"
                  type="text"
                  className="form-control form-control-sm"
                  style={{ paddingLeft: '32px' }}
                  placeholder="Tìm số hiệu, trích yếu, người ký..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <div className="text-center py-5" style={{ color: '#475569' }}>
                <i className="fa-solid fa-circle-notch fa-spin me-2 fs-4" aria-hidden="true" />
                <div>Đang tải kho văn bản chỉ đạo...</div>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="text-center py-5 rounded border" style={{ background: '#F8FAFC', color: '#475569' }}>
                <div className="fw-bold mb-1" style={{ color: '#0F172A' }}>Không tìm thấy văn bản nào phù hợp</div>
                <small>Thử tìm kiếm với từ khóa khác hoặc chọn nhóm văn bản khác.</small>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered table-hover align-middle mb-0" style={{ fontSize: '13px' }}>
                  <thead className="table-light">
                    <tr>
                      <th className="d-none d-md-table-cell" style={{ width: '130px' }}>Số / Ký hiệu</th>
                      <th>Trích yếu nội dung</th>
                      <th className="d-none d-lg-table-cell" style={{ width: '130px' }}>Phân loại</th>
                      <th className="d-none d-md-table-cell" style={{ width: '108px' }}>Ban hành</th>
                      <th className="d-none d-lg-table-cell" style={{ width: '88px', textAlign: 'center' }}>Lượt tải</th>
                      <th style={{ width: '88px', textAlign: 'center' }}>Tệp PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDocs.map((d) => {
                      const isConHieuLuc = (d.hieu_luc || 'con_hieu_luc') === 'con_hieu_luc';
                      const typeKey = d.loai_van_ban || d.LoaiVanBan;
                      return (
                        <tr key={d.id || d.MaVanBan}>
                          <td className="fw-bold d-none d-md-table-cell" style={{ color: '#002855', fontFamily: 'monospace' }}>
                            {d.so_hieu || d.SoHieuVanBan || '-'}
                          </td>
                          <td>
                            <div className="d-md-none small fw-bold mb-1" style={{ color: '#002855', fontFamily: 'monospace' }}>
                              {d.so_hieu || d.SoHieuVanBan || 'Văn bản'}
                            </div>
                            <div className="fw-bold text-dark mb-1">
                              {d.tieu_de || d.TenVanBan || ''}
                            </div>
                            <div className="small" style={{ color: '#475569' }}>
                              Cơ quan: <strong>{d.co_quan_ban_hanh || d.CoQuanBanHanh || 'CĐ TDMU'}</strong> &middot; Người ký:{' '}
                              <strong>{d.nguoi_ky || d.NguoiKy || 'Ban Thường vụ'}</strong>
                              {!isConHieuLuc && <span className="badge bg-secondary ms-2">Hết hiệu lực</span>}
                            </div>
                          </td>
                          <td className="d-none d-lg-table-cell">
                            <span className="badge bg-light text-dark border">
                              {catLabels[typeKey] || 'Văn bản'}
                            </span>
                          </td>
                          <td className="d-none d-md-table-cell" style={{ color: '#475569' }}>
                            {d.ngay_ban_hanh || d.NgayBanHanh || ''}
                          </td>
                          <td className="text-center d-none d-lg-table-cell" style={{ color: '#475569', fontWeight: 600 }}>
                            {d.luot_tai || d.LuotTai || 0}
                          </td>
                          <td className="text-center">
                            <a
                              href={`/api/documents/download/${d.id || d.MaVanBan}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-sm btn-outline-primary fw-semibold"
                              style={{ fontSize: '12px', padding: '4px 10px' }}
                            >
                              Tải PDF
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <aside className="col-lg-3" aria-label="Liên kết và thống kê văn bản">
          <div className="panel-tdmu mb-4">
            <h2 className="panel-heading-tdmu m-0">Liên kết đơn vị</h2>
            <div className="list-group-tdmu">
              {externalLinks.length > 0 ? (
                externalLinks.map((l) => (
                  <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="list-group-item">
                    {l.title}
                  </a>
                ))
              ) : (
                <>
                  <a href="https://tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Trường Đại học Thủ Dầu Một
                  </a>
                  <a href="https://danguy.tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Đảng bộ ĐH Thủ Dầu Một
                  </a>
                  <a href="https://congdoanvietnam.vn" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Tổng LĐLĐ Việt Nam
                  </a>
                  <a href="https://binhduong.congdoan.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    LĐLĐ Tỉnh Bình Dương
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="panel-tdmu">
            <h2 className="panel-heading-tdmu m-0">Số liệu kho văn bản</h2>
            <div className="p-3" style={{ fontSize: '13px', color: '#334155' }}>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Tổng văn bản</span>
                <strong>{documents.length}</strong>
              </div>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Đang còn hiệu lực</span>
                <strong>{documents.filter((d) => (d.hieu_luc || 'con_hieu_luc') === 'con_hieu_luc').length}</strong>
              </div>
              <div className="d-flex justify-content-between py-1">
                <span>Tổng lượt tải PDF</span>
                <strong>{documents.reduce((acc, d) => acc + (d.luot_tai || d.LuotTai || 0), 0)}</strong>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default VanBan;
