import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const FALLBACK_EXTERNAL_LINKS = [
  { id: 1, title: 'Đại học Thủ Dầu Một', url: 'https://tdmu.edu.vn/' },
  { id: 2, title: 'Đảng Bộ ĐH Thủ Dầu Một', url: 'https://danguy.tdmu.edu.vn/' },
  { id: 3, title: 'Tổng Liên đoàn Lao động Việt Nam', url: 'https://congdoanvietnam.vn/' },
  { id: 4, title: 'Liên đoàn Lao động tỉnh Bình Dương', url: 'https://binhduong.congdoan.vn/' },
  { id: 5, title: 'Trung tâm Học liệu ĐH Thủ Dầu Một', url: 'https://btvhl.tdmu.edu.vn/' },
  { id: 6, title: 'Phần mềm quản lý công đoàn viên', url: 'http://doanvien.congdoan.vn/' }
];

const GioiThieu = () => {
  const [stats, setStats] = useState({ online: 1, totalViews: 0 });
  const [externalLinks, setExternalLinks] = useState([]);
  const [showPhoto, setShowPhoto] = useState(true);

  useEffect(() => {
    fetch('/api/stats/realtime')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.success) {
          setStats({
            online: data.online || 1,
            totalViews: data.totalViews || 0
          });
        }
      })
      .catch(() => {});

    fetch('/api/external-links')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.success && Array.isArray(data.data) && data.data.length > 0) {
          setExternalLinks(data.data);
        }
      })
      .catch(() => {});

    fetch('/api/stats/ping', { method: 'POST' }).catch(() => {});
  }, []);

  const linksToRender = externalLinks.length > 0 ? externalLinks : FALLBACK_EXTERNAL_LINKS;

  return (
    <div className="container my-4">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Giới thiệu</span>
      </div>

      <div className="row g-4 align-items-start">
        <div className="col-lg-8">
          <div className="portal-surface p-3 p-md-4">
            <h1 className="page-header-clean">Quá trình hình thành và phát triển</h1>

            <p className="article-reading-measure" style={{ fontSize: '15.5px', color: '#182230', fontWeight: 500, lineHeight: 1.7 }}>
              Công đoàn cơ sở Trường Đại học Thủ Dầu Một tiền thân là <strong>Công đoàn Trường Cao đẳng Sư phạm tỉnh Bình Dương</strong>, chính thức được thành lập vào ngày <strong>24/06/2009</strong> cùng dấu mốc thành lập Trường Đại học Thủ Dầu Một. Công đoàn Trường là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động nhà trường, hoạt động dưới sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo trực tiếp của Liên đoàn Lao động tỉnh Bình Dương.
            </p>

            {showPhoto && (
              <figure className="gioi-thieu-figure my-4">
                <img
                  src="/uploads/cadres/gioi-thieu-dai-hoi.jpg"
                  alt="Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một"
                  onError={() => setShowPhoto(false)}
                />
                <figcaption>Đại hội Công đoàn cơ sở Trường Đại học Thủ Dầu Một</figcaption>
              </figure>
            )}

            <div className="gioi-thieu-facts my-4" aria-label="Thông tin khái quát Công đoàn Trường">
              <div className="gioi-thieu-fact-cell">
                <span className="gioi-thieu-fact-val font-mono-code">24/06/2009</span>
                <span className="gioi-thieu-fact-key">Ngày thành lập</span>
              </div>
              <div className="gioi-thieu-fact-cell">
                <span className="gioi-thieu-fact-val font-mono-code">700+</span>
                <span className="gioi-thieu-fact-key">Công đoàn viên</span>
              </div>
              <div className="gioi-thieu-fact-cell">
                <span className="gioi-thieu-fact-val font-mono-code">13 BCH · 3 UBKT</span>
                <span className="gioi-thieu-fact-key">Cơ cấu lãnh đạo</span>
              </div>
              <div className="gioi-thieu-fact-cell">
                <span className="gioi-thieu-fact-val font-mono-code">3 CĐBP &amp; Tổ CĐ</span>
                <span className="gioi-thieu-fact-key">Mạng lưới trực thuộc</span>
              </div>
            </div>

            <h2 className="section-header-clean mt-4">Quy mô và cơ cấu tổ chức</h2>
            <p className="article-reading-measure">
              Trải qua quá trình xây dựng và trưởng thành, Công đoàn cơ sở Trường Đại học Thủ Dầu Một hiện quy tụ <strong>hơn 700 công đoàn viên</strong> là giảng viên, viên chức và người lao động. Bộ máy tổ chức gồm <strong>Ban Chấp hành 13 thành viên</strong> (1 Chủ tịch, 2 Phó Chủ tịch, 10 Ủy viên), <strong>Ủy ban Kiểm tra 3 thành viên</strong>, cùng <strong>3 Công đoàn bộ phận</strong> và hệ thống các <strong>Tổ Công đoàn trực thuộc</strong> tại các khoa, viện, trung tâm và phòng ban chức năng.
            </p>
            <p className="mb-0" style={{ fontSize: '14px' }}>
              <Link to="/co-cau-to-chuc" className="fw-semibold text-decoration-none" style={{ color: '#0B4F9C' }}>
                Xem chi tiết Ban Chấp hành, Công đoàn bộ phận và các Tổ Công đoàn
              </Link>
            </p>

            <h2 className="section-header-clean mt-4">Tôn chỉ và mục đích hoạt động</h2>
            <p className="article-reading-measure">
              Đại diện, chăm lo và bảo vệ quyền, lợi ích hợp pháp, chính đáng của đoàn viên và người lao động; tham gia quản lý, kiểm tra, giám sát hoạt động tại cơ sở; tuyên truyền, vận động cán bộ, viên chức học tập nâng cao trình độ chuyên môn, kỹ năng nghề nghiệp, chấp hành pháp luật, đồng hành xây dựng Trường Đại học Thủ Dầu Một phát triển bền vững.
            </p>

            <h2 className="section-header-clean mt-4">Dấu ấn phong trào tiêu biểu</h2>
            <ul className="article-reading-measure ps-3 mb-4">
              <li className="mb-2">
                <strong>Cờ thi đua xuất sắc</strong> của Tổng Liên đoàn Lao động Việt Nam trao tặng cho Công đoàn cơ sở vững mạnh.
              </li>
              <li className="mb-2">
                <strong>Bằng khen của Chủ tịch UBND tỉnh Bình Dương</strong> trong phong trào thi đua lao động giỏi, lao động sáng tạo.
              </li>
              <li>
                <strong>Hệ thống 3 Công đoàn bộ phận và các Tổ Công đoàn trực thuộc</strong> phối hợp chăm lo thiết thực đời sống vật chất, tinh thần cho hơn 700 công đoàn viên toàn trường.
              </li>
            </ul>

            <div className="motto-banner mt-4">
              <div className="small fw-semibold" style={{ color: '#E2E7EE' }}>
                Phương châm hành động nhiệm kỳ 2023 - 2028
              </div>
              <div className="motto-banner-quote">
                &ldquo;Đổi mới - Dân chủ - Đoàn kết - Phát triển&rdquo;
              </div>
              <div className="small" style={{ color: '#CBD3DE' }}>
                Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một.
              </div>
            </div>
          </div>
        </div>

        <aside className="col-lg-4 d-flex flex-column gap-4">
          <div className="portal-surface p-3 p-md-4">
            <h2 className="section-header-clean">Liên kết website</h2>
            <ul className="quiet-link-list">
              {linksToRender.map((l) => (
                <li key={l.id || l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer">
                    {l.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="stats-quiet-box">
            <h2 className="section-header-clean">Thống kê truy cập</h2>
            <div className="stats-quiet-row">
              <span>Đang truy cập</span>
              <span className="stats-quiet-value">{stats.online.toLocaleString('vi-VN')}</span>
            </div>
            <div className="stats-quiet-row">
              <span>Tổng lượt xem</span>
              <span className="stats-quiet-value">{stats.totalViews.toLocaleString('vi-VN')}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default GioiThieu;
