import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { notify } from '../utils/dialog';

const CATEGORY_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'doan_vien', label: 'Đoàn viên & gia nhập' },
  { id: 'to_cong_doan', label: 'Tổ Công đoàn' },
  { id: 'tro_cap', label: 'Chăm lo & trợ cấp' },
  { id: 'thi_dua', label: 'Thi đua khen thưởng' },
  { id: 'tro_von', label: 'Quỹ trợ vốn' }
];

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

  const getCount = (catId) => {
    if (catId === 'all') return templates.length;
    return templates.filter((t) => t.category === catId).length;
  };

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Biểu mẫu nghiệp vụ</span>
      </div>

      <div className="portal-surface p-3 p-md-4">
        <div className="subpage-header d-flex flex-wrap justify-content-between align-items-end gap-3">
          <div className="flex-grow-1 min-w-0">
            <h1 className="page-header-clean mb-2">Biểu mẫu nghiệp vụ</h1>
            <p className="small mb-0" style={{ color: '#52627A' }}>
              Tổng hợp {templates.length} mẫu đơn, báo cáo chuẩn định dạng Word để đoàn viên và các Tổ Công đoàn tải về sử dụng.
            </p>
          </div>
          <div className="position-relative" style={{ minWidth: '260px' }}>
            <label htmlFor="templateSearchInput" className="visually-hidden">
              Tìm kiếm tên biểu mẫu, mã hiệu
            </label>
            <i
              className="fa-solid fa-magnifying-glass position-absolute"
              aria-hidden="true"
              style={{ left: '12px', top: '13px', color: '#52627A', fontSize: '12.5px' }}
            />
            <input
              id="templateSearchInput"
              type="search"
              className="form-control form-control-sm"
              style={{ paddingLeft: '34px', minHeight: '40px', borderColor: '#C5D0E0', borderRadius: '6px' }}
              placeholder="Tìm tên biểu mẫu, mã hiệu..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="doc-filter-bar mb-4" role="tablist" aria-label="Nhóm biểu mẫu">
          {CATEGORY_TABS.filter((tab) => tab.id === 'all' || getCount(tab.id) > 0).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={category === tab.id}
              className={`doc-tab-btn ${category === tab.id ? 'active' : ''}`}
              onClick={() => setCategory(tab.id)}
            >
              {tab.label} ({getCount(tab.id)})
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-5" style={{ color: '#475569' }}>
            Đang tải danh mục biểu mẫu...
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-5 rounded border" style={{ background: '#F4F6FA', color: '#475569' }}>
            <p className="fw-bold mb-1" style={{ color: '#182230' }}>Không tìm thấy biểu mẫu phù hợp</p>
            <p className="small mb-0">Vui lòng thử từ khóa khác hoặc chọn toàn bộ chuyên mục.</p>
          </div>
        ) : (
          <div className="ledger-list">
            {filtered.map((t) => (
              <article
                key={t.id}
                className="d-flex justify-content-between align-items-center flex-wrap gap-3 py-3"
                style={{ borderBottom: '1px solid #E2E5EB' }}
              >
                <div className="min-w-0 flex-grow-1">
                  <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                    <span className="welfare-code-tag">{t.code}</span>
                    {t.categoryName && (
                      <span className="small fw-semibold" style={{ color: '#475569' }}>{t.categoryName}</span>
                    )}
                  </div>
                  <h2 className="fw-bold mb-1" style={{ fontSize: '15.5px', color: '#182230' }}>{t.title}</h2>
                  {t.description && (
                    <p className="mb-1" style={{ color: '#334155', fontSize: '13.5px', maxWidth: '72ch' }}>{t.description}</p>
                  )}
                  <div className="meta-quiet" style={{ fontSize: '12.5px' }}>
                    <span>Định dạng: {(t.file_type || 'DOCX').toUpperCase()}</span>
                    <span>Dung lượng: {t.file_size || 'Đang cập nhật'}</span>
                    <span>{t.downloads_count || 0} lượt tải</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(t)}
                  disabled={downloadingId === t.id}
                  className="btn-tdmu-outline btn-tdmu-outline-accent flex-shrink-0"
                >
                  <i className="fa-solid fa-download" aria-hidden="true" style={{ fontSize: '12px' }} />
                  <span>{downloadingId === t.id ? 'Đang tải...' : 'Tải biểu mẫu'}</span>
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
