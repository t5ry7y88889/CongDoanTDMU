import React from 'react';

export default function StudioChannelConfigModal({
  isOpen,
  onClose,
  editingChannel,
  editingAccountData,
  setEditingAccountData,
  onSaveAccount,
  onDeleteAccount
}) {
  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)',  zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div style={{ background: '#FFFFFF', borderRadius: '14px', width: '100%', maxWidth: '540px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '16px 20px', background: editingChannel === 'facebook' ? '#0B4F9C' : '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15px', fontWeight: '600' }}>
            <i className={editingChannel === 'facebook' ? 'fa-brands fa-facebook' : 'fa-solid fa-comment-dots'} />
            <span>Cấu Hình Tài Khoản {editingChannel === 'facebook' ? 'Facebook Fanpage' : 'Zalo Gửi Tin'}</span>
          </div>
          <button type="button" aria-label="Đóng hộp thoại" onClick={onClose} style={{ background: 'none', border: 'none', color: '#E2E7EE', fontSize: '18px', cursor: 'pointer', lineHeight: '1' }}>
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '72vh', overflowY: 'auto' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '4px' }}>
              TÊN TÀI KHOẢN HIỂN THỊ: *
            </label>
            <input
              type="text"
              value={editingAccountData.name || ''}
              onChange={e => setEditingAccountData(p => ({ ...p, name: e.target.value }))}
              placeholder={editingChannel === 'zalo' ? 'Nhập tên nhóm hoặc kênh Zalo' : 'Nhập tên Fanpage Facebook'}
              style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px',  boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '4px' }}>
              LOẠI HÌNH PHÁT HÀNH:
            </label>
            <select
              value={editingChannel === 'facebook' ? (editingAccountData.type === 'personal' ? 'personal' : 'page') : (editingAccountData.type === 'oa' ? 'oa' : 'group')}
              onChange={e => setEditingAccountData(p => ({ ...p, type: e.target.value }))}
              style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px',  boxSizing: 'border-box', background: '#FFF' }}
            >
              {editingChannel === 'zalo' ? (
                <>
                  <option value="group">Nhóm Zalo Công Đoàn TDMU (Tự động đăng bài qua Bot QR)</option>
                  <option value="oa">Zalo Official Account Công Đoàn (Kết nối OA Token)</option>
                </>
              ) : (
                <>
                  <option value="page">Fanpage Doanh nghiệp / Đơn vị (Graph API v20.0)</option>
                  <option value="personal">Trang cá nhân / Thử nghiệm</option>
                </>
              )}
            </select>
          </div>

          {editingChannel === 'zalo' && (
            <>
              <div style={{ background: '#F8FAFC', border: '1.5px solid #CBD3DE', padding: '14px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <i className="fa-solid fa-users" /> TÊN NHÓM ZALO TIẾP NHẬN BẢN TIN: *
                  </label>
                  <input
                    type="text"
                    value={editingAccountData.groupName || ''}
                    onChange={e => setEditingAccountData(p => ({ ...p, groupName: e.target.value }))}
                    placeholder="Tên nhóm Zalo tiếp nhận bản tin"
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '13px',  boxSizing: 'border-box', fontWeight: '600', color: '#182230' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <i className="fa-solid fa-link" /> LINK NHÓM ZALO CÔNG ĐOÀN:
                  </label>
                  <input
                    type="text"
                    value={editingAccountData.groupLink || ''}
                    onChange={e => setEditingAccountData(p => ({ ...p, groupLink: e.target.value }))}
                    placeholder="https://zalo.me/g/..."
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px',  boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#065F46', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <i className="fa-solid fa-hashtag" /> MÃ NHẬN DIỆN NHÓM (GROUP ID):
                  </label>
                  <input
                    type="text"
                    value={editingAccountData.groupId || ''}
                    onChange={e => setEditingAccountData(p => ({ ...p, groupId: e.target.value }))}
                    placeholder="Nhập mã định danh nhóm"
                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px',  boxSizing: 'border-box', fontWeight: '600' }}
                  />
                </div>

                <div style={{ fontSize: '12px', color: '#0B4F9C', lineHeight: '1.5', background: '#F1F5F9', padding: '8px 12px', borderRadius: '6px' }}>
                  <strong>Kênh phát hành nội bộ:</strong> Tin bài duyệt xuất bản sẽ được Bot Công Đoàn tự động phát tới các Cán bộ, Giảng viên trong Nhóm Zalo Công đoàn đã chọn.
                </div>
              </div>

              {editingAccountData.type === 'oa' && (
                <>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '4px' }}>
                      ZALO OA ID:
                    </label>
                    <input
                      type="text"
                      value={editingAccountData.oaId || ''}
                      onChange={e => setEditingAccountData(p => ({ ...p, oaId: e.target.value }))}
                      placeholder="Nhập Zalo OA ID"
                      style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px',  boxSizing: 'border-box' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '4px' }}>
                      ACCESS TOKEN ZALO OA:
                    </label>
                    <input
                      type="password"
                      value={editingAccountData.accessToken || ''}
                      onChange={e => setEditingAccountData(p => ({ ...p, accessToken: e.target.value }))}
                      placeholder={editingAccountData.hasToken ? 'Đã lưu token (để trống để giữ nguyên)' : 'Nhập Access Token Zalo OA thật'}
                      style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px', boxSizing: 'border-box' }}
                    />
                    {editingAccountData.hasToken && (
                      <div style={{ fontSize: '12px', color: '#15803D', marginTop: '4px', lineHeight: '1.4' }}>
                        Đã lưu token bảo mật{editingAccountData.tokenPreview ? ` (${editingAccountData.tokenPreview})` : ''}. Để trống ô này nếu muốn giữ nguyên.
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {editingChannel === 'facebook' && (
            <>
              <div>
                <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '4px' }}>
                  FACEBOOK PAGE ID:
                </label>
                <input
                  type="text"
                  value={editingAccountData.pageId || ''}
                  onChange={e => setEditingAccountData(p => ({ ...p, pageId: e.target.value }))}
                  placeholder="Nhập Facebook Page ID"
                  style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px',  boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '4px' }}>
                  TÊN FANPAGE HIỂN THỊ:
                </label>
                <input
                  type="text"
                  value={editingAccountData.pageName || ''}
                  onChange={e => setEditingAccountData(p => ({ ...p, pageName: e.target.value }))}
                  placeholder="Tên Fanpage hiển thị"
                  style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px',  boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '4px' }}>
                  PAGE ACCESS TOKEN (Vĩnh viễn hoặc dài hạn):
                </label>
                <input
                  type="password"
                  value={editingAccountData.accessToken || ''}
                  onChange={e => setEditingAccountData(p => ({ ...p, accessToken: e.target.value }))}
                  placeholder={editingAccountData.hasToken ? 'Đã lưu token (để trống để giữ nguyên)' : 'EAA...'}
                  style={{ width: '100%', padding: '9px 12px', border: '1px solid #CBD3DE', borderRadius: '6px', fontSize: '12.5px', boxSizing: 'border-box', fontFamily: 'monospace' }}
                />
                {editingAccountData.hasToken && (
                  <div style={{ fontSize: '12px', color: '#15803D', marginTop: '4px', lineHeight: '1.4' }}>
                    Đã lưu token bảo mật{editingAccountData.tokenPreview ? ` (${editingAccountData.tokenPreview})` : ''}. Để trống ô này nếu muốn giữ nguyên.
                  </div>
                )}
                <div style={{ fontSize: '12px', color: '#0B4F9C', marginTop: '4px', lineHeight: '1.4' }}>
                  <strong>Tự động quy đổi:</strong> Bạn có thể dán User Token hoặc Page Token từ Graph API Explorer. Máy chủ sẽ tự động gọi Meta Graph API v20.0 để trích xuất Page Access Token vĩnh viễn tương ứng.
                </div>
              </div>
            </>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '4px' }}>
            <input
              type="checkbox"
              checked={Boolean(editingAccountData.isDefault)}
              onChange={e => setEditingAccountData(p => ({ ...p, isDefault: e.target.checked }))}
              style={{ width: '16px', height: '16px' }}
            />
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#182230' }}>Đặt làm tài khoản mặc định cho kênh này</span>
          </label>
        </div>

        <div style={{ padding: '14px 20px', background: '#F8FAFC', borderTop: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            {!editingAccountData.isDefault && editingAccountData.id && (
              <button
                onClick={() => onDeleteAccount(editingChannel, editingAccountData.id)}
                style={{ padding: '8px 14px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#DC2626', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
              >
                Xóa
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={onClose}
              style={{ padding: '8px 14px', borderRadius: '6px', border: '1px solid #CBD3DE', background: '#FFF', color: '#475569', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
            >
              Hủy
            </button>
            <button
              onClick={onSaveAccount}
              style={{ padding: '8px 18px', borderRadius: '6px', border: 'none', background: '#0B4F9C', color: 'white', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
            >
              Lưu Cấu Hình
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
