import React, { useState, useCallback, useEffect, useRef } from 'react';

const ZALO_TEMPLATES = [
  { label: 'Thông báo hoạt động', text: '*THÔNG BÁO CÔNG ĐOÀN TDMU*\n\nKính gửi Quý Thầy/Cô Đoàn viên,\n\n[Nội dung thông báo]\n\nTrân trọng kính thông báo!\n- Ban Thường Vụ Công Đoàn Trường' },
  { label: 'Mời tham dự sự kiện', text: '*THƯ MỜI THAM DỰ*\n\nBan Chấp Hành Công Đoàn trân trọng kính mời Quý Thầy/Cô tham dự:\n\nThời gian: [Ngày giờ]\nĐịa điểm: [Địa điểm]\nNội dung: [Nội dung]\n\nKính mong Quý Thầy/Cô thu xếp tham dự đầy đủ!' },
  { label: 'Chúc mừng / Khen thưởng', text: '*CHÚC MỪNG & KHEN THƯỞNG*\n\nBan Chấp Hành Công Đoàn Trường ĐHTDM trân trọng chúc mừng:\n\n[Tên tập thể/cá nhân] đã đạt thành tích xuất sắc trong [lĩnh vực].\n\nĐây là nguồn cảm hứng cho toàn thể Đoàn viên trong năm học mới!' }
];

