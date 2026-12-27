import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getSiteSettings } from '../utils/siteSettingsCache';

const SYSTEM_EXTERNAL_LINKS = [
  { id: 1, title: 'Đại học Thủ Dầu Một', url: 'https://tdmu.edu.vn/' },
  { id: 2, title: 'Đảng bộ TDMU', url: 'https://danguy.tdmu.edu.vn/' },
  { id: 3, title: 'Trung tâm Học liệu', url: 'https://lib.tdmu.edu.vn/' },
  { id: 4, title: 'Tổng LĐLĐ Việt Nam', url: 'https://congdoanvietnam.vn/' },
  { id: 5, title: 'LĐLĐ TP. Hồ Chí Minh', url: 'https://congdoantphochiminh.org.vn/' },
  { id: 6, title: 'PM Quản lý đoàn viên', url: 'http://doanvien.congdoan.vn/' }
];

const DEFAULT_FOOTER_SETTINGS = {
  brandTitle: 'Công đoàn Trường Đại học Thủ Dầu Một',
  brandSub: 'Thu Dau Mot University Trade Union',
  tenure: 'Nhiệm kỳ 2023 - 2028',
  address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh',
  hotline: '(0274) 3.815.184',
  email: 'congdoan@tdmu.edu.vn',
  websiteUrl: 'congdoan.tdmu.edu.vn',
  footerNote: 'Đồ án Cơ sở ngành, Viện Công nghệ số, ĐH Thủ Dầu Một · Nhóm thực hiện: Nguyễn Bình Dương, Trần Hồng Thanh, Phạm Anh Tuấn.'
};

function formatTelHref(phone) {
  const firstNumber = String(phone || '').split(/[/,;|]/)[0] || '';
  return firstNumber.replace(/[^0-9+]/g, '');
}

const Footer = () => {
  const [settings, setSettings] = useState(DEFAULT_FOOTER_SETTINGS);
  const [externalLinks, setExternalLinks] = useState([]);

  useEffect(() => {
    let active = true;

    const loadSettings = () => {
      getSiteSettings()
        .then((res) => {
          if (!active) return;
          if (res && res.success && res.data) {
            const d = res.data;
            const rawTitle = (d.siteName || d.brandTitle || '').trim();
            const normalizedTitle =
              rawTitle === 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT'
                ? 'Công đoàn Trường Đại học Thủ Dầu Một'
                : (rawTitle || DEFAULT_FOOTER_SETTINGS.brandTitle);
            setSettings({
              brandTitle: normalizedTitle,
              brandSub: (d.brandSub || '').trim() || DEFAULT_FOOTER_SETTINGS.brandSub,
              tenure: (d.tenure || '').trim() || DEFAULT_FOOTER_SETTINGS.tenure,
              address: (d.address || '').trim() || DEFAULT_FOOTER_SETTINGS.address,
              hotline: (d.hotline || '').trim() || DEFAULT_FOOTER_SETTINGS.hotline,
              email: (d.email || '').trim() || DEFAULT_FOOTER_SETTINGS.email,
              websiteUrl: (d.websiteUrl || '').trim() || DEFAULT_FOOTER_SETTINGS.websiteUrl,
              footerNote: (d.footerNote || '').trim() || DEFAULT_FOOTER_SETTINGS.footerNote
            });
          }
        })
        .catch(() => {});

      fetch('/api/external-links')
        .then((r) => r.json())
        .then((res) => {
          if (!active) return;
          if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
            setExternalLinks(res.data);
          }
        })
        .catch(() => {});
    };

    loadSettings();
    window.addEventListener('tdmu_settings_updated', loadSettings);
    return () => {
      active = false;
      window.removeEventListener('tdmu_settings_updated', loadSettings);
    };
  }, []);

  const linksToRender = externalLinks.length > 0 ? externalLinks : SYSTEM_EXTERNAL_LINKS;
  const subLine = settings.brandSub.includes(settings.tenure)
    ? settings.brandSub
    : `${settings.brandSub} · ${settings.tenure}`;
  const telHref = formatTelHref(settings.hotline);

  return (
    <footer className="portal-footer">
      <div className="container">
        <div className="row gy-4 align-items-start">
          <div className="col-lg-6 text-start">
            <h2 className="footer-heading">{settings.brandTitle}</h2>
            <div className="footer-mono-sub">{subLine}</div>
            <p className="footer-address mb-2">
              {settings.address}
            </p>
            <p className="footer-note-muted mb-0">
              {settings.footerNote}
            </p>
          </div>

          <div className="col-lg-3 col-sm-6 text-start">
            <h2 className="footer-col-label">Liên hệ văn phòng</h2>
            <div className="footer-mono-phone mb-1">
              <a href={telHref ? `tel:${telHref}` : '#'} className="footer-link">
                {settings.hotline}
              </a>
            </div>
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
            {linksToRender.map((item) => (
              <li key={item.id || item.url}>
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
