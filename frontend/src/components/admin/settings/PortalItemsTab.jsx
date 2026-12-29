import React from 'react';
import RowActionMenu from '../../common/RowActionMenu';
import QuanLyBanners from '../QuanLyBanners';

export default function PortalItemsTab({ section, loading, portal }) {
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

  return (
    <>
      {/* SUBTAB 0: BANNER TRANG CHỦ */}
      {section === 'banners' && (
        <div className="admin-panel" style={{ padding: '20px 22px' }}>
          <QuanLyBanners embedded />
        </div>
      )}

      {/* SUBTAB 1: THÔNG BÁO NHANH */}
      {section === 'notices' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Danh sách thông báo nhanh (thanh chạy trang chủ)
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Hiển thị ở dải thanh thông báo nhanh trên Trang chủ.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNoticeModal()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm thông báo
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '76px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thứ tự</th>
                <th style={{ padding: '12px 14px', width: '230px', whiteSpace: 'nowrap' }}>Tiêu đề / chủ đề</th>
                <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Nội dung thông báo</th>
                <th style={{ padding: '12px 14px', width: '200px', whiteSpace: 'nowrap' }}>Đường dẫn chi tiết</th>
                <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải danh sách thông báo...
                  </td>
                </tr>
              ) : notices.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '44px 20px', textAlign: 'center', color: '#52627A' }}>
                    <div style={{ fontWeight: 600, color: '#182230', marginBottom: '6px' }}>Chưa có thông báo nhanh nào</div>
                    <div style={{ fontSize: '12.5px', marginBottom: '14px' }}>Thêm thông báo để hiển thị trên dải chạy ngang đầu trang chủ.</div>
                    <button
                      type="button"
                      onClick={() => openNoticeModal()}
                      className="action-btn studio-btn-primary"
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true" /> Tạo thông báo đầu tiên
                    </button>
                  </td>
                </tr>
              ) : notices.map((n, i) => (
                <tr key={n.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{n.orderIndex || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: '#182230' }}>
                    <i className={`fa-solid ${n.icon || 'fa-bullhorn'}`} style={{ color: '#9A4A12', marginRight: '8px' }} aria-hidden="true" />
                    {n.title}
                  </td>
                  <td style={{ padding: '12px 14px', color: '#334155', lineHeight: 1.45 }}>{n.content}</td>
                  <td style={{ padding: '12px 14px', color: '#0B4F9C', fontSize: '12.5px', fontFamily: 'var(--font-mono, monospace)' }}>
                    {n.linkUrl || '-'}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ thông báo ${n.title}`}
                      items={[
                        { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#0B4F9C', onClick: () => openNoticeModal(n) },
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
        </div>
      )}

      {/* SUBTAB 2: LIÊN KẾT NGOÀI HỮU ÍCH */}
      {section === 'links' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Danh sách liên kết website hữu ích
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Hiển thị ở cột bên phải trang chủ (Tổng LĐLĐ, LĐLĐ Tỉnh, Cổng ĐH TDMU...).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openLinkModal()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm liên kết
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '76px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thứ tự</th>
                <th style={{ padding: '12px 14px', width: '280px', whiteSpace: 'nowrap' }}>Tên cơ quan / đơn vị</th>
                <th style={{ padding: '12px 14px', minWidth: '240px', whiteSpace: 'nowrap' }}>Địa chỉ URL</th>
                <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải danh sách liên kết...
                  </td>
                </tr>
              ) : links.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ padding: '44px 20px', textAlign: 'center', color: '#52627A' }}>
                    <div style={{ fontWeight: 600, color: '#182230', marginBottom: '6px' }}>Chưa có liên kết ngoài nào</div>
                    <div style={{ fontSize: '12.5px', marginBottom: '14px' }}>Thêm liên kết đến Tổng LĐLĐ, LĐLĐ Tỉnh hoặc Cổng ĐH Thủ Dầu Một.</div>
                    <button
                      type="button"
                      onClick={() => openLinkModal()}
                      className="action-btn studio-btn-primary"
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm liên kết đầu tiên
                    </button>
                  </td>
                </tr>
              ) : links.map((l, i) => (
                <tr key={l.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{l.orderIndex || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: '#182230' }}>
                    <i className="fa-solid fa-arrow-up-right-from-square" style={{ color: '#0B4F9C', marginRight: '8px', fontSize: '12px' }} aria-hidden="true" />
                    {l.title}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <a href={l.url} target="_blank" rel="noreferrer" style={{ color: '#0B4F9C', textDecoration: 'none', fontSize: '12.5px', wordBreak: 'break-all' }}>{l.url}</a>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ liên kết ${l.title}`}
                      items={[
                        { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#0B4F9C', onClick: () => openLinkModal(l) },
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
        </div>
      )}

      {/* SUBTAB 3: CHUYÊN MỤC TIN TỨC */}
      {section === 'categories' && (
        <div className="admin-panel">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 className="admin-panel-title">
                Quản trị chuyên mục tin tức &amp; bài viết
              </h2>
              <p style={{ fontSize: '12.5px', color: '#52627A', margin: '4px 0 0 0' }}>
                Phân loại các tuyến bài viết trên Cổng thông tin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCategoryModal()}
              className="action-btn studio-btn-primary"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm chuyên mục
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1.5px solid #E2E7EE', color: '#52627A', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                <th style={{ padding: '12px 14px', width: '70px', textAlign: 'center', whiteSpace: 'nowrap' }}>Mã</th>
                <th style={{ padding: '12px 14px', width: '240px', whiteSpace: 'nowrap' }}>Tên chuyên mục</th>
                <th style={{ padding: '12px 14px', width: '200px', whiteSpace: 'nowrap' }}>Slug định danh</th>
                <th style={{ padding: '12px 14px', minWidth: '220px', whiteSpace: 'nowrap' }}>Mô tả chuyên mục</th>
                <th style={{ padding: '12px 14px', width: '90px', textAlign: 'center', whiteSpace: 'nowrap' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ padding: '40px 20px', textAlign: 'center', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px', color: '#0B4F9C' }} aria-hidden="true" />
                    Đang tải chuyên mục tin tức...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '44px 20px', textAlign: 'center', color: '#52627A' }}>
                    <div style={{ fontWeight: 600, color: '#182230', marginBottom: '6px' }}>Chưa có chuyên mục nào</div>
                    <div style={{ fontSize: '12.5px', marginBottom: '14px' }}>Tạo chuyên mục để phân loại tin bài trên cổng thông tin.</div>
                    <button
                      type="button"
                      onClick={() => openCategoryModal()}
                      className="action-btn studio-btn-primary"
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm chuyên mục đầu tiên
                    </button>
                  </td>
                </tr>
              ) : categories.map((c, i) => (
                <tr key={c.id || i} style={{ borderBottom: '1px solid #E2E7EE' }}>
                  <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 600, color: '#0B4F9C', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    #{c.id || (i + 1)}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: '#182230' }}>
                    <i className="fa-solid fa-folder" style={{ color: '#0B4F9C', marginRight: '8px', fontSize: '12.5px' }} aria-hidden="true" />
                    {c.name}
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <span style={{
                      fontFamily: 'var(--font-mono, monospace)',
                      fontSize: '12px',
                      color: '#475569',
                      background: '#F8FAFC',
                      border: '1px solid #E2E7EE',
                      padding: '2px 8px',
                      borderRadius: '4px'
                    }}>
                      {c.slug || '-'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', color: '#475569' }}>{c.description || 'Chuyên mục tin bài chính thức'}</td>
                  <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <RowActionMenu
                      label={`Tác vụ chuyên mục ${c.name}`}
                      items={[
                        { label: 'Chỉnh sửa', icon: 'fa-solid fa-pen', iconColor: '#0B4F9C', onClick: () => openCategoryModal(c) },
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
        </div>
      )}
    </>
  );
}