async function copyTextWithFallback(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function StudioZaloChannel({
  title,
  sapo,
  activeArticleId,
  attachedFiles,
  eventPhotos,
  channelAccounts,
  selectedZaloAccId,
  setSelectedZaloAccId,
  openEditAccountModal,
  openNewAccountModal,
  testChannelConnection,
  onSaveZaloGroupLink,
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
  const [copied, setCopied] = useState(false);
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [isTestingOa, setIsTestingOa] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const zaloAccounts = Array.isArray(channelAccounts?.zalo) ? channelAccounts.zalo : [];
  const activeZaloAccount = zaloAccounts.find((a) => a.id === selectedZaloAccId) || zaloAccounts[0] || null;
  const isOaAccount = activeZaloAccount?.type === 'oa';
  const hasOaToken = Boolean(activeZaloAccount?.hasToken);
  const hasOaRecipient = Boolean(activeZaloAccount?.recipientUserId?.trim());
  const isOaConfigured = isOaAccount && hasOaToken && hasOaRecipient;
  const isOaTokenOnly = isOaAccount && hasOaToken && !hasOaRecipient;
  const isChannelReady = Boolean(zaloBotStatus?.isConnected || isOaConfigured);

  const handleCopyClipboard = useCallback(async () => {
    const baseContent = (zaloText || `[CÔNG ĐOÀN TDMU] ${title || 'Bản tin'}\n\n${sapo || ''}`).trim();
    const linkUrl = typeof getPublicArticleUrl === 'function' ? getPublicArticleUrl() : '';
    const fullText = linkUrl && !baseContent.includes(linkUrl)
      ? `${baseContent}\n\nXem chi tiết: ${linkUrl}`
      : baseContent;

    const ok = await copyTextWithFallback(fullText);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
      showRollbackToast?.('Đã sao chép nội dung tin nhắn Zalo & liên kết vào Clipboard!');
    } else {
      showRollbackToast?.('Không thể tự động sao chép. Vui lòng chọn nội dung và nhấn Ctrl+C.');
    }
  }, [zaloText, title, sapo, getPublicArticleUrl, showRollbackToast]);

  const handleSaveGroupLink = useCallback(async () => {
    const clean = (zaloGroupLink || '').trim();
    if (!clean) {
      showRollbackToast?.('Vui lòng nhập liên kết nhóm Zalo trước khi lưu.');
      return;
    }
    if (typeof onSaveZaloGroupLink !== 'function') {
      showRollbackToast?.('Chức năng lưu máy chủ chưa sẵn sàng.');
      return;
    }
    setIsSavingLink(true);
    try {
      await onSaveZaloGroupLink(clean);
    } finally {
      setIsSavingLink(false);
    }
  }, [zaloGroupLink, onSaveZaloGroupLink, showRollbackToast]);

  const handleTestOa = useCallback(async () => {
    if (typeof testChannelConnection !== 'function') return;
    setIsTestingOa(true);
    try {
      await testChannelConnection('zalo');
    } finally {
      setIsTestingOa(false);
    }
  }, [testChannelConnection]);

  const handleOpenOaConfig = useCallback(() => {
    openEditAccountModal?.('zalo', activeZaloAccount?.id || selectedZaloAccId || 'zalo-congdoan-group');
  }, [openEditAccountModal, activeZaloAccount, selectedZaloAccId]);

  const statusPill = (() => {
    if (zaloBotStatus?.isConnected) {
      return {
        bg: '#ECFDF5',
        border: '#A7F3D0',
        dot: '#15803D',
        color: '#065F46',
        label: `Bot QR đã kết nối: ${zaloBotStatus.botInfo?.name || 'Zalo Công đoàn'}`
      };
    }
    if (isOaConfigured) {
      return {
        bg: '#ECFDF5',
        border: '#A7F3D0',
        dot: '#15803D',
        color: '#065F46',
        label: 'Zalo OA sẵn sàng'
      };
    }
    if (isOaTokenOnly) {
      return {
        bg: '#EAF2FB',
        border: '#BFDBFE',
        dot: '#154E8A',
        color: '#154E8A',
        label: 'Zalo OA thiếu User ID người nhận'
      };
    }
    return {
      bg: '#F1F5F9',
      border: '#94A3B8',
      dot: '#526277',
      color: '#334155',
      label: 'Chưa kết nối, dùng Sao chép Clipboard'
    };
  })();

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <h1 className="sr-only">Soạn tin nhắn Zalo Công đoàn</h1>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#FFFFFF', padding: '12px 18px', borderRadius: '12px', border: '1px solid #E2E7EE', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#154E8A', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', flexShrink: 0 }}>
            <i className={isOaAccount ? 'fa-solid fa-certificate' : 'fa-solid fa-users'} aria-hidden="true" />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: '600', color: '#154E8A' }}>
              {isOaAccount ? 'KÊNH PHÁT HÀNH: ZALO OFFICIAL ACCOUNT (API v3.0)' : 'KÊNH PHÁT HÀNH: NHÓM ZALO CÔNG ĐOÀN TDMU'}
            </div>
            <div style={{ fontSize: '12px', color: '#526277' }}>
              {activeZaloAccount?.oaName || activeZaloAccount?.name || 'Ban Truyền Thông Công Đoàn Cơ Sở Trường Đại Học Thủ Dầu Một'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {zaloAccounts.length > 1 && setSelectedZaloAccId && (
            <select
              aria-label="Chọn tài khoản Zalo"
              value={activeZaloAccount?.id || ''}
              onChange={(e) => setSelectedZaloAccId(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #94A3B8', fontSize: '12px', fontWeight: '600', color: '#182230', background: '#FFFFFF' }}
            >
              {zaloAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type === 'oa' ? 'OA' : 'Nhóm'})
                </option>
              ))}
            </select>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: statusPill.bg, border: `1px solid ${statusPill.border}`, padding: '5px 10px', borderRadius: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: statusPill.dot, display: 'inline-block', flexShrink: 0 }} />
            <span style={{ fontSize: '12px', fontWeight: '600', color: statusPill.color }}>
              {statusPill.label}
            </span>
            {zaloBotStatus?.isConnected && (
              <button
                type="button"
                onClick={logoutZaloBot}
                style={{ background: 'none', border: 'none', color: '#B91C1C', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline', padding: 0, marginLeft: '2px' }}
                title="Đăng xuất bot"
              >
                [Ngắt]
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenOaConfig}
            style={{ padding: '6px 11px', background: '#FFFFFF', color: '#154E8A', border: '1px solid #154E8A', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
            title="Cấu hình Zalo OA ID, App ID, Access Token, Refresh Token và User ID người nhận"
          >
            <i className="fa-solid fa-gear" aria-hidden="true" /> Cấu hình Zalo OA
          </button>

          {openNewAccountModal && (
            <button
              type="button"
              onClick={() => openNewAccountModal('zalo')}
              style={{ padding: '6px 10px', background: '#F8FAFC', color: '#334155', border: '1px solid #94A3B8', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
              title="Thêm tài khoản Zalo OA hoặc nhóm Zalo mới"
            >
              <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm kênh
            </button>
          )}

          <button
            type="button"
            onClick={handleTestOa}
            disabled={isTestingOa}
            style={{ padding: '6px 11px', background: '#F1F5F9', color: '#1E293B', border: '1px solid #94A3B8', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: isTestingOa ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: '5px', opacity: isTestingOa ? 0.7 : 1 }}
            title="Gọi thử Zalo API (GET /v2.0/oa/getoa) hoặc kiểm tra phiên Bot QR"
          >
            <i className={isTestingOa ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-plug-circle-check'} aria-hidden="true" /> {isTestingOa ? 'Đang kiểm tra...' : 'Kiểm tra OA'}
          </button>

          {!zaloBotStatus?.isConnected && (
            <button
              type="button"
              onClick={startBotQrLogin}
              style={{ padding: '6px 12px', background: '#154E8A', color: '#FFFFFF', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
              title="Quét mã QR để kích hoạt bot tự động bắn tin vào nhóm"
            >
              <i className="fa-solid fa-qrcode" aria-hidden="true" /> Quét QR Bot
            </button>
          )}
        </div>
      </div>

      {isOaAccount && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: '#EAF2FB', borderRadius: '8px', border: '1px solid #BFDBFE', flexWrap: 'wrap', gap: '10px', fontSize: '12px', color: '#1E3A5F' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <span><strong>OA ID:</strong> {activeZaloAccount.oaId || <em>Chưa nhập</em>}</span>
            <span><strong>App ID:</strong> {activeZaloAccount.appId || <em>Chưa nhập</em>}</span>
            <span><strong>Access Token:</strong> {activeZaloAccount.hasToken ? <span style={{ color: '#15803D', fontWeight: '600' }}>Đã lưu ({activeZaloAccount.tokenPreview || '***'})</span> : <span style={{ color: '#154E8A', fontWeight: '600' }}>Chưa nhập</span>}</span>
            <span><strong>Refresh Token:</strong> {activeZaloAccount.hasRefreshToken ? <span style={{ color: '#15803D', fontWeight: '600' }}>Đã lưu ({activeZaloAccount.refreshTokenPreview || '***'})</span> : <span>Chưa nhập</span>}</span>
            <span><strong>User ID nhận tin:</strong> {activeZaloAccount.recipientUserId || <span style={{ color: '#154E8A', fontWeight: '600' }}>Chưa nhập</span>}</span>
          </div>
          <button
            type="button"
            onClick={handleOpenOaConfig}
            style={{ background: 'none', border: 'none', color: '#154E8A', fontWeight: '700', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
          >
            Sửa thông số OA
          </button>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px', background: '#F7F8FA', borderRadius: '8px', border: '1px solid #E2E7EE', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '260px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '6px', background: '#154E8A', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontSize: '16px', flexShrink: 0 }}>
            <i className="fa-solid fa-users-rectangle" aria-hidden="true" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <label htmlFor="zalo-group-link-input" style={{ fontSize: '12px', fontWeight: '700', color: '#154E8A' }}>
                Liên kết nhóm Zalo tiếp nhận bản tin
              </label>
              <span style={{ fontSize: '12px', color: '#475569', fontWeight: '600' }}>
                Đích đến: {activeZaloAccount?.groupName || 'Nhóm Công đoàn TDMU'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
              <input
                id="zalo-group-link-input"
                type="text"
                value={zaloGroupLink || ''}
                onChange={e => setZaloGroupLink(e.target.value)}
                placeholder="Dán liên kết nhóm Zalo (https://zalo.me/g/...)"
                style={{ flex: 1, minWidth: '200px', padding: '7px 10px', borderRadius: '6px', border: '1px solid #94A3B8', fontSize: '13px', fontWeight: '600', color: '#182230', background: '#FFFFFF' }}
              />
              <button
                type="button"
                onClick={handleSaveGroupLink}
                disabled={isSavingLink}
                style={{ padding: '7px 12px', borderRadius: '6px', border: 'none', background: '#154E8A', color: '#FFFFFF', fontSize: '12px', fontWeight: '700', cursor: isSavingLink ? 'wait' : 'pointer', opacity: isSavingLink ? 0.75 : 1 }}
              >
                {isSavingLink ? 'Đang lưu...' : 'Lưu liên kết'}
              </button>
              <button
                type="button"
                disabled={!zaloGroupLink?.trim()}
                onClick={() => zaloGroupLink?.trim() && window.open(zaloGroupLink.trim(), '_blank', 'noopener,noreferrer')}
                style={{ padding: '7px 10px', borderRadius: '6px', border: '1px solid #94A3B8', background: '#FFFFFF', color: zaloGroupLink?.trim() ? '#154E8A' : '#526277', fontSize: '12px', fontWeight: '700', cursor: zaloGroupLink?.trim() ? 'pointer' : 'not-allowed' }}
                title="Mở nhóm trên Zalo"
              >
                Mở nhóm
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="studio-channel-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '8px 12px', background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
              <span style={{ background: '#154E8A', color: '#FFFFFF', fontSize: '12px', fontWeight: '600', padding: '2px 6px', borderRadius: '4px' }}>BÀI BÁO GỐC</span>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#154E8A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {title || 'Chưa đặt tiêu đề bài báo'}
              </span>
            </div>
            <span style={{ fontSize: '12px', color: '#526277', whiteSpace: 'nowrap' }}>
              {activeArticleId ? `ID: #${activeArticleId}` : 'Bản nháp Canvas'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" onClick={generateZaloWithAi} className="action-btn" style={{ background: '#154E8A', color: '#FFFFFF', fontWeight: '600' }} title="AI tự động phân tích bài báo và soạn tin nhắn Zalo súc tích, dễ đọc và gắn kèm link">
              AI Soạn Tin Zalo
            </button>
            <button type="button" onClick={syncZaloFromWeb} className="action-btn" style={{ background: '#F7F8FA', color: '#154E8A', border: '1px solid #94A3B8', fontWeight: '700' }} title="Đồng bộ tiêu đề, tóm tắt và đường dẫn bài viết vào tin nhắn Zalo">
              Đồng Bộ Nhanh
            </button>
            <button type="button" onClick={() => insertArticleLinkToChannel('zalo')} className="action-btn" style={{ background: '#FFF', color: '#154E8A', border: '1px solid #94A3B8', fontWeight: '700', fontSize: '12px' }} title="Chèn nhanh link bài báo trên web vào tin nhắn">
              Chèn Link Bài
            </button>
            <button type="button" onClick={() => insertDocLinksToChannel('zalo')} className="action-btn" style={{ background: '#FFF', color: '#15803D', border: '1px solid #86EFAC', fontWeight: '700', fontSize: '12px' }} title="Chèn link tải file đính kèm">
              Chèn Link File ({attachedFiles.filter(f => f.type !== 'image').length})
            </button>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: '600', color: '#154E8A' }}>Mẫu nhanh:</span>
            {ZALO_TEMPLATES.map(tpl => (
              <button type="button" key={tpl.label} onClick={() => setZaloText(tpl.text)} className="fbpill" style={{ background: '#EAF2FB', color: '#154E8A', borderColor: '#BFDBFE', padding: '3px 8px', fontSize: '12px' }}>{tpl.label}</button>
            ))}
          </div>

          <div style={{ background: '#FFFFFF', border: '1px solid #E2E7EE', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <label htmlFor="zalo-message-textarea" style={{ fontSize: '12.5px', fontWeight: '600', color: '#154E8A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <i className="fa-solid fa-comment-dots" style={{ color: '#154E8A' }} aria-hidden="true" />
                NỘI DUNG TIN NHẮN ZALO GỬI ĐI:
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: zaloText.length > 1000 ? '#B91C1C' : '#526277' }}>
                  {zaloText.length} / 1000 ký tự
                </div>
                <button
                  type="button"
                  onClick={handleCopyClipboard}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: copied ? '1px solid #15803D' : '1px solid #154E8A',
                    background: copied ? '#ECFDF5' : '#FFFFFF',
                    color: copied ? '#15803D' : '#154E8A',
                    fontWeight: '700',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  title="Sao chép toàn bộ nội dung tin nhắn Zalo và liên kết bài viết vào Clipboard"
                >
                  <i className={copied ? 'fa-solid fa-check' : 'fa-regular fa-copy'} aria-hidden="true" />
                  {copied ? 'Đã sao chép!' : 'Sao chép Clipboard'}
                </button>
                <button
                  type="button"
                  onClick={sendZaloMessage}
                  disabled={isPublishingNow}
                  style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', background: '#154E8A', color: '#FFFFFF', fontWeight: '600', fontSize: '12px', cursor: isPublishingNow ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: '6px', opacity: isPublishingNow ? 0.75 : 1 }}
                  title={isChannelReady ? 'Gửi ngay tin nhắn qua kênh Zalo đã kết nối' : 'Cần kết nối Zalo OA hoặc Bot QR (bài viết phải đã duyệt)'}
                >
                  <i className="fa-solid fa-paper-plane" aria-hidden="true" /> {isPublishingNow ? 'Đang gửi...' : 'Gửi Ngay'}
                </button>
              </div>
            </div>

            <textarea
              id="zalo-message-textarea"
              value={zaloText}
              onChange={e => setZaloText(e.target.value)}
              placeholder="Nhập nội dung thông điệp gửi tới Nhóm Zalo Công Đoàn..."
              rows={10}
              style={{ width: '100%', padding: '12px', border: '1px solid #94A3B8', borderRadius: '8px', fontSize: '13.5px', lineHeight: '1.65', boxSizing: 'border-box', fontFamily: 'inherit', resize: 'vertical', background: '#FBFCFE' }}
            />

            <div style={{ borderTop: '1px solid #E2E7EE', paddingTop: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '600', color: '#154E8A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-image" style={{ color: '#154E8A' }} aria-hidden="true" />
                  ẢNH ĐÍNH KÈM TIN NHẮN:
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    ref={zaloFileInputRef}
                    type="file"
                    accept="image/*"
                    aria-label="Tải ảnh đính kèm cho tin nhắn Zalo"
                    className="sr-only"
                    onChange={handleZaloPhotoUpload}
                  />
                  <button
                    type="button"
                    onClick={() => zaloFileInputRef.current?.click()}
                    style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #154E8A', background: '#F7F8FA', color: '#154E8A', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
                    title="Tải ảnh đính kèm từ máy tính của bạn"
                  >
                    <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" /> Tải ảnh từ máy tính
                  </button>
                  {eventPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setZaloPhoto(eventPhotos[0]?.url);
                        showRollbackToast('Đã chọn ảnh đại diện từ hồ sơ sự kiện');
                      }}
                      style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #94A3B8', background: '#FFF', color: '#154E8A', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Lấy ảnh từ bài
                    </button>
                  )}
                  {zaloPhoto && (
                    <button
                      type="button"
                      onClick={() => setZaloPhoto(null)}
                      style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #FCA5A5', background: '#FFF', color: '#B91C1C', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>

              {zaloPhoto ? (
                <div style={{ position: 'relative', width: '100%', height: '140px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #E2E7EE' }}>
                  <img width="400" height="240" src={zaloPhoto} alt="Ảnh đính kèm tin nhắn Zalo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <div style={{ position: 'absolute', bottom: '6px', left: '8px', background: 'rgba(0,0,0,0.65)', color: 'white', padding: '2px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}>
                    Ảnh đính kèm
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => zaloFileInputRef.current?.click()}
                  style={{ width: '100%', border: '1.5px dashed #94A3B8', borderRadius: '8px', padding: '14px', textAlign: 'center', color: '#475569', fontSize: '12px', cursor: 'pointer', background: '#F8FAFC' }}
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
              color: '#154E8A',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <i className="fa-solid fa-circle-info" style={{ color: '#154E8A', fontSize: '15px', flexShrink: 0 }} aria-hidden="true" />
              <div>
                Nội dung tin Zalo được lưu cùng bản thảo khi bạn nhấn <strong>&quot;Lưu Bản Thảo&quot;</strong>. Khi gửi trực tiếp qua Zalo OA/Bot, bài viết bắt buộc ở trạng thái <strong>Đã duyệt</strong> (chặn HTTP 403 nếu chưa duyệt).
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleCopyClipboard}
                className="action-btn"
                style={{
                  background: copied ? '#ECFDF5' : '#FFF',
                  border: copied ? '1.5px solid #15803D' : '1.5px solid #154E8A',
                  color: copied ? '#15803D' : '#154E8A',
                  fontWeight: '700',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <i className={copied ? 'fa-solid fa-check' : 'fa-regular fa-copy'} aria-hidden="true" />
                {copied ? 'Đã sao chép Clipboard!' : 'Sao chép Tin Nhắn & Link'}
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
                  style={{ background: '#F7F8FA', border: '1px solid #94A3B8', color: '#154E8A', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> Mở Nhóm Zalo Trực Tiếp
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
                  style={{ background: '#F7F8FA', border: '1px solid #94A3B8', color: '#154E8A', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  Mở Chat Trực Tiếp Trên Zalo Web
                </button>
              )}
              {!zaloBotStatus?.isConnected && (
                <button
                  type="button"
                  onClick={startBotQrLogin}
                  className="action-btn"
                  style={{ background: '#EAF2FB', border: '1px solid #BFDBFE', color: '#154E8A', fontSize: '12px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <i className="fa-solid fa-qrcode" aria-hidden="true" /> Quét QR Bật Bot Ngầm
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ position: 'sticky', top: '10px' }}>
          <div style={{ fontSize: '12px', fontWeight: '600', color: '#154E8A', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-message" style={{ color: '#154E8A' }} aria-hidden="true" /> XEM TRƯỚC TIN NHẮN ZALO:
          </div>

          <div style={{ background: '#E5EBF5', borderRadius: '12px', overflow: 'hidden', border: '1px solid #94A3B8' }}>
            <div style={{ background: '#154E8A', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px', color: '#FFFFFF' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#FFFFFF', color: '#154E8A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', fontWeight: '600', flexShrink: 0, overflow: 'hidden', border: '1.5px solid #BFDBFE' }}>
                <img width="40" height="40" src="/images/logo_cong_doan.png" alt="Logo Công đoàn TDMU" style={{ width: '100%', height: '100%', objectFit: 'contain' }} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13.5px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span>{activeZaloAccount?.oaName || 'Công Đoàn Trường ĐH Thủ Dầu Một'}</span>
                  <span style={{ background: '#EAF2FB', color: '#154E8A', fontSize: '12px', fontWeight: '700', padding: '1px 6px', borderRadius: '4px' }}>
                    {isOaAccount ? 'OA' : 'NHÓM'}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isChannelReady ? '#4ADE80' : '#BFDBFE', display: 'inline-block' }} />
                  <span>{isChannelReady ? 'Đã kết nối • Kênh Tin Tức & Chăm Lo' : 'Bản xem trước • Kênh Tin Tức & Chăm Lo'}</span>
                </div>
              </div>
            </div>

            <div style={{ padding: '14px 12px', minHeight: '260px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ alignSelf: 'center', background: '#D1D5DB', color: '#1E293B', padding: '2px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '700' }}>
                HÔM NAY
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '10px 10px 10px 2px', padding: '12px', maxWidth: '94%', border: '1px solid #E2E7EE' }}>
                {(zaloPhoto || (eventPhotos.length > 0 && eventPhotos[0].url)) && (
                  <div style={{ width: '100%', height: '140px', borderRadius: '8px', overflow: 'hidden', marginBottom: '10px', background: '#182230' }}>
                    <img width="400" height="240" src={zaloPhoto || eventPhotos[0]?.url} alt="Ảnh minh họa tin nhắn Zalo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                )}

                <div style={{ fontSize: '12px', fontWeight: '600', color: '#154E8A', textTransform: 'uppercase', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <i className="fa-solid fa-bullhorn" aria-hidden="true" /> CÔNG ĐOÀN TDMU THÔNG BÁO
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: '600', color: '#154E8A', marginBottom: '6px' }}>
                  {title || 'THÔNG BÁO HOẠT ĐỘNG CÔNG ĐOÀN'}
                </div>

                <div style={{ fontSize: '12.5px', lineHeight: '1.6', color: '#182230', whiteSpace: 'pre-wrap', maxHeight: '200px', overflowY: 'auto' }}>
                  {zaloText || <span style={{ color: '#526277', fontStyle: 'italic' }}>Nội dung tin nhắn sẽ hiển thị trực quan tại đây...</span>}
                </div>

                <div style={{ marginTop: '10px', padding: '8px 10px', background: '#F7F8FA', border: '1px solid #E2E7EE', borderRadius: '6px', textAlign: 'center', fontSize: '12px', fontWeight: '700', color: '#154E8A' }}>
                  Xem toàn văn bài viết trên Web
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px', fontSize: '12px', color: '#526277', marginTop: '6px' }}>
                  <span>Vừa xong</span>
                </div>
              </div>
            </div>

            <div style={{ background: '#F8FAFC', padding: '8px 12px', borderTop: '1px solid #E2E7EE', fontSize: '12px', color: '#475569' }}>
              <strong>Kênh phát hành:</strong> {activeZaloAccount?.name || 'Công Đoàn Trường ĐH Thủ Dầu Một'} • Đích: <strong>{isOaAccount ? `OA ${activeZaloAccount?.oaId || '(chưa cấu hình)'}` : (activeZaloAccount?.groupName || 'Nhóm Đoàn viên')}</strong>.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
