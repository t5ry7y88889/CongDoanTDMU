import React, { Suspense, lazy } from 'react';

const QuanLyTinTuc = lazy(() => import('../QuanLyTinTuc'));
const QuanLyCanBo = lazy(() => import('../QuanLyCanBo'));
const QuanLyCoCauToChuc = lazy(() => import('../QuanLyCoCauToChuc'));
const QuanLyBanners = lazy(() => import('../QuanLyBanners'));
const QuanLyPhucLoi = lazy(() => import('../QuanLyPhucLoi'));
const QuanLyBangDieuHanh = lazy(() => import('../QuanLyBangDieuHanh'));
const QuanLyCauHinhHeThong = lazy(() => import('../QuanLyCauHinhHeThong'));
const QuanLyHomThuGopY = lazy(() => import('../QuanLyHomThuGopY'));
const QuanLyKhoVanBan = lazy(() => import('../QuanLyKhoVanBan'));
const QuanLyNhatKyTacNghiep = lazy(() => import('../QuanLyNhatKyTacNghiep'));
const QuanLyLichXuatBan = lazy(() => import('../QuanLyLichXuatBan'));

const ModuleFallback = () => (
  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748B', fontSize: '13px', gap: '8px' }}>
    <i className="fa-solid fa-circle-notch fa-spin text-primary" /> Đang tải phân hệ quản trị...
  </div>
);

export default function StudioAdminModulesRouter({
  activeNav,
  currentUser,
  onEditArticle,
  onNewArticle,
  onOpenAuthModal,
  onGoToEditor
}) {
  return (
    <Suspense fallback={<ModuleFallback />}>
      {activeNav === 'articles' ? (
        <QuanLyTinTuc
          currentUser={currentUser}
          onEditArticle={onEditArticle}
          onNewArticle={onNewArticle}
        />
      ) : activeNav === 'dashboard' ? (
        <QuanLyBangDieuHanh />
      ) : activeNav === 'organization' ? (
        <QuanLyCoCauToChuc currentUser={currentUser} />
      ) : activeNav === 'users' ? (
        <QuanLyCanBo onOpenAuthModal={onOpenAuthModal} currentUser={currentUser} />
      ) : activeNav === 'banners' ? (
        <QuanLyBanners />
      ) : activeNav === 'welfare' ? (
        <QuanLyPhucLoi />
      ) : activeNav === 'documents' ? (
        <QuanLyKhoVanBan initialTab="documents" />
      ) : activeNav === 'templates' ? (
        <QuanLyKhoVanBan initialTab="templates" />
      ) : activeNav === 'feedback' ? (
        <QuanLyHomThuGopY />
      ) : activeNav === 'schedule' ? (
        <QuanLyLichXuatBan onGoToEditor={onGoToEditor} />
      ) : activeNav === 'audits' ? (
        <QuanLyNhatKyTacNghiep />
      ) : activeNav === 'settings' ? (
        <QuanLyCauHinhHeThong />
      ) : (
        <QuanLyBangDieuHanh />
      )}
    </Suspense>
  );
}
