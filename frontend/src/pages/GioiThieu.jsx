import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const GioiThieu = () => {
  const [stats, setStats] = useState({ online: 1, totalViews: 0 });
  const [externalLinks, setExternalLinks] = useState([]);

  useEffect(() => {
    // 1. Fetch live access stats
    fetch('/api/stats/realtime')
      .then(res => res.json())
      .then(data => {
        if (data && data.success) {
          setStats({
            online: data.online || 1,
            totalViews: data.totalViews || 0
          });
        }
      })
      .catch(() => {});

    // 2. Fetch live external links
    fetch('/api/external-links')
      .then(res => res.json())
      .then(data => {
        if (data && data.success && Array.isArray(data.data)) {
          setExternalLinks(data.data);
        }
      })
      .catch(() => {});

    // 3. Heartbeat ping
    fetch('/api/stats/ping', { method: 'POST' }).catch(() => {});
  }, []);

  return (
    <div className="container my-4">
      {/* Breadcrumb */}
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span className="text-muted">Giới thiệu</span>
      </div>

      <div className="row g-4">
        {/* CỘT TRÁI (9 PHẦN): NỘI DUNG GIỚI THIỆU */}
        <div className="col-lg-9">
          <div className="content-box">
            <h1 className="tieudelon">
              QUÁ TRÌNH HÌNH THÀNH &amp; PHÁT TRIỂN
            </h1>
            
            <p className="lead" style={{ fontSize: '15.5px', fontWeight: 600, color: '#002855', lineHeight: 1.7 }}>
              Công đoàn cơ sở Trường Đại học Thủ Dầu Một là tổ chức chính trị - xã hội của cán bộ, giảng viên, nhân viên và người lao động thuộc Trường Đại học Thủ Dầu Một, trực thuộc sự lãnh đạo của Đảng ủy Trường và sự chỉ đạo của Liên đoàn Lao động Tỉnh Bình Dương.
            </p>
            
            <h2 className="fw-bold mt-4 d-flex align-items-center" style={{ fontSize: '17px', color: '#002855' }}>
              I. TÔN CHỈ &amp; MỤC ĐÍCH HOẠT ĐỘNG
            </h2>
            <p style={{ lineHeight: 1.8 }}>
              Đại diện, chăm lo và bảo vệ quyền, lợi ích hợp pháp, chính đáng của đoàn viên và người lao động; tham gia quản lý, kiểm tra, giám sát hoạt động tại cơ sở; tuyên truyền, vận động cán bộ, viên chức học tập nâng cao trình độ chuyên môn, kỹ năng nghề nghiệp, chấp hành pháp luật, đồng hành xây dựng Trường Đại học Thủ Dầu Một phát triển bền vững.
            </p>

            <h2 className="fw-bold mt-4 d-flex align-items-center" style={{ fontSize: '17px', color: '#002855' }}>
              II. DẤU ẤN PHONG TRÀO TIÊU BIỂU
            </h2>
            <ul className="list-group list-group-flush mb-4">
              <li className="list-group-item px-0 py-2 border-0 d-flex align-items-start gap-2">
                <i className="fa-solid fa-check mt-1" aria-hidden="true" style={{ color: '#B45309' }} />
                <div><strong>Cờ thi đua xuất sắc</strong> của Tổng Liên đoàn Lao động Việt Nam trao tặng cho Công đoàn cơ sở vững mạnh.</div>
              </li>
              <li className="list-group-item px-0 py-2 border-0 d-flex align-items-start gap-2">
                <i className="fa-solid fa-check mt-1" aria-hidden="true" style={{ color: '#B45309' }} />
                <div><strong>Bằng khen của Chủ tịch UBND Tỉnh Bình Dương</strong> trong phong trào thi đua lao động giỏi, lao động sáng tạo.</div>
              </li>
              <li className="list-group-item px-0 py-2 border-0 d-flex align-items-start gap-2">
                <i className="fa-solid fa-check mt-1" aria-hidden="true" style={{ color: '#B45309' }} />
                <div><strong>Mạng lưới 16 Tổ Công đoàn bộ phận</strong> phối hợp chăm lo thiết thực đời sống vật chất, tinh thần cho toàn thể cán bộ, giảng viên và người lao động nhà trường.</div>
              </li>
            </ul>

            <div className="p-3 rounded border" style={{ background: '#F8FAFC' }}>
              <h3 className="fw-bold mb-1" style={{ fontSize: '14.5px', color: '#002855' }}>
                Phương châm hành động nhiệm kỳ 2023 - 2028:
              </h3>
              <p className="mb-1 fw-bold text-dark" style={{ fontFamily: "'Merriweather', Georgia, serif", fontSize: '15.5px' }}>
                &ldquo;Đổi mới - Dân chủ - Đoàn kết - Phát triển&rdquo;
              </p>
              <small style={{ color: '#475569' }}>
                Vì quyền lợi hợp pháp, chính đáng của đoàn viên và người lao động Trường Đại học Thủ Dầu Một.
              </small>
            </div>
          </div>
        </div>

        {/* CỘT PHẢI (3 PHẦN): LIÊN KẾT & WIDGET */}
        <div className="col-lg-3">
          {/* Liên Kết Website */}
          <div className="panel-tdmu mb-4">
            <div className="panel-heading-tdmu">
              <i className="fa-solid fa-link me-2 text-primary"></i>Liên kết website
            </div>
            <div className="list-group list-group-flush" style={{ fontSize: '13.5px' }}>
              {externalLinks.length > 0 ? (
                externalLinks.map(l => (
                  <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="list-group-item list-group-item-action py-2">
                    <i className="fa-solid fa-chevron-right me-2 text-muted small"></i>{l.title}
                  </a>
                ))
              ) : (
                <>
                  <a href="https://tdmu.edu.vn/" target="_blank" rel="noreferrer" className="list-group-item list-group-item-action py-2">
                    <i className="fa-solid fa-chevron-right me-2 text-muted small"></i>Đại học Thủ Dầu Một
                  </a>
                  <a href="https://danguy.tdmu.edu.vn/" target="_blank" rel="noreferrer" className="list-group-item list-group-item-action py-2">
                    <i className="fa-solid fa-chevron-right me-2 text-muted small"></i>Đảng Bộ ĐH Thủ Dầu Một
                  </a>
                  <a href="https://congdoanvietnam.vn" target="_blank" rel="noreferrer" className="list-group-item list-group-item-action py-2">
                    <i className="fa-solid fa-chevron-right me-2 text-muted small"></i>Tổng LĐLĐ Việt Nam
                  </a>
                </>
              )}
            </div>
          </div>

          {/* Thống Kê Truy Cập Widget */}
          <div className="panel-tdmu">
            <div className="panel-heading-tdmu">
              <i className="fa-solid fa-chart-simple me-2 text-warning"></i>Thống kê truy cập
            </div>
            <div className="p-3" style={{ fontSize: '13.5px' }}>
              <div className="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
                <span><i className="fa-solid fa-users text-primary me-2"></i>Đang trực tuyến:</span>
                <strong className="text-primary">{stats.online.toLocaleString('vi-VN')}</strong>
              </div>
              <div className="d-flex justify-content-between align-items-center">
                <span><i className="fa-solid fa-eye text-success me-2"></i>Tổng lượt xem:</span>
                <strong className="text-success">{stats.totalViews.toLocaleString('vi-VN')}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GioiThieu;
