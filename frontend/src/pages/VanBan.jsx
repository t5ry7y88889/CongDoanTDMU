import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import SubpageHeader from '../components/SubpageHeader';
import DocumentViewerModal from '../components/DocumentViewerModal';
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

function resolveDocumentIssuer(doc) {
  if (!doc) return '';
  const raw = String(doc.co_quan_ban_hanh || doc.CoQuanBanHanh || '').trim();
  if (raw && raw.toLowerCase() !== 'theo văn bản gốc') return raw;
  const code = String(doc.so_hieu || doc.SoHieuVanBan || '').toUpperCase();
  if (code.includes('CĐCS') || code.includes('CDCS') || /(?:^|\/|-)C[ĐD](?:\b|-)/.test(code)) {
    return 'Công đoàn Trường ĐH Thủ Dầu Một';
  }
  return '';
}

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
    <>
      <SubpageHeader
        breadcrumbs={[{ label: 'Văn bản' }]}
        title="Văn bản chỉ đạo và điều hành"
        description={`Kho lưu trữ ${documents.length} văn bản pháp luật, quyết định, kế hoạch và công văn chỉ đạo của Công đoàn.`}
        rightSlot={
          <div className="position-relative" style={{ minWidth: '290px', maxWidth: '100%' }}>
            <label htmlFor="docSearchInput" className="visually-hidden">
              Tìm số hiệu, trích yếu, người ký
            </label>
            <i
              className="fa-solid fa-magnifying-glass position-absolute"
              aria-hidden="true"
              style={{ left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)', fontSize: '13px' }}
            />
            <input
              id="docSearchInput"
              type="search"
              className="form-control form-control-sm"
              style={{
                paddingLeft: '34px',
                minHeight: '40px',
                borderColor: 'var(--line-control)',
                borderRadius: '6px',
                fontSize: '13.5px',
                background: '#FFFFFF',
                color: 'var(--ink-primary)'
              }}
              placeholder="Tìm số hiệu, trích yếu..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        }
      />

      <div className="subpage-content">
        <div className="container">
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
            <div className="text-center py-5" style={{ color: 'var(--ink-secondary)' }}>
              Đang tải kho văn bản chỉ đạo...
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="text-center py-5 rounded-3 bg-white p-4" style={{ color: 'var(--ink-secondary)', boxShadow: 'var(--shadow-card)' }}>
              <div className="fw-bold mb-1" style={{ color: 'var(--ink-primary)' }}>Không tìm thấy văn bản nào phù hợp</div>
              <div style={{ fontSize: '13px' }}>Thử tìm kiếm với từ khóa khác hoặc chọn nhóm văn bản khác.</div>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0 doc-list-table" style={{ fontSize: '13.5px' }}>
                <thead>
                  <tr>
                    <th className="d-none d-md-table-cell" style={{ width: '150px' }}>Số hiệu</th>
                    <th>Trích yếu</th>
                    <th className="d-none d-lg-table-cell" style={{ width: '145px' }}>Phân loại</th>
                    <th className="d-none d-md-table-cell" style={{ width: '120px' }}>Ngày ban hành</th>
                    <th className="d-none d-lg-table-cell" style={{ width: '95px' }}>Dung lượng</th>
                    <th style={{ width: '188px', textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDocs.map((d) => {
                    const id = d.id || d.MaVanBan;
                    const typeKey = d.loai_van_ban || d.LoaiVanBan;
                    const issuer = resolveDocumentIssuer(d);
                    const signer = String(d.nguoi_ky || d.NguoiKy || '').trim();
                    const issueDateLabel = formatViDate(d.ngay_ban_hanh || d.NgayBanHanh);
                    const fileSizeLabel = d.dung_luong || 'PDF';
                    return (
                      <tr key={id}>
                        <td className="d-none d-md-table-cell">
                          <span className="doc-code-plain">{d.so_hieu || d.SoHieuVanBan || '-'}</span>
                        </td>
                        <td className="doc-list-main-cell">
                          <div className="d-md-none fw-bold mb-1" style={{ fontSize: '13px', color: 'var(--tdmu-blue)', fontVariantNumeric: 'tabular-nums' }}>
                            {d.so_hieu || d.SoHieuVanBan || 'Văn bản'}
                          </div>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(d)}
                            className="p-0 border-0 bg-transparent text-start fw-semibold mb-1"
                            style={{ color: 'var(--ink-primary)', lineHeight: 1.45, fontSize: '14px' }}
                          >
                            {d.tieu_de || d.TenVanBan || ''}
                          </button>
                          {(issuer || signer) && (
                            <div className="d-flex flex-wrap gap-3" style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>
                              {issuer && <span>{issuer}</span>}
                              {signer && <span>Người ký: {signer}</span>}
                            </div>
                          )}
                          <div className="d-md-none d-flex flex-wrap align-items-center gap-2 mt-1" style={{ fontSize: '12.5px', color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                            {issueDateLabel && <span>{issueDateLabel}</span>}
                            {issueDateLabel && fileSizeLabel && <span aria-hidden="true">·</span>}
                            <span>{fileSizeLabel}</span>
                          </div>
                        </td>
                        <td className="d-none d-lg-table-cell" style={{ color: 'var(--ink-secondary)' }}>
                          {catLabels[typeKey] || 'Văn bản'}
                        </td>
                        <td className="d-none d-md-table-cell" style={{ color: 'var(--ink-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                          {issueDateLabel}
                        </td>
                        <td className="d-none d-lg-table-cell" style={{ color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {fileSizeLabel}
                        </td>
                        <td className="text-end doc-list-action-cell">
                          <div className="d-inline-flex gap-2 justify-content-end">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(d)}
                              className="btn-tdmu-outline btn-tdmu-outline-accent"
                              style={{ fontSize: '13px', padding: '5px 10px', minHeight: '34px' }}
                            >
                              <i className="fa-regular fa-eye" aria-hidden="true" style={{ fontSize: '12.5px' }} />
                              <span>Xem</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(d)}
                              disabled={downloadingId === id}
                              className="btn-tdmu-outline"
                              style={{ fontSize: '13px', padding: '5px 10px', minHeight: '34px' }}
                            >
                              <i className="fa-solid fa-download" aria-hidden="true" style={{ fontSize: '12.5px' }} />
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
      </div>

      <DocumentViewerModal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        code={previewDoc?.so_hieu || previewDoc?.SoHieuVanBan || ''}
        categoryLabel={catLabels[previewDoc?.loai_van_ban || previewDoc?.LoaiVanBan] || 'Văn bản'}
        title={previewDoc?.tieu_de || previewDoc?.TenVanBan || ''}
        issuer={resolveDocumentIssuer(previewDoc)}
        signer={previewDoc?.nguoi_ky || previewDoc?.NguoiKy || ''}
        dateLabel={formatViDate(previewDoc?.ngay_ban_hanh || previewDoc?.NgayBanHanh)}
        fileSize={previewDoc?.dung_luong || ''}
        sourceUrl={previewDoc?.ghi_chu?.match(/^Nguồn gốc:\s*(https?:\/\/\S+)/i)?.[1] || ''}
        fileType="pdf"
        previewUrl={previewDoc ? `/api/documents/download/${previewDoc.id || previewDoc.MaVanBan}?inline=1` : ''}
        downloadUrl={previewDoc ? `/api/documents/download/${previewDoc.id || previewDoc.MaVanBan}` : ''}
      />
    </>
  );
};

export default VanBan;
