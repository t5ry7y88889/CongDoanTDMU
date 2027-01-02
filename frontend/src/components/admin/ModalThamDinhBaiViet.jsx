import React, { useState, useEffect, useId, useRef } from 'react';
import { AdminStatusBadge } from './common';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { notify } from '../../utils/dialog';

export default function ModalThamDinhBaiViet({
  isOpen,
  onClose,
  article,
  queueArticles = [],
  onSelectArticle,
  onEditArticle,
  canReview = true,
  canPublish = true,
  onApprove,
  onRequestRevision,
  onPublishLive
}) {
  const [activeChannelTab, setActiveChannelTab] = useState('web'); // 'web' | 'facebook' | 'zalo'
  const [reviewNotes, setReviewNotes] = useState(article?.reviewNotes || article?.ghi_chu_kiem_duyet || '');
  const [submitting, setSubmitting] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(article?.status || 'draft');
  const [prevArticleKey, setPrevArticleKey] = useState(article?.id ?? null);
  const [factReport, setFactReport] = useState(null);
  const [checkingFacts, setCheckingFacts] = useState(false);

  const notesId = useId();
  const titleId = useId();
  const dialogRef = useRef(null);
  const prevFocusRef = useRef(null);

  if (article && article.id !== prevArticleKey) {
    setPrevArticleKey(article.id);
    setReviewNotes(article.reviewNotes || article.ghi_chu_kiem_duyet || '');
    setActiveChannelTab('web');
    setCurrentStatus(article.status || (article.isDraft ? 'draft' : 'published'));
    setFactReport(null);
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

    return () => {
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

  const isApproved = currentStatus === 'approved';
  const isPublished = currentStatus === 'published';
  const isResubmitted = article?.isResubmitted
    || (currentStatus === 'pending_review' && Boolean(article?.reviewNotes || article?.ghi_chu_kiem_duyet));

  const queueIndex = Array.isArray(queueArticles)
    ? queueArticles.findIndex((item) => String(item.id) === String(article.id))
    : -1;
  const showQueueStepper = Boolean(onSelectArticle) && queueArticles.length > 1 && queueIndex >= 0;

  const handleRunFactCheck = async () => {
    if (!article) return;
    setCheckingFacts(true);
    try {
      const res = await fetch('/api/ai/fact-check-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: article.title || '',
          sapo: article.summary || article.sapo || '',
          bodyHtml: article.content || article.content_web || '',
          useLlm: false
        })
      }).then((r) => r.json());
      if (res.success && res.data) {
        setFactReport(res.data);
      } else {
        notify(res.error || 'Không thể chạy kiểm chứng bài viết.');
      }
    } catch {
      notify('Lỗi kết nối máy chủ khi kiểm chứng.');
    } finally {
      setCheckingFacts(false);
    }
  };

  const handleApproveClick = async () => {
    if (!canReview) return;
    setSubmitting(true);
    try {
      const ok = await onApprove(article.id, reviewNotes || 'Nội dung đạt chuẩn báo chí, phê duyệt xuất bản');
      if (ok !== false) {
        setCurrentStatus('approved');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestRevisionClick = async () => {
    if (!canReview) return;
    if (!reviewNotes.trim()) {
      notify('Vui lòng nhập nhận xét hoặc lý do yêu cầu sửa đổi để cán bộ viết bài nắm thông tin.');
      return;
    }
    setSubmitting(true);
    try {
      const ok = await onRequestRevision(article.id, reviewNotes);
      if (ok !== false) {
        setCurrentStatus('requires_revision');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const applyQuickPreset = (presetText) => {
    setReviewNotes((prev) => {
      if (!prev.trim()) return presetText;
      if (prev.includes(presetText)) return prev;
      return `${prev}\n• ${presetText}`;
    });
  };

  const rawBodyText = (article.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const wordCount = rawBodyText ? rawBodyText.split(' ').length : 0;
  const readTimeMinutes = Math.max(1, Math.ceil(wordCount / 220));

  const fbContent = article.noi_dung_fb || article.NoiDungFB || article.fbCaption || `${article.title}\n\n${article.summary || article.sapo || ''}\n\n#CongDoanTDMU #TDMU`;
  const zaloContent = article.noi_dung_zalo || article.NoiDungZalo || article.zaloText || `${article.title}\n\n${article.summary || article.sapo || ''}`;
  const rawImage = (article.image || article.HinhAnhDaiDien || article.HinhAnh || '').trim();
  const isHardcodedBanner = !rawImage || rawImage.includes('banner.jpg') || rawImage.includes('photo1.jpg');
  const imageUrl = !isHardcodedBanner
    ? (rawImage.startsWith('http') || rawImage.startsWith('/') ? rawImage : '/' + rawImage)
    : null;

  const renderStatusBadge = (status) => {
    if (isResubmitted) {
      return (
        <AdminStatusBadge tone="info" icon="fa-solid fa-arrows-rotate">
          Đã sửa &amp; gửi lại
        </AdminStatusBadge>
      );
    }
    switch (status) {
      case 'approved':
        return (
          <AdminStatusBadge tone="success" icon="fa-solid fa-circle-check">
            Đã phê duyệt
          </AdminStatusBadge>
        );
      case 'published':
        return (
          <AdminStatusBadge tone="info" icon="fa-solid fa-globe">
            Đã phát hành
          </AdminStatusBadge>
        );
      case 'requires_revision':
        return (
          <AdminStatusBadge tone="danger" icon="fa-solid fa-arrow-rotate-left">
            Yêu cầu chỉnh sửa
          </AdminStatusBadge>
        );
      case 'pending_review':
        return (
          <AdminStatusBadge tone="info" icon="fa-solid fa-clock-rotate-left">
            Chờ thẩm định
          </AdminStatusBadge>
        );
      default:
        return (
          <AdminStatusBadge tone="neutral" icon="fa-solid fa-file-pen">
            Bản nháp
          </AdminStatusBadge>
        );
    }
  };

  const cleanContentHtml = () => {
    let html = article.content || '<p class="text-muted fst-italic">Chưa có nội dung bài viết chi tiết.</p>';
    if (article.title) {
      const cleanTitle = article.title.trim().toLowerCase();
      html = html.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/i, (match, p1) => {
        const textInHeading = p1.replace(/<[^>]*>/g, '').trim().toLowerCase();
        if (textInHeading === cleanTitle || textInHeading.startsWith(cleanTitle.slice(0, 30)) || cleanTitle.startsWith(textInHeading.slice(0, 30))) {
          return '';
        }
        return match;
      });
      html = html.replace(/^\s*<p[^>]*>\s*(?:<strong>|<b>)(.*?)(?:<\/strong>|<\/b>)\s*<\/p>/i, (match, p1) => {
        const textInP = p1.replace(/<[^>]*>/g, '').trim().toLowerCase();
        if (textInP === cleanTitle || textInP.startsWith(cleanTitle.slice(0, 30)) || cleanTitle.startsWith(textInP.slice(0, 30))) {
          return '';
        }
        return match;
      });
    }
    return html.normalize('NFC');
  };

  let parsedPkg = null;
  try {
    parsedPkg = typeof article.packageData === 'string'
      ? JSON.parse(article.packageData)
      : (article.packageData || null);
  } catch {
    parsedPkg = null;
  }
  const autoFix = parsedPkg?.autoFix || null;
  const sourceNotes = String(article.aiPrompt || article.AiPrompt || '').trim();

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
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
          background: '#F4F7FB',
          borderRadius: '8px',
          width: '96vw',
          maxWidth: '1360px',
          height: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 50px rgba(15, 61, 110, 0.25)',
          overflow: 'hidden',
          border: '1px solid #DCE6F2',
          fontFamily: 'var(--font-sans)'
        }}
      >
        <style>{`
          .review-modal-workspace {
            flex: 1;
            display: flex;
            overflow: hidden;
            min-height: 0;
          }
          .review-modal-reader {
            flex: 1;
            overflow-y: auto;
            background: #F4F7FB;
            padding: 24px 20px;
            min-width: 0;
          }
          .review-modal-paper {
            width: 100%;
            max-width: 840px;
            margin: 0 auto 36px auto;
            background: #FFFFFF;
            border-radius: 8px;
            border: 1px solid #DCE6F2;
            padding: 36px 44px;
            box-sizing: border-box;
          }
          .review-modal-desk {
            width: 390px;
            background: #FFFFFF;
            border-left: 1px solid #DCE6F2;
            display: flex;
            flex-direction: column;
            flex-shrink: 0;
            height: 100%;
            overflow: hidden;
          }
          @media (max-width: 1024px) {
            .review-modal-workspace {
              flex-direction: column;
              overflow-y: auto;
            }
            .review-modal-reader {
              overflow: visible;
              flex: 0 0 auto;
              padding: 16px;
            }
            .review-modal-paper {
              padding: 22px 20px;
              margin-bottom: 0;
            }
            .review-modal-desk {
              width: 100%;
              height: auto;
              border-left: none;
              border-top: 1px solid #DCE6F2;
              overflow: visible;
            }
          }
          .reader-article-body img {
            max-width: 100% !important;
            height: auto !important;
            max-height: 480px !important;
            object-fit: contain !important;
            border-radius: 8px !important;
            margin: 18px auto !important;
            display: block !important;
            border: 1px solid #DCE6F2 !important;
          }
          .reader-article-body figure {
            max-width: 100% !important;
            margin: 20px auto !important;
            text-align: center !important;
          }
          .reader-article-body figure img {
            margin: 0 auto !important;
          }
          .reader-article-body figcaption {
            font-size: 13px !important;
            color: #526277 !important;
            font-style: italic !important;
            margin-top: 6px !important;
            text-align: center !important;
          }
          .reader-article-body table {
            max-width: 100% !important;
            width: 100% !important;
            border-collapse: collapse !important;
            overflow-x: auto !important;
            display: block !important;
          }
          .reader-article-body iframe,
          .reader-article-body video {
            max-width: 100% !important;
            border-radius: 8px !important;
          }
        `}</style>

        {/* Top Master Bar */}
        <div
          style={{
            padding: '12px 20px',
            background: '#0F3D6E',
            color: '#FFFFFF',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            flexShrink: 0
          }}
        >
          {/* Left: Article metadata */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', minWidth: 0 }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: '#FFFFFF' }}>
              Thẩm định bài viết
            </h2>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '600', color: '#DCE6F2', fontSize: '12.5px' }}>
              #TDMU-{String(article.id).padStart(3, '0')}
            </span>
            {renderStatusBadge(currentStatus)}
            <span style={{ fontSize: '12.5px', color: '#DCE6F2' }}>
              Chuyên mục: <strong style={{ color: '#FFFFFF' }}>{article.categoryName || 'Hoạt động Công đoàn'}</strong>
            </span>
          </div>

          {/* Center: 3-channel preview tabs */}
          <div
            role="tablist"
            aria-label="Kênh xem trước bài viết"
            style={{
              display: 'inline-flex',
              background: 'rgba(255,255,255,0.12)',
              padding: '3px',
              borderRadius: '6px',
              gap: '4px'
            }}
          >
            {[
              { id: 'web', label: 'Bài Web', icon: 'fa-solid fa-newspaper' },
              { id: 'facebook', label: 'Facebook', icon: 'fa-brands fa-facebook' },
              { id: 'zalo', label: 'Nhóm Zalo', icon: 'fa-solid fa-comment-dots' }
            ].map((tab) => {
              const selected = activeChannelTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveChannelTab(tab.id)}
                  style={{
                    border: 'none',
                    padding: '6px 14px',
                    borderRadius: '4px',
                    fontSize: '12.5px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    background: selected ? '#FFFFFF' : 'transparent',
                    color: selected ? '#0F3D6E' : '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <i className={tab.icon} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Queue stepper + Quick edit + Close */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {showQueueStepper && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'rgba(255,255,255,0.12)',
                  padding: '3px 8px',
                  borderRadius: '6px'
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: '600', color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
                  Bài chờ duyệt {queueIndex + 1}/{queueArticles.length}
                </span>
                <button
                  type="button"
                  disabled={queueIndex <= 0}
                  onClick={() => onSelectArticle(queueArticles[queueIndex - 1])}
                  style={{
                    border: '1px solid rgba(255,255,255,0.28)',
                    background: 'rgba(255,255,255,0.12)',
                    color: '#FFFFFF',
                    borderRadius: '4px',
                    padding: '3px 8px',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: queueIndex <= 0 ? 'not-allowed' : 'pointer',
                    opacity: queueIndex <= 0 ? 0.5 : 1
                  }}
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={queueIndex >= queueArticles.length - 1}
                  onClick={() => onSelectArticle(queueArticles[queueIndex + 1])}
                  style={{
                    border: '1px solid rgba(255,255,255,0.28)',
                    background: 'rgba(255,255,255,0.12)',
                    color: '#FFFFFF',
                    borderRadius: '4px',
                    padding: '3px 8px',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: queueIndex >= queueArticles.length - 1 ? 'not-allowed' : 'pointer',
                    opacity: queueIndex >= queueArticles.length - 1 ? 0.5 : 1
                  }}
                >
                  Tiếp
                </button>
              </div>
            )}

            {typeof onEditArticle === 'function' && !isPublished && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onEditArticle(article);
                }}
                style={{
                  border: '1px solid rgba(255,255,255,0.35)',
                  background: '#154E8A',
                  color: '#FFFFFF',
                  borderRadius: '6px',
                  padding: '6px 12px',
                  fontSize: '12.5px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                <span>Mở sửa nhanh</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Đóng cửa sổ thẩm định"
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
                cursor: 'pointer'
              }}
              title="Đóng cửa sổ thẩm định"
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main Split Workspace */}
        <div className="review-modal-workspace">
          {/* Left Column: Reader Preview Canvas */}
          <div id="modal-reader-scroll-canvas" className="review-modal-reader">
            {activeChannelTab === 'web' && (
              <div className="review-modal-paper">
                {isResubmitted && (
                  <div
                    style={{
                      background: '#EAF2FB',
                      border: '1px solid #BFDBFE',
                      borderRadius: '8px',
                      padding: '14px 16px',
                      marginBottom: '22px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px'
                    }}
                  >
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '6px',
                        background: '#FFFFFF',
                        border: '1px solid #BFDBFE',
                        color: '#154E8A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <i className="fa-solid fa-arrows-rotate" aria-hidden="true" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: '600', color: '#0F3D6E', fontSize: '13.5px' }}>
                        Bản thảo đã được cán bộ chỉnh sửa và gửi lại thẩm định
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#1E293B', marginTop: '4px', lineHeight: 1.5 }}>
                        <strong>Ý kiến yêu cầu sửa trước đó:</strong> <em>&quot;{article.reviewNotes || article.ghi_chu_kiem_duyet}&quot;</em>
                      </div>
                    </div>
                  </div>
                )}

                {/* Masthead strip */}
                <div style={{ borderBottom: '2px solid #0F3D6E', paddingBottom: '10px', marginBottom: '22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ fontSize: '12.5px', fontWeight: '600', color: '#154E8A', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-landmark" aria-hidden="true" />
                    <span>Công đoàn Trường Đại học Thủ Dầu Một · Bản thẩm định</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#526277', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                    <span>{wordCount} từ</span> · <span>~{readTimeMinutes} phút đọc</span>
                  </div>
                </div>

                {/* Title */}
                <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#1E293B', lineHeight: 1.38, margin: '0 0 16px 0' }}>
                  {(article.title || 'Bài viết chưa đặt tên').normalize('NFC')}
                </h1>

                {/* Byline */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingBottom: '18px', marginBottom: '22px', borderBottom: '1px solid #DCE6F2' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '6px',
                      background: '#0F3D6E',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: '600',
                      fontSize: '14px',
                      flexShrink: 0
                    }}
                    aria-hidden="true"
                  >
                    {((article.author || 'CB').split(' ').slice(-1)[0] || 'C').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '14px', color: '#1E293B' }}>
                      {article.author || 'Cán bộ Ban Tuyên giáo'}
                    </div>
                    <div style={{ fontSize: '12px', color: '#526277' }}>
                      Ngày nộp: {article.createdAt ? new Date(article.createdAt).toLocaleString('vi-VN') : 'Mới cập nhật'}
                    </div>
                  </div>
                </div>

                {/* Featured image */}
                {imageUrl && !article.content?.includes(imageUrl) && (
                  <div style={{ marginBottom: '24px' }}>
                    <div style={{ borderRadius: '8px', overflow: 'hidden', maxHeight: '380px', background: '#F4F7FB', border: '1px solid #DCE6F2', textAlign: 'center' }}>
                      <img
                        width="400"
                        height="240"
                        src={imageUrl}
                        alt=""
                        style={{ width: '100%', maxHeight: '380px', objectFit: 'cover', display: 'block' }}
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    </div>
                    <div style={{ padding: '8px 12px', fontSize: '12.5px', color: '#526277', fontStyle: 'italic', background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '6px', marginTop: '6px' }}>
                      <i className="fa-solid fa-camera me-1" aria-hidden="true" /> Hình ảnh tư liệu hoạt động ghi nhận tại Cổng thông tin Công đoàn TDMU
                    </div>
                  </div>
                )}

                {/* Sapo */}
                {article.summary && (
                  <div
                    style={{
                      fontSize: '15.5px',
                      fontWeight: '600',
                      fontStyle: 'italic',
                      color: '#334155',
                      lineHeight: 1.7,
                      background: '#F4F7FB',
                      border: '1px solid #DCE6F2',
                      borderLeft: '3px solid #154E8A',
                      borderRadius: '0 8px 8px 0',
                      padding: '14px 18px',
                      marginBottom: '24px'
                    }}
                  >
                    {article.summary.normalize('NFC')}
                  </div>
                )}

                {/* Body */}
                <div
                  className="reader-article-body"
                  style={{ fontSize: '15.5px', lineHeight: 1.85, color: '#1E293B' }}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(cleanContentHtml()) }}
                />

                {/* Sign-off */}
                <div style={{ marginTop: '36px', paddingTop: '18px', borderTop: '1px solid #DCE6F2', textAlign: 'right', fontSize: '13px', color: '#475569' }}>
                  <strong>Ban Chấp hành Công đoàn cơ sở Trường Đại học Thủ Dầu Một</strong>
                </div>
              </div>
            )}

            {activeChannelTab === 'facebook' && (
              <div style={{ width: '100%', maxWidth: '580px', margin: '0 auto 36px auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '13px', fontWeight: '600', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-brands fa-facebook" style={{ color: '#154E8A', fontSize: '16px' }} aria-hidden="true" />
                  <span>Mô phỏng bài đăng Fanpage Facebook khi phát hành</span>
                </div>
                <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', overflow: 'hidden' }}>
                  <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <img
                      width="42"
                      height="42"
                      src="/images/logo_cong_doan.png"
                      alt="Logo Công đoàn TDMU"
                      style={{ width: '42px', height: '42px', borderRadius: '6px', objectFit: 'contain', background: '#FFFFFF', border: '1px solid #DCE6F2', padding: '2px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: '700', fontSize: '14px', color: '#1E293B', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span>Công đoàn Trường Đại học Thủ Dầu Một</span>
                        <i className="fa-solid fa-circle-check" style={{ fontSize: '12px', color: '#154E8A' }} aria-hidden="true" />
                      </div>
                      <div style={{ fontSize: '12px', color: '#526277' }}>
                        Vừa xong · <i className="fa-solid fa-earth-americas" aria-hidden="true" />
                      </div>
                    </div>
                  </div>
                  <div style={{ padding: '4px 16px 14px', whiteSpace: 'pre-wrap', fontSize: '14px', color: '#1E293B', lineHeight: 1.55 }}>
                    {fbContent}
                  </div>
                  {imageUrl && (
                    <img
                      width="400"
                      height="240"
                      src={imageUrl}
                      alt=""
                      style={{ width: '100%', maxHeight: '380px', objectFit: 'cover', display: 'block', borderTop: '1px solid #DCE6F2' }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  )}
                  <div style={{ padding: '10px 16px', borderTop: '1px solid #DCE6F2', display: 'flex', justifyContent: 'space-around', color: '#475569', fontSize: '13px', fontWeight: '600' }}>
                    <span><i className="fa-regular fa-thumbs-up me-1" aria-hidden="true" /> Thích</span>
                    <span><i className="fa-regular fa-comment me-1" aria-hidden="true" /> Bình luận</span>
                    <span><i className="fa-solid fa-share me-1" aria-hidden="true" /> Chia sẻ</span>
                  </div>
                </div>
              </div>
            )}

            {activeChannelTab === 'zalo' && (
              <div style={{ width: '100%', maxWidth: '520px', margin: '0 auto 36px auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '13px', fontWeight: '600', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-comment-dots" style={{ color: '#154E8A', fontSize: '16px' }} aria-hidden="true" />
                  <span>Mô phỏng bản tin gửi đến Nhóm Zalo Công đoàn TDMU</span>
                </div>
                <div style={{ background: '#EAF2FB', padding: '18px', borderRadius: '8px', border: '1px solid #BFDBFE' }}>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <img
                      width="40"
                      height="40"
                      src="/images/logo_cong_doan.png"
                      alt="Logo Công đoàn TDMU"
                      style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'contain', background: '#FFFFFF', border: '1px solid #DCE6F2', padding: '2px', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#1E293B', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span>Công đoàn TDMU</span>
                        <span style={{ background: '#0F3D6E', color: '#FFFFFF', fontSize: '12px', padding: '1px 7px', borderRadius: '4px', fontWeight: '600' }}>
                          Nhóm Zalo Công đoàn TDMU
                        </span>
                      </div>
                      <div style={{ background: '#FFFFFF', borderRadius: '8px', border: '1px solid #DCE6F2', padding: '14px 16px' }}>
                        {imageUrl && (
                          <img
                            width="400"
                            height="240"
                            src={imageUrl}
                            alt=""
                            style={{ width: '100%', maxHeight: '220px', objectFit: 'cover', borderRadius: '6px', marginBottom: '12px', display: 'block' }}
                            onError={(e) => { e.target.style.display = 'none'; }}
                          />
                        )}
                        <div style={{ whiteSpace: 'pre-wrap', fontSize: '13.5px', color: '#1E293B', lineHeight: 1.55 }}>
                          {zaloContent}
                        </div>
                        <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #DCE6F2', textAlign: 'center' }}>
                          <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#154E8A' }}>
                            Xem chi tiết trên Cổng thông tin Công đoàn TDMU
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Editorial Desk */}
          <div className="review-modal-desk">
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
              {/* Block 1: Multi-channel checklist */}
              <div style={{ padding: '16px 18px', borderBottom: '1px solid #DCE6F2', flexShrink: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#0F3D6E', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-clipboard-check" style={{ color: '#154E8A' }} aria-hidden="true" />
                  <span>Tiêu chí thẩm định đa kênh</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F4F7FB', padding: '6px 10px', borderRadius: '6px', border: '1px solid #DCE6F2' }}>
                    <span style={{ color: '#1E293B' }}>Bài viết Web</span>
                    <span style={{ color: article.content ? '#15803D' : '#B91C1C', fontWeight: '600' }}>
                      {article.content ? 'Đạt chuẩn' : 'Thiếu nội dung'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F4F7FB', padding: '6px 10px', borderRadius: '6px', border: '1px solid #DCE6F2' }}>
                    <span style={{ color: '#1E293B' }}>Nội dung Facebook</span>
                    <span style={{ color: (article.noi_dung_fb || article.NoiDungFB) ? '#15803D' : '#154E8A', fontWeight: '600' }}>
                      {(article.noi_dung_fb || article.NoiDungFB) ? 'Đã đồng bộ' : 'Tự sinh'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F4F7FB', padding: '6px 10px', borderRadius: '6px', border: '1px solid #DCE6F2' }}>
                    <span style={{ color: '#1E293B' }}>Tin nhắn Nhóm Zalo</span>
                    <span style={{ color: (article.noi_dung_zalo || article.NoiDungZalo) ? '#15803D' : '#154E8A', fontWeight: '600' }}>
                      {(article.noi_dung_zalo || article.NoiDungZalo) ? 'Đã đồng bộ' : 'Tự sinh'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Block 1b: Source notes & auto-fix log */}
              {(sourceNotes || autoFix?.attempted) && (
                <div style={{ padding: '14px 18px', borderBottom: '1px solid #DCE6F2', flexShrink: 0, background: '#F4F7FB' }}>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0F3D6E', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-code-compare" style={{ color: '#154E8A' }} aria-hidden="true" />
                    <span>Đối chiếu nguồn gốc &amp; tự nắn sửa</span>
                  </div>
                  {sourceNotes && (
                    <div style={{ fontSize: '12px', color: '#334155', background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '6px', padding: '8px 10px', lineHeight: 1.45, maxHeight: '110px', overflowY: 'auto', whiteSpace: 'pre-wrap', marginBottom: autoFix?.attempted ? '8px' : 0 }}>
                      {sourceNotes}
                    </div>
                  )}
                  {autoFix?.attempted && (
                    <div
                      style={{
                        fontSize: '12px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        background: autoFix.accepted ? '#F0FDF4' : '#EAF2FB',
                        border: `1px solid ${autoFix.accepted ? '#BBF7D0' : '#BFDBFE'}`,
                        color: autoFix.accepted ? '#15803D' : '#154E8A',
                        lineHeight: 1.45
                      }}
                    >
                      <strong>Tự nắn sửa vòng {autoFix.passes}/{autoFix.maxPasses}:</strong>{' '}
                      {autoFix.accepted
                        ? `Đã giảm ${autoFix.beforeBlockingCount} xuống ${autoFix.afterBlockingCount} lỗi chặn (độ tin cậy ${autoFix.beforeTrustScore} lên ${autoFix.afterTrustScore}/100).`
                        : 'Chưa thể tự sửa triệt để, vui lòng kiểm tra và chỉnh sửa thủ công.'}
                    </div>
                  )}
                </div>
              )}

              {/* Block 1c: Automated fact-check against TDMU DB */}
              <div style={{ padding: '14px 18px', borderBottom: '1px solid #DCE6F2', flexShrink: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0F3D6E', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-shield-halved" style={{ color: '#154E8A' }} aria-hidden="true" />
                    <span>Kiểm chứng thông tin TDMU</span>
                  </div>
                  <button
                    type="button"
                    disabled={checkingFacts}
                    onClick={handleRunFactCheck}
                    className="admin-btn admin-btn--secondary admin-btn--sm"
                  >
                    {checkingFacts ? 'Đang soát...' : (factReport ? 'Soát lại' : 'Kiểm chứng')}
                  </button>
                </div>

                {!factReport ? (
                  <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
                    Đối chiếu tự động tên và chức danh Ban Chấp hành, địa chỉ, hotline và số hiệu văn bản với dữ liệu chính thức.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '12px',
                        background: factReport.counts?.contradicted ? '#FEF2F2' : '#F0FDF4',
                        border: `1px solid ${factReport.counts?.contradicted ? '#FECACA' : '#BBF7D0'}`,
                        borderRadius: '6px',
                        padding: '6px 10px'
                      }}
                    >
                      <strong style={{ color: factReport.counts?.contradicted ? '#B91C1C' : '#15803D' }}>
                        Độ tin cậy: {factReport.trustScore}/100
                      </strong>
                      <span style={{ fontSize: '12px', color: '#334155', fontVariantNumeric: 'tabular-nums' }}>
                        {factReport.counts?.contradicted || 0} sai · {factReport.counts?.unsupported || 0} thiếu nguồn · {factReport.counts?.verified || 0} khớp
                      </span>
                    </div>
                    {(factReport.findings || []).slice(0, 5).map((f) => {
                      const isErr = f.status === 'CONTRADICTED' || f.status === 'OUTDATED';
                      const isWarn = f.status === 'UNSUPPORTED';
                      return (
                        <div
                          key={f.id}
                          style={{
                            fontSize: '12px',
                            padding: '7px 9px',
                            borderRadius: '6px',
                            background: isErr ? '#FEF2F2' : (isWarn ? '#EAF2FB' : '#F4F7FB'),
                            border: `1px solid ${isErr ? '#FECACA' : (isWarn ? '#BFDBFE' : '#DCE6F2')}`
                          }}
                        >
                          <div style={{ fontWeight: '600', color: isErr ? '#B91C1C' : (isWarn ? '#154E8A' : '#15803D') }}>
                            {isErr ? 'Sai lệch' : (isWarn ? 'Cần xác nhận' : 'Đã xác thực')}: {f.claim}
                          </div>
                          <div style={{ color: '#334155', marginTop: '2px', lineHeight: 1.4 }}>{f.evidence}</div>
                          {isErr && canReview && (
                            <button
                              type="button"
                              onClick={() => applyQuickPreset(`Sửa lại thông tin: ${f.claim} (${f.evidence})`)}
                              style={{ marginTop: '4px', background: 'none', border: 'none', padding: 0, color: '#154E8A', fontSize: '12px', fontWeight: '600', textDecoration: 'underline', cursor: 'pointer' }}
                            >
                              + Chèn vào lời phê yêu cầu sửa
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Block 2: Review notes */}
              <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                <label
                  htmlFor={notesId}
                  style={{ fontSize: '13px', fontWeight: '700', color: '#0F3D6E', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <i className="fa-solid fa-pen-nib" style={{ color: '#154E8A' }} aria-hidden="true" />
                  <span>Lời phê &amp; yêu cầu chỉnh sửa</span>
                </label>
                <div style={{ fontSize: '12px', color: '#526277', marginBottom: '8px' }}>
                  Góp ý cho cán bộ viết bài hoặc chọn mẫu nhanh:
                </div>

                {canReview && !isPublished && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                    {[
                      'Đạt chuẩn, duyệt xuất bản',
                      'Cần bổ sung thêm ảnh minh họa',
                      'Rà soát lại số liệu đại biểu',
                      'Sửa tiêu đề cho ngắn gọn hơn',
                      'Bổ sung danh sách khen thưởng'
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyQuickPreset(preset)}
                        style={{
                          background: '#F4F7FB',
                          border: '1px solid #94A3B8',
                          borderRadius: '6px',
                          padding: '3px 8px',
                          fontSize: '12px',
                          color: '#1E293B',
                          cursor: 'pointer'
                        }}
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  id={notesId}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  readOnly={!canReview || isPublished}
                  placeholder="Nhập nhận xét của Biên tập viên (nếu trả bài, cán bộ viết bài sẽ thấy lời phê này trong Studio)..."
                  rows={4}
                  className="admin-textarea"
                  style={{ resize: 'vertical', minHeight: '88px' }}
                />
              </div>
            </div>

            {/* Block 3: Action Hub */}
            <div
              style={{
                padding: '14px 18px',
                borderTop: '1px solid #DCE6F2',
                background: '#F4F7FB',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                flexShrink: 0
              }}
            >
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  background: isApproved ? '#F0FDF4' : '#EAF2FB',
                  border: isApproved ? '1px solid #BBF7D0' : '1px solid #BFDBFE',
                  fontSize: '12px',
                  fontWeight: '600',
                  color: isApproved ? '#15803D' : '#154E8A',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px'
                }}
              >
                <i
                  className={isApproved ? 'fa-solid fa-circle-check' : (isPublished ? 'fa-solid fa-globe' : 'fa-solid fa-lock')}
                  aria-hidden="true"
                />
                <span>
                  {isApproved
                    ? 'Bài viết đã được phê duyệt, đủ điều kiện xuất bản.'
                    : (isPublished
                      ? 'Bài viết đã phát hành công khai trên Cổng thông tin.'
                      : 'Cần phê duyệt trước khi xuất bản đa kênh.')}
                </span>
              </div>

              {isPublished ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <a
                    href={`/bai-viet?id=${article.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="admin-btn admin-btn--primary"
                    style={{ width: '100%' }}
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                    <span>Xem bài viết trên Cổng thông tin</span>
                  </a>
                  <a
                    href={`https://zalo.me/share?url=${encodeURIComponent(typeof window !== 'undefined' ? (window.location.origin + '/bai-viet?id=' + article.id) : '')}&title=${encodeURIComponent(article.title || '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="admin-btn admin-btn--secondary"
                    style={{ width: '100%', color: '#15803D', borderColor: '#BBF7D0', background: '#F0FDF4' }}
                  >
                    <i className="fa-solid fa-share-nodes" aria-hidden="true" />
                    <span>Chia sẻ nhanh qua Zalo</span>
                  </a>
                </div>
              ) : canReview ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={handleRequestRevisionClick}
                      disabled={submitting}
                      className="admin-btn admin-btn--danger"
                      style={{ width: '100%' }}
                      title="Trả bài lại cho cán bộ kèm ý kiến yêu cầu chỉnh sửa"
                    >
                      <i className="fa-solid fa-arrow-rotate-left" aria-hidden="true" />
                      <span>Trả bài sửa</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleApproveClick}
                      disabled={submitting || isApproved}
                      style={{
                        width: '100%',
                        minHeight: '36px',
                        padding: '0 12px',
                        borderRadius: '6px',
                        border: '1px solid #15803D',
                        background: isApproved ? '#F0FDF4' : '#15803D',
                        color: isApproved ? '#15803D' : '#FFFFFF',
                        fontWeight: '600',
                        fontSize: '13px',
                        cursor: (submitting || isApproved) ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                      title="Phê duyệt bài viết để sẵn sàng phát hành"
                    >
                      <i className="fa-solid fa-check-double" aria-hidden="true" />
                      <span>{isApproved ? 'Đã duyệt' : 'Phê duyệt'}</span>
                    </button>
                  </div>

                  {canPublish && (
                    <button
                      type="button"
                      disabled={!isApproved}
                      onClick={() => {
                        if (!isApproved) {
                          notify('Chưa thể xuất bản. Bài viết bắt buộc phải được phê duyệt trước khi phát hành.');
                          return;
                        }
                        onClose();
                        onPublishLive({ ...article, status: 'approved' });
                      }}
                      style={{
                        width: '100%',
                        minHeight: '40px',
                        padding: '0 16px',
                        borderRadius: '6px',
                        border: isApproved ? '1px solid #154E8A' : '1px solid #CBD5E1',
                        background: isApproved ? '#154E8A' : '#E2E8F0',
                        color: isApproved ? '#FFFFFF' : '#475569',
                        fontWeight: '600',
                        fontSize: '13.5px',
                        cursor: isApproved ? 'pointer' : 'not-allowed',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px'
                      }}
                      title={isApproved ? 'Mở hộp thoại xuất bản đa kênh' : 'Cần phê duyệt trước khi xuất bản'}
                    >
                      <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                      <span>Xuất bản đa kênh</span>
                    </button>
                  )}
                </>
              ) : (
                <div style={{ fontSize: '12.5px', color: '#475569', textAlign: 'center', padding: '4px 0' }}>
                  Tài khoản hiện tại chỉ có quyền xem bản thảo và chỉnh sửa bài viết của mình.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
