import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { formatViDate } from '../utils/formatDate';
import { notify } from '../utils/dialog';

const catLabels = {
  tuyentruyen: 'Tuyên truyền',
  kehoach: 'Kế hoạch',
  luat: 'Văn bản pháp luật',
  quyetdinh: 'Quyết định',
  huongdan: 'Hướng dẫn',
  thongbao: 'Thông báo'
};

const VanBan = () => {
  const location = useLocation();
  const initialCat = location.hash.replace('#', '').replace('-', '') || 'all';

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  useEffect(() => {
    const hash = location.hash.replace('#', '').replace('-', '');
    if (!hash) return;
    const t = setTimeout(() => setSelectedCategory(hash), 0);
    return () => clearTimeout(t);
  }, [location.hash]);

  useEffect(() => {
    if (!previewDoc) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewDoc]);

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

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Văn bản chỉ đạo &amp; điều hành</span>
      </div>

      <div className="portal-surface p-3 p-md-4">
        <div className="subpage-header d-flex flex-wrap justify-content-between align-items-end gap-3">
          <div className="flex-grow-1 min-w-0">
            <h1 className="page-header-clean mb-2">Văn bản chỉ đạo và điều hành</h1>
            <p className="small mb-0" style={{ color: '#52627A' }}>
              Kho lưu trữ {documents.length} văn bản pháp luật, quyết định, kế hoạch và công văn chỉ đạo của Công đoàn.
            </p>
          </div>
          <div className="position-relative" style={{ flex: '0 0 300px', maxWidth: '100%' }}>
            <label htmlFor="docSearchInput" className="visually-hidden">
              Tìm số hiệu, trích yếu, người ký
            </label>
            <i
              className="fa-solid fa-magnifying-glass position-absolute"
              aria-hidden="true"
              style={{ left: '12px', top: '13px', color: '#5F6D7E', fontSize: '12.5px' }}
            />
            <input
              id="docSearchInput"
              type="search"
              className="form-control form-control-sm"
              style={{ paddingLeft: '34px', minHeight: '40px', borderColor: '#CBD3DE', borderRadius: '5px', fontSize: '13.5px' }}
              placeholder="Tìm số hiệu, trích yếu, người ký..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="doc-filter-bar mb-4" role="tablist" aria-label="Nhóm văn bản chỉ đạo">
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
              role="tab"
              aria-selected={selectedCategory === cat.id}
              className={`doc-tab-btn ${selectedCategory === cat.id ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-5" style={{ color: '#475569' }}>
            Đang tải kho văn bản chỉ đạo...
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="text-center py-5 rounded border" style={{ background: '#F4F6FA', color: '#475569' }}>
            <div className="fw-bold mb-1" style={{ color: '#182230' }}>Không tìm thấy văn bản nào phù hợp</div>
            <small>Thử tìm kiếm với từ khóa khác hoặc chọn nhóm văn bản khác.</small>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0" style={{ fontSize: '13.5px' }}>
              <thead className="table-light">
                <tr>
                  <th className="d-none d-md-table-cell" style={{ width: '150px' }}>Số hiệu</th>
                  <th>Trích yếu</th>
                  <th className="d-none d-lg-table-cell" style={{ width: '145px' }}>Phân loại</th>
                  <th className="d-none d-md-table-cell" style={{ width: '120px' }}>Ngày ban hành</th>
                  <th className="d-none d-lg-table-cell" style={{ width: '130px' }}>Trạng thái</th>
                  <th style={{ width: '190px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.map((d) => {
                  const id = d.id || d.MaVanBan;
                  const isConHieuLuc = (d.hieu_luc || 'con_hieu_luc') === 'con_hieu_luc';
                  const typeKey = d.loai_van_ban || d.LoaiVanBan;
                  return (
                    <tr key={id}>
                      <td className="d-none d-md-table-cell">
                        <span className="welfare-code-tag">{d.so_hieu || d.SoHieuVanBan || '-'}</span>
                      </td>
                      <td>
                        <div className="d-md-none small fw-bold mb-1" style={{ color: '#0B4F9C', fontVariantNumeric: 'tabular-nums' }}>
                          {d.so_hieu || d.SoHieuVanBan || 'Văn bản'}
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="p-0 border-0 bg-transparent text-start fw-semibold mb-1"
                          style={{ color: '#182230', lineHeight: 1.45 }}
                        >
                          {d.tieu_de || d.TenVanBan || ''}
                        </button>
                        <div className="small d-flex flex-wrap gap-3" style={{ color: '#475569' }}>
                          <span>Cơ quan: {d.co_quan_ban_hanh || d.CoQuanBanHanh || 'CĐ TDMU'}</span>
                          <span>Người ký: {d.nguoi_ky || d.NguoiKy || 'Ban Thường vụ'}</span>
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
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            color: isConHieuLuc ? '#15803D' : '#475569',
                            background: isConHieuLuc ? '#F0FDF4' : '#F1F5F9',
                            border: `1px solid ${isConHieuLuc ? '#BBF7D0' : '#CBD3DE'}`
                          }}
                        >
                          <i className={`fa-solid ${isConHieuLuc ? 'fa-check' : 'fa-clock'}`} aria-hidden="true" style={{ fontSize: '12px' }} />
                          <span>{isConHieuLuc ? 'Còn hiệu lực' : 'Hết hiệu lực'}</span>
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-2 justify-content-end">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(d)}
                            className="btn-tdmu-outline"
                            style={{ fontSize: '12.5px', padding: '5px 10px', minHeight: '34px' }}
                          >
                            Chi tiết
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(d)}
                            disabled={downloadingId === id}
                            className="btn-tdmu-outline btn-tdmu-outline-accent"
                            style={{ fontSize: '12.5px', padding: '5px 10px', minHeight: '34px' }}
                          >
                            <i className="fa-solid fa-download" aria-hidden="true" style={{ fontSize: '11px' }} />
                            <span>{downloadingId === id ? 'Đang tải' : 'Tải PDF'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewDoc && (
        <div className="tdmu-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="docPreviewTitle">
          <button
            type="button"
            className="tdmu-modal-scrim"
            aria-label="Đóng chi tiết văn bản"
            onClick={() => setPreviewDoc(null)}
          />
          <div className="tdmu-modal-dialog" style={{ maxWidth: '640px' }}>
            <div className="py-3 px-4 text-white d-flex justify-content-between align-items-center" style={{ background: '#0B4F9C' }}>
              <h2 id="docPreviewTitle" className="fw-bold mb-0" style={{ fontSize: '15px' }}>
                Thông tin văn bản chỉ đạo
              </h2>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Đóng"
                onClick={() => setPreviewDoc(null)}
              />
            </div>

            <div className="p-4" style={{ background: '#F4F6FA' }}>
              <div className="bg-white p-4 rounded border">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                  <span className="welfare-code-tag">{previewDoc.so_hieu || previewDoc.SoHieuVanBan || '-'}</span>
                  <span className="badge bg-light text-dark border">
                    {catLabels[previewDoc.loai_van_ban || previewDoc.LoaiVanBan] || 'Văn bản'}
                  </span>
                </div>
                <h3 className="fw-bold mb-3" style={{ fontFamily: "'Be Vietnam Pro', sans-serif", fontSize: '17px', lineHeight: 1.45, color: '#182230' }}>
                  {previewDoc.tieu_de || previewDoc.TenVanBan}
                </h3>

                <div className="profile-info-row">
                  <span className="profile-info-label">Cơ quan ban hành</span>
                  <span className="profile-info-val">{previewDoc.co_quan_ban_hanh || previewDoc.CoQuanBanHanh || 'Công đoàn TDMU'}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">Người ký</span>
                  <span className="profile-info-val">{previewDoc.nguoi_ky || previewDoc.NguoiKy || 'Ban Thường vụ'}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">Ngày ban hành</span>
                  <span className="profile-info-val" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatViDate(previewDoc.ngay_ban_hanh || previewDoc.NgayBanHanh) || '-'}
                  </span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">Tình trạng hiệu lực</span>
                  <span className="profile-info-val fw-semibold" style={{ color: (previewDoc.hieu_luc || 'con_hieu_luc') === 'con_hieu_luc' ? '#15803D' : '#475569' }}>
                    {(previewDoc.hieu_luc || 'con_hieu_luc') === 'con_hieu_luc' ? 'Còn hiệu lực' : 'Hết hiệu lực'}
                  </span>
                </div>
                <div className="profile-info-row border-bottom-0">
                  <span className="profile-info-label">Dung lượng tệp</span>
                  <span className="profile-info-val">{previewDoc.dung_luong || 'PDF'}</span>
                </div>
              </div>
            </div>

            <div className="px-4 py-2 bg-white border-top d-flex justify-content-end gap-2">
              <button type="button" className="btn-tdmu-outline" onClick={() => setPreviewDoc(null)}>
                Đóng
              </button>
              <button
                type="button"
                className="btn-tdmu-primary"
                disabled={downloadingId === (previewDoc.id || previewDoc.MaVanBan)}
                onClick={() => handleDownload(previewDoc)}
              >
                <i className="fa-solid fa-download" aria-hidden="true" />
                <span>Tải tệp văn bản</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VanBan;
