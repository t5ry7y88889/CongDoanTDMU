import React, { useState, useEffect } from 'react';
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

  const filteredNotices = notices.filter((n) => {
    const matchesCategory = currentCategory === 'all' || n.category === currentCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesQuery =
      !q ||
      (n.title && n.title.toLowerCase().includes(q)) ||
      (n.code && n.code.toLowerCase().includes(q)) ||
      (n.description && n.description.toLowerCase().includes(q)) ||
      (n.issuer && n.issuer.toLowerCase().includes(q));
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="container my-3">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Chính sách chăm lo &amp; Phúc lợi đoàn viên</span>
      </div>

      <div className="row g-4 align-items-start">
        <div className="col-lg-9">
          <div className="portal-surface p-3 p-md-4 mb-4">
            <div className="mb-3">
              <h1 className="page-header-clean mb-2">Chăm lo và phúc lợi đoàn viên</h1>
              <p className="small mb-0" style={{ color: '#475569' }}>
                Tổng hợp các văn bản, thỏa thuận hợp tác ưu đãi và chính sách chăm lo đời sống cho đoàn viên, người lao động Công đoàn Trường Đại học Thủ Dầu Một.
              </p>
            </div>

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4 pb-3 border-bottom">
              <div className="d-flex flex-wrap gap-2">
                {[
                  { id: 'all', label: 'Tất cả thông báo' },
                  { id: 'phuc_loi', label: 'Chương trình phúc lợi' },
                  { id: 'uu_dai', label: 'Chính sách ưu đãi' },
                  { id: 'le_tet', label: 'Chăm lo Lễ Tết' },
                  { id: 'tro_cap', label: 'Hướng dẫn chế độ & trợ cấp' }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`doc-tab-btn ${currentCategory === cat.id ? 'active' : ''}`}
                    onClick={() => setCurrentCategory(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div style={{ minWidth: '220px' }}>
                <label htmlFor="welfareSearchInput" className="visually-hidden">
                  Tìm kiếm thông báo phúc lợi
                </label>
                <input
                  id="welfareSearchInput"
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Tìm theo số hiệu, nội dung..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <div className="text-center py-5" style={{ color: '#475569' }}>
                <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true" />
                Đang tải danh sách thông báo phúc lợi...
              </div>
            ) : filteredNotices.length === 0 ? (
              <div className="text-center py-5" style={{ color: '#475569' }}>
                <p className="fw-bold mb-1" style={{ color: '#0F172A' }}>Không tìm thấy thông báo phúc lợi phù hợp</p>
                <p className="small mb-0">Vui lòng chọn chuyên mục khác hoặc xóa từ khóa tìm kiếm.</p>
              </div>
            ) : (
              <div className="row g-3">
                {filteredNotices.map((n) => (
                  <div key={n.id} className="col-md-6">
                    <article className="h-100 p-3 bg-white rounded border d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                          <span
                            style={{
                              background: '#F7F8FA',
                              color: '#002855',
                              fontWeight: 700,
                              fontSize: '12px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              border: '1px solid #CBD5E1',
                              fontVariantNumeric: 'tabular-nums'
                            }}
                          >
                            Số: {n.code}
                          </span>
                          <span className="small" style={{ fontSize: '12.5px', color: '#475569', fontVariantNumeric: 'tabular-nums' }}>
                            {formatViDate(n.date) || n.date}
                          </span>
                        </div>

                        <h2 className="mb-2" style={{ fontFamily: "'Merriweather', Georgia, serif", fontSize: '15px', fontWeight: 700, lineHeight: 1.45 }}>
                          <button
                            type="button"
                            onClick={() => setSelectedNotice(n)}
                            className="p-0 border-0 bg-transparent text-start fw-bold"
                            style={{ color: '#002855' }}
                          >
                            {n.title}
                          </button>
                        </h2>

                        {n.issuer && (
                          <div className="small mb-2" style={{ fontSize: '12px', color: '#475569' }}>
                            Đơn vị ban hành: <strong>{n.issuer}</strong>
                          </div>
                        )}

                        <p
                          className="small mb-3"
                          style={{
                            color: '#334155',
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            lineHeight: 1.55
                          }}
                        >
                          {n.description}
                        </p>
                      </div>

                      <div className="border-top pt-3 mt-auto">
                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                          <span className="badge bg-light text-dark border" style={{ fontSize: '11px' }}>
                            {n.category_name || 'Phúc lợi đoàn viên'}
                          </span>
                          <div className="d-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-sm py-1 px-2 fw-semibold"
                              style={{ fontSize: '12.5px', color: '#002855', border: '1px solid #002855', background: '#FFFFFF' }}
                              onClick={() => setSelectedNotice(n)}
                            >
                              Xem văn bản
                            </button>
                            {n.template_code ? (
                              <Link
                                to="/bieu-mau"
                                className="btn btn-sm btn-light border py-1 px-2 fw-semibold text-dark"
                                style={{ fontSize: '12.5px' }}
                              >
                                Mẫu {n.template_code}
                              </Link>
                            ) : n.file_url ? (
                              <a
                                href={n.file_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-sm btn-light border py-1 px-2 fw-semibold text-dark"
                                style={{ fontSize: '12.5px' }}
                              >
                                Tải tài liệu
                              </a>
                            ) : null}
                          </div>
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
            <div className="p-3" style={{ fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
              <p className="mb-2">Theo Quy chế hoạt động Công đoàn TDMU, thủ tục trợ cấp khó khăn, thăm hỏi thực hiện qua 3 bước:</p>
              <ol className="ps-3 mb-3" style={{ color: '#334155' }}>
                <li className="mb-1">
                  Tải biểu mẫu <strong>BM-03/CĐ</strong> tại mục <Link to="/bieu-mau" className="fw-bold text-decoration-none">Biểu mẫu</Link>.
                </li>
                <li className="mb-1">Xin xác nhận của <strong>Tổ trưởng Tổ Công đoàn cơ sở</strong>.</li>
                <li>Nộp hồ sơ giấy kèm minh chứng về <strong>Văn phòng Công đoàn Trường</strong> để xét duyệt.</li>
              </ol>
              <div className="p-2 rounded border" style={{ background: '#F8FAFC', fontSize: '12px', color: '#475569' }}>
                Hồ sơ trợ cấp nộp trực tiếp bằng bản giấy có chữ ký xác nhận của Tổ Công đoàn để đảm bảo đúng thẩm quyền và bảo mật thông tin cá nhân.
              </div>
            </div>
          </div>

          <div className="panel-tdmu mb-3">
            <h2 className="panel-heading-tdmu m-0">Văn phòng Công đoàn TDMU</h2>
            <div className="p-3" style={{ fontSize: '13px', color: '#334155' }}>
              <p className="mb-2">
                <strong>Địa chỉ:</strong> {officeInfo.address}
              </p>
              <p className="mb-2">
                <strong>Điện thoại:</strong> {officeInfo.hotline}
              </p>
              <p className="mb-0">
                <strong>Email:</strong> {officeInfo.email}
              </p>
            </div>
          </div>

          <div className="panel-tdmu">
            <h2 className="panel-heading-tdmu m-0">Tài liệu liên quan</h2>
            <div className="list-group-tdmu">
              <Link to="/bieu-mau" className="list-group-item">
                Kho biểu mẫu nghiệp vụ
              </Link>
              <Link to="/van-ban" className="list-group-item">
                Văn bản chỉ đạo &amp; điều hành
              </Link>
              <a href="https://binhduong.congdoan.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                LĐLĐ Tỉnh Bình Dương
              </a>
            </div>
          </div>
        </aside>
      </div>

      {selectedNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="welfareModalTitle"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1055,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <button
            type="button"
            aria-label="Đóng chi tiết văn bản"
            onClick={() => setSelectedNotice(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.6)',
              border: 'none',
              padding: 0
            }}
          />
          <div
            className="bg-white position-relative w-100"
            style={{
              zIndex: 1,
              maxWidth: '780px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '10px',
              overflow: 'hidden',
              border: '1px solid #E2E8F0',
              boxShadow: '0 20px 44px rgba(15, 23, 42, 0.24)'
            }}
          >
            <div className="py-3 px-4 text-white d-flex justify-content-between align-items-center" style={{ background: '#002855' }}>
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

            <div className="p-4 overflow-auto" style={{ background: '#F8FAFC', flex: 1 }}>
              <div
                className="bg-white p-4 rounded border"
                style={{
                  fontFamily: "'Merriweather', 'Times New Roman', serif",
                  lineHeight: 1.65,
                  color: '#0F172A',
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
                  <h3 style={{ fontWeight: 700, textTransform: 'uppercase', color: '#002855', fontSize: '17px', lineHeight: 1.45 }}>
                    {selectedNotice.title}
                  </h3>
                </div>

                <div className="my-3" style={{ whiteSpace: 'pre-line' }}>
                  {selectedNotice.content_text || selectedNotice.description}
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

            <div className="px-4 py-2 bg-white border-top d-flex justify-content-between align-items-center">
              <span className="small" style={{ color: '#475569' }}>Công đoàn Trường Đại học Thủ Dầu Một</span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-light border btn-sm fw-semibold"
                  onClick={() => setSelectedNotice(null)}
                >
                  Đóng
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm fw-semibold"
                  style={{ background: '#002855', borderColor: '#002855' }}
                  onClick={() => window.print()}
                >
                  <i className="fa-solid fa-print me-1" aria-hidden="true" /> In văn bản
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
