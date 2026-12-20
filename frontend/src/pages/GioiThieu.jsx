import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const FALLBACK_EXTERNAL_LINKS = [
  { id: 1, title: 'Đại học Thủ Dầu Một', url: 'https://tdmu.edu.vn/' },
  { id: 2, title: 'Đảng Bộ ĐH Thủ Dầu Một', url: 'https://danguy.tdmu.edu.vn/' },
  { id: 3, title: 'Tổng LĐLĐ Việt Nam', url: 'https://congdoanvietnam.vn' },
  { id: 4, title: 'LĐLĐ Tỉnh Bình Dương', url: 'https://binhduong.congdoan.vn/' },
  { id: 5, title: 'Báo Lao Động', url: 'https://laodong.vn/' },
  { id: 6, title: 'Phần mềm quản lý đoàn viên', url: 'http://doanvien.congdoan.vn/' }
];

const GioiThieu = () => {
  const [stats, setStats] = useState({ online: 1, totalViews: 0 });
  const [externalLinks, setExternalLinks] = useState([]);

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

            <p className="article-reading-measure fw-semibold" style={{ fontSize: '15.5px', color: '#002855' }}>
              Công đoàn cơ sở Trường Đại học Thủ Dầu Một là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động thuộc Trường Đại học Thủ Dầu Một, trực thuộc sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo của Liên đoàn Lao động Tỉnh Bình Dương.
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
                <strong>Bằng khen của Chủ tịch UBND Tỉnh Bình Dương</strong> trong phong trào thi đua lao động giỏi, lao động sáng tạo.
              </li>
              <li>
                <strong>Mạng lưới 16 Tổ Công đoàn bộ phận</strong> phối hợp chăm lo thiết thực đời sống vật chất, tinh thần cho toàn thể cán bộ, giảng viên và người lao động nhà trường.
              </li>
            </ul>

            <div className="p-3" style={{ background: '#F7F8FA', border: '1px solid #E2E8F0', borderRadius: '6px' }}>
              <h3 className="fw-bold mb-1" style={{ fontSize: '14.5px', color: '#002855' }}>
                Phương châm hành động nhiệm kỳ 2023 - 2028
              </h3>
              <p className="mb-1 fw-bold" style={{ fontFamily: "'Merriweather', Georgia, serif", fontSize: '16px', color: '#0F172A' }}>
                &ldquo;Đổi mới - Dân chủ - Đoàn kết - Phát triển&rdquo;
              </p>
              <small style={{ color: '#475569' }}>
                Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một.
              </small>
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
