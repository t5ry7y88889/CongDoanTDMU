import React, { useState, useEffect } from 'react';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { notify } from '../../utils/dialog';

export default function ModalThamDinhBaiViet({
  isOpen,
  onClose,
  article,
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

  if (article && article.id !== prevArticleKey) {
    setPrevArticleKey(article.id);
    setReviewNotes(article.reviewNotes || article.ghi_chu_kiem_duyet || '');
    setActiveChannelTab('web');
    setCurrentStatus(article.status || (article.isDraft ? 'draft' : 'published'));
    setFactReport(null);
  }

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

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !article) return null;

  const isApproved = currentStatus === 'approved';
  const isPublished = currentStatus === 'published';
  const isResubmitted = article?.isResubmitted || 
    (currentStatus === 'pending_review' && Boolean(article?.reviewNotes || article?.ghi_chu_kiem_duyet));

  const handleApproveClick = async () => {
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
    if (!reviewNotes.trim()) {
      notify('Vui lòng nhập nhận xét / lý do yêu cầu sửa đổi để cán bộ viết bài nắm thông tin!');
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
    setReviewNotes(prev => {
      if (!prev.trim()) return presetText;
      if (prev.includes(presetText)) return prev;
      return `${prev}\n• ${presetText}`;
    });
  };

  // Tính toán thời gian đọc và số từ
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
    switch (status) {
      case 'approved':
        return (
          <span style={{ background: '#DCFCE7', color: '#16A34A', border: '1px solid #86EFAC', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-circle-check" /> Đã Phê Duyệt
          </span>
        );
      case 'published':
        return (
          <span style={{ background: '#F7F8FA', color: '#0B4F9C', border: '1px solid #CBD3DE', padding: '4px 10px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-globe" aria-hidden="true" /> Đã phát hành
          </span>
        );
      case 'requires_revision':
        return (
          <span style={{ background: '#FEE2E2', color: '#DC2626', border: '1px solid #FCA5A5', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-arrow-rotate-left" /> Chờ Cán Bộ Sửa
          </span>
        );
      case 'pending_review':
        return (
          <span style={{ background: '#FEF3C7', color: '#9A4A12', border: '1px solid #A5C9F2', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-clock-rotate-left" /> Chờ Thẩm Định
          </span>
        );
      default:
        return (
          <span style={{ background: '#F1F5F9', color: '#64748B', border: '1px solid #CBD3DE', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-file-pen" /> Bản Nháp
          </span>
        );
    }
  };

  // Dọn dẹp nội dung HTML: Tránh lặp lại tiêu đề H1/H2 bên trong body và đảm bảo không vỡ khung
  const cleanContentHtml = () => {
    let html = article.content || '<p class="text-muted fst-italic">Chưa có nội dung bài viết chi tiết.</p>';
    if (article.title) {
      const cleanTitle = article.title.trim().toLowerCase();
      // 1. Gỡ bỏ tiêu đề trùng lặp trong thẻ h1-h6
      html = html.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/i, (match, p1) => {
        const textInHeading = p1.replace(/<[^>]*>/g, '').trim().toLowerCase();
        if (textInHeading === cleanTitle || textInHeading.startsWith(cleanTitle.slice(0, 30)) || cleanTitle.startsWith(textInHeading.slice(0, 30))) {
          return '';
        }
        return match;
      });
      // 2. Gỡ bỏ tiêu đề trùng lặp nếu tác giả bôi đậm trong thẻ p ở đầu bài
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thẩm định bài viết"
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
      <button
        type="button"
        aria-label="Đóng cửa sổ thẩm định"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(10, 20, 35, 0.65)',
          border: 'none',
          padding: 0
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          background: '#F8FAFC',
          borderRadius: '10px',
          width: '96vw',
          maxWidth: '1360px',
          height: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.4)',
          overflow: 'hidden',
          border: '1px solid #CBD3DE'
        }}
      >
        {/* Style scoped cho nội dung bài đọc chuẩn báo chí, chống vỡ ảnh */}
        <style>{`
          .reader-article-body img {
            max-width: 100% !important;
            height: auto !important;
            max-height: 480px !important;
            object-fit: contain !important;
            border-radius: 8px !important;
            margin: 18px auto !important;
            display: block !important;
            border: 1px solid #E2E7EE !important;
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
            color: #64748B !important;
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

        {/* ─── 1. TOP MASTER BAR: Điều Hướng & Chỉ Số Tòa Soạn ─── */}
        <div style={{
          padding: '12px 24px',
          background: '#0B4F9C',
          color: '#FFF',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0
        }}>
          {/* Trái: Định danh bài viết */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              background: '#9A4A12',
              color: '#FFF',
              padding: '3px 8px',
              borderRadius: '4px',
              fontWeight: '700',
              fontSize: '12px',
              letterSpacing: '0.4px'
            }}>
              TÒA SOẠN &amp; THẨM ĐỊNH
            </div>
            <span style={{ fontFamily: 'monospace', fontWeight: '700', color: '#A5C9F2', fontSize: '13px' }}>
              #TDMU-{String(article.id).padStart(3, '0')}
            </span>
            <span style={{ color: '#64748B' }}>|</span>
            {renderStatusBadge(currentStatus)}
            {isResubmitted && (
              <span style={{
                background: '#F7F8FA',
                color: '#0B4F9C',
                border: '1px solid #CBD3DE',
                padding: '3px 9px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <i className="fa-solid fa-arrows-rotate" aria-hidden="true" /> Đã sửa &amp; gửi lại
              </span>
            )}
            <span style={{ fontSize: '12.5px', color: '#E2E7EE' }}>
              Chuyên mục: <strong>{article.categoryName || 'Hoạt động Công đoàn'}</strong>
            </span>
          </div>

          {/* Giữa: Bộ chọn 3 kênh phát hành */}
          <div style={{ display: 'flex', background: 'rgba(255,255,255,0.1)', padding: '3px', borderRadius: '8px', gap: '4px' }}>
            <button
              onClick={() => setActiveChannelTab('web')}
              style={{
                border: 'none',
                padding: '6px 16px',
                borderRadius: '6px',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                background: activeChannelTab === 'web' ? '#FFF' : 'transparent',
                color: activeChannelTab === 'web' ? '#0B4F9C' : '#E2E7EE',
                transition: 'all 0.15s ease',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <i className="fa-solid fa-newspaper" aria-hidden="true" /> Bài Web
            </button>
            <button
              onClick={() => setActiveChannelTab('facebook')}
              style={{
                border: 'none',
                padding: '6px 16px',
                borderRadius: '6px',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                background: activeChannelTab === 'facebook' ? '#1877F2' : 'transparent',
                color: '#FFF',
                transition: 'all 0.15s ease',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <i className="fa-brands fa-facebook" aria-hidden="true" /> Facebook
            </button>
            <button
              onClick={() => setActiveChannelTab('zalo')}
              style={{
                border: 'none',
                padding: '6px 16px',
                borderRadius: '6px',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                background: activeChannelTab === 'zalo' ? '#0068FF' : 'transparent',
                color: '#FFF',
                transition: 'all 0.15s ease',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <i className="fa-solid fa-comment-dots" aria-hidden="true" /> Zalo OA
            </button>
          </div>

          {/* Phải: Đóng */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              type="button"
              aria-label="Đóng cửa sổ thẩm định"
              onClick={onClose}
              style={{
                border: 'none',
                background: 'rgba(255,255,255,0.15)',
                color: '#FFF',
                borderRadius: '6px',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              title="Đóng cửa sổ thẩm định"
            >
              <i className="fa-solid fa-xmark fs-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* ─── 2. MAIN SPLIT WORKSPACE: KHU VỰC ĐỌC (68%) & BÀN THẨM ĐỊNH (32%) ─── */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

          {/* ══════ CỘT TRÁI: BẢN ĐỌC BÁO CHÍ CAO CẤP (READER CANVAS) ══════ */}
          <div
            id="modal-reader-scroll-canvas"
            style={{
              flex: 1,
              overflowY: 'auto',
              background: '#F1F5F9',
              padding: '24px 20px'
            }}
          >

            {/* TAB 1: BÁO WEB TẠP CHÍ ĐIỆN TỬ */}
            {activeChannelTab === 'web' && (
              <div style={{
                width: '100%',
                maxWidth: '840px',
                margin: '0 auto 40px auto',
                background: '#FFFFFF',
                borderRadius: '8px',
                border: '1px solid #E2E7EE',
                padding: '40px 48px',
                boxSizing: 'border-box',
                fontFamily: "var(--font-sans, 'Plus Jakarta Sans', system-ui, sans-serif)"
              }}>
                {/* Banner Thông Báo Đã Sửa Lại (Nếu tác giả nộp lại sau khi bị yêu cầu sửa) */}
                {isResubmitted && (
                  <div style={{
                    background: '#F7F8FA',
                    border: '1px solid #CBD3DE',
                    borderRadius: '10px',
                    padding: '14px 18px',
                    marginBottom: '24px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    fontFamily: "system-ui, sans-serif"
                  }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      background: '#E2E7EE',
                      color: '#0B4F9C',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <i className="fa-solid fa-arrows-rotate" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: '600', color: '#1E40AF', fontSize: '13.5px' }}>
                        Bản thảo đã được Cán bộ hoàn thành chỉnh sửa và gửi lại thẩm định
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#1E3A8A', marginTop: '4px', lineHeight: '1.5' }}>
                        <strong>Ý kiến yêu cầu sửa trước đó của Ban Biên Tập:</strong> <em>"{article.reviewNotes || article.ghi_chu_kiem_duyet}"</em>
                      </div>
                    </div>
                  </div>
                )}

                {/* Header Tạp Chí */}
                <div style={{ borderBottom: '2px solid #0B4F9C', paddingBottom: '12px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', color: '#0B4F9C', letterSpacing: '0.2px' }}>
                    <i className="fa-solid fa-landmark me-1" /> CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT · BẢN THẨM ĐỊNH
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', fontFamily: "system-ui, sans-serif" }}>
                    <span>{wordCount} từ</span> · <span>~{readTimeMinutes} phút đọc</span>
                  </div>
                </div>

                {/* Tiêu đề Báo Chí */}
                <h1 style={{
                  fontSize: '24px',
                  fontWeight: '600',
                  color: '#182230',
                  lineHeight: '1.4',
                  margin: '0 0 16px 0',
                  fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
                }}>
                  {(article.title || 'Bài viết chưa đặt tên').normalize('NFC')}
                </h1>

                {/* Byline: Tác giả & Ngày đăng */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  paddingBottom: '20px',
                  marginBottom: '24px',
                  borderBottom: '1px solid #E2E7EE',
                  fontFamily: "system-ui, sans-serif"
                }}>
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    background: '#0B4F9C',
                    color: '#FFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '600',
                    fontSize: '15px'
                  }}>
                    {((article.author || 'CB').split(' ').slice(-1)[0] || 'C').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '14px', color: '#1E293B' }}>
                      {article.author || 'Cán Bộ Ban Tuyên Giáo'}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748B' }}>
                      Ngày nộp: {article.createdAt ? new Date(article.createdAt).toLocaleString('vi-VN') : 'Mới cập nhật'}
                    </div>
                  </div>
                </div>

                {/* Ảnh Đại Diện Báo Chí & Caption - Chỉ hiển thị khi có ảnh thực tế (không dùng ảnh hardcode) và trong nội dung bài chưa chứa ảnh này */}
                {imageUrl && !article.content?.includes(imageUrl) && (
                  <div style={{ marginBottom: '28px' }}>
                    <div style={{
                      borderRadius: '10px',
                      overflow: 'hidden',
                      maxHeight: '380px',
                      background: '#F8FAFC',
                      border: '1px solid #E2E7EE',
                      textAlign: 'center'
                    }}>
                      <img width="400" height="240"
                        src={imageUrl}
                        alt=""
                        style={{
                          width: '100%',
                          maxHeight: '380px',
                          objectFit: 'cover',
                          display: 'block'
                        }}
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    </div>
                    <div style={{
                      padding: '8px 12px',
                      fontSize: '12.5px',
                      color: '#64748B',
                      fontStyle: 'italic',
                      fontFamily: "system-ui, sans-serif",
                      background: '#F8FAFC',
                      border: '1px solid #E2E7EE',
                      marginTop: '6px'
                    }}>
                      <i className="fa-solid fa-camera me-1" /> Hình ảnh tư liệu hoạt động ghi nhận tại Cổng thông tin Công đoàn TDMU
                    </div>
                  </div>
                )}

                {/* Đoạn Mở Đầu Báo Chí (Sapo / Lead Paragraph) */}
                {article.summary && (
                  <div style={{
                    fontSize: '16px',
                    fontWeight: '600',
                    fontStyle: 'italic',
                    color: '#334155',
                    lineHeight: '1.7',
                    background: '#F8FAFC',
                    border: '1px solid #E2E7EE',
                    borderRadius: '0 8px 8px 0',
                    padding: '16px 20px',
                    marginBottom: '28px'
                  }}>
                    {article.summary.normalize('NFC')}
                  </div>
                )}

                {/* Toàn Văn Thân Bài (Journalistic Body Text) */}
                <div
                  className="reader-article-body"
                  style={{
                    fontSize: '16px',
                    lineHeight: '1.85',
                    color: '#1E293B'
                  }}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(cleanContentHtml()) }}
                />

                {/* Footer Ký Tên Tòa Soạn */}
                <div style={{
                  marginTop: '40px',
                  paddingTop: '20px',
                  borderTop: '1px solid #E2E7EE',
                  textAlign: 'right',
                  fontFamily: "system-ui, sans-serif",
                  fontSize: '13px',
                  color: '#64748B'
                }}>
                  <strong>BAN CHẤP HÀNH CÔNG ĐOÀN CƠ SỞ TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT</strong>
                </div>
              </div>
            )}

            {/* TAB 2: BÀI ĐĂNG FACEBOOK FANPAGE LIVE PREVIEW */}
            {activeChannelTab === 'facebook' && (
              <div style={{ width: '100%', maxWidth: '580px', margin: '0 auto 40px auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#64748B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-brands fa-facebook fs-5" style={{ color: '#1877F2' }} />
                  Mô phỏng bài đăng Fanpage Facebook thực tế khi phát hành:
                </div>
                <div style={{ background: '#FFF', borderRadius: '12px', border: '1px solid #CED0D4', boxShadow: '0 2px 12px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                  {/* Header Fanpage */}
                  <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <img width="42" height="42" src="/images/logo_cong_doan.png" alt="CĐ TDMU" style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'contain', background: '#FFF', border: '1px solid #E2E7EE', padding: '2px' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: '700', fontSize: '14px', color: '#050505', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        Công Đoàn Trường Đại học Thủ Dầu Một
                        <i className="fa-solid fa-circle-check" style={{ fontSize: '12px', color: '#1877F2' }} />
                      </div>
                      <div style={{ fontSize: '12px', color: '#65676B' }}>Vừa xong · <i className="fa-solid fa-earth-americas" /></div>
                    </div>
                  </div>

                  {/* Caption */}
                  <div style={{ padding: '4px 16px 14px', whiteSpace: 'pre-wrap', fontSize: '14px', color: '#050505', lineHeight: '1.5' }}>
                    {fbContent}
                  </div>

                  {/* Photo */}
                  {imageUrl && (
                    <img width="400" height="240"
                      src={imageUrl}
                      alt=""
                      style={{ width: '100%', maxHeight: '380px', objectFit: 'cover', display: 'block', borderTop: '1px solid #E4E6EB' }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  )}

                  {/* Actions Mockup */}
                  <div style={{ padding: '10px 16px', borderTop: '1px solid #E4E6EB', display: 'flex', justifyContent: 'space-around', color: '#65676B', fontSize: '13px', fontWeight: '600' }}>
                    <span><i className="fa-regular fa-thumbs-up me-1" /> Thích</span>
                    <span><i className="fa-regular fa-comment me-1" /> Bình luận</span>
                    <span><i className="fa-solid fa-share me-1" /> Chia sẻ</span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: TIN NHẮN ZALO OA LIVE PREVIEW */}
            {activeChannelTab === 'zalo' && (
              <div style={{ width: '100%', maxWidth: '520px', margin: '0 auto 40px auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#64748B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-comment-dots fs-5" style={{ color: '#0068FF' }} />
                  Mô phỏng tin nhắn Zalo OA gửi đến cán bộ, đoàn viên:
                </div>
                <div style={{ background: '#E5EBF5', padding: '20px', borderRadius: '16px', border: '1px solid #CBD3DE' }}>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <img width="40" height="40" src="/images/logo_cong_doan.png" alt="CĐ TDMU" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'contain', background: '#FFF', border: '1px solid #CBD3DE', padding: '2px', flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        Công Đoàn TDMU
                        <span style={{ background: '#0068FF', color: '#FFF', fontSize: '12px', padding: '1px 6px', borderRadius: '10px', fontWeight: '600' }}>OA XÁC THỰC</span>
                      </div>
                      <div style={{ background: '#FFF', borderRadius: '0 14px 14px 14px', padding: '16px', boxShadow: '0 2px 6px rgba(0,0,0,0.08)' }}>
                        {imageUrl && (
                          <img width="400" height="240"
                            src={imageUrl}
                            alt=""
                            style={{ width: '100%', maxHeight: '220px', objectFit: 'cover', borderRadius: '8px', marginBottom: '12px', display: 'block' }}
                            onError={(e) => { e.target.style.display = 'none'; }}
                          />
                        )}
                        <div style={{ whiteSpace: 'pre-wrap', fontSize: '13.5px', color: '#182230', lineHeight: '1.55' }}>
                          {zaloContent}
                        </div>
                        <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #F1F5F9', textAlign: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: '700', color: '#0068FF' }}>
                            Bấm để xem chi tiết trên Cổng thông tin <i className="fa-solid fa-chevron-right" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>

          {/* ══════ CỘT PHẢI: BÀN THẨM ĐỊNH & PHÊ DUYỆT (EDITORIAL DESK) ══════ */}
          <div style={{
            width: '390px',
            background: '#FFFFFF',
            borderLeft: '1px solid #E2E7EE',
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
            height: '100%',
            overflow: 'hidden'
          }}>

            {/* Phần trên có thể cuộn: Khối 1 & Khối 2 */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>

              {/* Khối 1: Tóm Tắt Kiểm Tra Đa Kênh */}
              <div style={{ padding: '16px 18px', borderBottom: '1px solid #E2E7EE', flexShrink: 0 }}>
                <div style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', textTransform: 'uppercase', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-clipboard-check" style={{ color: '#0B4F9C' }} /> Tiêu chí thẩm định đa kênh
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC', padding: '5px 8px', borderRadius: '6px' }}>
                    <span>Bài viết Web</span>
                    <span style={{ color: article.content ? '#16A34A' : '#DC2626', fontWeight: '700' }}>
                      {article.content ? 'Đạt chuẩn' : 'Thiếu nội dung'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC', padding: '5px 8px', borderRadius: '6px' }}>
                    <span>Nội dung Facebook</span>
                    <span style={{ color: (article.noi_dung_fb || article.NoiDungFB || fbContent) ? '#16A34A' : '#9A4A12', fontWeight: '700' }}>
                      {(article.noi_dung_fb || article.NoiDungFB) ? 'Đã đồng bộ' : 'Tự sinh'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC', padding: '5px 8px', borderRadius: '6px' }}>
                    <span>Tin Nhắn Zalo OA</span>
                    <span style={{ color: (article.noi_dung_zalo || article.NoiDungZalo || zaloContent) ? '#16A34A' : '#9A4A12', fontWeight: '700' }}>
                      {(article.noi_dung_zalo || article.NoiDungZalo) ? 'Đã đồng bộ' : 'Tự sinh'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Khối 1b: Đối chiếu tư liệu gốc & nhật ký tự nắn sửa AI */}
              {(() => {
                let parsedPkg = null;
                try {
                  parsedPkg = typeof article.packageData === 'string'
                    ? JSON.parse(article.packageData)
                    : (article.packageData || null);
                } catch {}
                const autoFix = parsedPkg?.autoFix || null;
                const sourceNotes = String(article.aiPrompt || article.AiPrompt || '').trim();
                if (!sourceNotes && !autoFix?.attempted) return null;
                return (
                  <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E7EE', flexShrink: 0, background: '#F8FAFC' }}>
                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-code-compare" style={{ color: '#0B4F9C' }} /> Đối chiếu nguồn gốc &amp; Tự nắn sửa AI
                    </div>
                    {sourceNotes && (
                      <div style={{ fontSize: '12px', color: '#334155', background: '#FFFFFF', border: '1px solid #E2E7EE', borderRadius: '6px', padding: '8px 10px', lineHeight: 1.45, maxHeight: '110px', overflowY: 'auto', whiteSpace: 'pre-wrap', marginBottom: autoFix?.attempted ? '8px' : 0 }}>
                        {sourceNotes}
                      </div>
                    )}
                    {autoFix?.attempted && (
                      <div style={{ fontSize: '12px', padding: '7px 10px', borderRadius: '6px', background: autoFix.accepted ? '#F0FDF4' : '#FFFBEB', border: `1px solid ${autoFix.accepted ? '#BBF7D0' : '#FDE68A'}`, color: autoFix.accepted ? '#166534' : '#92400E', lineHeight: 1.45 }}>
                        <strong>Tự nắn sửa vòng {autoFix.passes}/{autoFix.maxPasses}:</strong>{' '}
                        {autoFix.accepted
                          ? `Đã giảm ${autoFix.beforeBlockingCount} → ${autoFix.afterBlockingCount} lỗi chặn (độ tin cậy ${autoFix.beforeTrustScore} → ${autoFix.afterTrustScore}/100).`
                          : 'Chưa thể tự sửa triệt để — vui lòng kiểm tra và chỉnh tay.'}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Khối 1c: Kiểm chứng thông tin tự động so với CSDL TDMU */}
              <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E7EE', flexShrink: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-shield-halved" style={{ color: '#0B4F9C' }} /> Kiểm chứng CSDL TDMU
                  </div>
                  <button
                    type="button"
                    disabled={checkingFacts}
                    onClick={handleRunFactCheck}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #CBD3DE',
                      color: '#0B4F9C',
                      borderRadius: '5px',
                      padding: '4px 9px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: checkingFacts ? 'wait' : 'pointer'
                    }}
                  >
                    {checkingFacts ? 'Đang soát...' : (factReport ? 'Soát lại' : 'Kiểm chứng')}
                  </button>
                </div>

                {!factReport ? (
                  <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                    Đối chiếu tự động tên &amp; chức danh BCH, địa chỉ, hotline và số hiệu văn bản với cơ sở dữ liệu trường.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', background: factReport.counts?.contradicted ? '#FEF2F2' : '#F0FDF4', border: `1px solid ${factReport.counts?.contradicted ? '#FECACA' : '#BBF7D0'}`, borderRadius: '6px', padding: '6px 10px' }}>
                      <strong style={{ color: factReport.counts?.contradicted ? '#991B1B' : '#166534' }}>
                        Độ tin cậy: {factReport.trustScore}/100
                      </strong>
                      <span style={{ fontSize: '12px', color: '#334155' }}>
                        {factReport.counts?.contradicted || 0} sai · {factReport.counts?.unsupported || 0} thiếu nguồn · {factReport.counts?.verified || 0} khớp
                      </span>
                    </div>
                    {(factReport.findings || []).slice(0, 5).map((f) => {
                      const isErr = f.status === 'CONTRADICTED' || f.status === 'OUTDATED';
                      const isWarn = f.status === 'UNSUPPORTED';
                      return (
                        <div key={f.id} style={{ fontSize: '12px', padding: '6px 8px', borderRadius: '5px', background: isErr ? '#FEF2F2' : (isWarn ? '#FFFBEB' : '#F8FAFC'), border: `1px solid ${isErr ? '#FECACA' : (isWarn ? '#FDE68A' : '#E2E7EE')}` }}>
                          <div style={{ fontWeight: '700', color: isErr ? '#991B1B' : (isWarn ? '#92400E' : '#166534') }}>
                            {isErr ? 'Sai lệch' : (isWarn ? 'Cần xác nhận' : 'Đã xác thực')}: {f.claim}
                          </div>
                          <div style={{ color: '#334155', marginTop: '2px', lineHeight: 1.4 }}>{f.evidence}</div>
                          {isErr && (
                            <button
                              type="button"
                              onClick={() => applyQuickPreset(`Sửa lại thông tin: ${f.claim} (${f.evidence})`)}
                              style={{ marginTop: '4px', background: 'none', border: 'none', padding: 0, color: '#0B4F9C', fontSize: '12px', fontWeight: '700', textDecoration: 'underline', cursor: 'pointer' }}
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

              {/* Khối 2: Lời phê của biên tập viên */}
              <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                <div style={{ fontSize: '12px', fontWeight: '600', color: '#0B4F9C', textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-pen-nib" style={{ color: '#0B4F9C' }} /> Lời phê & yêu cầu chỉnh sửa
                </div>
                <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>
                  Góp ý chỉ đạo cán bộ viết bài (hoặc chọn mẫu nhanh):
                </div>

                {/* Mẫu góp ý nhanh (Quick Presets) */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '10px' }}>
                  {[
                    'Đạt chuẩn, duyệt xuất bản',
                    'Cần bổ sung thêm ảnh minh họa',
                    'Rà soát lại số liệu đại biểu',
                    'Sửa tiêu đề cho ngắn gọn hơn',
                    'Bổ sung danh sách khen thưởng'
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => applyQuickPreset(preset)}
                      style={{
                        background: '#F1F5F9',
                        border: '1px solid #CBD3DE',
                        borderRadius: '12px',
                        padding: '2px 8px',
                        fontSize: '12px',
                        color: '#334155',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#E2E7EE'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#F1F5F9'; }}
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                {/* Ô nhập nhận xét */}
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Ghi chú nhận xét của Biên tập viên (Nếu trả bài, cán bộ viết bài sẽ nhận được lời phê này trên bàn soạn thảo)..."
                  rows={4}
                  style={{
                    width: '100%',
                    borderRadius: '8px',
                    border: '1.5px solid #CBD3DE',
                    padding: '8px 10px',
                    fontSize: '12.5px', 
                    fontFamily: 'inherit',
                    boxSizing: 'border-box',
                    resize: 'none',
                    minHeight: '80px',
                    background: '#F8FAFC'
                  }}
                />
              </div>

            </div>

            {/* Khối 3: ACTION HUB - GHIM CỐ ĐỊNH Ở ĐÁY, LUÔN HIỂN THỊ 100% */}
            <div style={{
              padding: '14px 18px',
              borderTop: '1px solid #E2E7EE',
              background: '#F8FAFC',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              flexShrink: 0
            }}>
              {/* Trạng thái duyệt bài hiển thị rõ ràng */}
              <div style={{
                padding: '8px 12px',
                borderRadius: '6px',
                background: isApproved ? '#DCFCE7' : (isPublished ? '#E2E7EE' : '#FEF3C7'),
                border: isApproved ? '1px solid #86EFAC' : (isPublished ? '1px solid #CBD3DE' : '1px solid #A5C9F2'),
                fontSize: '12px',
                fontWeight: '700',
                color: isApproved ? '#15803D' : (isPublished ? '#0B4F9C' : '#92400E'),
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                <i className={isApproved ? "fa-solid fa-circle-check" : (isPublished ? "fa-solid fa-globe" : "fa-solid fa-lock")} />
                {isApproved
                  ? 'Bài viết đã được duyệt! Đủ điều kiện xuất bản.'
                  : (isPublished ? 'Bài viết đã phát hành công khai. Quy trình kiểm duyệt đã hoàn tất.' : 'Cần PHÊ DUYỆT trước khi xuất bản.')}
              </div>

              {isPublished ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <a
                    href={`/bai-viet?id=${article.id}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      width: '100%',
                      background: '#0B4F9C',
                      border: 'none',
                      color: '#FFF',
                      padding: '11px 16px',
                      borderRadius: '6px',
                      fontWeight: '700',
                      fontSize: '13px',
                      textDecoration: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxSizing: 'border-box'
                    }}
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> Xem bài viết đã phát hành trên Web
                  </a>
                  <a
                    href={`https://zalo.me/share?url=${encodeURIComponent(typeof window !== 'undefined' ? (window.location.origin + '/bai-viet?id=' + article.id) : '')}&title=${encodeURIComponent(article.title || '')}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      width: '100%',
                      background: '#F0FDF4',
                      border: '1.5px solid #86EFAC',
                      color: '#15803D',
                      padding: '9px 16px',
                      borderRadius: '8px',
                      fontWeight: '700',
                      fontSize: '12.5px',
                      textDecoration: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      boxSizing: 'border-box'
                    }}
                  >
                    <i className="fa-solid fa-share-nodes" /> Chia Sẻ Zalo 1-Chạm (Không Cần Bot)
                  </a>
                </div>
              ) : (
                <>
                  {/* Hàng nút 1: Trả bài & Phê duyệt */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={handleRequestRevisionClick}
                      disabled={submitting}
                      style={{
                        background: '#FEF2F2',
                        border: '1.5px solid #F87171',
                        color: '#DC2626',
                        padding: '10px 8px',
                        borderRadius: '8px',
                        fontWeight: '600',
                        fontSize: '12.5px',
                        cursor: submitting ? 'wait' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px'
                      }}
                      title="Trả bài lại cho cán bộ kèm ý kiến yêu cầu chỉnh sửa"
                    >
                      <i className="fa-solid fa-arrow-rotate-left" /> Trả Bài Sửa
                    </button>

                    <button
                      type="button"
                      onClick={handleApproveClick}
                      disabled={submitting || isApproved}
                      style={{
                        background: '#15803D',
                        border: 'none',
                        color: '#FFF',
                        padding: '10px 8px',
                        borderRadius: '6px',
                        fontWeight: '700',
                        fontSize: '12.5px',
                        cursor: (submitting || isApproved) ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                        opacity: isApproved ? 0.85 : 1
                      }}
                      title="Phê duyệt bài viết để sẵn sàng phát hành"
                    >
                      <i className="fa-solid fa-check-double" aria-hidden="true" /> {isApproved ? 'Đã duyệt' : 'Phê duyệt'}
                    </button>
                  </div>

                  {/* Nút 2: XUẤT BẢN - KHÓA NẾU CHƯA PHÊ DUYỆT */}
                  <button
                    type="button"
                    disabled={!isApproved}
                    onClick={() => {
                      if (!isApproved) {
                        notify('Chưa thể xuất bản! Bài viết bắt buộc phải được "Phê Duyệt" trước khi phát hành.');
                        return;
                      }
                      onClose();
                      onPublishLive({ ...article, status: 'approved' });
                    }}
                    style={{
                      width: '100%',
                      background: isApproved
                        ? '#0B4F9C'
                        : '#E2E7EE',
                      border: isApproved ? 'none' : '1px solid #CBD3DE',
                      color: isApproved ? '#FFF' : '#64748B',
                      padding: '12px 16px',
                      borderRadius: '6px',
                      fontWeight: '700',
                      fontSize: '13.5px',
                      cursor: isApproved ? 'pointer' : 'not-allowed',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      transition: 'all 0.2s ease'
                    }}
                    title={isApproved ? "Xuất bản bài viết" : "Bắt buộc bấm Phê Duyệt trước khi xuất bản"}
                  >
                    <i className="fa-solid fa-paper-plane" /> Xuất Bản Đa Kênh
                  </button>
                </>
              )}
            </div>

          </div>

        </div>
      </div>
    </div>
  );
}
