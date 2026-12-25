import React, { Suspense, lazy } from 'react';

const QuanLyTinTuc = lazy(() => import('../QuanLyTinTuc'));
const QuanLyCanBo = lazy(() => import('../QuanLyCanBo'));
const QuanLyCoCauToChuc = lazy(() => import('../QuanLyCoCauToChuc'));
const QuanLyPhucLoi = lazy(() => import('../QuanLyPhucLoi'));
const QuanLyBangDieuHanh = lazy(() => import('../QuanLyBangDieuHanh'));
const QuanLyCauHinhHeThong = lazy(() => import('../QuanLyCauHinhHeThong'));
const QuanLyHomThuGopY = lazy(() => import('../QuanLyHomThuGopY'));
const QuanLyKhoVanBan = lazy(() => import('../QuanLyKhoVanBan'));

const ModuleFallback = () => (
  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#52627A', fontSize: '13px', gap: '8px' }}>
    <i className="fa-solid fa-circle-notch fa-spin " /> Đang tải phân hệ quản trị...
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
      {activeNav === 'articles' || activeNav === 'schedule' ? (
        <QuanLyTinTuc
          key={`articles-${activeNav}`}
          currentUser={currentUser}
          onEditArticle={onEditArticle}
          onNewArticle={onNewArticle}
          onGoToEditor={onGoToEditor}
          initialView={activeNav === 'schedule' ? 'schedule' : 'articles'}
        />
      ) : activeNav === 'dashboard' ? (
        <QuanLyBangDieuHanh />
      ) : activeNav === 'organization' ? (
        <QuanLyCoCauToChuc currentUser={currentUser} />
      ) : activeNav === 'users' || activeNav === 'audits' ? (
        <QuanLyCanBo
          key={`users-${activeNav}`}
          onOpenAuthModal={onOpenAuthModal}
          currentUser={currentUser}
          initialTab={activeNav === 'audits' ? 'audits' : 'users'}
        />
      ) : activeNav === 'welfare' ? (
        <QuanLyPhucLoi />
      ) : activeNav === 'documents' || activeNav === 'templates' ? (
        <QuanLyKhoVanBan key={`docs-${activeNav}`} initialTab={activeNav === 'templates' ? 'templates' : 'documents'} />
      ) : activeNav === 'feedback' ? (
        <QuanLyHomThuGopY />
      ) : activeNav === 'settings' || activeNav === 'banners' ? (
        <QuanLyCauHinhHeThong key={`settings-${activeNav}`} initialTab={activeNav === 'banners' ? 'banners' : 'notices'} />
      ) : (
        <QuanLyBangDieuHanh />
      )}
    </Suspense>
  );
}
