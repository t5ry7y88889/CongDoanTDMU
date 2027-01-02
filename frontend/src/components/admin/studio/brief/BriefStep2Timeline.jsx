import React from 'react';
import { formatLeadersToText } from './briefUtils';

export default function BriefStep2Timeline({
  eventPhotos,
  isWorkspace,
  brief,
  updateBriefField,
  setActiveStep,
  preCheckItems,
  missingFields,
  updateMilestone,
  addMilestone,
  removeMilestone,
  toggleMilestonePhoto
}) {
  return (
    <div className="brief-section">
      <div className="brief-step-heading">
        <span className="brief-step-num">Bước 2</span>
        <h2 className="brief-step-title">Phiếu Tóm Tắt &amp; Mốc thời gian hoạt động</h2>
      </div>

      <div className={isWorkspace ? 'brief-ws-grid-2' : 'brief-section'}>
        {/* Left column: Pre-write checks + Missing fields + Core Fact Brief */}
        <div className="brief-section">
          {brief.preWriteChecks && (
            <div className="brief-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                <span className="brief-label" style={{ marginBottom: 0 }}>
                  <i className="fa-solid fa-shield-halved" style={{ marginRight: '5px', color: '#0F3D6E' }} aria-hidden="true" />
                  Cảnh báo kiểm chứng sớm
                </span>
                {typeof brief.preWriteChecks.trustScore === 'number' && (
                  <span className="brief-score-pill">
                    Độ khớp: {brief.preWriteChecks.trustScore}/100
                  </span>
                )}
              </div>
              {preCheckItems.length === 0 ? (
                <div className="brief-alert-ok">Dữ kiện ban đầu khớp tốt với hồ sơ và CSDL TDMU.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {preCheckItems.map((item, i) => {
                    const sev = String(item.severity || item.status || '').toLowerCase();
                    const rLevel = String(item.rubricLevel || item.level || '').toUpperCase();
                    const isErr = sev === 'critical' || rLevel === 'TRAI_NGUON' || /error|high|contradict|fail|invalid/.test(sev);
                    const isOk = !isErr && (rLevel === 'KHOP_NGUON' || /ok|pass|verified|supported/.test(sev));
                    const itemHeading = item.category || item.rubricLabel || item.levelLabel || 'Kiểm chứng dữ kiện';
                    const itemDetail = item.reason || item.evidence || item.message || item.suggestion || item.detail || '';
                    const showRubricTag = item.rubricLabel && item.rubricLabel !== itemHeading;
                    return (
                      <div key={item.id || i} className={isErr ? 'brief-alert-error' : isOk ? 'brief-alert-ok' : 'brief-alert-info'}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                          <span style={{ fontWeight: 700 }}>{itemHeading}</span>
                          {showRubricTag && (
                            <span style={{ fontSize: '12px', fontWeight: 600, opacity: 0.9 }}>
                              {item.rubricLabel}
                            </span>
                          )}
                        </div>
                        {item.claim && (
                          <div style={{ fontWeight: 600, marginBottom: itemDetail ? '2px' : 0 }}>
                            {item.claim}
                          </div>
                        )}
                        {itemDetail && <div>{itemDetail}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {missingFields.length > 0 && (
            <div className="brief-alert-info">
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>Thông tin còn thiếu nên bổ sung trước khi sinh bài:</div>
              <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {missingFields.map((mf, i) => (
                  <li key={i}>{typeof mf === 'string' ? mf : (mf.label || mf.field || JSON.stringify(mf))}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="brief-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <label htmlFor="brief-event-name" className="brief-label">Tên sự kiện</label>
              <input
                id="brief-event-name"
                type="text"
                value={brief.eventName || ''}
                onChange={(e) => updateBriefField('eventName', e.target.value)}
                placeholder="Tên chính thức của hội nghị, hội thao, chương trình..."
                className="brief-input"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label htmlFor="brief-event-date" className="brief-label">Ngày diễn ra</label>
                <input
                  id="brief-event-date"
                  type="text"
                  value={brief.eventDate || ''}
                  onChange={(e) => updateBriefField('eventDate', e.target.value)}
                  placeholder="VD: 15/10/2026"
                  className="brief-input"
                />
              </div>
              <div>
                <label htmlFor="brief-location" className="brief-label">Địa điểm</label>
                <input
                  id="brief-location"
                  type="text"
                  value={brief.location || ''}
                  onChange={(e) => updateBriefField('location', e.target.value)}
                  placeholder="Hội trường 1, ĐH TDMU..."
                  className="brief-input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="brief-doc-ref" className="brief-label">Căn cứ công văn</label>
              <input
                id="brief-doc-ref"
                type="text"
                value={brief.documentRef || ''}
                onChange={(e) => updateBriefField('documentRef', e.target.value)}
                placeholder="Số hiệu công văn / kế hoạch căn cứ..."
                className="brief-input"
              />
            </div>

            <div>
              <label htmlFor="brief-organizer" className="brief-label">Đơn vị tổ chức</label>
              <input
                id="brief-organizer"
                type="text"
                value={brief.organizer || ''}
                onChange={(e) => updateBriefField('organizer', e.target.value)}
                placeholder="Công đoàn Trường Đại học Thủ Dầu Một..."
                className="brief-input"
              />
            </div>

            <div>
              <label htmlFor="brief-leaders" className="brief-label">Thành phần / Lãnh đạo tham dự</label>
              <textarea
                id="brief-leaders"
                rows={2}
                value={formatLeadersToText(brief.leaders)}
                onChange={(e) => updateBriefField('leaders', e.target.value)}
                placeholder="Ghi rõ chức danh và họ tên lãnh đạo, đại biểu..."
                className="brief-textarea"
              />
            </div>

            <div>
              <label htmlFor="brief-participants" className="brief-label">Đối tượng &amp; số lượng tham dự</label>
              <input
                id="brief-participants"
                type="text"
                value={brief.participants || ''}
                onChange={(e) => updateBriefField('participants', e.target.value)}
                placeholder="Đoàn viên công đoàn, giảng viên, viên chức..."
                className="brief-input"
              />
            </div>

            <div>
              <label htmlFor="brief-results" className="brief-label">Kết quả / Số liệu chính</label>
              <textarea
                id="brief-results"
                rows={3}
                value={brief.resultsSummary || ''}
                onChange={(e) => updateBriefField('resultsSummary', e.target.value)}
                placeholder="Các con số chính xác, giải thưởng, phần quà, chỉ tiêu đạt được..."
                className="brief-textarea"
              />
            </div>
          </div>
        </div>

        {/* Right column: Editable Timeline + Style Exemplars + Step Navigation */}
        <div className="brief-section">
          <div className="brief-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span className="brief-label" style={{ marginBottom: 0 }}>
                Mốc thời gian hoạt động ({(brief.timeline || []).length})
              </span>
              <button type="button" onClick={addMilestone} className="brief-btn-mini">
                + Thêm mốc
              </button>
            </div>

            {(brief.timeline || []).length === 0 ? (
              <div className="brief-muted-note">
                Chưa có mốc diễn biến. Bấm &quot;+ Thêm mốc&quot; hoặc chạy Bước 1 để hệ thống tự dựng dòng thời gian.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(brief.timeline || []).map((item, idx) => (
                  <div key={item.id || idx} className="brief-timeline-item">
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                      <input
                        type="text"
                        aria-label={`Thời gian mốc ${idx + 1}`}
                        value={item.time || ''}
                        onChange={(e) => updateMilestone(idx, 'time', e.target.value)}
                        placeholder="08:00"
                        className="brief-input"
                        style={{ width: '84px', flexShrink: 0 }}
                      />
                      <input
                        type="text"
                        aria-label={`Giai đoạn mốc ${idx + 1}`}
                        value={item.phase || ''}
                        onChange={(e) => updateMilestone(idx, 'phase', e.target.value)}
                        placeholder="Tên phần hoạt động (Khai mạc, Trao giải...)"
                        className="brief-input"
                        style={{ flex: 1, minWidth: 0 }}
                      />
                      <button
                        type="button"
                        aria-label={`Xóa mốc ${idx + 1}`}
                        onClick={() => removeMilestone(idx)}
                        className="brief-icon-danger"
                        title="Xóa mốc này"
                      >
                        <i className="fa-solid fa-trash-can" aria-hidden="true" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      aria-label={`Chi tiết mốc ${idx + 1}`}
                      value={item.detail || ''}
                      onChange={(e) => updateMilestone(idx, 'detail', e.target.value)}
                      placeholder="Diễn biến chính trong mốc thời gian này..."
                      className="brief-textarea"
                    />

                    {eventPhotos.length > 0 && (
                      <div style={{ marginTop: '8px' }}>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '5px' }}>
                          Gắn ảnh minh chứng vào mốc này:
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                          {eventPhotos.map((ph, pIdx) => {
                            const linked = Array.isArray(item.photoUrls) && item.photoUrls.includes(ph.url);
                            return (
                              <button
                                key={`${ph.url}_${pIdx}`}
                                type="button"
                                onClick={() => toggleMilestonePhoto(idx, ph.url)}
                                className={`brief-photo-pill ${linked ? 'is-linked' : ''}`}
                                title={ph.caption || ph.fileName || `Ảnh ${pIdx + 1}`}
                              >
                                <img width="20" height="20" src={ph.url} alt="" className="brief-photo-pill-thumb" />
                                <span>Ảnh {pIdx + 1}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {Array.isArray(brief.styleExemplars) && brief.styleExemplars.length > 0 && (
            <div className="brief-alert-info">
              <strong>Bài mẫu giọng Công đoàn TDMU đối chiếu ({brief.styleExemplars.length}):</strong>{' '}
              {brief.styleExemplars.map((ex) => ex.title || ex).filter(Boolean).slice(0, 3).join('; ')}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => setActiveStep(1)} className="brief-btn-secondary" style={{ flex: 1 }}>
              Quay lại Bước 1
            </button>
            <button type="button" onClick={() => setActiveStep(3)} className="brief-btn-primary" style={{ flex: 1 }}>
              Tiếp: Chọn Ảnh Minh Chứng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
