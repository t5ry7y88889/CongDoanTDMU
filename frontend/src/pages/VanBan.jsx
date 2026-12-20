import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { formatViDate } from '../utils/formatDate';
import { notify } from '../utils/dialog';

const VanBan = () => {
  const location = useLocation();
  const initialCat = location.hash.replace('#', '').replace('-', '') || 'all';

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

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

    return () => {
      active = false;
    };
  }, []);

  const handleDownload = async (doc) => {
    const id = doc.id || doc.MaVanBan;
    try {
      setDownloadingId(id);
      const res = await fetch(`/api/documents/download/${id}`);
      if (!res.ok) {
        const msg = await res.text();
        notify(msg || 'Tệp văn bản không tồn tại trên hệ thống lưu trữ.');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      a.download = match ? decodeURIComponent(match[1]) : `van-ban-${id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      notify('Không thể tải văn bản lúc này. Vui lòng thử lại sau.');
    } finally {
      setDownloadingId(null);
    }
  };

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

      <div className="portal-surface p-3 p-md-4">
        <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-3 mb-3">
          <h1 className="page-header-clean mb-0 flex-grow-1">Văn bản chỉ đạo và điều hành</h1>
          <span style={{ color: '#475569', fontSize: '13.5px', fontVariantNumeric: 'tabular-nums' }}>
            {documents.length} văn bản
          </span>
        </div>

        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4 pb-3" style={{ borderBottom: '1px solid #E2E8F0' }}>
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

          <div className="position-relative" style={{ minWidth: '260px' }}>
            <label htmlFor="docSearchInput" className="visually-hidden">
              Tìm số hiệu, trích yếu, người ký
            </label>
            <i
              className="fa-solid fa-magnifying-glass position-absolute"
              aria-hidden="true"
              style={{ left: '11px', top: '10px', color: '#475569', fontSize: '12.5px' }}
            />
            <input
              id="docSearchInput"
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: '32px', borderColor: '#CBD5E1', borderRadius: '6px' }}
              placeholder="Tìm số hiệu, trích yếu, người ký..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="text-center py-5" style={{ color: '#475569' }}>
            Đang tải kho văn bản chỉ đạo...
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="text-center py-5" style={{ background: '#F7F8FA', border: '1px solid #E2E8F0', borderRadius: '6px', color: '#475569' }}>
            <div className="fw-bold mb-1" style={{ color: '#0F172A' }}>Không tìm thấy văn bản nào phù hợp</div>
            <small>Thử tìm kiếm với từ khóa khác hoặc chọn nhóm văn bản khác.</small>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0" style={{ fontSize: '13.5px' }}>
              <thead className="table-light">
                <tr>
                  <th className="d-none d-md-table-cell" style={{ width: '150px' }}>Số hiệu</th>
                  <th>Trích yếu</th>
                  <th className="d-none d-lg-table-cell" style={{ width: '150px' }}>Phân loại</th>
                  <th className="d-none d-md-table-cell" style={{ width: '120px' }}>Ngày ban hành</th>
                  <th className="d-none d-lg-table-cell" style={{ width: '120px' }}>Trạng thái</th>
                  <th style={{ width: '130px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.map((d) => {
                  const id = d.id || d.MaVanBan;
                  const isConHieuLuc = (d.hieu_luc || 'con_hieu_luc') === 'con_hieu_luc';
                  const typeKey = d.loai_van_ban || d.LoaiVanBan;
                  return (
                    <tr key={id}>
                      <td className="fw-bold d-none d-md-table-cell" style={{ color: '#002855', fontVariantNumeric: 'tabular-nums' }}>
                        {d.so_hieu || d.SoHieuVanBan || '-'}
                      </td>
                      <td>
                        <div className="d-md-none small fw-bold mb-1" style={{ color: '#002855', fontVariantNumeric: 'tabular-nums' }}>
                          {d.so_hieu || d.SoHieuVanBan || 'Văn bản'}
                        </div>
                        <div className="fw-semibold mb-1" style={{ color: '#0F172A' }}>
                          {d.tieu_de || d.TenVanBan || ''}
                        </div>
                        <div className="small" style={{ color: '#475569' }}>
                          {d.co_quan_ban_hanh || d.CoQuanBanHanh || 'CĐ TDMU'} · Người ký: {d.nguoi_ky || d.NguoiKy || 'Ban Thường vụ'}
                        </div>
                      </td>
                      <td className="d-none d-lg-table-cell" style={{ color: '#334155' }}>
                        {catLabels[typeKey] || 'Văn bản'}
                      </td>
                      <td className="d-none d-md-table-cell" style={{ color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                        {formatViDate(d.ngay_ban_hanh || d.NgayBanHanh)}
                      </td>
                      <td className="d-none d-lg-table-cell">
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: '4px',
                            color: isConHieuLuc ? '#15803D' : '#475569',
                            background: isConHieuLuc ? '#F0FDF4' : '#F1F5F9',
                            border: `1px solid ${isConHieuLuc ? '#BBF7D0' : '#CBD5E1'}`
                          }}
                        >
                          {isConHieuLuc ? 'Còn hiệu lực' : 'Hết hiệu lực'}
                        </span>
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          onClick={() => handleDownload(d)}
                          disabled={downloadingId === id}
                          className="btn-portal-access border-0"
                          style={{ fontSize: '12.5px', padding: '6px 12px', minHeight: '34px' }}
                        >
                          {downloadingId === id ? 'Đang tải...' : 'Tải văn bản'}
                        </button>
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
  );
};

export default VanBan;
