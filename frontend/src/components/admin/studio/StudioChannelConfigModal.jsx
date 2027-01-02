import React from 'react';
import AdminModal from '../common/AdminModal';

export default function StudioChannelConfigModal({
  isOpen,
  onClose,
  editingChannel,
  editingAccountData,
  setEditingAccountData,
  onSaveAccount,
  onDeleteAccount
}) {
  const isFacebook = editingChannel === 'facebook';
  const modalTitle = isFacebook
    ? 'Cấu hình tài khoản Facebook Fanpage'
    : 'Cấu hình tài khoản Zalo gửi tin';
  const modalSubtitle = isFacebook
    ? 'Thiết lập Page ID và Access Token để kết nối Meta Graph API.'
    : 'Thiết lập nhóm Zalo nội bộ hoặc Zalo Official Account để gửi bản tin.';

  const footer = (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <div>
        {!editingAccountData.isDefault && editingAccountData.id && (
          <button
            type="button"
            onClick={() => onDeleteAccount(editingChannel, editingAccountData.id)}
            className="admin-btn admin-btn--danger"
          >
            Xóa tài khoản
          </button>
        )}
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" onClick={onClose} className="admin-btn admin-btn--secondary">
          Hủy
        </button>
        <button type="button" onClick={onSaveAccount} className="admin-btn admin-btn--primary">
          Lưu cấu hình
        </button>
      </div>
    </div>
  );

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      width={560}
      footer={footer}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div className="admin-field">
          <label htmlFor="channel-acc-name" className="admin-label">
            Tên tài khoản hiển thị *
          </label>
          <input
            id="channel-acc-name"
            type="text"
            value={editingAccountData.name || ''}
            onChange={(e) => setEditingAccountData((p) => ({ ...p, name: e.target.value }))}
            placeholder={isFacebook ? 'Nhập tên Fanpage Facebook' : 'Nhập tên nhóm hoặc kênh Zalo'}
            className="admin-input"
          />
        </div>

        <div className="admin-field">
          <label htmlFor="channel-acc-type" className="admin-label">
            Loại hình phát hành
          </label>
          <select
            id="channel-acc-type"
            value={isFacebook ? (editingAccountData.type === 'personal' ? 'personal' : 'page') : (editingAccountData.type === 'oa' ? 'oa' : 'group')}
            onChange={(e) => setEditingAccountData((p) => ({ ...p, type: e.target.value }))}
            className="admin-select"
          >
            {isFacebook ? (
              <>
                <option value="page">Fanpage doanh nghiệp / đơn vị (Graph API v20.0)</option>
                <option value="personal">Trang cá nhân / thử nghiệm</option>
              </>
            ) : (
              <>
                <option value="group">Nhóm Zalo Công đoàn TDMU (gửi tự động qua Bot QR)</option>
                <option value="oa">Zalo Official Account Công đoàn (kết nối OA Token)</option>
              </>
            )}
          </select>
        </div>

        {!isFacebook && editingAccountData.type !== 'oa' && (
          <div style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', padding: '14px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="admin-field">
              <label htmlFor="zalo-group-name" className="admin-label">
                Tên nhóm Zalo tiếp nhận bản tin *
              </label>
              <input
                id="zalo-group-name"
                type="text"
                value={editingAccountData.groupName || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, groupName: e.target.value }))}
                placeholder="Tên nhóm Zalo tiếp nhận bản tin"
                className="admin-input"
              />
            </div>

            <div className="admin-field">
              <label htmlFor="zalo-group-link" className="admin-label">
                Liên kết nhóm Zalo Công đoàn
              </label>
              <input
                id="zalo-group-link"
                type="text"
                value={editingAccountData.groupLink || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, groupLink: e.target.value }))}
                placeholder="https://zalo.me/g/..."
                className="admin-input"
              />
            </div>

            <div className="admin-field">
              <label htmlFor="zalo-group-id" className="admin-label">
                Mã nhận diện nhóm (Group ID)
              </label>
              <input
                id="zalo-group-id"
                type="text"
                value={editingAccountData.groupId || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, groupId: e.target.value }))}
                placeholder="Nhập mã định danh nhóm (tùy chọn nếu đã có liên kết)"
                className="admin-input"
              />
            </div>

            <div style={{ fontSize: '12px', color: '#0F3D6E', lineHeight: 1.5, background: '#EAF2FB', border: '1px solid #BFDBFE', padding: '8px 12px', borderRadius: '6px' }}>
              <strong>Nhóm Zalo nội bộ:</strong> Quét mã QR để gửi tự động qua bot, hoặc dùng nút <strong>Sao chép Clipboard</strong> để dán thủ công vào nhóm.
            </div>
          </div>
        )}

        {!isFacebook && editingAccountData.type === 'oa' && (
          <div style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', padding: '14px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="admin-form-grid-2">
              <div className="admin-field">
                <label htmlFor="zalo-oa-id" className="admin-label">
                  Zalo OA ID *
                </label>
                <input
                  id="zalo-oa-id"
                  type="text"
                  value={editingAccountData.oaId || ''}
                  onChange={(e) => setEditingAccountData((p) => ({ ...p, oaId: e.target.value }))}
                  placeholder="VD: 1234567890123456789"
                  className="admin-input"
                />
              </div>
              <div className="admin-field">
                <label htmlFor="zalo-app-id" className="admin-label">
                  Zalo App ID
                </label>
                <input
                  id="zalo-app-id"
                  type="text"
                  value={editingAccountData.appId || ''}
                  onChange={(e) => setEditingAccountData((p) => ({ ...p, appId: e.target.value }))}
                  placeholder="App ID tại developers.zalo.me"
                  className="admin-input"
                />
              </div>
            </div>

            <div className="admin-field">
              <label htmlFor="zalo-oa-name" className="admin-label">
                Tên Zalo Official Account
              </label>
              <input
                id="zalo-oa-name"
                type="text"
                value={editingAccountData.oaName || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, oaName: e.target.value }))}
                placeholder="Công đoàn Trường Đại học Thủ Dầu Một"
                className="admin-input"
              />
            </div>

            <div className="admin-field">
              <label htmlFor="zalo-oa-token" className="admin-label">
                Access Token Zalo OA (Open API v3.0) *
              </label>
              <input
                id="zalo-oa-token"
                type="password"
                value={editingAccountData.accessToken || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, accessToken: e.target.value }))}
                placeholder={editingAccountData.hasToken ? 'Đã lưu token (để trống để giữ nguyên)' : 'Dán OA Access Token'}
                className="admin-input"
                style={{ fontFamily: 'var(--font-mono, monospace)' }}
              />
              {editingAccountData.hasToken && (
                <p style={{ margin: 0, fontSize: '12px', color: '#15803D', lineHeight: 1.4 }}>
                  Đã lưu Access Token bảo mật{editingAccountData.tokenPreview ? ` (${editingAccountData.tokenPreview})` : ''}. Để trống để giữ nguyên.
                </p>
              )}
            </div>

            <div className="admin-field">
              <label htmlFor="zalo-oa-refresh" className="admin-label">
                Refresh Token Zalo OA (tùy chọn)
              </label>
              <input
                id="zalo-oa-refresh"
                type="password"
                value={editingAccountData.refreshToken || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, refreshToken: e.target.value }))}
                placeholder={editingAccountData.hasRefreshToken ? 'Đã lưu refresh token (để trống để giữ nguyên)' : 'Dán OA Refresh Token (gia hạn mỗi 25 giờ)'}
                className="admin-input"
                style={{ fontFamily: 'var(--font-mono, monospace)' }}
              />
              {editingAccountData.hasRefreshToken && (
                <p style={{ margin: 0, fontSize: '12px', color: '#15803D', lineHeight: 1.4 }}>
                  Đã lưu Refresh Token bảo mật{editingAccountData.refreshTokenPreview ? ` (${editingAccountData.refreshTokenPreview})` : ''}.
                </p>
              )}
            </div>

            <div className="admin-field">
              <label htmlFor="zalo-oa-recipient" className="admin-label">
                User ID người nhận mặc định (recipientUserId) *
              </label>
              <input
                id="zalo-oa-recipient"
                type="text"
                value={editingAccountData.recipientUserId || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, recipientUserId: e.target.value }))}
                placeholder="ID người dùng đã quan tâm OA (bắt buộc cho message/cs v3.0)"
                className="admin-input"
              />
            </div>

            <div style={{ fontSize: '12px', color: '#0F3D6E', lineHeight: 1.5, background: '#EAF2FB', border: '1px solid #BFDBFE', padding: '8px 12px', borderRadius: '6px' }}>
              <strong>Hướng dẫn lấy thông số:</strong> Đăng nhập <strong>developers.zalo.me</strong>, liên kết Zalo OA đã xác thực, bật quyền gửi tin OA rồi sao chép Access Token, OA ID và User ID người quan tâm dán vào đây.
            </div>
          </div>
        )}

        {isFacebook && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="admin-field">
              <label htmlFor="fb-page-id" className="admin-label">
                Facebook Page ID
              </label>
              <input
                id="fb-page-id"
                type="text"
                value={editingAccountData.pageId || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, pageId: e.target.value }))}
                placeholder="Nhập Facebook Page ID"
                className="admin-input"
              />
            </div>

            <div className="admin-field">
              <label htmlFor="fb-page-name" className="admin-label">
                Tên Fanpage hiển thị
              </label>
              <input
                id="fb-page-name"
                type="text"
                value={editingAccountData.pageName || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, pageName: e.target.value }))}
                placeholder="Tên Fanpage hiển thị"
                className="admin-input"
              />
            </div>

            <div className="admin-field">
              <label htmlFor="fb-page-token" className="admin-label">
                Page Access Token (vĩnh viễn hoặc dài hạn)
              </label>
              <input
                id="fb-page-token"
                type="password"
                value={editingAccountData.accessToken || ''}
                onChange={(e) => setEditingAccountData((p) => ({ ...p, accessToken: e.target.value }))}
                placeholder={editingAccountData.hasToken ? 'Đã lưu token (để trống để giữ nguyên)' : 'EAA...'}
                className="admin-input"
                style={{ fontFamily: 'var(--font-mono, monospace)' }}
              />
              {editingAccountData.hasToken && (
                <p style={{ margin: 0, fontSize: '12px', color: '#15803D', lineHeight: 1.4 }}>
                  Đã lưu token bảo mật{editingAccountData.tokenPreview ? ` (${editingAccountData.tokenPreview})` : ''}. Để trống ô này nếu muốn giữ nguyên.
                </p>
              )}
              <p className="admin-help">
                Có thể dán User Token hoặc Page Token từ Graph API Explorer. Máy chủ sẽ tự động trích xuất Page Access Token tương ứng.
              </p>
            </div>
          </div>
        )}

        <label
          htmlFor="channel-acc-default"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '2px' }}
        >
          <input
            id="channel-acc-default"
            type="checkbox"
            checked={Boolean(editingAccountData.isDefault)}
            onChange={(e) => setEditingAccountData((p) => ({ ...p, isDefault: e.target.checked }))}
            style={{ width: '16px', height: '16px', accentColor: '#154E8A' }}
          />
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#1E293B' }}>
            Đặt làm tài khoản mặc định cho kênh này
          </span>
        </label>
      </div>
    </AdminModal>
  );
}
