import React from 'react';

const FB_EMOJIS = ['📢', '🎓', '✨', '🏆', '🔥', '❤️', '📌', '🤝', '⚽', '🎉', '👏', '💪', '🌟', '📸', '🎯'];
const FB_HASHTAGS = ['#CongDoanTDMU', '#HoatDongDoanVien', '#TDMU2026', '#GiaoVienTDMU', '#DoanVienCongDoan', '#TruongThuDauMot'];

export default function StudioFacebookChannel({
  title,
  activeArticleId,
  activeDossier,
  attachedFiles,
  eventPhotos,
  channelAccounts,
  selectedFbAccId,
  setSelectedFbAccId,
  openEditAccountModal,
  openNewAccountModal,
  testChannelConnection,
  generateFbWithAi,
  syncFbFromWeb,
  insertArticleLinkToChannel,
  insertDocLinksToChannel,
  fbRatio,
  setFbRatio,
  fbCaption,
  setFbCaption,
  insertFbHashtag,
  insertFbEmoji,
  fbFileInputRef,
  handleFbPhotoUpload,
  fbSelectedPhotos,
  setFbSelectedPhotos,
  showRollbackToast
}) {
  const fbAccounts = channelAccounts?.facebook || [];
  const activeFbAccount = fbAccounts.find((a) => a.id === selectedFbAccId) || fbAccounts[0] || null;
  const isFbConnected = Boolean(activeFbAccount && (activeFbAccount.hasToken || activeFbAccount.connected));

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: '#F8FAFC', borderRadius: '10px', border: '1px solid #E2E7EE', boxShadow: '0 1px 3px rgba(0,0,0,0.04)', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '320px' }}>
          <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: '#1877F2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '18px', flexShrink: 0 }}>
            <i className="fa-brands fa-facebook-f" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Tài Khoản Gửi (Fanpage Facebook):
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
              <select
                value={selectedFbAccId}
                onChange={e => setSelectedFbAccId(e.target.value)}
                style={{ padding: '5px 8px', borderRadius: '6px', border: '1.5px solid #CBD3DE', fontSize: '12px', fontWeight: '700', color: '#182230', background: '#FFF',  maxWidth: '240px' }}
              >
                {(channelAccounts.facebook || []).map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} {acc.isDefault ? '(Mặc định)' : ''} {acc.pageName ? `[${acc.pageName}]` : ''}
                  </option>
                ))}
              </select>
              <button
                onClick={() => openEditAccountModal('facebook', selectedFbAccId)}
                style={{ padding: '5px 9px', borderRadius: '6px', border: '1px solid #CBD3DE', background: '#FFF', color: '#0B4F9C', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                title="Cấu hình Access Token, Page ID của tài khoản này"
              >
                Cài đặt Token
              </button>
              <button
                onClick={() => openNewAccountModal('facebook')}
                style={{ padding: '5px 9px', borderRadius: '6px', border: 'none', background: '#1877F2', color: 'white', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                title="Thêm tài khoản Fanpage Facebook mới"
              >
                + Thêm Fanpage
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 10px',
              background: isFbConnected ? '#ECFDF5' : '#FEF3C7',
              color: isFbConnected ? '#065F46' : '#92400E',
              border: `1px solid ${isFbConnected ? '#A7F3D0' : '#FDE68A'}`,
              borderRadius: '20px',
              fontSize: '12px',
              fontWeight: '700'
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: isFbConnected ? '#15803D' : '#D97706'
              }}
            />
            {isFbConnected ? 'Meta Graph API' : 'Chưa kết nối'}
          </span>
          <button
            onClick={() => testChannelConnection('facebook')}
            style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #E2E7EE', background: '#F7F8FA', color: '#0B4F9C', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
            title="Kiểm tra kết nối tới Meta API với token của tài khoản đang chọn"
          >
            <i className="fa-solid fa-circle-check" /> Test Kết Nối
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 390px', gap: '22px', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '8px 12px', background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
              <span style={{ background: '#0B4F9C', color: 'white', fontSize: '12px', fontWeight: '600', padding: '2px 6px', borderRadius: '4px' }}>BÀI BÁO GỐC</span>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#0B4F9C', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {title || 'Chưa đặt tiêu đề bài báo'}
              </span>
            </div>
            <span style={{ fontSize: '12px', color: '#52627A', whiteSpace: 'nowrap' }}>
              {activeArticleId ? `ID: #${activeArticleId}` : 'Bản nháp Canvas'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={generateFbWithAi} className="action-btn" style={{ background: '#1877F2', color: 'white', fontWeight: '600', boxShadow: '0 2px 6px rgba(24,119,242,0.25)' }} title="AI tự động phân tích bài báo và viết caption Facebook chuẩn tương tác, tự đính kèm đầy đủ link bài và file">
              AI Tối Ưu Caption
            </button>
            <button onClick={syncFbFromWeb} className="action-btn" style={{ background: '#F7F8FA', color: '#0B4F9C', border: '1px solid #E2E7EE', fontWeight: '700' }} title="Đồng bộ tiêu đề, sapo, đường dẫn bài viết và danh sách tệp vào nội dung">
              Đồng Bộ Nhanh
            </button>
            <button onClick={() => insertArticleLinkToChannel('fb')} className="action-btn" style={{ background: '#FFF', color: '#0B4F9C', border: '1px solid #E2E7EE', fontWeight: '700', fontSize: '12px' }} title="Chèn nhanh link công khai của bài báo vào caption">
              Chèn Link Bài
            </button>
            <button onClick={() => insertDocLinksToChannel('fb')} className="action-btn" style={{ background: '#FFF', color: '#15803D', border: '1px solid #A7F3D0', fontWeight: '700', fontSize: '12px' }} title="Chèn link tải toàn bộ tài liệu đính kèm vào caption">
              Chèn Link File ({attachedFiles.filter(f => f.type !== 'image').length})
            </button>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '12px', color: '#52627A', fontWeight: '600' }}>Tỷ lệ:</span>
              {['1:1 Vuông', '4:5 Dọc', '16:9 Ngang'].map(r => (
                <button key={r} onClick={() => setFbRatio(r)} className="fbpill" style={{ background: fbRatio === r ? '#1877F2' : '#F7F8FA', color: fbRatio === r ? 'white' : '#0B4F9C', border: fbRatio === r ? 'none' : '1px solid #E2E7EE', padding: '3px 8px', fontSize: '12px' }}>{r}</button>
              ))}
            </div>
          </div>

          <div style={{ background: '#FFFFFF', border: '1.5px solid #CBD3DE', borderRadius: '12px', padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: '#1877F2', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '600', fontSize: '14px', flexShrink: 0, boxShadow: '0 2px 6px rgba(0,40,85,0.2)' }}>
                CĐ
              </div>
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: '600', color: '#182230', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  Công Đoàn Trường Đại học Thủ Dầu Một
                  <i className="fa-solid fa-circle-check" style={{ color: '#1877F2', fontSize: '13px' }} title="Fanpage đã xác minh" />
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#F1F5F9', padding: '1px 8px', borderRadius: '12px', fontSize: '12px', color: '#475569', fontWeight: '600', marginTop: '2px' }}>
                  <i className="fa-solid fa-earth-americas" style={{ fontSize: '12px' }} /> Công khai ▾
                </div>
              </div>
            </div>

            <textarea
              value={fbCaption}
              onChange={e => setFbCaption(e.target.value)}
              placeholder="Bạn đang nghĩ gì? Hãy soạn caption Facebook hấp dẫn chuẩn tương tác mạng xã hội..."
              rows={9}
              style={{ width: '100%', padding: '12px', border: '1px solid #E2E7EE', borderRadius: '8px', fontSize: '13.5px', lineHeight: '1.65',  boxSizing: 'border-box', fontFamily: 'inherit', resize: 'vertical', background: '#FBFCFE' }}
            />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', color: '#52627A', fontWeight: '700' }}>Hashtag:</span>
                {FB_HASHTAGS.map(tag => (
                  <button key={tag} onClick={() => insertFbHashtag(tag)} className="fbpill" style={{ padding: '2px 8px', fontSize: '12px', background: '#F7F8FA', color: '#0B4F9C', border: '1px solid #E2E7EE' }}>{tag}</button>
                ))}
              </div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: fbCaption.length > 500 ? '#DC2626' : '#52627A' }}>
                {fbCaption.length} / 500 ký tự khuyến nghị
              </div>
            </div>

            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', padding: '6px 10px', background: '#F8FAFC', borderRadius: '6px', border: '1px solid #E2E7EE', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', color: '#52627A', fontWeight: '700', marginRight: '4px' }}>Emoji:</span>
              {FB_EMOJIS.map(em => (
                <button key={em} onClick={() => insertFbEmoji(em)} className="emoji-btn" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '15px', padding: '2px 4px', borderRadius: '4px' }}>{em}</button>
              ))}
            </div>

            <div style={{ borderTop: '1px solid #E2E7EE', paddingTop: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-images" style={{ color: '#1877F2' }} />
                  ẢNH ĐÍNH KÈM BÀI ĐĂNG ({fbSelectedPhotos.length} ảnh):
                  {fbSelectedPhotos.length > 1 && (
                    <span style={{ background: '#ECFDF5', color: '#15803D', border: '1px solid #A7F3D0', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '600' }}>
                      Đăng Album {fbSelectedPhotos.length} ảnh cùng lúc
                    </span>
                  )}
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    ref={fbFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={handleFbPhotoUpload}
                  />
                  <button
                    onClick={() => fbFileInputRef.current?.click()}
                    style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #1877F2', background: '#F7F8FA', color: '#1877F2', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
                    title="Tải thêm ảnh từ máy tính của bạn vào bài đăng Facebook"
                  >
                    <i className="fa-solid fa-cloud-arrow-up" /> Tải ảnh từ máy tính
                  </button>
                  {eventPhotos.length > 0 && (
                    <button
                      onClick={() => {
                        const allUrls = eventPhotos.map(p => p.url);
                        setFbSelectedPhotos(prev => Array.from(new Set([...prev, ...allUrls])));
                        showRollbackToast(`Đã nạp ${allUrls.length} ảnh từ hồ sơ sự kiện`);
                      }}
                      style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #E2E7EE', background: '#FFF', color: '#0B4F9C', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      title="Nạp toàn bộ ảnh sự kiện đã phân tích trong hồ sơ"
                    >
                      Nạp ảnh hồ sơ ({eventPhotos.length})
                    </button>
                  )}
                  {fbSelectedPhotos.length > 0 && (
                    <button
                      onClick={() => setFbSelectedPhotos([])}
                      style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FFF', color: '#DC2626', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      title="Xóa toàn bộ ảnh đã chọn"
                    >
                      Xóa hết
                    </button>
                  )}
                </div>
              </div>

              {fbSelectedPhotos.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fbFileInputRef.current?.click()}
                  style={{ width: '100%', border: '1.5px dashed #CBD3DE', borderRadius: '8px', padding: '16px', textAlign: 'center', color: '#475569', fontSize: '12px', cursor: 'pointer', background: '#F8FAFC' }}
                >
                  <i className="fa-solid fa-image" aria-hidden="true" style={{ fontSize: '22px', color: '#52627A', marginBottom: '6px', display: 'block' }} />
                  Chưa có ảnh nào được chọn. Nhấn để <strong>tải ảnh từ máy tính</strong>.
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', maxHeight: '160px', overflowY: 'auto', padding: '4px' }}>
                  {fbSelectedPhotos.map((url, idx) => (
                    <div key={idx} style={{ position: 'relative', width: '74px', height: '74px', borderRadius: '8px', overflow: 'hidden', border: '2px solid #1877F2', flexShrink: 0, boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
                      <img width="400" height="240" src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <span style={{ position: 'absolute', bottom: '2px', left: '2px', background: 'rgba(0,0,0,0.65)', color: 'white', borderRadius: '4px', padding: '0 4px', fontSize: '12px', fontWeight: '600' }}>
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        aria-label="Xóa ảnh"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFbSelectedPhotos(prev => prev.filter((_, i) => i !== idx));
                        }}
                        style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(220,38,38,0.9)', color: 'white', border: 'none', borderRadius: '50%', width: '20px', height: '20px', fontSize: '13px', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontWeight: '700' }}
                        title="Gỡ ảnh này khỏi bài đăng"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{
            background: '#F8FAFC',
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
              Nội dung và ảnh Facebook được hệ thống tự động lưu vào bản thảo khi bạn bấm nút <strong>&quot;Lưu Bản Thảo&quot;</strong> ở thanh công cụ trên cùng.
            </div>
          </div>
        </div>

        <div style={{ position: 'sticky', top: '10px' }}>
          <div style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-mobile-screen" style={{ color: '#1877F2' }} /> XEM TRƯỚC TRÊN BẢNG TIN FACEBOOK:
          </div>

          <div style={{ background: '#FFFFFF', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', border: '1px solid #CBD3DE' }}>
            <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid #F1F5F9' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#1877F2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '13px', fontWeight: '600', flexShrink: 0 }}>
                CĐ
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13.5px', fontWeight: '600', color: '#050505', display: 'flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Công Đoàn TDMU
                  <i className="fa-solid fa-circle-check" style={{ color: '#1877F2', fontSize: '12px' }} />
                </div>
                <div style={{ fontSize: '12px', color: '#65676B', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  Trang · Vừa xong · <i className="fa-solid fa-earth-asia" style={{ fontSize: '12px' }} />
                </div>
              </div>
              <div style={{ color: '#65676B', fontSize: '16px', fontWeight: '600', cursor: 'pointer', padding: '0 4px' }}>•••</div>
            </div>

            <div style={{ padding: '12px 14px', fontSize: '13.5px', lineHeight: '1.6', color: '#050505', whiteSpace: 'pre-wrap', maxHeight: '180px', overflowY: 'auto' }}>
              {fbCaption ? (
                fbCaption.split(/(#[a-zA-Z0-9_À-ỹ]+)/g).map((part, i) =>
                  part.startsWith('#') ? (
                    <span key={i} style={{ color: '#1877F2', fontWeight: '600' }}>{part}</span>
                  ) : (
                    part
                  )
                )
              ) : (
                <span style={{ color: '#94A3B8', fontStyle: 'italic' }}>
                  Nội dung bài đăng sẽ hiển thị trực quan tại đây...
                </span>
              )}
            </div>

            {fbSelectedPhotos.length === 1 && (
              <div style={{ width: '100%', height: '220px', overflow: 'hidden', background: '#000' }}>
                <img width="400" height="240" src={fbSelectedPhotos[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            {fbSelectedPhotos.length === 2 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', height: '180px', background: '#000' }}>
                {fbSelectedPhotos.slice(0, 2).map((url, i) => (
                  <img width="400" height="240" key={i} src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ))}
              </div>
            )}
            {fbSelectedPhotos.length === 3 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '2px', height: '200px', background: '#000' }}>
                <img width="400" height="240" src={fbSelectedPhotos[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <div style={{ display: 'grid', gridTemplateRows: '1fr 1fr', gap: '2px', height: '100%' }}>
                  <img width="400" height="99" src={fbSelectedPhotos[1]} alt="" style={{ width: '100%', height: '99px', objectFit: 'cover' }} />
                  <img width="400" height="99" src={fbSelectedPhotos[2]} alt="" style={{ width: '100%', height: '99px', objectFit: 'cover' }} />
                </div>
              </div>
            )}
            {fbSelectedPhotos.length >= 4 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', height: '200px', background: '#000' }}>
                <img width="400" height="99" src={fbSelectedPhotos[0]} alt="" style={{ width: '100%', height: '99px', objectFit: 'cover' }} />
                <img width="400" height="99" src={fbSelectedPhotos[1]} alt="" style={{ width: '100%', height: '99px', objectFit: 'cover' }} />
                <img width="400" height="99" src={fbSelectedPhotos[2]} alt="" style={{ width: '100%', height: '99px', objectFit: 'cover' }} />
                <div style={{ position: 'relative', width: '100%', height: '99px' }}>
                  <img width="400" height="240" src={fbSelectedPhotos[3]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  {fbSelectedPhotos.length > 4 && (
                    <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', fontWeight: '600' }}>
                      +{fbSelectedPhotos.length - 3}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div style={{ padding: '8px 14px', borderTop: '1px solid #F1F5F9', borderBottom: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', color: '#65676B' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '13px' }}></span>
                <span>{activeDossier?.likesCount || 0}</span>
              </div>
              <div>{activeDossier?.commentsCount || 0} bình luận · {activeDossier?.sharesCount || 0} chia sẻ</div>
            </div>

            <div style={{ padding: '6px 14px', display: 'flex', justifyContent: 'space-around', background: '#FFF' }}>
              {['Thích', 'Bình luận', 'Chia sẻ'].map(a => (
                <button key={a} style={{ background: 'none', border: 'none', padding: '6px 12px', fontSize: '13px', color: '#65676B', fontWeight: '700', cursor: 'pointer', borderRadius: '6px', transition: 'background 0.2s' }}>
                  {a}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
