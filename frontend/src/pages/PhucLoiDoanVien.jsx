import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { formatViDate } from '../utils/formatDate';

const PhucLoiDoanVien = () => {
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentCategory, setCurrentCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [officeInfo, setOfficeInfo] = useState({
    address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
    hotline: '(0274) 3.815.184',
    email: 'congdoan@tdmu.edu.vn'
  });

  useEffect(() => {
    if (!selectedNotice) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedNotice(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedNotice]);

  useEffect(() => {
    let active = true;
    fetch('/api/welfare')
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.data)) {
          setNotices(res.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    getSiteSettings()
      .then((res) => {
        if (active && res.success && res.data) {
          setOfficeInfo((prev) => ({
            address: res.data.address || prev.address,
            hotline: res.data.hotline || prev.hotline,
            email: res.data.email || prev.email
          }));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Build real category tabs dynamically from API data (eliminating dead hardcoded tabs)
  const categoryTabs = useMemo(() => {
    const map = new Map();
    notices.forEach((n) => {
      const key = n.category || 'khac';
      const label = n.category_name || 'Chính sách khác';
      const prev = map.get(key) || { id: key, label, count: 0 };
      prev.count += 1;
      map.set(key, prev);
    });
    return [{ id: 'all', label: 'Tất cả', count: notices.length }, ...map.values()];
  }, [notices]);

  const filteredNotices = notices.filter((n) => {
    const matchesCategory = currentCategory === 'all' || n.category === currentCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesQuery =
      !q ||
      (n.title && n.title.toLowerCase().includes(q)) ||
      (n.code && n.code.toLowerCase().includes(q)) ||
      (n.description && n.description.toLowerCase().includes(q)) ||
      (n.target_audience && n.target_audience.toLowerCase().includes(q)) ||
      (n.issuer && n.issuer.toLowerCase().includes(q));
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Chính sách chăm lo &amp; Phúc lợi đoàn viên</span>
      </div>

      <div className="row g-4 align-items-start">
        <div className="col-lg-9">
          <div className="portal-surface p-3 p-md-4 mb-4">
            <div className="subpage-header d-flex flex-wrap justify-content-between align-items-end gap-3">
              <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                <h1 className="page-header-clean mb-2">Chăm lo và phúc lợi đoàn viên</h1>
                <p className="small mb-0" style={{ color: '#52627A', maxWidth: '58ch' }}>
                  Tổng hợp các văn bản, chương trình chăm lo sức khỏe, vay vốn và chính sách trợ cấp áp dụng cho đoàn viên, người lao động Công đoàn Trường Đại học Thủ Dầu Một.
                </p>
              </div>
              <div style={{ flex: '0 0 290px', maxWidth: '100%' }}>
                <label htmlFor="welfareSearchInput" className="visually-hidden">
                  Tìm kiếm thông báo phúc lợi
                </label>
                <input
                  id="welfareSearchInput"
                  type="search"
                  className="form-control form-control-sm"
                  style={{ minHeight: '40px', borderColor: '#CBD3DE', borderRadius: '5px', fontSize: '13.5px' }}
                  placeholder="Tìm số hiệu, đối tượng, nội dung..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="doc-filter-bar mb-4" role="tablist" aria-label="Nhóm chính sách phúc lợi">
              {categoryTabs.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={currentCategory === cat.id}
                  className={`doc-tab-btn ${currentCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setCurrentCategory(cat.id)}
                >
                  {cat.label} ({cat.count})
                </button>
              ))}
            </div>

            {loading ? (
              <div className="text-center py-5" style={{ color: '#475569' }}>
                <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true" />
                Đang tải danh sách thông báo phúc lợi...
              </div>
            ) : filteredNotices.length === 0 ? (
              <div className="text-center py-5 rounded border" style={{ background: '#F4F6FA', color: '#475569' }}>
                <p className="fw-bold mb-1" style={{ color: '#182230' }}>Không tìm thấy chính sách phúc lợi phù hợp</p>
                <p className="small mb-0">Vui lòng chọn chuyên mục khác hoặc xóa từ khóa tìm kiếm.</p>
              </div>
            ) : (
              <div className="row g-3">
                {filteredNotices.map((n) => (
                  <div key={n.id} className="col-md-6">
                    <article className="welfare-policy-card">
                      <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                        <span className="welfare-code-tag">{n.code}</span>
                        <span className="small" style={{ fontSize: '12.5px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                          {formatViDate(n.date) || n.date}
                        </span>
                      </div>

                      <h2 className="mb-2" style={{ fontFamily: "'Be Vietnam Pro', sans-serif", fontSize: '15.5px', fontWeight: 600, lineHeight: 1.44 }}>
                        <button
                          type="button"
                          onClick={() => setSelectedNotice(n)}
                          className="p-0 border-0 bg-transparent text-start"
                          style={{ color: '#182230', fontWeight: 600 }}
                        >
                          {n.title}
                        </button>
                      </h2>

                      {n.description && (
                        <p
                          className="small mb-2"
                          style={{
                            color: '#334155',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            lineHeight: 1.55
                          }}
                        >
                          {n.description}
                        </p>
                      )}

                      <div className="welfare-meta-box mt-auto">
                        <div className="welfare-meta-row">
                          <span className="welfare-meta-label">Đối tượng</span>
                          <span style={{ color: '#182230' }}>{n.target_audience || n.target || 'Toàn thể đoàn viên TDMU'}</span>
                        </div>
                        <div className="welfare-meta-row">
                          <span className="welfare-meta-label">Mức hỗ trợ</span>
                          <span style={{ color: '#334155' }}>{n.budget_range || n.amount || 'Theo quy chế Công đoàn'}</span>
                        </div>
                        {n.issuer && (
                          <div className="welfare-meta-row">
                            <span className="welfare-meta-label">Ban hành</span>
                            <span style={{ color: '#475569' }}>{n.issuer}</span>
                          </div>
                        )}
                      </div>

                      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2 border-top">
                        <span className="badge bg-light text-dark border" style={{ fontSize: '11.5px', fontWeight: 600 }}>
                          {n.category_name || 'Phúc lợi đoàn viên'}
                        </span>
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="btn-tdmu-outline btn-tdmu-outline-accent"
                            onClick={() => setSelectedNotice(n)}
                          >
                            Xem toàn văn
                          </button>
                          {n.template_code ? (
                            <Link to="/bieu-mau" className="btn-tdmu-outline">
                              Mẫu {n.template_code}
                            </Link>
                          ) : n.file_url ? (
                            <a
                              href={n.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-tdmu-outline"
                            >
                              Tải tệp
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="col-lg-3" aria-label="Hướng dẫn thủ tục và liên hệ">
          <div className="panel-tdmu mb-3">
            <h2 className="panel-heading-tdmu m-0">Quy trình giải quyết chế độ</h2>
            <div className="p-3" style={{ fontSize: '13.5px', lineHeight: 1.6, color: '#334155' }}>
              <p className="mb-2">Thủ tục trợ cấp khó khăn, thăm hỏi thực hiện qua 3 bước:</p>
              <ol className="ps-3 mb-3" style={{ color: '#334155' }}>
                <li className="mb-1">
                  Tải biểu mẫu <strong>BM-03/CĐ</strong> tại mục{' '}
                  <Link to="/bieu-mau" className="fw-bold text-decoration-underline">Biểu mẫu</Link>.
                </li>
                <li className="mb-1">Xin xác nhận của <strong>Tổ trưởng Tổ Công đoàn cơ sở</strong>.</li>
                <li>Nộp hồ sơ giấy kèm minh chứng về <strong>Văn phòng Công đoàn Trường</strong> để xét duyệt.</li>
              </ol>
              <div className="p-3 rounded" style={{ background: '#F4F6FA', fontSize: '12.5px', color: '#52627A' }}>
                Hồ sơ trợ cấp nộp trực tiếp bằng bản giấy có chữ ký xác nhận của Tổ Công đoàn để đảm bảo đúng thẩm quyền.
              </div>
            </div>
          </div>

          <div className="panel-tdmu mb-3">
            <h2 className="panel-heading-tdmu m-0">Văn phòng Công đoàn TDMU</h2>
            <div className="p-3" style={{ fontSize: '13px', color: '#334155' }}>
              <p className="mb-2"><strong>Địa chỉ:</strong> {officeInfo.address}</p>
              <p className="mb-2"><strong>Điện thoại:</strong> {officeInfo.hotline}</p>
              <p className="mb-0">
                <strong>Email:</strong>{' '}
                <a href={`mailto:${officeInfo.email}`} className="fw-semibold text-decoration-none">
                  {officeInfo.email}
                </a>
              </p>
            </div>
          </div>

          <div className="panel-tdmu">
            <h2 className="panel-heading-tdmu m-0">Tài liệu liên quan</h2>
            <div className="list-group-tdmu">
              <Link to="/bieu-mau" className="list-group-item">Kho biểu mẫu nghiệp vụ</Link>
              <Link to="/van-ban" className="list-group-item">Văn bản chỉ đạo &amp; điều hành</Link>
              <a href="https://binhduong.congdoan.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                LĐLĐ Tỉnh Bình Dương
              </a>
            </div>
          </div>
        </aside>
      </div>

      {selectedNotice && (
        <div className="tdmu-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="welfareModalTitle">
          <button
            type="button"
            className="tdmu-modal-scrim"
            aria-label="Đóng chi tiết văn bản"
            onClick={() => setSelectedNotice(null)}
          />
          <div className="tdmu-modal-dialog" style={{ maxWidth: '780px' }}>
            <div className="py-3 px-4 text-white d-flex justify-content-between align-items-center" style={{ background: '#0B4F9C' }}>
              <h2 id="welfareModalTitle" className="fw-bold mb-0" style={{ fontSize: '15px' }}>
                Chi tiết văn bản chính sách phúc lợi
              </h2>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Đóng"
                onClick={() => setSelectedNotice(null)}
              />
            </div>

            <div className="p-4 overflow-auto" style={{ background: '#F4F6FA', flex: 1 }}>
              <div
                className="bg-white p-4 rounded border"
                style={{
                  fontFamily: "'Be Vietnam Pro', 'Times New Roman', serif",
                  lineHeight: 1.7,
                  color: '#182230',
                  fontSize: '14.5px'
                }}
              >
                <div className="d-flex justify-content-between mb-4 text-center flex-wrap gap-3" style={{ fontSize: '13px' }}>
                  <div>
                    <strong>{(selectedNotice.issuer || 'CÔNG ĐOÀN TRƯỜNG ĐH THỦ DẦU MỘT').toUpperCase()}</strong>
                    <br />
                    <span>Số: <strong>{selectedNotice.code}</strong></span>
                  </div>
                  <div>
                    <strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong>
                    <br />
                    <span style={{ borderBottom: '1px solid #334155', paddingBottom: '2px' }}>Độc lập - Tự do - Hạnh phúc</span>
                    <br />
                    <span style={{ fontStyle: 'italic', fontSize: '12px', display: 'inline-block', marginTop: '4px', color: '#475569' }}>
                      Ngày ban hành: {formatViDate(selectedNotice.date) || selectedNotice.date || '-'}
                    </span>
                  </div>
                </div>

                <div className="text-center my-3">
                  <h3 style={{ fontWeight: 700, textTransform: 'uppercase', color: '#182230', fontSize: '17px', lineHeight: 1.45 }}>
                    {selectedNotice.title}
                  </h3>
                </div>

                <div className="welfare-meta-box my-3" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  <div className="welfare-meta-row">
                    <span className="welfare-meta-label">Đối tượng</span>
                    <span>{selectedNotice.target_audience || selectedNotice.target || 'Toàn thể đoàn viên TDMU'}</span>
                  </div>
                  <div className="welfare-meta-row">
                    <span className="welfare-meta-label">Mức hỗ trợ</span>
                    <span>{selectedNotice.budget_range || selectedNotice.amount || 'Theo quy chế Công đoàn'}</span>
                  </div>
                </div>

                <div className="my-3" style={{ whiteSpace: 'pre-line' }}>
                  {selectedNotice.content || selectedNotice.content_text || selectedNotice.description}
                </div>

                <div className="mt-4 pt-3 border-top d-flex justify-content-between align-items-start flex-wrap gap-3" style={{ fontSize: '12.5px' }}>
                  <div style={{ color: '#475569' }}>
                    <strong>Nơi nhận:</strong> Ban Giám hiệu; 16 Tổ Công đoàn trực thuộc; Đoàn viên CĐ; Lưu VP CĐ.
                  </div>
                  <div className="text-center">
                    <strong>TM. BAN THƯỜNG VỤ CÔNG ĐOÀN TDMU</strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2 bg-white border-top d-flex justify-content-between align-items-center flex-wrap gap-2">
              <span className="small" style={{ color: '#475569' }}>Công đoàn Trường Đại học Thủ Dầu Một</span>
              <div className="d-flex gap-2">
                <button type="button" className="btn-tdmu-outline" onClick={() => setSelectedNotice(null)}>
                  Đóng
                </button>
                <button type="button" className="btn-tdmu-primary" onClick={() => window.print()}>
                  <i className="fa-solid fa-print" aria-hidden="true" />
                  <span>In văn bản</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PhucLoiDoanVien;
