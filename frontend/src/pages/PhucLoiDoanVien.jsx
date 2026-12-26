import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import SubpageHeader from '../components/SubpageHeader';
import DocumentViewerModal from '../components/DocumentViewerModal';
import { getSiteSettings } from '../utils/siteSettingsCache';
import { formatViDate } from '../utils/formatDate';

function extractSourceUrl(item) {
  const txt = `${item?.content || ''} ${item?.description || ''}`;
  const m = txt.match(/https:\/\/congdoan\.tdmu\.edu\.vn\/[^\s]+/i);
  return m ? m[0] : '';
}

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
    <>
      <SubpageHeader
        breadcrumbs={[{ label: 'Chính sách chăm lo & Phúc lợi' }]}
        title="Chăm lo và phúc lợi đoàn viên"
        description="Tổng hợp thông báo, kết quả chăm lo và chương trình phúc lợi đoàn viên gốc từ Công đoàn Trường và Liên đoàn Lao động."
        rightSlot={
          <div style={{ minWidth: '250px', width: '100%', maxWidth: '300px' }}>
            <label htmlFor="welfareSearchInput" className="visually-hidden">
              Tìm kiếm thông báo phúc lợi
            </label>
            <input
              id="welfareSearchInput"
              type="search"
              className="form-control form-control-sm"
              style={{ minHeight: '40px', borderColor: 'var(--line-control)', borderRadius: '6px', fontSize: '13.5px', color: 'var(--ink-primary)' }}
              placeholder="Tìm số hiệu, nội dung..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        }
      />

      <div className="subpage-content">
        <div className="container">
          <div className="row g-4 align-items-start">
            <div className="col-lg-8">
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
                <div className="text-center py-5" style={{ color: 'var(--ink-secondary)' }}>
                  <i className="fa-solid fa-spinner fa-spin me-2" aria-hidden="true" />
                  Đang tải danh sách thông báo phúc lợi...
                </div>
              ) : filteredNotices.length === 0 ? (
                <div className="text-center py-5 rounded-3 bg-white p-4" style={{ color: 'var(--ink-secondary)', boxShadow: 'var(--shadow-card)' }}>
                  <p className="fw-bold mb-1" style={{ color: 'var(--ink-primary)' }}>Không tìm thấy chính sách phúc lợi phù hợp</p>
                  <p className="small mb-0">Vui lòng chọn chuyên mục khác hoặc xóa từ khóa tìm kiếm.</p>
                </div>
              ) : (
                <div className="row g-3">
                  {filteredNotices.map((n) => (
                    <div key={n.id} className="col-md-6">
                      <article className="welfare-policy-card">
                        <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                          <span className="welfare-code-tag">{n.code}</span>
                          <span className="small" style={{ fontSize: '12.5px', color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
                            {formatViDate(n.date) || n.date}
                          </span>
                        </div>

                        <h2 className="mb-3" style={{ fontFamily: "'Be Vietnam Pro', sans-serif", fontSize: '15.5px', fontWeight: 600, lineHeight: 1.44 }}>
                          <button
                            type="button"
                            onClick={() => setSelectedNotice(n)}
                            className="p-0 border-0 bg-transparent text-start"
                            style={{ color: 'var(--ink-primary)', fontWeight: 600 }}
                          >
                            {n.title}
                          </button>
                        </h2>

                        <div className="welfare-meta-box mt-auto">
                          <div className="welfare-meta-row">
                            <span className="welfare-meta-label">Đối tượng</span>
                            <span style={{ color: 'var(--ink-primary)' }}>{n.target_audience || n.target || 'Đoàn viên công đoàn, người lao động'}</span>
                          </div>
                          {n.issuer && (
                            <div className="welfare-meta-row">
                              <span className="welfare-meta-label">Ban hành</span>
                              <span style={{ color: 'var(--ink-secondary)' }}>{n.issuer}</span>
                            </div>
                          )}
                          {n.file_size && (
                            <div className="welfare-meta-row">
                              <span className="welfare-meta-label">Tệp đính kèm</span>
                              <span style={{ color: 'var(--ink-muted)', fontVariantNumeric: 'tabular-nums' }}>PDF · {n.file_size}</span>
                            </div>
                          )}
                        </div>

                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2 border-top" style={{ borderColor: 'var(--line-subtle)' }}>
                          <span className="badge" style={{ background: 'var(--tdmu-tint)', color: 'var(--ink-primary)', border: '1px solid var(--line-subtle)', fontSize: '12px', fontWeight: 600 }}>
                            {n.category_name || 'Phúc lợi đoàn viên'}
                          </span>
                          <div className="d-flex gap-2">
                            <button
                              type="button"
                              className="btn-tdmu-outline btn-tdmu-outline-accent"
                              onClick={() => setSelectedNotice(n)}
                            >
                              <i className="fa-regular fa-eye" aria-hidden="true" style={{ fontSize: '12px' }} />
                              <span>Xem PDF</span>
                            </button>
                            {n.file_url ? (
                              <a
                                href={`/api/welfare/download/${n.id}`}
                                className="btn-tdmu-outline"
                              >
                                <i className="fa-solid fa-download" aria-hidden="true" style={{ fontSize: '12px' }} />
                                <span>Tải về</span>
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

            <aside className="col-lg-4 d-flex flex-column gap-4" aria-label="Hướng dẫn thủ tục và liên hệ">
              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Hướng dẫn tiếp cận chương trình</h2>
                <div className="portal-sidebar-body" style={{ fontSize: '13.5px', lineHeight: 1.6, color: 'var(--ink-secondary)' }}>
                  <p className="mb-2">Các chương trình ưu đãi và thỏa thuận hợp tác phúc lợi được thực hiện qua 3 bước:</p>
                  <ol className="ps-3 mb-3" style={{ color: 'var(--ink-secondary)' }}>
                    <li className="mb-1">Tải và đọc tệp PDF thông báo gốc của chương trình để xem điều kiện và thời hạn áp dụng.</li>
                    <li className="mb-1">Liên hệ <strong>Tổ trưởng Tổ Công đoàn</strong> để xác nhận đối tượng hoặc đăng ký danh sách (nếu có).</li>
                    <li>Trao đổi hoặc nộp hồ sơ giấy (khi văn bản yêu cầu) tại <strong>Văn phòng Công đoàn Trường</strong>.</li>
                  </ol>
                  <div className="p-3" style={{ background: 'var(--tdmu-tint)', borderLeft: '3px solid var(--tdmu-blue)', borderRadius: '0 6px 6px 0', fontSize: '12.5px', color: 'var(--ink-secondary)' }}>
                    Danh mục này đồng bộ nguyên văn các thông báo đã công bố trên congdoan.tdmu.edu.vn; các văn bản cũ mang tính lưu trữ tham khảo.
                  </div>
                </div>
              </div>

              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Văn phòng Công đoàn TDMU</h2>
                <div className="portal-sidebar-body" style={{ fontSize: '13.5px', color: 'var(--ink-secondary)' }}>
                  <p className="mb-2"><strong style={{ color: 'var(--ink-primary)' }}>Địa chỉ:</strong> {officeInfo.address}</p>
                  <p className="mb-2"><strong style={{ color: 'var(--ink-primary)' }}>Điện thoại:</strong> {officeInfo.hotline}</p>
                  <p className="mb-0">
                    <strong style={{ color: 'var(--ink-primary)' }}>Email:</strong>{' '}
                    <a href={`mailto:${officeInfo.email}`} className="fw-semibold text-decoration-none" style={{ color: 'var(--tdmu-blue)' }}>
                      {officeInfo.email}
                    </a>
                  </p>
                </div>
              </div>

              <div className="portal-sidebar-card">
                <h2 className="portal-sidebar-head">Tài liệu liên quan</h2>
                <div className="portal-sidebar-body">
                  <ul className="quiet-link-list">
                    <li><Link to="/bieu-mau">Kho biểu mẫu nghiệp vụ</Link></li>
                    <li><Link to="/van-ban">Văn bản chỉ đạo &amp; điều hành</Link></li>
                    <li>
                      <a href="https://binhduong.congdoan.vn/" target="_blank" rel="noopener noreferrer">
                        Liên đoàn Lao động
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <DocumentViewerModal
        open={Boolean(selectedNotice)}
        onClose={() => setSelectedNotice(null)}
        code={selectedNotice?.code || ''}
        categoryLabel={selectedNotice?.category_name || 'Phúc lợi đoàn viên'}
        title={selectedNotice?.title || ''}
        issuer={selectedNotice?.issuer || ''}
        dateLabel={formatViDate(selectedNotice?.date)}
        fileSize={selectedNotice?.file_size || ''}
        sourceUrl={extractSourceUrl(selectedNotice)}
        fileType={selectedNotice?.file_url ? 'pdf' : 'none'}
        previewUrl={selectedNotice?.file_url ? `/api/welfare/download/${selectedNotice.id}?inline=1` : ''}
        downloadUrl={selectedNotice?.file_url ? `/api/welfare/download/${selectedNotice.id}` : ''}
        note={selectedNotice?.description || ''}
      />
    </>
  );
};

export default PhucLoiDoanVien;
