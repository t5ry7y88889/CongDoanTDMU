import React from 'react';
import AdminModal from '../common/AdminModal';
import { inputStyle, labelStyle } from './formStyles';

export default function PortalItemModals({ portal }) {
  const {
    modalItem,
    setModalItem,
    modalType,
    saving,
    formNotice,
    setFormNotice,
    formLink,
    setFormLink,
    formCategory,
    setFormCategory,
    saveNotice,
    saveLink,
    saveCategory
  } = portal;

  const closeModal = () => setModalItem(null);

  return (
    <>
      <AdminModal
        isOpen={Boolean(modalItem && modalType === 'notice')}
        onClose={closeModal}
        title={modalItem?.id ? 'Chỉnh sửa thông báo nhanh' : 'Thêm thông báo nhanh'}
        subtitle="Hiển thị trên dải thanh thông báo nhanh đầu Trang chủ."
        width={540}
        footer={(
          <>
            <button
              type="button"
              onClick={closeModal}
              className="admin-btn admin-btn--secondary"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="portal-notice-form"
              disabled={saving}
              className="admin-btn admin-btn--primary"
            >
              {saving ? 'Đang lưu...' : 'Lưu thông báo'}
            </button>
          </>
        )}
      >
        <form
          id="portal-notice-form"
          onSubmit={saveNotice}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '90vh', overflowY: 'auto' }}
        >
          <div>
            <label htmlFor="portal-notice-title" style={labelStyle}>
              Tiêu đề / chủ đề (*)
            </label>
            <input
              id="portal-notice-title"
              type="text"
              required
              value={formNotice.title}
              onChange={(e) => setFormNotice({ ...formNotice, title: e.target.value })}
              style={inputStyle}
              placeholder="Nhập tiêu đề thông báo"
            />
          </div>
          <div>
            <label htmlFor="portal-notice-content" style={labelStyle}>
              Nội dung chi tiết (*)
            </label>
            <textarea
              id="portal-notice-content"
              required
              rows={3}
              value={formNotice.content}
              onChange={(e) => setFormNotice({ ...formNotice, content: e.target.value })}
              style={{ ...inputStyle, resize: 'vertical' }}
              placeholder="Nhập nội dung vắn tắt hiển thị trên dòng chạy..."
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px', gap: '12px' }}>
            <div>
              <label htmlFor="portal-notice-link" style={labelStyle}>
                Đường dẫn chi tiết
              </label>
              <input
                id="portal-notice-link"
                type="text"
                value={formNotice.linkUrl}
                onChange={(e) => setFormNotice({ ...formNotice, linkUrl: e.target.value })}
                style={inputStyle}
                placeholder="/phuc-loi-doan-vien"
              />
            </div>
            <div>
              <label htmlFor="portal-notice-order" style={labelStyle}>
                Thứ tự
              </label>
              <input
                id="portal-notice-order"
                type="number"
                min="1"
                value={formNotice.orderIndex}
                onChange={(e) => setFormNotice({ ...formNotice, orderIndex: parseInt(e.target.value, 10) || 1 })}
                style={inputStyle}
              />
            </div>
          </div>
        </form>
      </AdminModal>

      <AdminModal
        isOpen={Boolean(modalItem && modalType === 'link')}
        onClose={closeModal}
        title={modalItem?.id ? 'Chỉnh sửa liên kết ngoài' : 'Thêm liên kết ngoài'}
        subtitle="Hiển thị tại cột liên kết hữu ích trên Trang chủ."
        width={520}
        footer={(
          <>
            <button
              type="button"
              onClick={closeModal}
              className="admin-btn admin-btn--secondary"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="portal-link-form"
              disabled={saving}
              className="admin-btn admin-btn--primary"
            >
              {saving ? 'Đang lưu...' : 'Lưu liên kết'}
            </button>
          </>
        )}
      >
        <form
          id="portal-link-form"
          onSubmit={saveLink}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '90vh', overflowY: 'auto' }}
        >
          <div>
            <label htmlFor="portal-link-title" style={labelStyle}>
              Tên cơ quan / đơn vị (*)
            </label>
            <input
              id="portal-link-title"
              type="text"
              required
              value={formLink.title}
              onChange={(e) => setFormLink({ ...formLink, title: e.target.value })}
              style={inputStyle}
              placeholder="Nhập tên cơ quan hoặc đơn vị"
            />
          </div>
          <div>
            <label htmlFor="portal-link-url" style={labelStyle}>
              Địa chỉ URL (*)
            </label>
            <input
              id="portal-link-url"
              type="url"
              required
              value={formLink.url}
              onChange={(e) => setFormLink({ ...formLink, url: e.target.value })}
              style={inputStyle}
              placeholder="https://congdoantphochiminh.org.vn/"
            />
          </div>
          <div>
            <label htmlFor="portal-link-order" style={labelStyle}>
              Thứ tự hiển thị
            </label>
            <input
              id="portal-link-order"
              type="number"
              min="1"
              value={formLink.orderIndex}
              onChange={(e) => setFormLink({ ...formLink, orderIndex: parseInt(e.target.value, 10) || 1 })}
              style={inputStyle}
            />
          </div>
        </form>
      </AdminModal>

      <AdminModal
        isOpen={Boolean(modalItem && modalType === 'category')}
        onClose={closeModal}
        title={modalItem?.id ? 'Chỉnh sửa chuyên mục' : 'Thêm chuyên mục mới'}
        subtitle="Phân loại các tuyến bài viết chính thức trên Cổng thông tin."
        width={520}
        footer={(
          <>
            <button
              type="button"
              onClick={closeModal}
              className="admin-btn admin-btn--secondary"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="portal-category-form"
              disabled={saving}
              className="admin-btn admin-btn--primary"
            >
              {saving ? 'Đang lưu...' : 'Lưu chuyên mục'}
            </button>
          </>
        )}
      >
        <form
          id="portal-category-form"
          onSubmit={saveCategory}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '90vh', overflowY: 'auto' }}
        >
          <div>
            <label htmlFor="portal-category-name" style={labelStyle}>
              Tên chuyên mục (*)
            </label>
            <input
              id="portal-category-name"
              type="text"
              required
              value={formCategory.name}
              onChange={(e) => setFormCategory({ ...formCategory, name: e.target.value })}
              style={inputStyle}
              placeholder="Nhập tên chuyên mục"
            />
          </div>
          <div>
            <label htmlFor="portal-category-slug" style={labelStyle}>
              Slug định danh
            </label>
            <input
              id="portal-category-slug"
              type="text"
              value={formCategory.slug}
              onChange={(e) => setFormCategory({ ...formCategory, slug: e.target.value })}
              style={inputStyle}
              placeholder="hoat-dong-phong-trao"
            />
          </div>
          <div>
            <label htmlFor="portal-category-desc" style={labelStyle}>
              Mô tả
            </label>
            <textarea
              id="portal-category-desc"
              rows={2}
              value={formCategory.description}
              onChange={(e) => setFormCategory({ ...formCategory, description: e.target.value })}
              style={{ ...inputStyle, resize: 'vertical' }}
              placeholder="Mô tả tóm tắt nội dung của chuyên mục..."
            />
          </div>
        </form>
      </AdminModal>
    </>
  );
}
