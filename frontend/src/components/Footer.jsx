import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getSiteSettings } from '../utils/siteSettingsCache';

const Footer = () => {
  const [settings, setSettings] = useState({
    brandTitle: 'CÔNG ĐOÀN CƠ SỞ TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT',
    address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
    hotline: '(0274) 3.815.184',
    email: 'congdoan@tdmu.edu.vn',
    websiteUrl: 'congdoan.tdmu.edu.vn'
  });

  useEffect(() => {
    getSiteSettings()
      .then((res) => {
        if (res.success && res.data) {
          setSettings((prev) => ({
            ...prev,
            brandTitle: res.data.siteName || res.data.brandTitle || prev.brandTitle,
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
            <p className="mb-1">
              <i className="fa-solid fa-location-dot me-2 footer-icon" aria-hidden="true" />
              Địa chỉ: {settings.address}
            </p>
            <p className="mb-1">
              <i className="fa-solid fa-phone me-2 footer-icon" aria-hidden="true" />
              Điện thoại: {settings.hotline}
            </p>
            <p className="mb-1">
              <i className="fa-solid fa-envelope me-2 footer-icon" aria-hidden="true" />
              Email: <a href={`mailto:${settings.email}`} className="footer-link">{settings.email}</a>
            </p>
            <p className="mb-0">
              <i className="fa-solid fa-globe me-2 footer-icon" aria-hidden="true" />
              Cổng thông tin: {settings.websiteUrl}
            </p>
          </div>

          <div className="col-lg-3 col-sm-6 text-start">
            <h2 className="footer-heading footer-heading-accent">Chuyên mục chính</h2>
            <ul className="list-unstyled mb-0 footer-nav-list">
              <li><Link to="/tin-tuc" className="footer-link">Tin tức và hoạt động</Link></li>
              <li><Link to="/van-ban" className="footer-link">Văn bản chỉ đạo</Link></li>
              <li><Link to="/phuc-loi-doan-vien" className="footer-link">Chính sách phúc lợi</Link></li>
              <li><Link to="/bieu-mau" className="footer-link">Biểu mẫu nghiệp vụ</Link></li>
              <li><Link to="/lien-he" className="footer-link">Danh bạ 16 Tổ CĐ và góp ý</Link></li>
            </ul>
          </div>

          <div className="col-lg-3 col-sm-6 text-lg-end text-start">
            <h2 className="footer-heading footer-heading-accent">Thông tin đề tài</h2>
            <p className="mb-1">Đồ án Cơ sở ngành - Viện Công nghệ số, ĐH Thủ Dầu Một</p>
            <p className="mb-2 footer-note-muted">
              Nhóm thực hiện: Nguyễn Bình Dương, Trần Hồng Thanh, Phạm Anh Tuấn
            </p>
            <Link to="/dang-nhap?redirect=/admin" className="footer-link-quiet">
              Đăng nhập cán bộ
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
