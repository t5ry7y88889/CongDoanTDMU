import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getSiteSettings } from '../utils/siteSettingsCache';

const SYSTEM_EXTERNAL_LINKS = [
  { title: 'Đại học Thủ Dầu Một', url: 'https://tdmu.edu.vn/' },
  { title: 'Đảng bộ TDMU', url: 'https://danguy.tdmu.edu.vn/' },
  { title: 'Trung tâm Học liệu', url: 'https://btvhl.tdmu.edu.vn/' },
  { title: 'Tổng LĐLĐ Việt Nam', url: 'https://congdoanvietnam.vn/' },
  { title: 'LĐLĐ tỉnh Bình Dương', url: 'https://binhduong.congdoan.vn/' },
  { title: 'PM Quản lý đoàn viên', url: 'http://doanvien.congdoan.vn/' }
];

const Footer = () => {
  const [settings, setSettings] = useState({
    brandTitle: 'Công đoàn Trường Đại học Thủ Dầu Một',
    address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
    hotline: '(0274) 3.815.184',
    email: 'congdoan@tdmu.edu.vn',
    websiteUrl: 'congdoan.tdmu.edu.vn'
  });

  useEffect(() => {
    getSiteSettings()
      .then((res) => {
        if (res.success && res.data) {
          const rawTitle = (res.data.siteName || res.data.brandTitle || '').trim();
          const normalizedTitle =
            rawTitle && rawTitle === rawTitle.toUpperCase()
              ? 'Công đoàn Trường Đại học Thủ Dầu Một'
              : (rawTitle || 'Công đoàn Trường Đại học Thủ Dầu Một');
          setSettings((prev) => ({
            ...prev,
            brandTitle: normalizedTitle,
            address: res.data.address || prev.address,
            hotline: res.data.hotline || prev.hotline,
            email: res.data.email || prev.email
          }));
        }
      })
      .catch(() => {});
  }, []);

  return (
    <footer className="portal-footer">
      <div className="container">
        <div className="row gy-4 align-items-start">
          <div className="col-lg-6 text-start">
            <h2 className="footer-heading">{settings.brandTitle}</h2>
            <div className="footer-mono-sub">Thu Dau Mot University Trade Union · Nhiệm kỳ 2023 - 2028</div>
            <p className="footer-address mb-2">
              {settings.address}
            </p>
            <p className="footer-note-muted mb-0">
              Đồ án Cơ sở ngành, Viện Công nghệ số, ĐH Thủ Dầu Một · Nhóm thực hiện: Nguyễn Bình Dương, Trần Hồng Thanh, Phạm Anh Tuấn.
            </p>
          </div>

          <div className="col-lg-3 col-sm-6 text-start">
            <h2 className="footer-col-label">Liên hệ văn phòng</h2>
            <div className="footer-mono-phone mb-1">{settings.hotline}</div>
            <div className="mb-1">
              <a href={`mailto:${settings.email}`} className="footer-link">{settings.email}</a>
            </div>
            <div className="footer-note-muted mb-2">{settings.websiteUrl}</div>
            <Link to="/dang-nhap?redirect=/admin" className="footer-link-quiet">
              Đăng nhập cán bộ &amp; Ban Biên tập
            </Link>
          </div>

          <div className="col-lg-3 col-sm-6 text-start">
            <h2 className="footer-col-label">Chuyên mục &amp; Tổ Công đoàn</h2>
            <ul className="list-unstyled mb-0 footer-nav-list">
              <li><Link to="/tin-tuc" className="footer-link">Tin tức và hoạt động</Link></li>
              <li><Link to="/phuc-loi-doan-vien" className="footer-link">Chính sách phúc lợi</Link></li>
              <li><Link to="/van-ban" className="footer-link">Văn bản chỉ đạo</Link></li>
              <li><Link to="/bieu-mau" className="footer-link">Biểu mẫu nghiệp vụ</Link></li>
              <li><Link to="/lien-he" className="footer-link">Gửi góp ý &amp; Danh bạ Tổ CĐ</Link></li>
            </ul>
          </div>
        </div>

        <div className="footer-links-strip" aria-label="Liên kết hệ thống">
          <span className="footer-links-label">Liên kết hệ thống</span>
          <ul className="footer-links-list">
            {SYSTEM_EXTERNAL_LINKS.map((item) => (
              <li key={item.url}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-ext-link"
                >
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
