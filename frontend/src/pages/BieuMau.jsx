import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const BieuMau = () => {
  const [templates, setTemplates] = useState([]);
  const [externalLinks, setExternalLinks] = useState([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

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
  const q = strip(search);

  const filtered = templates.filter((t) => {
    const matchCat = category === 'all' || t.category === category;
    const matchSearch = !q || strip(t.title).includes(q) || strip(t.code).includes(q) || strip(t.description).includes(q);
    return matchCat && matchSearch;
  });

  return (
    <div className="container my-3">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Kho biểu mẫu nghiệp vụ</span>
      </div>
      <div className="row g-4">
        <div className="col-lg-9">
          <div className="content-box">
            <h1 className="tieudelon">KHO BIỂU MẪU NGHIỆP VỤ CÔNG ĐOÀN TDMU</h1>

            <div className="p-3 rounded mb-4 border" style={{ background: '#F8FAFC' }}>
              <div className="row g-2 align-items-center">
                <div className="col-md-7">
                  <div className="position-relative">
                    <label htmlFor="templateSearchInput" className="visually-hidden">
                      Tìm kiếm tên biểu mẫu, mã hiệu
                    </label>
                    <i
                      className="fa-solid fa-magnifying-glass position-absolute"
                      aria-hidden="true"
                      style={{ left: '12px', top: '11px', color: '#64748B' }}
                    />
                    <input
                      id="templateSearchInput"
                      type="text"
                      className="form-control"
                      style={{ paddingLeft: '36px' }}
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
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="all">Tất cả nhóm biểu mẫu</option>
                    <option value="doan_vien">Đoàn viên &amp; Gia nhập</option>
                    <option value="to_cong_doan">Tổ Công đoàn bộ phận</option>
                    <option value="tro_cap">Chăm lo &amp; Trợ cấp</option>
                    <option value="thi_dua">Thi đua &amp; Khen thưởng</option>
                    <option value="tro_von">Quỹ trợ vốn</option>
                  </select>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-5" style={{ color: '#475569' }}>
                <i className="fa-solid fa-circle-notch fa-spin fa-2x mb-2" aria-hidden="true" />
                <div>Đang tải danh mục biểu mẫu...</div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-5" style={{ color: '#475569' }}>
                <p className="fw-bold mb-1" style={{ color: '#0F172A' }}>Không tìm thấy biểu mẫu phù hợp</p>
                <p className="small mb-0">Vui lòng thử từ khóa khác hoặc chọn toàn bộ chuyên mục.</p>
              </div>
            ) : (
              filtered.map((t) => (
                <article
                  key={t.id}
                  className="p-3 border rounded mb-3 d-flex justify-content-between align-items-center bg-white flex-wrap gap-3"
                >
                  <div className="d-flex align-items-start gap-3">
                    <i className="fa-regular fa-file-word fa-2x flex-shrink-0 mt-1" aria-hidden="true" style={{ color: '#002855' }} />
                    <div>
                      <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                        <span
                          style={{
                            background: '#F1F5F9',
                            color: '#002855',
                            border: '1px solid #CBD5E1',
                            borderRadius: '4px',
                            padding: '1px 8px',
                            fontSize: '12px',
                            fontWeight: 700,
                            fontFamily: 'monospace'
                          }}
                        >
                          {t.code}
                        </span>
                        <h2 className="fw-bold mb-0 text-dark" style={{ fontSize: '15px' }}>{t.title}</h2>
                      </div>
                      {t.description && <small className="d-block" style={{ color: '#475569' }}>{t.description}</small>}
                      <div className="mt-1 small" style={{ color: '#475569' }}>
                        <span className="me-3">{t.downloads_count || 0} lượt tải</span>
                        <span>Dung lượng: {t.file_size || 'DOCX'}</span>
                      </div>
                    </div>
                  </div>
                  <a
                    href={`/api/templates/download/${t.id}`}
                    className="btn-portal-access flex-shrink-0 text-nowrap"
                  >
                    <i className="fa-solid fa-download me-2" aria-hidden="true" />
                    <span>Tải biểu mẫu</span>
                  </a>
                </article>
              ))
            )}
          </div>
        </div>

        <aside className="col-lg-3" aria-label="Liên kết đơn vị">
          <div className="panel-tdmu">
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
        </aside>
      </div>
    </div>
  );
};

export default BieuMau;
