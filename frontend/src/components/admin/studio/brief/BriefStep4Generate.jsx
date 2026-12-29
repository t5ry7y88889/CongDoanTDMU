import React from 'react';
import { getGenreLabel } from './briefUtils';

export default function BriefStep4Generate({
  attachedFiles,
  isGenerating,
  isWorkspace,
  brief,
  normalizedGenre,
  setActiveStep,
  selectedPhotosList,
  missingFields,
  handleFinalGenerate
}) {
  return (
    <div className={`brief-section ${isWorkspace ? 'brief-step4-wrap' : ''}`}>
      <div className="brief-step-heading">
        <span className="brief-step-num">Bước 4</span>
        <h2 className="brief-step-title">Xác nhận &amp; Sinh bài báo chuẩn Công đoàn TDMU</h2>
      </div>

      <div className="brief-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: isWorkspace ? '18px 20px' : '10px' }}>
        <div className="brief-summary-row">
          <span className="brief-summary-label">Sự kiện</span>
          <strong className="brief-summary-value">{brief.eventName || 'Chưa đặt tên (sẽ suy luận từ tệp đính kèm)'}</strong>
        </div>
        <div className="brief-summary-row">
          <span className="brief-summary-label">Thể loại bài viết</span>
          <strong className="brief-summary-value">{getGenreLabel(normalizedGenre)}</strong>
        </div>
        <div className="brief-summary-row">
          <span className="brief-summary-label">Căn cứ công văn</span>
          <strong className="brief-summary-value">{brief.documentRef || 'Theo hồ sơ đã nạp'}</strong>
        </div>
        <div className="brief-summary-row">
          <span className="brief-summary-label">Thời gian &amp; Địa điểm</span>
          <strong className="brief-summary-value">{[brief.eventDate, brief.location].filter(Boolean).join(' · ') || 'Theo tư liệu'}</strong>
        </div>
        <div className="brief-summary-row">
          <span className="brief-summary-label">Dòng thời gian</span>
          <strong className="brief-summary-value">{(brief.timeline || []).length} mốc hoạt động</strong>
        </div>
        <div className="brief-summary-row">
          <span className="brief-summary-label">Ảnh minh chứng</span>
          <strong className="brief-summary-value">{selectedPhotosList.length} ảnh đã chọn</strong>
        </div>
        <div className="brief-summary-row">
          <span className="brief-summary-label">Tài liệu nguồn kèm theo</span>
          <strong className="brief-summary-value">{attachedFiles.length} tệp</strong>
        </div>
      </div>

      {missingFields.length > 0 && (
        <div className="brief-alert-info">
          Vẫn còn {missingFields.length} mục thông tin lưu ý ở Bước 2. Bạn có thể quay lại bổ sung hoặc tiếp tục sinh bài (AI sẽ không tự bịa số liệu còn thiếu).
        </div>
      )}

      <button
        type="button"
        disabled={isGenerating}
        onClick={handleFinalGenerate}
        className="brief-btn-primary"
        style={{ width: '100%', padding: '12px 16px', fontSize: '14px' }}
      >
        <i className={`fa-solid ${isGenerating ? 'fa-circle-notch fa-spin' : 'fa-newspaper'}`} aria-hidden="true" />
        <span>{isGenerating ? 'Đang sinh bài báo chuẩn TDMU...' : 'Sinh bài báo chuẩn TDMU từ Phiếu này'}</span>
      </button>

      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" onClick={() => setActiveStep(2)} className="brief-btn-secondary" style={{ flex: 1 }}>
          Chỉnh lại Phiếu Tóm Tắt
        </button>
        <button type="button" onClick={() => setActiveStep(3)} className="brief-btn-secondary" style={{ flex: 1 }}>
          Chỉnh lại Ảnh Minh Chứng
        </button>
      </div>
    </div>
  );
}
