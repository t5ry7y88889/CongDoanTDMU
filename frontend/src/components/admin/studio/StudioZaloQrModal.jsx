import React from 'react';

export default function StudioZaloQrModal({
  isOpen,
  onClose,
  zaloQrImage,
  zaloQrStatus,
  zaloQrMessage,
  onRetryQr
}) {
  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0, 15, 38, 0.75)',  zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div style={{ background: '#FFFFFF', borderRadius: '10px', maxWidth: '450px', width: '100%', boxShadow: '0 20px 50px rgba(0,0,0,0.28)', border: '1px solid #CBD3DE', overflow: 'hidden' }}>
        <div style={{ background: '#0B4F9C', padding: '14px 18px', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <i className="fa-solid fa-comment-dots" style={{ fontSize: '18px', color: '#A5C9F2' }} aria-hidden="true" />
            <div>
              <h3 style={{ margin: 0, fontSize: '14.5px', fontWeight: '700' }}>Kết nối phiên Zalo</h3>
              <div style={{ fontSize: '11.5px', color: '#CBD3DE' }}>Quét mã QR để gửi bản tin tới nhóm đã cấu hình</div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại kết nối Zalo"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', borderRadius: '6px', width: '32px', height: '32px', cursor: 'pointer', fontSize: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', textAlign: 'center' }}>
          <div style={{ width: '260px', height: '260px', borderRadius: '8px', border: '1px solid #CBD3DE', background: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
            {zaloQrImage ? (
              <img width="400" height="240" src={zaloQrImage} alt="Zalo QR Code" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', color: '#0068FF' }}>
                <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '32px' }} />
                <span style={{ fontSize: '12px', fontWeight: '700' }}>Đang sinh mã QR kết nối...</span>
              </div>
            )}
          </div>

          <div style={{ background: zaloQrStatus === 'success' ? '#ECFDF5' : (zaloQrStatus === 'scanned' ? '#FEF3C7' : '#F7F8FA'), border: `1px solid ${zaloQrStatus === 'success' ? '#A7F3D0' : (zaloQrStatus === 'scanned' ? '#FDE68A' : '#CBD3DE')}`, borderRadius: '8px', padding: '10px 14px', width: '100%', boxSizing: 'border-box' }}>
            <div style={{ fontSize: '12.5px', fontWeight: '600', color: zaloQrStatus === 'success' ? '#065F46' : (zaloQrStatus === 'scanned' ? '#92400E' : '#0B4F9C') }}>
              {zaloQrMessage || 'Vui lòng mở app Zalo trên điện thoại để quét mã'}
            </div>
          </div>

          <div style={{ textAlign: 'left', width: '100%', background: '#F8FAFC', padding: '12px 14px', borderRadius: '8px', border: '1px solid #E2E7EE', fontSize: '12px', color: '#334155', lineHeight: '1.6' }}>
            <strong style={{ color: '#0B4F9C' }}>3 BƯỚC KÍCH HOẠT NHANH:</strong>
            <div style={{ marginTop: '4px' }}>1. Mở ứng dụng <strong>Zalo trên điện thoại</strong> (tài khoản đã tham gia nhóm Zalo).</div>
            <div>2. Chọn biểu tượng <strong>Quét mã QR</strong> ở góc trên bên phải Zalo.</div>
            <div>3. Quét mã QR này và chọn <strong>&quot;Đăng nhập&quot;</strong> trên điện thoại.</div>
          </div>
        </div>

        <div style={{ padding: '12px 20px', background: '#F1F5F9', borderTop: '1px solid #E2E7EE', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            onClick={onRetryQr}
            style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #CBD3DE', background: '#FFFFFF', color: '#0B4F9C', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
          >
            <i className="fa-solid fa-arrows-rotate" /> Tạo lại mã
          </button>
          <button
            onClick={onClose}
            style={{ padding: '7px 18px', borderRadius: '6px', border: 'none', background: '#64748B', color: 'white', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
