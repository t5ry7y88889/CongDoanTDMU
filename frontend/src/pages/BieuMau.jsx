import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { notify } from '../utils/dialog';

const BieuMau = () => {
  const [templates, setTemplates] = useState([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/templates')
      .then((r) => r.json())
      .then((data) => {
        if (active && data.success) {
          setTemplates(data.data || []);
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

  const handleDownload = async (tpl) => {
    try {
      setDownloadingId(tpl.id);
      const res = await fetch(`/api/templates/download/${tpl.id}`);
      if (!res.ok) {
        let msg = 'Tệp biểu mẫu không tồn tại trên hệ thống lưu trữ.';
        try {
          const errJson = await res.json();
          if (errJson?.error) msg = errJson.error;
        } catch {}
        notify(msg);
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      a.download = match ? decodeURIComponent(match[1]) : `${tpl.code || 'bieu-mau'}.${tpl.file_type || 'docx'}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      notify('Không thể tải biểu mẫu lúc này.');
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
  const q = strip(search);

  const filtered = templates.filter((t) => {
    const matchCat = category === 'all' || t.category === category;
    const matchSearch = !q || strip(t.title).includes(q) || strip(t.code).includes(q) || strip(t.description).includes(q);
    return matchCat && matchSearch;
  });

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Biểu mẫu nghiệp vụ</span>
      </div>

      <div className="portal-surface p-3 p-md-4">
        <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-3 mb-3">
          <h1 className="page-header-clean mb-0 flex-grow-1">Biểu mẫu nghiệp vụ</h1>
          <span style={{ color: '#475569', fontSize: '13.5px', fontVariantNumeric: 'tabular-nums' }}>
            {templates.length} biểu mẫu
          </span>
        </div>

        <div className="p-3 mb-4" style={{ background: '#F7F8FA', border: '1px solid #E2E8F0', borderRadius: '6px' }}>
          <div className="row g-2 align-items-center">
            <div className="col-md-7">
              <div className="position-relative">
                <label htmlFor="templateSearchInput" className="visually-hidden">
                  Tìm kiếm tên biểu mẫu, mã hiệu
                </label>
                <i
                  className="fa-solid fa-magnifying-glass position-absolute"
                  aria-hidden="true"
                  style={{ left: '12px', top: '12px', color: '#475569' }}
                />
                <input
                  id="templateSearchInput"
                  type="text"
                  className="form-control"
                  style={{ paddingLeft: '36px', borderColor: '#CBD5E1', borderRadius: '6px' }}
                  placeholder="Tìm kiếm tên biểu mẫu, mã hiệu..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="col-md-5">
              <label htmlFor="templateCategorySelect" className="visually-hidden">
                Lọc theo nhóm biểu mẫu
              </label>
              <select
                id="templateCategorySelect"
                className="form-select"
                style={{ borderColor: '#CBD5E1', borderRadius: '6px' }}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="all">Tất cả nhóm biểu mẫu</option>
                <option value="doan_vien">Đoàn viên và gia nhập</option>
                <option value="to_cong_doan">Tổ Công đoàn bộ phận</option>
                <option value="tro_cap">Chăm lo và trợ cấp</option>
                <option value="thi_dua">Thi đua và khen thưởng</option>
                <option value="tro_von">Quỹ trợ vốn</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-5" style={{ color: '#475569' }}>
            Đang tải danh mục biểu mẫu...
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-5" style={{ color: '#475569' }}>
            <p className="fw-bold mb-1" style={{ color: '#0F172A' }}>Không tìm thấy biểu mẫu phù hợp</p>
            <p className="small mb-0">Vui lòng thử từ khóa khác hoặc chọn toàn bộ chuyên mục.</p>
          </div>
        ) : (
          <div className="ledger-list">
            {filtered.map((t) => (
              <article
                key={t.id}
                className="d-flex justify-content-between align-items-center flex-wrap gap-3 py-3"
                style={{ borderBottom: '1px solid #E2E8F0' }}
              >
                <div className="min-w-0 flex-grow-1">
                  <div className="d-flex align-items-baseline gap-3 mb-1 flex-wrap">
                    <span className="ledger-code">{t.code}</span>
                    <h2 className="fw-bold mb-0" style={{ fontSize: '15.5px', color: '#0F172A' }}>{t.title}</h2>
                  </div>
                  {t.description && (
                    <p className="mb-1" style={{ color: '#334155', fontSize: '13.5px', maxWidth: '72ch' }}>{t.description}</p>
                  )}
                  <div className="meta-quiet">
                    <span>{t.downloads_count || 0} lượt tải</span>
                    <span>{t.file_size || 'DOCX'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(t)}
                  disabled={downloadingId === t.id}
                  className="btn-portal-access border-0 flex-shrink-0 text-nowrap"
                >
                  {downloadingId === t.id ? 'Đang tải...' : 'Tải biểu mẫu'}
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default BieuMau;
