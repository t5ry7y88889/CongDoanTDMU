import React, { useState, useEffect, useId, useRef } from 'react';
import { AdminStatusBadge } from './common';
import { notify } from '../../utils/dialog';

export default function HopThoaiPhatHanhDaKenh({
  isOpen,
  onClose,
  article,
  onPublishSuccess
}) {
  const [selectedChannels, setSelectedChannels] = useState({
    web: true,
    facebook: true,
    zalo: true
  });
  const [accounts, setAccounts] = useState({ facebook: [], zalo: [] });
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [selectedFbAccountId, setSelectedFbAccountId] = useState('');
  const [selectedZaloAccountId, setSelectedZaloAccountId] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishResults, setPublishResults] = useState(null);
  const [showFbPreview, setShowFbPreview] = useState(false);
  const [showZaloPreview, setShowZaloPreview] = useState(false);

  const modalSessionKey = isOpen ? `${article?.id ?? 'new'}-open` : 'closed';
  const [prevSessionKey, setPrevSessionKey] = useState(modalSessionKey);

  const titleId = useId();
  const fbAccountSelectId = useId();
  const zaloAccountSelectId = useId();
  const dialogRef = useRef(null);
  const prevFocusRef = useRef(null);

  if (modalSessionKey !== prevSessionKey) {
    setPrevSessionKey(modalSessionKey);
    if (isOpen) {
      setSelectedChannels({ web: true, facebook: true, zalo: true });
      setIsPublishing(false);
      setPublishResults(null);
      setShowFbPreview(false);
      setShowZaloPreview(false);
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined;

    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = window.requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let cancelled = false;
    const loadAccounts = async () => {
      setLoadingAccounts(true);
      try {
        const res = await fetch('/api/publish/accounts');
        if (!res.ok) return;
        const json = await res.json();
        if (cancelled) return;
        const fbList = Array.isArray(json?.data?.facebook) ? json.data.facebook : [];
        const zaloList = Array.isArray(json?.data?.zalo) ? json.data.zalo : [];
        setAccounts({ facebook: fbList, zalo: zaloList });
        const defaultFb = fbList.find((a) => a.isDefault) || fbList[0];
        const defaultZalo = zaloList.find((a) => a.isDefault) || zaloList[0];
        setSelectedFbAccountId(defaultFb?.id || '');
        setSelectedZaloAccountId(defaultZalo?.id || '');
      } catch {
        // leave empty account lists gracefully
      } finally {
        if (!cancelled) setLoadingAccounts(false);
      }
    };
    loadAccounts();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      const prevEl = prevFocusRef.current;
      if (prevEl && prevEl.isConnected && typeof prevEl.focus === 'function') {
        prevEl.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen || !article) return null;

  const toggleChannel = (channelKey) => {
    setSelectedChannels((prev) => ({
      ...prev,
      [channelKey]: !prev[channelKey]
    }));
  };

  const selectedCount = Object.values(selectedChannels).filter(Boolean).length;

  const fbCaption = article.noi_dung_fb || article.NoiDungFB || article.fbCaption || `${article.title}\n\n${article.summary || article.sapo || ''}\n\n#CongDoanTDMU #TDMU`;
  const zaloText = article.noi_dung_zalo || article.NoiDungZalo || article.zaloText || `${article.title}\n\n${article.summary || article.sapo || ''}`;
  const imageUrl = article.image
    ? (article.image.startsWith('http') || article.image.startsWith('/') ? article.image : '/' + article.image)
    : '/images/banner.jpg';

  const articleShareUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/bai-viet?id=${article.id}`
    : `/bai-viet?id=${article.id}`;
  const zaloShareHref = `https://zalo.me/share?url=${encodeURIComponent(articleShareUrl)}&title=${encodeURIComponent(article.title || '')}`;

  const handleExecutePublish = async () => {
    if (selectedCount === 0) {
      notify('Vui lòng chọn ít nhất 1 nền tảng để xuất bản.');
      return;
    }

    setIsPublishing(true);
    setPublishResults(null);

    const activeChannelList = [];
    if (selectedChannels.web) activeChannelList.push('web');
    if (selectedChannels.facebook) activeChannelList.push('facebook');
    if (selectedChannels.zalo) activeChannelList.push('zalo');

    try {
      const payload = {
        articleId: article.id,
        channels: activeChannelList,
        facebookAccountId: selectedChannels.facebook ? (selectedFbAccountId || undefined) : undefined,
        zaloAccountId: selectedChannels.zalo ? (selectedZaloAccountId || undefined) : undefined,
        web: {
          title: article.title,
          summary: article.summary,
          content: article.content,
          image: imageUrl
        },
        facebook: {
          caption: fbCaption,
          articleTitle: article.title,
          imageUrl,
          imageUrls: [imageUrl].filter(Boolean)
        },
        zalo: {
          title: article.title,
          content: zaloText,
          imageUrl
        }
      };

      const res = await fetch('/api/publish/now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then((r) => r.json());

      if (res.success) {
        const resultsMap = res.data?.results || res.data || {};
        setPublishResults(resultsMap);
        if (onPublishSuccess) {
          onPublishSuccess(res.data);
        }
      } else {
        notify('Lỗi xuất bản: ' + (res.error || res.message || 'Thao tác thất bại'));
      }
    } catch (err) {
      notify('Lỗi kết nối khi phát hành đa kênh: ' + err.message);
    } finally {
      setIsPublishing(false);
    }
  };

  // Compute result banner severity accurately (never green when any channel failed)
  const resultEntries = publishResults
    ? ['web', 'facebook', 'zalo'].filter((k) => Boolean(publishResults[k])).map((k) => publishResults[k])
    : [];
  const successCount = resultEntries.filter((r) => r?.success === true).length;
  const failureCount = resultEntries.length - successCount;
  const allSucceeded = resultEntries.length > 0 && failureCount === 0;
  const allFailed = resultEntries.length > 0 && successCount === 0;

  const resultBoxTheme = allSucceeded
    ? {
        bg: '#F0FDF4',
        border: '#BBF7D0',
        titleColor: '#15803D',
        icon: 'fa-solid fa-circle-check',
        heading: 'Phát hành đa kênh thành công'
      }
    : allFailed
      ? {
          bg: '#FEF2F2',
          border: '#FECACA',
          titleColor: '#B91C1C',
          icon: 'fa-solid fa-circle-exclamation',
          heading: 'Phát hành thất bại trên các kênh đã chọn'
        }
      : {
          bg: '#F1F5F9',
          border: '#CBD5E1',
          titleColor: '#1E293B',
          icon: 'fa-solid fa-triangle-exclamation',
          heading: `Phát hành hoàn tất một phần (${successCount}/${resultEntries.length} kênh thành công)`
        };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        boxSizing: 'border-box'
      }}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(11, 42, 77, 0.56)'
        }}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{
          position: 'relative',
          zIndex: 1,
          background: '#FFFFFF',
          borderRadius: '8px',
          width: '100%',
          maxWidth: '680px',
          boxShadow: '0 20px 50px rgba(15, 61, 110, 0.24)',
          overflow: 'hidden',
          border: '1px solid #DCE6F2',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '90vh',
          fontFamily: 'var(--font-sans)'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            background: '#0F3D6E',
            color: '#FFFFFF',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '6px',
                background: 'rgba(255,255,255,0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px',
                flexShrink: 0
              }}
            >
              <i className="fa-solid fa-paper-plane" aria-hidden="true" />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 id={titleId} style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#FFFFFF' }}>
                Lựa chọn nền tảng xuất bản tin bài
              </h2>
              <div style={{ fontSize: '12px', color: '#DCE6F2', marginTop: '2px' }}>
                Công đoàn Trường Đại học Thủ Dầu Một · Mã bài:{' '}
                <span style={{ fontFamily: 'var(--font-mono)' }}>#TDMU-{String(article.id).padStart(3, '0')}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại phát hành"
            onClick={onClose}
            style={{
              border: '1px solid rgba(255,255,255,0.25)',
              background: 'rgba(255,255,255,0.14)',
              color: '#FFFFFF',
              borderRadius: '6px',
              width: '34px',
              height: '34px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
            title="Đóng cửa sổ"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Article summary */}
          <div
            style={{
              background: '#F4F7FB',
              padding: '12px 14px',
              borderRadius: '8px',
              border: '1px solid #DCE6F2',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <img
              width="60"
              height="60"
              src={imageUrl}
              alt=""
              style={{ width: '60px', height: '60px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0, border: '1px solid #DCE6F2' }}
              onError={(e) => { e.target.src = '/images/banner.jpg'; }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '12px', fontWeight: '600', color: '#154E8A', marginBottom: '2px' }}>
                {article.categoryName || 'Tin tức Công đoàn'} · Tác giả: {article.author || 'Cán bộ'}
              </div>
              <div style={{ fontSize: '14px', fontWeight: '600', color: '#1E293B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {article.title}
              </div>
              <div style={{ fontSize: '12px', color: '#526277', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                {article.summary || 'Tóm tắt bài viết đã sẵn sàng phát hành đa kênh.'}
              </div>
            </div>
          </div>

          {/* Channel Selection */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0F3D6E' }}>
                Chọn nền tảng muốn phát hành
              </div>
              <div style={{ fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedChannels({ web: true, facebook: true, zalo: true })}
                  style={{ background: 'none', border: 'none', color: '#154E8A', fontWeight: '600', cursor: 'pointer', padding: '2px 4px' }}
                >
                  Chọn tất cả
                </button>
                <span style={{ color: '#CBD5E1' }} aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedChannels({ web: false, facebook: false, zalo: false })}
                  style={{ background: 'none', border: 'none', color: '#475569', fontWeight: '600', cursor: 'pointer', padding: '2px 4px' }}
                >
                  Bỏ chọn
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* Channel 1: Website */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '8px',
                  border: `1px solid ${selectedChannels.web ? '#154E8A' : '#DCE6F2'}`,
                  background: selectedChannels.web ? '#F4F7FB' : '#FFFFFF',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedChannels.web}
                  onChange={() => toggleChannel('web')}
                  style={{ width: '18px', height: '18px', marginTop: '2px', cursor: 'pointer' }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ fontWeight: '600', fontSize: '13.5px', color: '#0F3D6E', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-globe" aria-hidden="true" />
                      <span>Cổng thông tin điện tử TDMU</span>
                    </div>
                    <AdminStatusBadge tone="success">Chính thức</AdminStatusBadge>
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px', lineHeight: 1.45 }}>
                    Chuyển trạng thái bài viết sang <strong>Đã xuất bản</strong> và hiển thị ngay trên Cổng thông tin.
                  </div>
                </div>
              </label>

              {/* Channel 2: Facebook Fanpage */}
              <div
                style={{
                  borderRadius: '8px',
                  border: `1px solid ${selectedChannels.facebook ? '#154E8A' : '#DCE6F2'}`,
                  background: selectedChannels.facebook ? '#F4F7FB' : '#FFFFFF',
                  padding: '12px 14px'
                }}
              >
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedChannels.facebook}
                    onChange={() => toggleChannel('facebook')}
                    style={{ width: '18px', height: '18px', marginTop: '2px', cursor: 'pointer' }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: '600', fontSize: '13.5px', color: '#154E8A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="fa-brands fa-facebook" style={{ fontSize: '15px' }} aria-hidden="true" />
                        <span>Trang Fanpage Facebook Công đoàn TDMU</span>
                      </div>
                      <AdminStatusBadge tone="info">Fanpage</AdminStatusBadge>
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px', lineHeight: 1.45 }}>
                      Đăng bài viết trực tiếp lên dòng thời gian Fanpage kèm ảnh đại diện và nội dung rút gọn.
                    </div>
                  </div>
                </label>

                {selectedChannels.facebook && (
                  <div style={{ marginTop: '10px', paddingLeft: '30px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {accounts.facebook.length > 0 ? (
                      <div className="admin-field">
                        <label htmlFor={fbAccountSelectId} className="admin-label" style={{ fontSize: '12px' }}>
                          Tài khoản Fanpage phát hành
                        </label>
                        <select
                          id={fbAccountSelectId}
                          value={selectedFbAccountId}
                          onChange={(e) => setSelectedFbAccountId(e.target.value)}
                          className="admin-select"
                          style={{ minHeight: '34px', fontSize: '12.5px', padding: '5px 10px' }}
                        >
                          {accounts.facebook.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.pageName || acc.name || acc.id}
                              {acc.isDefault ? ' (Mặc định)' : ''}
                              {!acc.hasToken ? ' (Chưa lưu token)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : !loadingAccounts ? (
                      <div style={{ fontSize: '12px', color: '#526277' }}>
                        Chưa có tài khoản Fanpage nào được cấu hình sẵn. Hệ thống sẽ dùng cấu hình mặc định nếu có.
                      </div>
                    ) : null}

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowFbPreview((v) => !v)}
                        style={{ background: 'none', border: 'none', color: '#154E8A', fontSize: '12px', fontWeight: '600', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <i className={`fa-solid fa-chevron-${showFbPreview ? 'up' : 'down'}`} aria-hidden="true" />
                        <span>{showFbPreview ? 'Thu gọn nội dung Facebook' : 'Xem nội dung bản tin Facebook sẽ đăng'}</span>
                      </button>
                      {showFbPreview && (
                        <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '6px', padding: '10px', marginTop: '6px', fontSize: '12.5px', color: '#1E293B', whiteSpace: 'pre-wrap', maxHeight: '120px', overflowY: 'auto' }}>
                          {fbCaption}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Channel 3: Zalo */}
              <div
                style={{
                  borderRadius: '8px',
                  border: `1px solid ${selectedChannels.zalo ? '#154E8A' : '#DCE6F2'}`,
                  background: selectedChannels.zalo ? '#F4F7FB' : '#FFFFFF',
                  padding: '12px 14px'
                }}
              >
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedChannels.zalo}
                    onChange={() => toggleChannel('zalo')}
                    style={{ width: '18px', height: '18px', marginTop: '2px', cursor: 'pointer' }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: '600', fontSize: '13.5px', color: '#154E8A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="fa-solid fa-comment-dots" style={{ fontSize: '15px' }} aria-hidden="true" />
                        <span>Gửi tin Nhóm Zalo Công đoàn</span>
                      </div>
                      <AdminStatusBadge tone="success">Zalo</AdminStatusBadge>
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px', lineHeight: 1.45 }}>
                      Gửi tự động thông báo bản tin trực tiếp vào Nhóm Zalo Công đoàn TDMU đã cấu hình.
                    </div>
                  </div>
                </label>

                {selectedChannels.zalo && (
                  <div style={{ marginTop: '10px', paddingLeft: '30px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {accounts.zalo.length > 0 ? (
                      <div className="admin-field">
                        <label htmlFor={zaloAccountSelectId} className="admin-label" style={{ fontSize: '12px' }}>
                          Tài khoản / Nhóm Zalo phát hành
                        </label>
                        <select
                          id={zaloAccountSelectId}
                          value={selectedZaloAccountId}
                          onChange={(e) => setSelectedZaloAccountId(e.target.value)}
                          className="admin-select"
                          style={{ minHeight: '34px', fontSize: '12.5px', padding: '5px 10px' }}
                        >
                          {accounts.zalo.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.groupName || acc.oaName || acc.name || acc.id}
                              {acc.isDefault ? ' (Mặc định)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : !loadingAccounts ? (
                      <div style={{ fontSize: '12px', color: '#526277' }}>
                        Chưa có tài khoản Zalo nào được cấu hình sẵn. Bạn vẫn có thể dùng nút chia sẻ nhanh bên dưới.
                      </div>
                    ) : null}

                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setShowZaloPreview((v) => !v)}
                        style={{ background: 'none', border: 'none', color: '#154E8A', fontSize: '12px', fontWeight: '600', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <i className={`fa-solid fa-chevron-${showZaloPreview ? 'up' : 'down'}`} aria-hidden="true" />
                        <span>{showZaloPreview ? 'Thu gọn nội dung Zalo' : 'Xem nội dung tin nhắn Zalo sẽ gửi'}</span>
                      </button>
                      <span style={{ color: '#CBD5E1' }} aria-hidden="true">|</span>
                      <a
                        href={zaloShareHref}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => {
                          navigator.clipboard?.writeText(`${article.title}\n\n${zaloText}`);
                        }}
                        style={{
                          color: '#154E8A',
                          fontSize: '12px',
                          fontWeight: '600',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: '#FFFFFF',
                          padding: '3px 9px',
                          borderRadius: '4px',
                          border: '1px solid #94A3B8'
                        }}
                        title="Mở Zalo chia sẻ trực tiếp cho nhóm hoặc cá nhân"
                      >
                        <i className="fa-solid fa-share-nodes" aria-hidden="true" />
                        <span>Chia sẻ Zalo nhanh</span>
                      </a>
                    </div>
                    {showZaloPreview && (
                      <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '6px', padding: '10px', fontSize: '12.5px', color: '#1E293B', whiteSpace: 'pre-wrap', maxHeight: '120px', overflowY: 'auto' }}>
                        {zaloText}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Publish Results */}
          {publishResults && (
            <div
              role="status"
              style={{
                background: resultBoxTheme.bg,
                border: `1px solid ${resultBoxTheme.border}`,
                borderRadius: '8px',
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <div style={{ fontSize: '13.5px', fontWeight: '700', color: resultBoxTheme.titleColor, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <i
                  className={resultBoxTheme.icon}
                  style={{ color: allSucceeded ? '#15803D' : '#B91C1C' }}
                  aria-hidden="true"
                />
                <span>{resultBoxTheme.heading}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
                {publishResults.web && (
                  <div style={{ color: publishResults.web.success ? '#15803D' : '#B91C1C', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className={publishResults.web.success ? 'fa-solid fa-check' : 'fa-solid fa-xmark'} aria-hidden="true" />
                    <span>
                      <strong>Cổng thông tin:</strong>{' '}
                      {publishResults.web.success ? 'Đã cập nhật trạng thái xuất bản thành công.' : (publishResults.web.error || 'Xuất bản thất bại.')}
                    </span>
                  </div>
                )}
                {publishResults.facebook && (
                  <div style={{ color: publishResults.facebook.success ? '#15803D' : '#B91C1C', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className={publishResults.facebook.success ? 'fa-solid fa-check' : 'fa-solid fa-xmark'} aria-hidden="true" />
                    <span>
                      <strong>Facebook Fanpage:</strong>{' '}
                      {publishResults.facebook.success ? (publishResults.facebook.message || 'Đã xuất bản bài viết lên Fanpage.') : (publishResults.facebook.error || 'Đăng Fanpage thất bại.')}
                    </span>
                  </div>
                )}
                {publishResults.zalo && (
                  <div style={{ color: publishResults.zalo.success ? '#15803D' : '#B91C1C', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className={publishResults.zalo.success ? 'fa-solid fa-check' : 'fa-solid fa-xmark'} aria-hidden="true" />
                      <span>
                        <strong>Zalo:</strong>{' '}
                        {publishResults.zalo.success ? (publishResults.zalo.message || 'Đã gửi bản tin thành công.') : (publishResults.zalo.error || 'Gửi Zalo thất bại.')}
                      </span>
                    </div>
                    <a
                      href={zaloShareHref}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        fontSize: '12px',
                        background: '#154E8A',
                        color: '#FFFFFF',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontWeight: '600',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <i className="fa-solid fa-share-nodes" aria-hidden="true" />
                      <span>Mở Zalo chia sẻ</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 20px',
            background: '#F4F7FB',
            borderTop: '1px solid #DCE6F2',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            flexShrink: 0
          }}
        >
          <div style={{ fontSize: '12.5px', color: '#475569' }}>
            {publishResults
              ? (allSucceeded ? 'Đã hoàn thành phát hành trên các kênh đã chọn.' : 'Kiểm tra chi tiết trạng thái từng kênh phía trên.')
              : `Đã chọn: ${selectedCount} nền tảng phát hành`}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={onClose}
              className="admin-btn admin-btn--secondary"
            >
              {publishResults ? 'Đóng' : 'Hủy bỏ'}
            </button>
            {!publishResults ? (
              <button
                type="button"
                onClick={handleExecutePublish}
                disabled={isPublishing || selectedCount === 0}
                style={{
                  minHeight: '36px',
                  padding: '0 18px',
                  borderRadius: '6px',
                  border: (isPublishing || selectedCount === 0) ? '1px solid #CBD5E1' : '1px solid #154E8A',
                  background: (isPublishing || selectedCount === 0) ? '#E2E8F0' : '#154E8A',
                  color: (isPublishing || selectedCount === 0) ? '#475569' : '#FFFFFF',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: (isPublishing || selectedCount === 0) ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px'
                }}
              >
                {isPublishing ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                    <span>Đang phát hành...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                    <span>Xác nhận xuất bản ({selectedCount})</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                style={{
                  minHeight: '36px',
                  padding: '0 18px',
                  borderRadius: '6px',
                  border: allSucceeded ? '1px solid #15803D' : '1px solid #154E8A',
                  background: allSucceeded ? '#15803D' : '#154E8A',
                  color: '#FFFFFF',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <i className="fa-solid fa-check" aria-hidden="true" />
                <span>Hoàn tất</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
