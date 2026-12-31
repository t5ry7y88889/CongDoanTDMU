import React from 'react';

export default function StudioOmnichannelModal({
  isOpen,
  onClose,
  title,
  sapo,
  omniChannels,
  setOmniChannels,
  channelAccounts,
  selectedFbAccId,
  setSelectedFbAccId,
  selectedZaloAccId,
  setSelectedZaloAccId,
  publishResult,
  isPublishingNow,
  onPublishNow
}) {
  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)',  zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div style={{ background: '#FFFFFF', borderRadius: '14px', width: '100%', maxWidth: '620px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden', border: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '16px 22px', background: '#0B4F9C', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '15px', fontWeight: '600' }}>
            <i className="fa-solid fa-satellite-dish" style={{ color: '#A5C9F2' }} aria-hidden="true" />
            <span>Xuất bản đa kênh</span>
          </div>
          <button type="button" aria-label="Đóng hộp thoại" onClick={onClose} style={{ background: 'none', border: 'none', color: '#CBD3DE', fontSize: '18px', cursor: 'pointer', lineHeight: '1' }}>
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '70vh', overflowY: 'auto' }}>
          <div style={{ background: '#F8FAFC', padding: '12px 14px', borderRadius: '8px', border: '1px solid #E2E7EE' }}>
            <div style={{ fontSize: '12px', color: '#52627A', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>BÀI VIẾT PHÁT HÀNH:</div>
            <div style={{ fontSize: '13.5px', fontWeight: '600', color: '#182230', lineHeight: '1.4' }}>{title || 'Bản tin Công Đoàn TDMU'}</div>
            {sapo && <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px', fontStyle: 'italic', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{sapo}</div>}
          </div>

          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', borderRadius: '8px', padding: '8px 12px', fontSize: '12px', lineHeight: 1.45, display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
            <i className="fa-solid fa-lock" style={{ marginTop: '2px' }} aria-hidden="true" />
            <span>
              <strong>Chốt chặn kiểm duyệt máy chủ:</strong> Chỉ bài viết đã được Ban Biên tập phê duyệt mới được phát hành ra Website, Facebook hoặc Zalo. Bản nháp chưa duyệt sẽ bị từ chối (HTTP 403).
            </span>
          </div>

          <div>
            <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#0B4F9C', display: 'block', marginBottom: '8px' }}>
              CHỌN CÁC KÊNH PHÁT HÀNH ĐỒNG LOẠT:
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '10px 14px', borderRadius: '8px', border: `1.5px solid ${omniChannels.web ? '#0B4F9C' : '#E2E7EE'}`, background: omniChannels.web ? '#F8FAFC' : '#FFF', cursor: 'pointer' }}>
                <input type="checkbox" checked={omniChannels.web} onChange={e => setOmniChannels(p => ({ ...p, web: e.target.checked }))} style={{ marginTop: '3px', width: '16px', height: '16px' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Cổng Website Công Đoàn (Website Gốc)</span>
                    <span style={{ fontSize: '12px', background: '#DCFCE7', color: '#166534', padding: '1px 6px', borderRadius: '10px', fontWeight: '700' }}>hệ thống Live</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#52627A', marginTop: '2px' }}>Cập nhật trạng thái 'Đã Xuất Bản' trong CSDL và hiển thị ra trang chủ tin tức.</div>
                </div>
              </label>

              <div style={{ borderRadius: '8px', border: `1.5px solid ${omniChannels.fb ? '#1877F2' : '#E2E7EE'}`, background: omniChannels.fb ? '#F7F8FA' : '#FFF', padding: '10px 14px' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={omniChannels.fb} onChange={e => setOmniChannels(p => ({ ...p, fb: e.target.checked }))} style={{ marginTop: '3px', width: '16px', height: '16px' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: '600', color: '#1877F2', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-brands fa-facebook" />
                      <span>Fanpage Facebook Công Đoàn TDMU</span>
                      <span style={{ fontSize: '12px', background: '#E2E7EE', color: '#0B4F9C', padding: '1px 6px', borderRadius: '10px', fontWeight: '700' }}>Meta Graph API v20.0</span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#52627A', marginTop: '2px' }}>Tự động đăng kèm caption tối ưu, ảnh bìa và link bài viết.</div>
                  </div>
                </label>
                {omniChannels.fb && (
                  <div style={{ marginTop: '8px', paddingLeft: '28px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C' }}>Tài khoản:</span>
                    <select
                      value={selectedFbAccId}
                      onChange={e => setSelectedFbAccId(e.target.value)}
                      style={{ flex: 1, padding: '4px 8px', borderRadius: '5px', border: '1px solid #CBD3DE', fontSize: '12px', fontWeight: '600', color: '#182230', background: '#FFF' }}
                    >
                      {(channelAccounts.facebook || []).map(acc => (
                        <option key={acc.id} value={acc.id}>{acc.name} {acc.isDefault ? '(Mặc định)' : ''}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div style={{ borderRadius: '8px', border: `1.5px solid ${omniChannels.zalo ? '#0068FF' : '#E2E7EE'}`, background: omniChannels.zalo ? '#F8FAFC' : '#FFF', padding: '10px 14px' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={omniChannels.zalo} onChange={e => setOmniChannels(p => ({ ...p, zalo: e.target.checked }))} style={{ marginTop: '3px', width: '16px', height: '16px' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: '600', color: '#0068FF', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-comment-dots" />
                      <span>Zalo Official Account (OA) TDMU</span>
                      <span style={{ fontSize: '12px', background: '#E0F2FE', color: '#0B4F9C', padding: '1px 6px', borderRadius: '10px', fontWeight: '700' }}>Open API v3.0</span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#52627A', marginTop: '2px' }}>Gửi bản tin thông báo trực tiếp đến cán bộ, đoàn viên theo dõi OA hoặc Tester.</div>
                  </div>
                </label>
                {omniChannels.zalo && (
                  <div style={{ marginTop: '8px', paddingLeft: '28px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C' }}>Tài khoản:</span>
                    <select
                      value={selectedZaloAccId}
                      onChange={e => setSelectedZaloAccId(e.target.value)}
                      style={{ flex: 1, padding: '4px 8px', borderRadius: '5px', border: '1.5px solid #A5C9F2', fontSize: '12px', fontWeight: '700', color: '#182230', background: '#FFF' }}
                    >
                      {(channelAccounts.zalo || []).map(acc => (
                        <option key={acc.id} value={acc.id}>{acc.name} {acc.recipientPhone ? `(${acc.recipientPhone})` : ''}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>

          {publishResult && (
            <div style={{ background: '#F0FDF4', border: '1.5px solid #86EFAC', borderRadius: '8px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '13px', fontWeight: '600', color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="fa-solid fa-circle-check" /> Kết Quả Phát Hành Đa Kênh:
              </div>
              {publishResult.results?.web && (
                <div style={{ fontSize: '12px', color: '#15803D' }}>
                  <strong>Website:</strong> {publishResult.results.web.message} (<a href={publishResult.results.web.url} target="_blank" rel="noreferrer" style={{ color: '#0B4F9C', textDecoration: 'underline' }}>Xem bài viết</a>)
                </div>
              )}
              {publishResult.results?.facebook && (
                <div style={{ fontSize: '12px', color: '#0B4F9C' }}>
                  <strong>Facebook:</strong> {publishResult.results.facebook.message} (<a href={publishResult.results.facebook.permalinkUrl} target="_blank" rel="noreferrer" style={{ color: '#1877F2', textDecoration: 'underline' }}>Xem bài Fanpage</a>)
                </div>
              )}
              {publishResult.results?.zalo && (
                <div style={{ fontSize: '12px', color: '#0B4F9C' }}>
                  <strong>Zalo OA:</strong> {publishResult.results.zalo.message} (Mã tin: {publishResult.results.zalo.messageId})
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ padding: '14px 22px', background: '#F8FAFC', borderTop: '1px solid #E2E7EE', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button onClick={onClose} style={{ padding: '9px 16px', borderRadius: '6px', border: '1px solid #CBD3DE', background: '#FFF', color: '#475569', fontSize: '12.5px', fontWeight: '700', cursor: 'pointer' }}>
            {publishResult ? 'Hoàn Tất' : 'Hủy'}
          </button>
          <button
            onClick={onPublishNow}
            disabled={isPublishingNow}
            style={{ padding: '9px 20px', borderRadius: '6px', border: 'none', background: '#0B4F9C', color: 'white', fontSize: '12.5px', fontWeight: '700', cursor: isPublishingNow ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            {isPublishingNow ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" /> Đang phát hành đa kênh...
              </>
            ) : (
              <>
                <i className="fa-solid fa-paper-plane" /> Phát Hành Đa Kênh Ngay
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
