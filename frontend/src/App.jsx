import React, { Suspense, lazy, useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import BookmarksDrawer from './components/BookmarksDrawer';
import AppDialogs from './components/common/AppDialogs';
import Home from './pages/Home';
import { BookmarkProvider } from './context/BookmarkContext';
import { useBookmarks } from './context/useBookmarks';

const GioiThieu = lazy(() => import('./pages/GioiThieu'));
const CoCauToChuc = lazy(() => import('./pages/CoCauToChuc'));
const TinTuc = lazy(() => import('./pages/TinTuc'));
const PhucLoiDoanVien = lazy(() => import('./pages/PhucLoiDoanVien'));
const VanBan = lazy(() => import('./pages/VanBan'));
const BieuMau = lazy(() => import('./pages/BieuMau'));
const LienHe = lazy(() => import('./pages/LienHe'));
const BaiViet = lazy(() => import('./pages/BaiViet'));
const PhongBienTapStudio = lazy(() => import('./pages/PhongBienTapStudio'));
const DangNhap = lazy(() => import('./pages/DangNhap'));
const HoSoCaNhan = lazy(() => import('./pages/HoSoCaNhan'));

const PageLoader = () => (
  <div className="container py-5 my-4 text-center text-muted">
    <i className="fa-solid fa-circle-notch fa-spin fa-2x mb-2" style={{ color: '#002B52' }}></i>
    <div className="small">Đang tải nội dung...</div>
  </div>
);

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="container my-5 py-5 text-center">
          <div className="p-4 mx-auto" style={{ maxWidth: '600px', borderRadius: '8px', background: '#FFFBEB', border: '1px solid #FDE68A' }}>
            <i className="fa-solid fa-triangle-exclamation fa-3x mb-3" style={{ color: '#B45309' }} aria-hidden="true" />
            <h1 className="fw-bold" style={{ fontSize: '20px', color: '#0F172A' }}>Đã có lỗi xảy ra khi tải nội dung</h1>
            <p className="small mb-3" style={{ color: '#475569' }}>Hệ thống đã tự động ghi nhận nhật ký lỗi. Vui lòng bấm làm mới hoặc quay lại trang chủ.</p>
            {import.meta.env.DEV && this.state.error && (
              <div className="text-start bg-white p-3 rounded border mb-3 overflow-auto" style={{ maxHeight: '200px', fontSize: '12px' }}>
                <strong style={{ color: '#B91C1C' }}>{this.state.error.toString()}</strong>
                <pre className="mt-2 mb-0" style={{ fontSize: '11px', whiteSpace: 'pre-wrap', color: '#475569' }}>
                  {this.state.error.stack}
                </pre>
              </div>
            )}
            <div className="d-flex justify-content-center gap-2 flex-wrap">
              <button type="button" className="btn-portal-access border-0" onClick={() => window.location.reload()}>
                Làm mới trang
              </button>
              <a
                href="/"
                style={{
                  background: '#FFFFFF',
                  color: '#334155',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 600,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center'
                }}
              >
                Về trang chủ
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const LinkInterceptor = ({ children }) => {
  const navigate = useNavigate();

  useEffect(() => {
    const handleLinkClick = (e) => {
      const a = e.target.closest('a');
      if (a && a.href) {
        const url = new URL(a.href);
        if (url.origin === window.location.origin) {
          if (url.pathname === '/admin.html' || url.pathname === '/admin' || url.pathname === '/admin/studio') {
            e.preventDefault();
            navigate('/admin' + url.search + url.hash);
            return;
          }
          if (url.pathname.endsWith('.html')) {
            e.preventDefault();
            let route = url.pathname.replace('.html', '');
            if (route === '/index') route = '/';
            navigate(route + url.search + url.hash);
          }
        }
      }
    };

    document.addEventListener('click', handleLinkClick);
    return () => document.removeEventListener('click', handleLinkClick);
  }, [navigate]);

  return <>{children}</>;
};

const ROUTE_TITLES = [
  { match: (p) => p === '/' || p === '/index', title: 'Cổng Thông Tin Công Đoàn - Trường Đại học Thủ Dầu Một' },
  { match: (p) => p === '/gioi-thieu' || p === '/gioithieu', title: 'Giới thiệu - Công đoàn TDMU' },
  { match: (p) => p === '/co-cau-to-chuc' || p === '/cocautochuc', title: 'Cơ cấu tổ chức - Công đoàn TDMU' },
  { match: (p) => p === '/tin-tuc' || p === '/tintuc', title: 'Tin tức & Hoạt động - Công đoàn TDMU' },
  { match: (p) => p === '/bai-viet' || p === '/baiviet', title: 'Chi tiết bài viết - Công đoàn TDMU' },
  { match: (p) => p === '/phuc-loi' || p === '/phuc-loi-doan-vien' || p === '/phucloi', title: 'Chăm lo & Phúc lợi đoàn viên - Công đoàn TDMU' },
  { match: (p) => p === '/van-ban' || p === '/vanban', title: 'Kho Văn bản - Công đoàn TDMU' },
  { match: (p) => p === '/bieu-mau' || p === '/bieumau', title: 'Biểu mẫu nghiệp vụ - Công đoàn TDMU' },
  { match: (p) => p === '/lien-he' || p === '/lienhe', title: 'Góp ý & Liên hệ - Công đoàn TDMU' },
  { match: (p) => ['/dang-nhap', '/dangnhap', '/dang-ky', '/dangky'].includes(p), title: 'Đăng nhập & Đăng ký - Công đoàn TDMU' },
  { match: (p) => ['/ho-so', '/hoso', '/tai-khoan', '/taikhoan'].includes(p), title: 'Hồ sơ cá nhân - Công đoàn TDMU' },
  { match: (p) => p.startsWith('/admin'), title: 'Phòng Biên Tập & Quản Trị - Công đoàn TDMU' }
];

function AppContent() {
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const { bookmarks, removeBookmark } = useBookmarks();
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin') || location.pathname === '/admin.html';
  const isAuthStandalone = ['/dang-nhap', '/dangnhap', '/dang-ky', '/dangky'].includes(location.pathname);

  useEffect(() => {
    const pathLower = (location.pathname || '/').toLowerCase();
    const matched = ROUTE_TITLES.find((r) => r.match(pathLower));
    document.title = matched ? matched.title : 'Cổng Thông Tin Công Đoàn - Trường Đại học Thủ Dầu Một';
  }, [location.pathname]);

  if (isAdmin) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/admin" element={<PhongBienTapStudio />} />
            <Route path="/admin/studio" element={<PhongBienTapStudio />} />
            <Route path="/admin.html" element={<PhongBienTapStudio />} />
            <Route path="*" element={<PhongBienTapStudio />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (isAuthStandalone) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="*" element={<DangNhap />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <LinkInterceptor>
      <a
        href="#main-content"
        className="visually-hidden-focusable"
        style={{
          position: 'absolute',
          zIndex: 9999,
          background: '#002B52',
          color: '#FFFFFF',
          padding: '10px 16px',
          fontWeight: 700,
          textDecoration: 'none',
          borderRadius: '0 0 6px 0'
        }}
      >
        Chuyển đến nội dung chính
      </a>
      <div className="main-content-wrapper">
        <Navbar
          onOpenBookmarks={() => setIsBookmarksOpen(true)}
          bookmarkCount={bookmarks.length}
        />

        <main id="main-content" className="portal-main">
          <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/index" element={<Home />} />
              <Route path="/gioi-thieu" element={<GioiThieu />} />
              <Route path="/co-cau-to-chuc" element={<CoCauToChuc />} />
              <Route path="/tin-tuc" element={<TinTuc />} />
              <Route path="/phuc-loi" element={<PhucLoiDoanVien />} />
              <Route path="/phuc-loi-doan-vien" element={<PhucLoiDoanVien />} />
              <Route path="/van-ban" element={<VanBan />} />
              <Route path="/bieu-mau" element={<BieuMau />} />
              <Route path="/lien-he" element={<LienHe />} />
              <Route path="/bai-viet" element={<BaiViet />} />
              <Route path="/admin" element={<PhongBienTapStudio />} />
              <Route path="/admin/studio" element={<PhongBienTapStudio />} />
              <Route path="/admin.html" element={<PhongBienTapStudio />} />

              {/* Aliases without hyphens */}
              <Route path="/gioithieu" element={<GioiThieu />} />
              <Route path="/cocautochuc" element={<CoCauToChuc />} />
              <Route path="/tintuc" element={<TinTuc />} />
              <Route path="/phucloi" element={<PhucLoiDoanVien />} />
              <Route path="/vanban" element={<VanBan />} />
              <Route path="/bieumau" element={<BieuMau />} />
              <Route path="/lienhe" element={<LienHe />} />
              <Route path="/baiviet" element={<BaiViet />} />
              <Route path="/dang-nhap" element={<DangNhap />} />
              <Route path="/dangnhap" element={<DangNhap />} />
              <Route path="/dang-ky" element={<DangNhap />} />
              <Route path="/dangky" element={<DangNhap />} />
              <Route path="/ho-so" element={<HoSoCaNhan />} />
              <Route path="/hoso" element={<HoSoCaNhan />} />
              <Route path="/tai-khoan" element={<HoSoCaNhan />} />
              <Route path="/taikhoan" element={<HoSoCaNhan />} />

              <Route path="*" element={<Home />} />
            </Routes>
          </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <Footer />

      <BookmarksDrawer
        isOpen={isBookmarksOpen}
        onClose={() => setIsBookmarksOpen(false)}
        bookmarks={bookmarks}
        onRemoveBookmark={removeBookmark}
      />
    </LinkInterceptor>
  );
}

function App() {
  return (
    <BookmarkProvider>
      <BrowserRouter>
        <AppContent />
        <AppDialogs />
      </BrowserRouter>
    </BookmarkProvider>
  );
}

export default App;
