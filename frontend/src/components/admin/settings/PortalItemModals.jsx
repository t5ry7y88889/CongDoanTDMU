import React from 'react';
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

  return (
    <>
      {modalItem && modalType === 'notice' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '520px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa thông báo nhanh' : 'Thêm thông báo nhanh'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveNotice} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tiêu đề / chủ đề (*)</label>
                <input type="text" required value={formNotice.title} onChange={e => setFormNotice({ ...formNotice, title: e.target.value })} style={inputStyle} placeholder="Nhập tiêu đề thông báo" />
              </div>
              <div>
                <label style={labelStyle}>Nội dung chi tiết (*)</label>
                <textarea required rows={3} value={formNotice.content} onChange={e => setFormNotice({ ...formNotice, content: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Nhập nội dung vắn tắt hiển thị trên dòng chạy..." />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>Đường dẫn chi tiết</label>
                  <input type="text" value={formNotice.linkUrl} onChange={e => setFormNotice({ ...formNotice, linkUrl: e.target.value })} style={inputStyle} placeholder="/phuc-loi-doan-vien" />
                </div>
                <div>
                  <label style={labelStyle}>Thứ tự</label>
                  <input type="number" min="1" value={formNotice.orderIndex} onChange={e => setFormNotice({ ...formNotice, orderIndex: parseInt(e.target.value, 10) || 1 })} style={inputStyle} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu thông báo'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalItem && modalType === 'link' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '500px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa liên kết ngoài' : 'Thêm liên kết ngoài'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveLink} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tên cơ quan / đơn vị (*)</label>
                <input type="text" required value={formLink.title} onChange={e => setFormLink({ ...formLink, title: e.target.value })} style={inputStyle} placeholder="Nhập tên cơ quan hoặc đơn vị" />
              </div>
              <div>
                <label style={labelStyle}>Địa chỉ URL (*)</label>
                <input type="url" required value={formLink.url} onChange={e => setFormLink({ ...formLink, url: e.target.value })} style={inputStyle} placeholder="https://congdoantphochiminh.org.vn/" />
              </div>
              <div>
                <label style={labelStyle}>Thứ tự hiển thị</label>
                <input type="number" min="1" value={formLink.orderIndex} onChange={e => setFormLink({ ...formLink, orderIndex: parseInt(e.target.value, 10) || 1 })} style={inputStyle} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu liên kết'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalItem && modalType === 'category' && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#FFFFFF', borderRadius: '8px', width: '100%', maxWidth: '500px', overflow: 'hidden', border: '1px solid #E2E7EE', boxShadow: '0 20px 25px -5px rgba(15,23,42,0.18)' }}>
            <div style={{ padding: '15px 20px', background: '#0B4F9C', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: '15px' }}>{modalItem.id ? 'Chỉnh sửa chuyên mục' : 'Thêm chuyên mục mới'}</span>
              <button type="button" aria-label="Đóng hộp thoại" onClick={() => setModalItem(null)} style={{ background: 'none', border: 'none', color: '#FFFFFF', fontSize: '18px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
            </div>
            <form onSubmit={saveCategory} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Tên chuyên mục (*)</label>
                <input type="text" required value={formCategory.name} onChange={e => setFormCategory({ ...formCategory, name: e.target.value })} style={inputStyle} placeholder="Nhập tên chuyên mục" />
              </div>
              <div>
                <label style={labelStyle}>Slug định danh</label>
                <input type="text" value={formCategory.slug} onChange={e => setFormCategory({ ...formCategory, slug: e.target.value })} style={inputStyle} placeholder="hoat-dong-phong-trao" />
              </div>
              <div>
                <label style={labelStyle}>Mô tả</label>
                <textarea rows={2} value={formCategory.description} onChange={e => setFormCategory({ ...formCategory, description: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Mô tả tóm tắt nội dung của chuyên mục..." />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #E2E7EE', paddingTop: '14px' }}>
                <button type="button" onClick={() => setModalItem(null)} style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#475569', padding: '8px 16px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ background: '#0B4F9C', color: '#FFFFFF', border: 'none', padding: '8px 20px', borderRadius: '5px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{saving ? 'Đang lưu...' : 'Lưu chuyên mục'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
