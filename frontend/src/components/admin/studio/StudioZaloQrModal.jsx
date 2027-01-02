import React from 'react';
import AdminModal from '../common/AdminModal';

export default function StudioZaloQrModal({
  isOpen,
  onClose,
  zaloQrImage,
  zaloQrStatus,
  zaloQrMessage,
  onRetryQr
}) {
  const isSuccess = zaloQrStatus === 'success';
  const isScanned = zaloQrStatus === 'scanned';

  const statusBg = isSuccess ? '#F0FDF4' : '#EAF2FB';
  const statusBorder = isSuccess ? '#BBF7D0' : '#BFDBFE';
  const statusColor = isSuccess ? '#15803D' : '#154E8A';

  const footer = (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
      <button
        type="button"
        onClick={onRetryQr}
        className="admin-btn admin-btn--secondary"
      >
        <i className="fa-solid fa-arrows-rotate" aria-hidden="true" />
        <span>Tạo lại mã</span>
      </button>
      <button
        type="button"
        onClick={onClose}
        className="admin-btn admin-btn--primary"
      >
        Đóng
      </button>
    </div>
  );

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title="Kết nối phiên Zalo"
      subtitle="Quét mã QR để gửi bản tin tới nhóm đã cấu hình"
      width={460}
      footer={footer}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', textAlign: 'center' }}>
        <div
          style={{
            width: '256px',
            height: '256px',
            borderRadius: '8px',
            border: '1px solid #DCE6F2',
            background: '#F4F7FB',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: '8px',
            boxSizing: 'border-box'
          }}
        >
          {zaloQrImage ? (
            <img
              width="240"
              height="240"
              src={zaloQrImage}
              alt="Mã QR kết nối phiên Zalo"
              style={{ width: '240px', height: '240px', objectFit: 'contain', display: 'block' }}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', color: '#154E8A' }}>
              <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '28px' }} aria-hidden="true" />
              <span style={{ fontSize: '12.5px', fontWeight: 600 }}>Đang tạo mã QR kết nối...</span>
            </div>
          )}
        </div>

        <div
          role="status"
          style={{
            background: statusBg,
            border: `1px solid ${statusBorder}`,
            borderRadius: '8px',
            padding: '10px 14px',
            width: '100%',
            boxSizing: 'border-box'
          }}
        >
          <div style={{ fontSize: '12.5px', fontWeight: 600, color: statusColor }}>
            {zaloQrMessage || (isScanned ? 'Đã quét mã, vui lòng xác nhận đăng nhập trên điện thoại.' : 'Vui lòng mở ứng dụng Zalo trên điện thoại để quét mã.')}
          </div>
        </div>

        <div
          style={{
            textAlign: 'left',
            width: '100%',
            background: '#F4F7FB',
            padding: '12px 14px',
            borderRadius: '8px',
            border: '1px solid #DCE6F2',
            fontSize: '12.5px',
            color: '#475569',
            lineHeight: 1.6,
            boxSizing: 'border-box'
          }}
        >
          <strong style={{ color: '#0F3D6E' }}>Hướng dẫn kích hoạt trong 3 bước:</strong>
          <div style={{ marginTop: '4px' }}>1. Mở ứng dụng <strong>Zalo trên điện thoại</strong> (tài khoản đã tham gia nhóm Zalo).</div>
          <div>2. Chọn biểu tượng <strong>Quét mã QR</strong> ở góc trên bên phải màn hình Zalo.</div>
          <div>3. Quét mã QR này và chọn <strong>&quot;Đăng nhập&quot;</strong> trên điện thoại.</div>
        </div>
      </div>
    </AdminModal>
  );
}
