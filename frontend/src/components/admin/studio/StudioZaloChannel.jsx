import React from 'react';

const ZALO_TEMPLATES = [
  { label: 'Thông báo hoạt động', text: '*THÔNG BÁO CÔNG ĐOÀN TDMU*\n\nKính gửi Quý Thầy/Cô Đoàn viên,\n\n[Nội dung thông báo]\n\nTrân trọng kính thông báo!\n- Ban Thường Vụ Công Đoàn Trường' },
  { label: 'Mời tham dự sự kiện', text: '*THƯ MỜI THAM DỰ*\n\nBan Chấp Hành Công Đoàn trân trọng kính mời Quý Thầy/Cô tham dự:\n\nThời gian: [Ngày giờ]\nĐịa điểm: [Địa điểm]\nNội dung: [Nội dung]\n\nKính mong Quý Thầy/Cô thu xếp tham dự đầy đủ!' },
  { label: 'Chúc mừng / Khen thưởng', text: '*CHÚC MỪNG & KHEN THƯỞNG*\n\nBan Chấp Hành Công Đoàn Trường ĐHTDM trân trọng chúc mừng:\n\n[Tên tập thể/cá nhân] đã đạt thành tích xuất sắc trong [lĩnh vực].\n\nĐây là nguồn cảm hứng cho toàn thể Đoàn viên trong năm học mới! ' }
];

