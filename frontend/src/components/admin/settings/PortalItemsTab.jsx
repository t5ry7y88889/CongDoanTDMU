import React from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import QuanLyBanners from '../QuanLyBanners';
import AdminStatusBadge from '../common/AdminStatusBadge';
import { AdminLoadingState, AdminEmptyState } from '../common/AdminDataState';

export default function PortalItemsTab({
  section,
  onSelectSection,
  loading,
  portal,
  showHomeBanner,
  settingsLoaded,
  isAdmin,
  togglingBanner,
  onToggleShowHomeBanner
}) {
  const {
    notices,
    links,
    categories,
    openNoticeModal,
    deleteNotice,
    openLinkModal,
    deleteLink,
    openCategoryModal,
    deleteCategory
  } = portal;

  const subPills = [
    { id: 'banners', label: 'Banner chiến dịch', icon: 'fa-images' },
    { id: 'notices', label: 'Thông báo nhanh', icon: 'fa-bullhorn', count: notices.length },
    { id: 'links', label: 'Liên kết ngoài', icon: 'fa-globe', count: links.length },
    { id: 'categories', label: 'Chuyên mục tin tức', icon: 'fa-folder-tree', count: categories.length }
  ];

  const bannerEnabled = String(showHomeBanner).toLowerCase() === 'true';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Sub-pills for Homepage & Portal Display */}
      <div
        role="tablist"
        aria-label="Các mục hiển thị trang chủ"
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          padding: '10px 12px',
          background: '#FFFFFF',
          border: '1px solid #DCE6F2',
          borderRadius: '8px'
        }}
      >
        {subPills.map((pill) => {
          const isActive = section === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectSection?.(pill.id)}
              className={`admin-btn admin-btn--sm ${isActive ? 'admin-btn--primary' : 'admin-btn--secondary'}`}
              style={{
                borderColor: isActive ? '#154E8A' : '#DCE6F2',
                background: isActive ? '#154E8A' : '#F4F7FB',
                color: isActive ? '#FFFFFF' : '#1E293B'
              }}
            >
              <i
                className={`fa-solid ${pill.icon}`}
                style={{ color: isActive ? '#A5C9F2' : '#154E8A' }}
                aria-hidden="true"
              />
              <span>{pill.label}</span>
              {pill.count !== undefined && (
                <span
                  style={{
                    background: isActive ? 'rgba(255,255,255,0.2)' : '#FFFFFF',
                    color: isActive ? '#FFFFFF' : '#154E8A',
                    border: isActive ? '1px solid rgba(255,255,255,0.24)' : '1px solid #DCE6F2',
                    padding: '1px 7px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums'
                  }}
                >
                  {pill.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUBTAB 0: BANNER TRANG CHỦ */}
      {section === 'banners' && (
        <div className="admin-panel" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Quick showHomeBanner toggle bar right above Banner manager */}
          <div
            style={{
              padding: '12px 16px',
              background: '#F4F7FB',
              border: '1px solid #DCE6F2',
              borderRadius: '8px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: '1 1 280px' }}>
              <input
                id="portalShowHomeBannerSwitch"
                type="checkbox"
                checked={bannerEnabled}
                disabled={!settingsLoaded || !isAdmin || togglingBanner}
                onChange={(e) => onToggleShowHomeBanner?.(e.target.checked)}
                style={{
                  width: '18px',
                  height: '18px',
                  marginTop: '2px',
                  accentColor: '#154E8A',
                  cursor: (!settingsLoaded || !isAdmin || togglingBanner) ? 'not-allowed' : 'pointer'
                }}
              />
              <label
                htmlFor="portalShowHomeBannerSwitch"
                style={{
                  cursor: (!settingsLoaded || !isAdmin || togglingBanner) ? 'not-allowed' : 'pointer',
                  margin: 0
                }}
              >
                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#1E293B' }}>
                  Hiển thị dải Banner chiến dịch trên Trang chủ
                </div>
                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px' }}>
                  {!isAdmin
                    ? 'Chỉ Quản trị viên (Admin) mới có quyền bật/tắt hiển thị dải banner trên Trang chủ.'
                    : (!settingsLoaded
                      ? 'Chưa tải được trạng thái cấu hình từ máy chủ nên công tắc đang tạm khóa.'
                      : 'Công tắc này cập nhật trực tiếp cấu hình hiển thị khối Chuyên đề chiến dịch ở Trang chủ.')}
                </div>
              </label>
            </div>
            <AdminStatusBadge tone={bannerEnabled ? 'success' : 'neutral'}>
              {togglingBanner ? 'Đang cập nhật...' : (bannerEnabled ? 'Đang hiển thị' : 'Đang ẩn')}
            </AdminStatusBadge>
          </div>

          <QuanLyBanners embedded />
        </div>
      )}

      {/* SUBTAB 1: THÔNG BÁO NHANH */}
      {section === 'notices' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Danh sách thông báo nhanh (thanh chạy trang chủ)
              </h2>
              <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0' }}>
                Hiển thị ở dải thanh thông báo nhanh trên Trang chủ.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNoticeModal()}
              className="admin-btn admin-btn--primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" />
              <span>Thêm thông báo</span>
            </button>
          </div>

          {loading ? (
            <div style={{ padding: '20px' }}>
              <AdminLoadingState message="Đang tải danh sách thông báo..." />
            </div>
          ) : notices.length === 0 ? (
            <div style={{ padding: '20px' }}>
              <AdminEmptyState
                title="Chưa có thông báo nhanh nào"
                description="Thêm thông báo để hiển thị trên dải chạy ngang đầu Trang chủ."
                actionLabel="Tạo thông báo đầu tiên"
                onAction={() => openNoticeModal()}
                icon="fa-solid fa-bullhorn"
              />
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: 600 }}>
                    <th style={{ padding: '12px 14px', width: '76px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thứ tự</th>
                    <th style={{ padding: '12px 14px', width: '230px', whiteSpace: 'nowrap' }}>Tiêu đề / chủ đề</th>
                    <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Nội dung thông báo</th>
                    <th style={{ padding: '12px 14px', width: '200px', whiteSpace: 'nowrap' }}>Đường dẫn chi tiết</th>
                    <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {notices.map((n, i) => (
                    <tr key={n.id || i} style={{ borderBottom: '1px solid #DCE6F2' }}>
                      <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#154E8A', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        #{n.orderIndex || (i + 1)}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 600, color: '#1E293B' }}>
                        <i className={`fa-solid ${n.icon || 'fa-bullhorn'}`} style={{ color: '#154E8A', marginRight: '8px' }} aria-hidden="true" />
                        {n.title}
                      </td>
                      <td style={{ padding: '12px 14px', color: '#475569', lineHeight: 1.5 }}>{n.content}</td>
                      <td style={{ padding: '12px 14px', color: '#154E8A', fontSize: '12.5px', fontFamily: 'var(--font-mono)' }}>
                        {n.linkUrl || '-'}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <RowActionMenu
                          label={`Tác vụ thông báo ${n.title}`}
                          items={[
                            { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#154E8A', onClick: () => openNoticeModal(n) },
                            { divider: true },
                            { label: 'Xóa thông báo', icon: 'fa-solid fa-trash', danger: true, onClick: () => deleteNotice(n.id, n.title) }
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: LIÊN KẾT NGOÀI HỮU ÍCH */}
      {section === 'links' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Danh sách liên kết website hữu ích
              </h2>
              <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0' }}>
                Hiển thị ở cột bên phải Trang chủ (Tổng LĐLĐ, LĐLĐ TP.HCM, Cổng ĐH TDMU...).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openLinkModal()}
              className="admin-btn admin-btn--primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" />
              <span>Thêm liên kết</span>
            </button>
          </div>

          {loading ? (
            <div style={{ padding: '20px' }}>
              <AdminLoadingState message="Đang tải danh sách liên kết..." />
            </div>
          ) : links.length === 0 ? (
            <div style={{ padding: '20px' }}>
              <AdminEmptyState
                title="Chưa có liên kết ngoài nào"
                description="Thêm liên kết đến Tổng LĐLĐ, LĐLĐ TP.HCM hoặc Cổng ĐH Thủ Dầu Một."
                actionLabel="Thêm liên kết đầu tiên"
                onAction={() => openLinkModal()}
                icon="fa-solid fa-globe"
              />
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: 600 }}>
                    <th style={{ padding: '12px 14px', width: '76px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thứ tự</th>
                    <th style={{ padding: '12px 14px', width: '280px', whiteSpace: 'nowrap' }}>Tên cơ quan / đơn vị</th>
                    <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Địa chỉ URL</th>
                    <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {links.map((l, i) => (
                    <tr key={l.id || i} style={{ borderBottom: '1px solid #DCE6F2' }}>
                      <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#154E8A', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        #{l.orderIndex || (i + 1)}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 600, color: '#1E293B' }}>
                        <i className="fa-solid fa-arrow-up-right-from-square" style={{ color: '#154E8A', marginRight: '8px', fontSize: '12px' }} aria-hidden="true" />
                        {l.title}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <a href={l.url} target="_blank" rel="noreferrer" style={{ color: '#154E8A', textDecoration: 'none', fontSize: '12.5px', wordBreak: 'break-all' }}>
                          {l.url}
                        </a>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <RowActionMenu
                          label={`Tác vụ liên kết ${l.title}`}
                          items={[
                            { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#154E8A', onClick: () => openLinkModal(l) },
                            { divider: true },
                            { label: 'Xóa liên kết', icon: 'fa-solid fa-trash', danger: true, onClick: () => deleteLink(l.id, l.title) }
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: CHUYÊN MỤC TIN TỨC */}
      {section === 'categories' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Quản trị chuyên mục tin tức &amp; bài viết
              </h2>
              <p style={{ fontSize: '12.5px', color: '#475569', margin: '4px 0 0 0' }}>
                Phân loại các tuyến bài viết trên Cổng thông tin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCategoryModal()}
              className="admin-btn admin-btn--primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" />
              <span>Thêm chuyên mục</span>
            </button>
          </div>

          {loading ? (
            <div style={{ padding: '20px' }}>
              <AdminLoadingState message="Đang tải chuyên mục tin tức..." />
            </div>
          ) : categories.length === 0 ? (
            <div style={{ padding: '20px' }}>
              <AdminEmptyState
                title="Chưa có chuyên mục nào"
                description="Tạo chuyên mục để phân loại tin bài trên cổng thông tin."
                actionLabel="Thêm chuyên mục đầu tiên"
                onAction={() => openCategoryModal()}
                icon="fa-solid fa-folder-tree"
              />
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#F4F7FB', borderBottom: '1px solid #DCE6F2', color: '#475569', fontSize: '12.5px', fontWeight: 600 }}>
                    <th style={{ padding: '12px 14px', width: '70px', textAlign: 'center', whiteSpace: 'nowrap' }}>Mã</th>
                    <th style={{ padding: '12px 14px', width: '240px', whiteSpace: 'nowrap' }}>Tên chuyên mục</th>
                    <th style={{ padding: '12px 14px', width: '200px', whiteSpace: 'nowrap' }}>Slug định danh</th>
                    <th style={{ padding: '12px 14px', minWidth: '220px', whiteSpace: 'nowrap' }}>Mô tả chuyên mục</th>
                    <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c, i) => (
                    <tr key={c.id || i} style={{ borderBottom: '1px solid #DCE6F2' }}>
                      <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#154E8A', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        #{c.id || (i + 1)}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 600, color: '#1E293B' }}>
                        <i className="fa-solid fa-folder" style={{ color: '#154E8A', marginRight: '8px', fontSize: '12.5px' }} aria-hidden="true" />
                        {c.name}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '12px',
                            color: '#334155',
                            background: '#F1F5F9',
                            border: '1px solid #CBD5E1',
                            padding: '2px 8px',
                            borderRadius: '4px'
                          }}
                        >
                          {c.slug || '-'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', color: '#475569' }}>
                        {c.description || 'Chuyên mục tin bài chính thức'}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <RowActionMenu
                          label={`Tác vụ chuyên mục ${c.name}`}
                          items={[
                            { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#154E8A', onClick: () => openCategoryModal(c) },
                            { divider: true },
                            { label: 'Xóa chuyên mục', icon: 'fa-solid fa-trash', danger: true, onClick: () => deleteCategory(c.id, c.name) }
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
