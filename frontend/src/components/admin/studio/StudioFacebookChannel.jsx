import React, { useEffect, useRef, useState } from 'react';
import AdminStatusBadge from '../common/AdminStatusBadge';

const FB_EMOJIS = ['📢', '🎓', '🏆', '📌', '🤝', '🎉', '👏', '📸', '🎯', '✅', '🗓️', '📍'];
const FB_HASHTAGS = ['#CongDoanTDMU', '#HoatDongDoanVien', '#TDMU2026', '#GiaoVienTDMU', '#DoanVienCongDoan', '#TruongThuDauMot'];

export default function StudioFacebookChannel({
  title,
  activeArticleId,
  activeDossier: _activeDossier,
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
  fbRatio: _fbRatio,
  setFbRatio: _setFbRatio,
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
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const emojiPopoverRef = useRef(null);

  const fbAccounts = channelAccounts?.facebook || [];
  const activeFbAccount = fbAccounts.find((a) => a.id === selectedFbAccId) || fbAccounts[0] || null;
  const isFbConnected = Boolean(activeFbAccount && (activeFbAccount.hasToken || activeFbAccount.connected));
  const nonImageFilesCount = (attachedFiles || []).filter((f) => f.type !== 'image').length;

  useEffect(() => {
    if (!emojiMenuOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (emojiPopoverRef.current && !emojiPopoverRef.current.contains(event.target)) {
        setEmojiMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') setEmojiMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [emojiMenuOpen]);

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '16px', background: '#F4F7FB' }}>
      <h1 className="sr-only">Soạn bài đăng Facebook Công đoàn</h1>

      {/* Fanpage Account Connection Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '280px' }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '6px', background: '#154E8A', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontSize: '16px', flexShrink: 0 }}>
            <i className="fa-brands fa-facebook-f" aria-hidden="true" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
            <label htmlFor="fb-account-select" style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E' }}>
              Tài khoản gửi (Fanpage Facebook)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <select
                id="fb-account-select"
                value={selectedFbAccId}
                onChange={(e) => setSelectedFbAccId(e.target.value)}
                style={{ padding: '6px 9px', borderRadius: '6px', border: '1px solid #94A3B8', fontSize: '12.5px', fontWeight: 600, color: '#1E293B', background: '#FFFFFF', maxWidth: '260px' }}
              >
                {fbAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} {acc.isDefault ? '(Mặc định)' : ''} {acc.pageName ? `[${acc.pageName}]` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => openEditAccountModal('facebook', selectedFbAccId)}
                style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #94A3B8', background: '#FFFFFF', color: '#154E8A', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title="Cấu hình Access Token và Page ID của Fanpage này"
              >
                Cài đặt Token
              </button>
              <button
                type="button"
                onClick={() => openNewAccountModal('facebook')}
                style={{ padding: '6px 10px', borderRadius: '6px', border: 'none', background: '#154E8A', color: '#FFFFFF', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title="Thêm tài khoản Fanpage Facebook mới"
              >
                + Thêm Fanpage
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <AdminStatusBadge tone={isFbConnected ? 'success' : 'neutral'} icon={isFbConnected ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-info'}>
            {isFbConnected ? 'Meta Graph API sẵn sàng' : 'Chưa kết nối'}
          </AdminStatusBadge>
          <button
            type="button"
            onClick={() => testChannelConnection('facebook')}
            style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #94A3B8', background: '#FFFFFF', color: '#154E8A', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            title="Kiểm tra kết nối tới Meta API với token của Fanpage đang chọn"
          >
            <i className="fa-solid fa-plug-circle-check" aria-hidden="true" />
            <span>Kiểm tra kết nối</span>
          </button>
        </div>
      </div>

      {/* Main Responsive Channel Grid */}
      <div className="studio-channel-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Source Article Banner */}
          <div style={{ padding: '9px 12px', background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
              <span style={{ background: '#0F3D6E', color: '#FFFFFF', fontSize: '12px', fontWeight: 600, padding: '2px 7px', borderRadius: '4px', flexShrink: 0 }}>
                Bài báo gốc
              </span>
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {title || 'Chưa đặt tiêu đề bài báo'}
              </span>
            </div>
            <span style={{ fontSize: '12px', color: '#526277', whiteSpace: 'nowrap', flexShrink: 0 }}>
              {activeArticleId ? `Mã #${activeArticleId}` : 'Bản nháp'}
            </span>
          </div>

          {/* Action Toolbar */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={generateFbWithAi}
              className="action-btn studio-btn-primary"
              title="Tự động tóm tắt bài báo thành nội dung bài đăng Facebook kèm liên kết"
            >
              Soạn nội dung bằng AI
            </button>
            <button
              type="button"
              onClick={syncFbFromWeb}
              className="action-btn studio-btn-secondary"
              title="Đồng bộ tiêu đề, sapo, đường dẫn bài viết và tệp đính kèm"
            >
              Đồng bộ từ bài Web
            </button>
            <button
              type="button"
              onClick={() => insertArticleLinkToChannel('fb')}
              className="action-btn studio-btn-secondary"
              title="Chèn đường dẫn công khai của bài viết"
            >
              Chèn liên kết bài
            </button>
            <button
              type="button"
              onClick={() => insertDocLinksToChannel('fb')}
              className="action-btn"
              style={{ background: '#FFFFFF', color: '#15803D', border: '1px solid #BBF7D0', fontWeight: 600, fontSize: '12.5px' }}
              title="Chèn đường dẫn tải tài liệu đính kèm"
            >
              Chèn liên kết tệp ({nonImageFilesCount})
            </button>
          </div>

          {/* Composer Card */}
          <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <label htmlFor="fb-caption-textarea" style={{ fontSize: '13px', fontWeight: 700, color: '#0F3D6E' }}>
                Nội dung bài đăng Facebook
              </label>
              <div style={{ fontSize: '12px', fontWeight: 700, color: fbCaption.length > 500 ? '#B91C1C' : '#526277' }}>
                {fbCaption.length} / 500 ký tự khuyến nghị
              </div>
            </div>

            <textarea
              id="fb-caption-textarea"
              value={fbCaption}
              onChange={(e) => setFbCaption(e.target.value)}
              placeholder="Nhập nội dung bài đăng Facebook Công đoàn TDMU..."
              rows={9}
              style={{
                width: '100%',
                padding: '12px',
                border: '1px solid #94A3B8',
                borderRadius: '6px',
                fontSize: '13.5px',
                lineHeight: 1.65,
                color: '#1E293B',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
                resize: 'vertical',
                background: '#FFFFFF'
              }}
            />

            {/* Hashtags & Compact Emoji Popover */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', color: '#526277', fontWeight: 700 }}>Hashtag:</span>
                {FB_HASHTAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => insertFbHashtag(tag)}
                    className="fbpill"
                    style={{ padding: '3px 8px', minHeight: '28px', fontSize: '12px', background: '#EAF2FB', color: '#154E8A', border: '1px solid #BFDBFE' }}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <div ref={emojiPopoverRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  aria-expanded={emojiMenuOpen}
                  aria-controls="fb-emoji-popover"
                  onClick={() => setEmojiMenuOpen((v) => !v)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: '1px solid #94A3B8',
                    background: emojiMenuOpen ? '#EAF2FB' : '#FFFFFF',
                    color: '#154E8A',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  <i className="fa-regular fa-face-smile" aria-hidden="true" />
                  <span>Biểu tượng</span>
                </button>
                {emojiMenuOpen && (
                  <div
                    id="fb-emoji-popover"
                    role="dialog"
                    aria-label="Chọn biểu tượng chèn vào bài đăng"
                    style={{
                      position: 'absolute',
                      right: 0,
                      bottom: 'calc(100% + 6px)',
                      zIndex: 40,
                      background: '#FFFFFF',
                      border: '1px solid #DCE6F2',
                      borderRadius: '8px',
                      boxShadow: '0 10px 28px rgba(15, 61, 110, 0.14)',
                      padding: '8px',
                      width: '216px',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(6, 1fr)',
                      gap: '4px'
                    }}
                  >
                    {FB_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        aria-label={`Chèn biểu tượng ${em}`}
                        onClick={() => {
                          insertFbEmoji(em);
                          setEmojiMenuOpen(false);
                        }}
                        className="emoji-btn"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Attached Photos Section */}
            <div style={{ borderTop: '1px solid #DCE6F2', paddingTop: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-images" style={{ color: '#154E8A' }} aria-hidden="true" />
                  <span>Ảnh đính kèm bài đăng ({fbSelectedPhotos.length} ảnh)</span>
                  {fbSelectedPhotos.length > 1 && (
                    <AdminStatusBadge tone="success">
                      Album {fbSelectedPhotos.length} ảnh
                    </AdminStatusBadge>
                  )}
                </span>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <input
                    ref={fbFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={handleFbPhotoUpload}
                  />
                  <button
                    type="button"
                    onClick={() => fbFileInputRef.current?.click()}
                    style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #154E8A', background: '#FFFFFF', color: '#154E8A', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    title="Tải thêm ảnh từ máy tính vào bài đăng Facebook"
                  >
                    <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" />
                    <span>Tải ảnh từ máy</span>
                  </button>
                  {eventPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const allUrls = eventPhotos.map((p) => p.url);
                        setFbSelectedPhotos((prev) => Array.from(new Set([...prev, ...allUrls])));
                        showRollbackToast(`Đã nạp ${allUrls.length} ảnh từ hồ sơ sự kiện.`);
                      }}
                      style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #94A3B8', background: '#FFFFFF', color: '#0F3D6E', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                      title="Nạp toàn bộ ảnh sự kiện đã có trong hồ sơ"
                    >
                      Nạp ảnh hồ sơ ({eventPhotos.length})
                    </button>
                  )}
                  {fbSelectedPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFbSelectedPhotos([])}
                      style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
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
                  style={{ width: '100%', border: '1px dashed #94A3B8', borderRadius: '8px', padding: '16px', textAlign: 'center', color: '#475569', fontSize: '12.5px', cursor: 'pointer', background: '#F4F7FB' }}
                >
                  <i className="fa-solid fa-image" aria-hidden="true" style={{ fontSize: '20px', color: '#526277', marginBottom: '6px', display: 'block' }} />
                  Chưa có ảnh được chọn. Nhấn để <strong>tải ảnh từ máy tính</strong>.
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', maxHeight: '168px', overflowY: 'auto', padding: '4px' }}>
                  {fbSelectedPhotos.map((url, idx) => (
                    <div key={`${url}_${idx}`} style={{ position: 'relative', width: '74px', height: '74px', borderRadius: '6px', overflow: 'hidden', border: '1.5px solid #154E8A', flexShrink: 0 }}>
                      <img width="74" height="74" src={url} alt={`Ảnh bài đăng ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      <span style={{ position: 'absolute', bottom: '2px', left: '2px', background: 'rgba(15, 61, 110, 0.85)', color: '#FFFFFF', borderRadius: '4px', padding: '0 4px', fontSize: '11px', fontWeight: 700 }}>
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        aria-label={`Gỡ ảnh ${idx + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setFbSelectedPhotos((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        style={{ position: 'absolute', top: '2px', right: '2px', background: '#B91C1C', color: '#FFFFFF', border: 'none', borderRadius: '4px', width: '20px', height: '20px', fontSize: '12px', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontWeight: 700 }}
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

          <div
            style={{
              background: '#EAF2FB',
              border: '1px solid #BFDBFE',
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '12px',
              color: '#0F3D6E',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <i className="fa-solid fa-circle-info" style={{ color: '#154E8A', fontSize: '14px', flexShrink: 0 }} aria-hidden="true" />
            <div>
              Nội dung và ảnh Facebook được lưu kèm vào bản thảo khi bạn chọn <strong>Lưu bản thảo</strong> ở thanh công cụ phía trên.
            </div>
          </div>
        </div>

        {/* Honest Layout Preview Card */}
        <div style={{ position: 'sticky', top: '10px' }}>
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-eye" style={{ color: '#154E8A' }} aria-hidden="true" />
            <span>Xem trước bố cục bài đăng Facebook</span>
          </div>

          <div style={{ background: '#FFFFFF', borderRadius: '8px', overflow: 'hidden', border: '1px solid #DCE6F2' }}>
            <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid #DCE6F2' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '6px', background: '#0F3D6E', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontSize: '13px', fontWeight: 700, flexShrink: 0 }}>
                CĐ
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#1E293B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeFbAccount?.pageName || activeFbAccount?.name || 'Công đoàn Trường Đại học Thủ Dầu Một'}
                </div>
                <div style={{ fontSize: '12px', color: '#526277' }}>
                  Bản xem trước bố cục trang Fanpage
                </div>
              </div>
            </div>

            <div style={{ padding: '12px 14px', fontSize: '13.5px', lineHeight: 1.6, color: '#1E293B', whiteSpace: 'pre-wrap', maxHeight: '220px', overflowY: 'auto' }}>
              {fbCaption ? (
                fbCaption.split(/(#[a-zA-Z0-9_À-ỹ]+)/g).map((part, i) =>
                  part.startsWith('#') ? (
                    <span key={i} style={{ color: '#154E8A', fontWeight: 600 }}>{part}</span>
                  ) : (
                    part
                  )
                )
              ) : (
                <span style={{ color: '#526277', fontStyle: 'italic' }}>
                  Nội dung bài đăng Facebook sẽ hiển thị tại đây khi bạn soạn thảo.
                </span>
              )}
            </div>

            {fbSelectedPhotos.length === 1 && (
              <div style={{ width: '100%', height: '220px', overflow: 'hidden', background: '#F4F7FB', borderTop: '1px solid #DCE6F2' }}>
                <img width="380" height="220" src={fbSelectedPhotos[0]} alt="Xem trước ảnh bài đăng" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </div>
            )}
            {fbSelectedPhotos.length === 2 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', height: '180px', background: '#DCE6F2', borderTop: '1px solid #DCE6F2' }}>
                {fbSelectedPhotos.slice(0, 2).map((url, i) => (
                  <img width="190" height="180" key={`${url}_${i}`} src={url} alt={`Xem trước ảnh ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                ))}
              </div>
            )}
            {fbSelectedPhotos.length === 3 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '2px', height: '200px', background: '#DCE6F2', borderTop: '1px solid #DCE6F2' }}>
                <img width="220" height="200" src={fbSelectedPhotos[0]} alt="Xem trước ảnh 1" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                <div style={{ display: 'grid', gridTemplateRows: '1fr 1fr', gap: '2px', height: '100%' }}>
                  <img width="160" height="99" src={fbSelectedPhotos[1]} alt="Xem trước ảnh 2" style={{ width: '100%', height: '99px', objectFit: 'cover', display: 'block' }} />
                  <img width="160" height="99" src={fbSelectedPhotos[2]} alt="Xem trước ảnh 3" style={{ width: '100%', height: '99px', objectFit: 'cover', display: 'block' }} />
                </div>
              </div>
            )}
            {fbSelectedPhotos.length >= 4 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', height: '200px', background: '#DCE6F2', borderTop: '1px solid #DCE6F2' }}>
                <img width="190" height="99" src={fbSelectedPhotos[0]} alt="Xem trước ảnh 1" style={{ width: '100%', height: '99px', objectFit: 'cover', display: 'block' }} />
                <img width="190" height="99" src={fbSelectedPhotos[1]} alt="Xem trước ảnh 2" style={{ width: '100%', height: '99px', objectFit: 'cover', display: 'block' }} />
                <img width="190" height="99" src={fbSelectedPhotos[2]} alt="Xem trước ảnh 3" style={{ width: '100%', height: '99px', objectFit: 'cover', display: 'block' }} />
                <div style={{ position: 'relative', width: '100%', height: '99px' }}>
                  <img width="190" height="99" src={fbSelectedPhotos[3]} alt="Xem trước ảnh 4" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  {fbSelectedPhotos.length > 4 && (
                    <div style={{ position: 'absolute', inset: 0, background: 'rgba(15, 61, 110, 0.72)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: 700 }}>
                      +{fbSelectedPhotos.length - 3}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div style={{ padding: '8px 14px', borderTop: '1px solid #DCE6F2', background: '#F4F7FB', fontSize: '12px', color: '#526277' }}>
              {fbSelectedPhotos.length > 0
                ? `Đính kèm ${fbSelectedPhotos.length} ảnh · ${fbCaption.length} ký tự`
                : `Chưa đính kèm ảnh · ${fbCaption.length} ký tự`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