export default function StudioZaloChannel({
  title,
  sapo,
  activeArticleId,
  attachedFiles,
  eventPhotos,
  zaloBotStatus,
  logoutZaloBot,
  startBotQrLogin,
  zaloGroupLink,
  setZaloGroupLink,
  zaloText,
  setZaloText,
  zaloPhoto,
  setZaloPhoto,
  zaloFileInputRef,
  handleZaloPhotoUpload,
  zaloTargetMode,
  recipientPhoneInput,
  isPublishingNow,
  generateZaloWithAi,
  syncZaloFromWeb,
  insertArticleLinkToChannel,
  insertDocLinksToChannel,
  sendZaloMessage,
  getPublicArticleUrl,
  showRollbackToast
}) {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#FFFFFF', padding: '12px 18px', borderRadius: '12px', border: '1.5px solid #E2E7EE', boxShadow: '0 2px 6px rgba(0,0,0,0.03)', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#0068FF', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px' }}>
            <i className="fa-solid fa-users" />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: '600', color: '#0B4F9C' }}>
              KÊNH PHÁT HÀNH: NHÓM ZALO CÔNG ĐOÀN TDMU
            </div>
            <div style={{ fontSize: '12px', color: '#52627A' }}>
              Ban Truyền Thông Công Đoàn Cơ Sở Trường Đại Học Thủ Dầu Một
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {zaloBotStatus.isConnected ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '5px 12px', borderRadius: '20px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#15803D', display: 'inline-block' }} />
              <span style={{ fontSize: '12px', fontWeight: '600', color: '#065F46' }}>
                Bot Tự Động: <strong>{zaloBotStatus.botInfo?.name || 'Đã kết nối'}</strong>
              </span>
              <button
                onClick={logoutZaloBot}
                style={{ background: 'none', border: 'none', color: '#DC2626', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                title="Đăng xuất bot"
              >
                [Ngắt]
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '12px', color: '#9A4A12', fontWeight: '700', background: '#FEF3C7', padding: '4px 8px', borderRadius: '6px', border: '1px solid #FDE68A' }}>
                Bot ngầm chưa kích hoạt
              </span>
              <button
                onClick={startBotQrLogin}
                style={{ padding: '6px 12px', background: '#0068FF', color: 'white', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', boxShadow: '0 2px 6px rgba(0,104,255,0.25)' }}
                title="Quét mã QR để kích hoạt bot tự động bắn tin vào nhóm"
              >
                <i className="fa-solid fa-qrcode" /> Quét QR Kết Nối Bot Zalo
              </button>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px', background: '#F7F8FA', borderRadius: '8px', border: '1px solid #CBD3DE', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '320px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '6px', background: '#0B4F9C', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '16px', flexShrink: 0 }}>
            <i className="fa-solid fa-users-rectangle" aria-hidden="true" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C' }}>
                Liên kết nhóm Zalo tiếp nhận bản tin
              </span>
              <span style={{ fontSize: '12px', color: '#475569', fontWeight: '600' }}>
                Đích đến: Nhóm Công đoàn TDMU
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
              <input
                type="text"
                value={zaloGroupLink || ''}
                onChange={e => setZaloGroupLink(e.target.value)}
                placeholder="Dán liên kết nhóm Zalo (https://zalo.me/g/...)"
                style={{ flex: 1, padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD3DE', fontSize: '13px', fontWeight: '600', color: '#182230', background: '#FFFFFF' }}
              />
              <button
                type="button"
                onClick={() => showRollbackToast(zaloGroupLink?.trim() ? 'Đã lưu liên kết nhóm Zalo.' : 'Vui lòng nhập liên kết nhóm Zalo trước khi lưu.')}
                style={{ padding: '7px 12px', borderRadius: '6px', border: 'none', background: '#0B4F9C', color: 'white', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
              >
                Lưu liên kết
              </button>
              <button
                type="button"
                disabled={!zaloGroupLink?.trim()}
                onClick={() => zaloGroupLink?.trim() && window.open(zaloGroupLink.trim(), '_blank', 'noopener,noreferrer')}
                style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #CBD3DE', background: '#FFFFFF', color: zaloGroupLink?.trim() ? '#0B4F9C' : '#94A3B8', fontSize: '12px', fontWeight: '700', cursor: zaloGroupLink?.trim() ? 'pointer' : 'not-allowed' }}
                title="Mở nhóm trên Zalo"
              >
                Mở nhóm
              </button>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '22px', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '8px 12px', background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
              <span style={{ background: '#0068FF', color: 'white', fontSize: '12px', fontWeight: '600', padding: '2px 6px', borderRadius: '4px' }}>BÀI BÁO GỐC</span>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {title || 'Chưa đặt tiêu đề bài báo'}
              </span>
            </div>
            <span style={{ fontSize: '12px', color: '#52627A', whiteSpace: 'nowrap' }}>
              {activeArticleId ? `ID: #${activeArticleId}` : 'Bản nháp Canvas'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={generateZaloWithAi} className="action-btn" style={{ background: '#0068FF', color: 'white', fontWeight: '600', boxShadow: '0 2px 6px rgba(0,104,255,0.25)' }} title="AI tự động phân tích bài báo và soạn tin nhắn Zalo súc tích, dễ đọc và gắn kèm link">
              AI Soạn Tin Zalo
            </button>
            <button onClick={syncZaloFromWeb} className="action-btn" style={{ background: '#F7F8FA', color: '#0068FF', border: '1px solid #E2E7EE', fontWeight: '700' }} title="Đồng bộ tiêu đề, tóm tắt và đường dẫn bài viết vào tin nhắn Zalo">
              Đồng Bộ Nhanh
            </button>
            <button onClick={() => insertArticleLinkToChannel('zalo')} className="action-btn" style={{ background: '#FFF', color: '#0B4F9C', border: '1px solid #E2E7EE', fontWeight: '700', fontSize: '12px' }} title="Chèn nhanh link bài báo trên web vào tin nhắn">
              Chèn Link Bài
            </button>
            <button onClick={() => insertDocLinksToChannel('zalo')} className="action-btn" style={{ background: '#FFF', color: '#15803D', border: '1px solid #A7F3D0', fontWeight: '700', fontSize: '12px' }} title="Chèn link tải file đính kèm">
              Chèn Link File ({attachedFiles.filter(f => f.type !== 'image').length})
            </button>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C' }}>Mẫu nhanh:</span>
            {ZALO_TEMPLATES.map(tpl => (
              <button key={tpl.label} onClick={() => setZaloText(tpl.text)} className="fbpill" style={{ background: '#E0F2FE', color: '#0B4F9C', borderColor: '#E2E7EE', padding: '3px 8px', fontSize: '12px' }}>{tpl.label}</button>
            ))}
          </div>

          <div style={{ background: '#FFFFFF', border: '1.5px solid #CBD3DE', borderRadius: '12px', padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ fontSize: '12.5px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="fa-solid fa-comment-dots" style={{ color: '#0068FF' }} />
                NỘI DUNG TIN NHẮN ZALO GỬI ĐI:
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: zaloText.length > 1000 ? '#DC2626' : '#52627A' }}>
                  {zaloText.length} / 1000 ký tự
                </div>
                <button
                  onClick={sendZaloMessage}
                  disabled={isPublishingNow}
                  style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', background: '#0068FF', color: 'white', fontWeight: '600', fontSize: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', boxShadow: '0 2px 6px rgba(0,104,255,0.25)' }}
                  title="Gửi ngay tin nhắn"
                >
                  <i className="fa-solid fa-paper-plane" /> Gửi Ngay
                </button>
              </div>
            </div>

            <textarea
              value={zaloText}
              onChange={e => setZaloText(e.target.value)}
              placeholder="Nhập nội dung thông điệp gửi tới Nhóm Zalo Công Đoàn..."
              rows={10}
              style={{ width: '100%', padding: '12px', border: '1px solid #CBD3DE', borderRadius: '8px', fontSize: '13.5px', lineHeight: '1.65',  boxSizing: 'border-box', fontFamily: 'inherit', resize: 'vertical', background: '#FBFCFE' }}
            />

            <div style={{ borderTop: '1px solid #E2E7EE', paddingTop: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-image" style={{ color: '#0068FF' }} />
                  ẢNH ĐÍNH KÈM TIN NHẮN:
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    ref={zaloFileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleZaloPhotoUpload}
                  />
                  <button
                    onClick={() => zaloFileInputRef.current?.click()}
                    style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #0068FF', background: '#F7F8FA', color: '#0068FF', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
                    title="Tải ảnh đính kèm từ máy tính của bạn"
                  >
                    <i className="fa-solid fa-cloud-arrow-up" /> Tải ảnh từ máy tính
                  </button>
                  {eventPhotos.length > 0 && (
                    <button
                      onClick={() => {
                        setZaloPhoto(eventPhotos[0]?.url);
                        showRollbackToast('Đã chọn ảnh đại diện từ hồ sơ sự kiện');
                      }}
                      style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #E2E7EE', background: '#FFF', color: '#0B4F9C', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Lấy ảnh từ bài
                    </button>
                  )}
                  {zaloPhoto && (
                    <button
                      onClick={() => setZaloPhoto(null)}
                      style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FFF', color: '#DC2626', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>

              {zaloPhoto ? (
                <div style={{ position: 'relative', width: '100%', height: '140px', borderRadius: '8px', overflow: 'hidden', border: '1.5px solid #E2E7EE', boxShadow: '0 2px 6px rgba(0,0,0,0.06)' }}>
                  <img width="400" height="240" src={zaloPhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <div style={{ position: 'absolute', bottom: '6px', left: '8px', background: 'rgba(0,0,0,0.65)', color: 'white', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}>
                    Ảnh đính kèm
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => zaloFileInputRef.current?.click()}
                  style={{ width: '100%', border: '1.5px dashed #CBD3DE', borderRadius: '8px', padding: '14px', textAlign: 'center', color: '#475569', fontSize: '12px', cursor: 'pointer', background: '#F8FAFC' }}
                >
                  Chưa có ảnh đính kèm. Nhấn để <strong>tải ảnh từ máy tính</strong>.
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{
              background: '#F7F8FA',
              border: '1px solid #E2E7EE',
              borderRadius: '8px',
              padding: '12px 14px',
              fontSize: '12px',
              color: '#0B4F9C',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <i className="fa-solid fa-circle-check" style={{ color: '#0B4F9C', fontSize: '15px', flexShrink: 0 }} />
              <div>
                Bản tin Zalo OA được hệ thống tự động lưu vào bản thảo khi bạn bấm nút <strong>&quot;Lưu Bản Thảo&quot;</strong> ở thanh công cụ trên cùng.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                onClick={() => {
                  const fullContent = (zaloText || `[CÔNG ĐOÀN TDMU] ${title || 'Bản tin'}\n\n${sapo || ''}`).trim();
                  const linkUrl = getPublicArticleUrl();
                  navigator.clipboard.writeText(`${fullContent}\n\nXem chi tiết: ${linkUrl}`);
                  showRollbackToast('Đã copy toàn bộ nội dung tin nhắn và liên kết!');
                }}
                className="action-btn"
                style={{ background: '#FFF', border: '1.5px solid #CBD3DE', color: '#475569', fontWeight: '700', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                Sao Chép Tin Nhắn &amp; Link
              </button>
              {zaloTargetMode === 'group' ? (
                <button
                  type="button"
                  onClick={() => {
                    const link = (zaloGroupLink || '').trim();
                    if (!link) {
                      showRollbackToast('Chưa cấu hình liên kết nhóm Zalo. Vui lòng nhập liên kết nhóm ở khung phía trên.');
                      return;
                    }
                    window.open(link, '_blank', 'noopener,noreferrer');
                  }}
                  className="action-btn"
                  style={{ background: '#F7F8FA', border: '1px solid #E2E7EE', color: '#0B4F9C', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  Mở Nhóm Zalo Trực Tiếp
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const rawPhone = (recipientPhoneInput || '').trim();
                    if (!rawPhone) {
                      showRollbackToast('Chưa cấu hình số điện thoại Zalo nhận tin.');
                      return;
                    }
                    const phoneClean = rawPhone.replace(/^0/, '84');
                    window.open(`https://chat.zalo.me/?phone=${encodeURIComponent(phoneClean)}`, '_blank', 'noopener,noreferrer');
                  }}
                  className="action-btn"
                  style={{ background: '#F7F8FA', border: '1px solid #E2E7EE', color: '#0B4F9C', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  Mở Chat Trực Tiếp Trên Zalo Web
                </button>
              )}
              {!zaloBotStatus.isConnected && (
                <button
                  onClick={startBotQrLogin}
                  className="action-btn"
                  style={{ background: '#FEF3C7', border: '1px solid #A5C9F2', color: '#B45309', fontSize: '12px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  Quét QR Bật Bot Ngầm
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ position: 'sticky', top: '10px' }}>
          <div style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-mobile-screen" style={{ color: '#0068FF' }} /> XEM TRƯỚC TIN NHẮN CÔNG ĐOÀN (ZALO):
          </div>

          <div style={{ background: '#E5EBF5', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', border: '2px solid #CBD3DE' }}>
            <div style={{ background: '#0068FF', padding: '6px 14px 2px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'white', fontSize: '12px', fontWeight: '700' }}>
              <span>09:41</span>
              <div style={{ display: 'flex', gap: '6px', fontSize: '12px' }}>
                <i className="fa-solid fa-signal" />
                <i className="fa-solid fa-wifi" />
                <i className="fa-solid fa-battery-full" />
              </div>
            </div>

            <div style={{ background: '#0068FF', padding: '8px 12px 10px', display: 'flex', alignItems: 'center', gap: '10px', color: 'white' }}>
              <span style={{ fontSize: '16px', fontWeight: '600', cursor: 'pointer' }}>‹</span>
              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#FFFFFF', color: '#0B4F9C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', fontWeight: '600', flexShrink: 0, overflow: 'hidden', border: '1.5px solid #A5C9F2', boxShadow: '0 1px 4px rgba(0,0,0,0.15)' }}>
                <img width="40" height="40" src="/images/logo_cong_doan.png" alt="Công đoàn" style={{ width: '100%', height: '100%', objectFit: 'contain' }} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13.5px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '5px', letterSpacing: '-0.2px' }}>
                  Công Đoàn Trường ĐH Thủ Dầu Một
                  <span style={{ background: '#E0F2FE', color: '#0B4F9C', fontSize: '12px', fontWeight: '600', padding: '1px 5px', borderRadius: '10px' }}>OA</span>
                </div>
                <div style={{ fontSize: '12px', opacity: 0.95, display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#4ADE80', display: 'inline-block' }}></span>
                  Đang hoạt động • Kênh Tin Tức &amp; Chăm Lo Đoàn Viên
                </div>
              </div>
              <div style={{ display: 'flex', gap: '12px', fontSize: '14px', opacity: 0.9 }}>
                <i className="fa-solid fa-phone" title="Gọi thoại" />
                <i className="fa-solid fa-video" title="Gọi video" />
                <i className="fa-solid fa-bars" title="Tuỳ chọn" />
              </div>
            </div>

            <div style={{ padding: '14px 12px', minHeight: '280px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ alignSelf: 'center', background: '#D1D5DB', color: '#374151', padding: '2px 10px', borderRadius: '10px', fontSize: '12px', fontWeight: '700' }}>
                HÔM NAY
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '14px 14px 14px 2px', padding: '12px', boxShadow: '0 2px 6px rgba(0,0,0,0.08)', maxWidth: '92%', border: '1px solid #E2E7EE' }}>
                {(zaloPhoto || (eventPhotos.length > 0 && eventPhotos[0].url)) && (
                  <div style={{ width: '100%', height: '140px', borderRadius: '8px', overflow: 'hidden', marginBottom: '10px', background: '#000' }}>
                    <img width="400" height="240" src={zaloPhoto || eventPhotos[0]?.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                )}

                <div style={{ fontSize: '12px', fontWeight: '600', color: '#0068FF', textTransform: 'uppercase', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <i className="fa-solid fa-bullhorn" /> CÔNG ĐOÀN TDMU THÔNG BÁO
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: '600', color: '#0B4F9C', marginBottom: '6px' }}>
                  {title || 'THÔNG BÁO HOẠT ĐỘNG CÔNG ĐOÀN'}
                </div>

                <div style={{ fontSize: '12.5px', lineHeight: '1.6', color: '#182230', whiteSpace: 'pre-wrap', maxHeight: '200px', overflowY: 'auto' }}>
                  {zaloText || <span style={{ color: '#94A3B8', fontStyle: 'italic' }}>Nội dung tin nhắn sẽ hiển thị trực quan tại đây...</span>}
                </div>

                <div style={{ marginTop: '10px', padding: '8px 10px', background: '#F7F8FA', border: '1px solid #E2E7EE', borderRadius: '6px', textAlign: 'center', fontSize: '12px', fontWeight: '700', color: '#0068FF', cursor: 'pointer' }}>
                  Xem toàn văn bài viết trên Web 
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px', fontSize: '12px', color: '#94A3B8', marginTop: '6px' }}>
                  <span>Vừa xong</span>
                  <span style={{ color: '#0068FF', fontWeight: '600' }}></span>
                </div>
              </div>
            </div>

            <div style={{ background: '#F8FAFC', padding: '8px 12px', borderTop: '1px solid #CBD3DE', fontSize: '12px', color: '#475569' }}>
              <strong>Kênh phát hành:</strong> <strong>Công Đoàn Trường ĐH Thủ Dầu Một</strong> Gửi tới: <strong>Toàn thể Đoàn viên &amp; Cán bộ GV</strong>.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
