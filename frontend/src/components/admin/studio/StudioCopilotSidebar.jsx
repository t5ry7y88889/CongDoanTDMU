import React, { useState } from 'react';

const AGENT_PROFILES = {
  web: {
    name: 'Trợ lý biên tập',
    sub: 'Chỉnh sửa & rà soát bài viết Web',
    icon: 'fa-solid fa-pen-nib',
    accent: '#004A99'
  },
  fb: {
    name: 'Trợ lý Facebook',
    sub: 'Soạn bài & gắn liên kết Fanpage',
    icon: 'fa-brands fa-facebook',
    accent: '#1877F2'
  },
  zalo: {
    name: 'Trợ lý Zalo',
    sub: 'Soạn tin ngắn cho nhóm Công đoàn',
    icon: 'fa-solid fa-comment-dots',
    accent: '#0068FF'
  },
  schedule: {
    name: 'Trợ lý lập lịch',
    sub: 'Điều phối lịch phát hành đa kênh',
    icon: 'fa-solid fa-calendar-check',
    accent: '#0F766E'
  }
};

export default function StudioCopilotSidebar({
  activeChannel,
  effectiveRightWidth,
  rightWidth,
  isResizing,
  rightPinned,
  setRightPinned,
  rightHovered,
  setRightHovered,
  autopilotLoading,
  aiLoading,
  chatMessages,
  setChatMessages,
  fileInputRef,
  folderInputRef,
  attachedFiles,
  eventPhotos,
  handlePickFolderStudio,
  autopilotPrompt,
  setAutopilotPrompt,
  runAutopilot,
  processFiles,
  rollbackNotification,
  clearAllAttachments,
  removeAttachedFile,
  updatePhotoCaption,
  insertPhoto,
  triggerAiVision,
  setFeaturedPhoto,
  removePhoto,
  acceptDiff,
  setActiveDiff,
  editingMsgId,
  editPromptText,
  setEditPromptText,
  cancelEditUserPrompt,
  submitEditUserPrompt,
  navigateUserPromptVersion,
  startEditUserPrompt,
  rollbackToTurn,
  navigateAiResponseVersion,
  regenerateAiResponse,
  showRollbackToast,
  chatBottomRef,
  selectedText,
  clearSelection,
  aiInlineLoading,
  handleAiInlineEdit,
  generateFbWithAi,
  generateZaloWithAi,
  insertArticleLinkToChannel,
  insertDocLinksToChannel,
  insertPhotoLinksToChannel,
  runAi,
  aiPrompt,
  setAiPrompt,
  factCheckReport,
  factCheckLoading,
  onRunFactCheck,
  onApplyFactFix,
  onClearFactReport
}) {
  const currentAgent = AGENT_PROFILES[activeChannel] || AGENT_PROFILES.web;
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [quickChipsOpen, setQuickChipsOpen] = useState(false);
  const totalAttachments = attachedFiles.length + eventPhotos.length;

  return (
    <aside
      aria-label="Trợ lý biên tập AI"
      onMouseEnter={() => setRightHovered(true)}
      onMouseLeave={() => setRightHovered(false)}
      style={{
        width: `${effectiveRightWidth}px`,
        background: '#FFF',
        borderLeft: '1px solid #E2E8F0',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: isResizing ? 'none' : 'width 0.2s ease',
        flexShrink: 0,
        zIndex: rightPinned ? 10 : 30,
        boxShadow: !rightPinned && rightHovered ? '-6px 0 20px rgba(0,0,0,0.08)' : 'none'
      }}
    >
      {!rightPinned && !rightHovered ? (
        <div style={{ width: '48px', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 0', gap: '14px', background: '#F8FAFC' }}>
          <div style={{ width: '30px', height: '30px', borderRadius: '6px', background: '#004A99', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
            <i className={currentAgent.icon} aria-hidden="true" />
          </div>
          <button type="button" onClick={() => setRightPinned(true)} aria-label="Ghim mở Trợ lý biên tập" style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '13px' }} title="Ghim mở Trợ lý biên tập">
            <i className="fa-solid fa-thumbtack" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: `${Math.max(280, rightWidth)}px` }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid #E2E8F0', background: currentAgent.accent, color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
              <i className={currentAgent.icon} style={{ color: '#93C5FD', fontSize: '14px', flexShrink: 0 }} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentAgent.name}
                </div>
                <div style={{ fontSize: '10.5px', color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  {(autopilotLoading || aiLoading) && (
                    <span aria-hidden="true" style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#93C5FD', display: 'inline-block' }} />
                  )}
                  <span>{autopilotLoading ? 'Đang tổng hợp bài viết...' : aiLoading ? 'Đang xử lý yêu cầu...' : currentAgent.sub}</span>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              <button
                type="button"
                aria-label="Làm mới hội thoại"
                onClick={() => setChatMessages([{ id: Date.now(), sender: 'ai', text: `${currentAgent.name} sẵn sàng hỗ trợ biên tập.`, ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }])}
                style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: '#E2E8F0', borderRadius: '5px', width: '26px', height: '26px', fontSize: '11px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                title="Làm mới hội thoại"
              >
                <i className="fa-solid fa-arrow-rotate-right" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={rightPinned ? 'Bỏ ghim thanh trợ lý' : 'Ghim thanh trợ lý'}
                aria-pressed={rightPinned}
                onClick={() => setRightPinned(!rightPinned)}
                style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: rightPinned ? '#93C5FD' : '#E2E8F0', borderRadius: '5px', width: '26px', height: '26px', cursor: 'pointer', fontSize: '11px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                title={rightPinned ? 'Bỏ ghim' : 'Ghim thanh trợ lý'}
              >
                <i className="fa-solid fa-thumbtack" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Layer 1b: Grounded Fact-Check Bar (3-way verification against MSSQL + Dossier) */}
          {activeChannel === 'web' && onRunFactCheck && (
            <div style={{ background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', padding: '8px 12px', flexShrink: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#004A99', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                  <span>Kiểm chứng Đúng/Sai</span>
                </span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    disabled={factCheckLoading}
                    onClick={() => onRunFactCheck(false)}
                    style={{ background: '#F7F8FA', border: '1px solid #CBD5E1', color: '#004A99', borderRadius: '5px', padding: '3px 8px', fontSize: '11px', fontWeight: '700', cursor: factCheckLoading ? 'wait' : 'pointer' }}
                    title="Đối chiếu trực tiếp với CSDL TDMU và tài liệu đính kèm"
                  >
                    {factCheckLoading ? 'Đang soát...' : 'Soát CSDL'}
                  </button>
                  <button
                    type="button"
                    disabled={factCheckLoading}
                    onClick={() => onRunFactCheck(true)}
                    style={{ background: '#004A99', border: '1px solid #004A99', color: '#FFFFFF', borderRadius: '5px', padding: '3px 8px', fontSize: '11px', fontWeight: '700', cursor: factCheckLoading ? 'wait' : 'pointer' }}
                    title="Đối chiếu sâu bằng Hybrid RAG + AI"
                  >
                    Soát sâu
                  </button>
                </div>
              </div>

              {factCheckReport && (
                <div style={{ marginTop: '8px', maxHeight: '170px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', padding: '4px 8px', borderRadius: '5px', background: factCheckReport.counts?.contradicted ? '#FEF2F2' : '#F0FDF4', border: `1px solid ${factCheckReport.counts?.contradicted ? '#FECACA' : '#BBF7D0'}` }}>
                    <strong style={{ color: factCheckReport.counts?.contradicted ? '#991B1B' : '#166534' }}>
                      Tin cậy {factCheckReport.trustScore}/100 ({factCheckReport.counts?.contradicted || 0} sai · {factCheckReport.counts?.unsupported || 0} thiếu nguồn)
                    </strong>
                    {onClearFactReport && (
                      <button type="button" aria-label="Đóng bảng kiểm chứng" onClick={onClearFactReport} style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '11px', padding: '0 2px' }}>
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {(factCheckReport.findings || []).map((f) => {
                    const isErr = f.status === 'CONTRADICTED' || f.status === 'OUTDATED';
                    const isWarn = f.status === 'UNSUPPORTED';
                    return (
                      <div key={f.id} style={{ fontSize: '11px', padding: '6px 8px', borderRadius: '5px', background: isErr ? '#FEF2F2' : (isWarn ? '#FFFBEB' : '#F8FAFC'), border: `1px solid ${isErr ? '#FECACA' : (isWarn ? '#FDE68A' : '#E2E8F0')}` }}>
                        <div style={{ fontWeight: '700', color: isErr ? '#991B1B' : (isWarn ? '#92400E' : '#166534') }}>
                          {isErr ? 'Sai lệch' : (isWarn ? 'Thiếu nguồn' : 'Khớp nguồn')}: {f.claim}
                        </div>
                        <div style={{ color: '#334155', marginTop: '2px', lineHeight: 1.4 }}>{f.evidence}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '3px', gap: '6px' }}>
                          <span style={{ fontSize: '10px', color: '#475569' }}>{f.sourceRef}</span>
                          {f.suggestedFix && onApplyFactFix && (
                            <button
                              type="button"
                              onClick={() => onApplyFactFix(f.suggestedFix)}
                              style={{ background: '#004A99', color: '#FFFFFF', border: 'none', borderRadius: '4px', padding: '2px 7px', fontSize: '10px', fontWeight: '700', cursor: 'pointer' }}
                            >
                              Sửa ngay
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Layer 1: Collapsible Source Dossier & Autopilot synthesis drawer */}
          <div style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', flexShrink: 0 }}>
            <button
              type="button"
              aria-expanded={sourcePanelOpen}
              onClick={() => setSourcePanelOpen((v) => !v)}
              style={{
                width: '100%',
                padding: '9px 12px',
                background: 'transparent',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                color: '#0F172A',
                fontSize: '12px',
                fontWeight: '700'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                <i className="fa-solid fa-folder-open" style={{ color: '#004A99' }} aria-hidden="true" />
                <span>Hồ sơ nguồn &amp; Tổng hợp bài</span>
                {totalAttachments > 0 && (
                  <span style={{ background: '#E2E8F0', color: '#0F172A', fontSize: '10.5px', fontWeight: '700', padding: '1px 6px', borderRadius: '4px' }}>
                    {totalAttachments}
                  </span>
                )}
              </span>
              <i className={`fa-solid fa-chevron-${sourcePanelOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', color: '#64748B' }} aria-hidden="true" />
            </button>

            {sourcePanelOpen && (
              <div style={{ padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <button
                    id="btn-upload-files"
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      background: '#FFFFFF',
                      color: '#004A99',
                      border: '1px solid #CBD5E1',
                      borderRadius: '6px',
                      padding: '7px 8px',
                      fontSize: '11.5px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px'
                    }}
                    title="Nạp tệp Word, PDF, Excel hoặc ảnh chụp sự kiện"
                  >
                    <i className="fa-solid fa-file-arrow-up" aria-hidden="true" />
                    <span>Chọn tệp{attachedFiles.length > 0 ? ` (${attachedFiles.length})` : ''}</span>
                  </button>
                  <button
                    id="btn-upload-folder"
                    type="button"
                    onClick={handlePickFolderStudio}
                    style={{
                      background: '#FFFFFF',
                      color: '#0F172A',
                      border: '1px solid #CBD5E1',
                      borderRadius: '6px',
                      padding: '7px 8px',
                      fontSize: '11.5px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px'
                    }}
                    title="Chọn cả thư mục hồ sơ tư liệu"
                  >
                    <i className="fa-solid fa-folder-open" aria-hidden="true" />
                    <span>Chọn thư mục</span>
                  </button>
                </div>

                <label htmlFor="autopilot-custom-direction" style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}>
                  Trọng tâm tổng hợp (tùy chọn)
                </label>
                <textarea
                  id="autopilot-custom-direction"
                  value={autopilotPrompt}
                  onChange={e => setAutopilotPrompt(e.target.value)}
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  rows={2}
                  placeholder="Ghi chú trọng tâm khi tổng hợp (tùy chọn)..."
                  style={{
                    width: '100%',
                    minHeight: '46px',
                    maxHeight: '80px',
                    padding: '6px 9px',
                    border: '1px solid #CBD5E1',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    lineHeight: '1.45',
                    background: '#FFFFFF',
                    resize: 'none',
                    fontFamily: 'inherit',
                    boxSizing: 'border-box',
                    color: '#0F172A'}}
                />

                <button
                  id="btn-autopilot-start"
                  type="button"
                  onClick={() => runAutopilot()}
                  disabled={autopilotLoading}
                  style={{
                    width: '100%',
                    background: autopilotLoading ? '#94A3B8' : '#004A99',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '9px 12px',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: autopilotLoading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px'
                  }}
                  title="Phân tích hồ sơ tư liệu và tổng hợp bài viết hoàn chỉnh"
                >
                  {autopilotLoading ? (
                    <>
                      <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
                      <span>Đang tổng hợp bài viết...</span>
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-file-pen" aria-hidden="true" />
                      <span>Tổng hợp &amp; soạn thảo bài</span>
                    </>
                  )}
                </button>

                {totalAttachments > 0 && (
                  <div style={{ fontSize: '11px', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Đã nạp:</span>
                    <strong style={{ color: '#0F172A' }}>{attachedFiles.length} tệp</strong>
                    <span>·</span>
                    <strong style={{ color: '#0F172A' }}>{eventPhotos.length} ảnh</strong>
                  </div>
                )}
              </div>
            )}

            <input ref={fileInputRef} type="file" multiple accept="image/*,.docx,.doc,.pdf,.xlsx,.pptx,.txt" style={{ display: 'none' }} onChange={e => processFiles(e.target.files, true)} />
            <input
              ref={(el) => {
                folderInputRef.current = el;
                if (el) {
                  try {
                    el.setAttribute('webkitdirectory', '');
                    el.setAttribute('directory', '');
                    el.setAttribute('mozdirectory', '');
                    el.webkitdirectory = true;
                  } catch {}
                }
              }}
              type="file"
              multiple
              style={{ display: 'none' }}
              onChange={e => processFiles(e.target.files, true)}
            />
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {rollbackNotification && (() => {
              const isErr = /lỗi|thất bại|không thể|thiếu|chưa/i.test(rollbackNotification);
              return (
                <div style={{ background: isErr ? '#FEF2F2' : '#F7F8FA', color: isErr ? '#B91C1C' : '#004A99', border: isErr ? '1px solid #FECACA' : '1px solid #CBD5E1', borderRadius: '6px', padding: '6px 10px', fontSize: '11px', fontWeight: '700', textAlign: 'center' }}>
                  {rollbackNotification}
                </div>
              );
            })()}
            {chatMessages.map(msg => {
              if (msg.type === 'dossier') {
                return (
                  <div key={msg.id} style={{ background: '#FFF', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '10px 12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', borderBottom: '1px solid #E2E8F0', paddingBottom: '6px' }}>
                      <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#004A99', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="fa-solid fa-folder-open" style={{ color: '#004A99' }} />
                        <span>Hồ sơ tư liệu ({attachedFiles.length} tệp · {eventPhotos.length} ảnh)</span>
                      </div>
                      {attachedFiles.length > 0 && (
                        <button onClick={clearAllAttachments} style={{ background: '#FFF1F2', color: '#E11D48', border: '1px solid #FECDD3', borderRadius: '4px', padding: '3px 8px', fontSize: '10px', fontWeight: '700', cursor: 'pointer' }} title="Xóa toàn bộ hồ sơ đã nạp">
                          Xóa hết hồ sơ
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: eventPhotos.length > 0 ? '8px' : '0' }}>
                      {attachedFiles.filter(f => f.type !== 'image').length === 0 && eventPhotos.length === 0 ? (
                        <div style={{ fontSize: '11px', color: '#94A3B8', textAlign: 'center', padding: '10px 0', lineHeight: '1.5' }}>
                          Chưa có tài liệu. Bấm <strong>&quot;Nạp tài liệu &amp; ảnh sự kiện&quot;</strong> ở trên hoặc kéo thả tệp vào đây.
                        </div>
                      ) : attachedFiles.filter(f => f.type !== 'image').map((f, fi) => (
                        <div key={fi} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '4px', padding: '4px 8px', fontSize: '10.5px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                            <span style={{ background: f.name.endsWith('.xlsx') ? '#16A34A' : f.name.endsWith('.pdf') ? '#DC2626' : f.name.endsWith('.pptx') ? '#EA580C' : '#004A99', color: 'white', fontSize: '8px', fontWeight: '900', padding: '1px 4px', borderRadius: '2px' }}>
                              {f.name.split('.').pop().toUpperCase()}
                            </span>
                            <span style={{ color: '#1E293B', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }} title={f.name}>{f.name}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '9.5px', color: '#15803D', fontWeight: '700' }}>Sẵn sàng</span>
                            <button type="button" aria-label={`Xóa tệp ${f.name}`} onClick={() => removeAttachedFile(f.name)} style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '11px', padding: '2px 4px', lineHeight: '1' }} title="Xóa tệp này khỏi hồ sơ">
                              <i className="fa-solid fa-xmark" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    {eventPhotos.length > 0 && (
                      <div>
                        <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748B', marginBottom: '5px' }}>ẢNH SỰ KIỆN SẴN SÀNG CHÈN:</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px' }}>
                          {eventPhotos.map((p, pidx) => (
                            <div key={pidx} style={{ border: p.isFeatured ? '1.5px solid #004A99' : p.visionError ? '1px solid #FCA5A5' : '1px solid #E2E8F0', borderRadius: '6px', overflow: 'hidden', background: '#FFF', position: 'relative' }}>
                              <div style={{ position: 'relative' }}>
                                <img width="400" height="64" src={p.url} alt={p.caption} style={{ width: '100%', height: '64px', objectFit: 'cover', display: 'block' }} />
                                {p.isAnalyzingVision && (
                                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(2,132,199,0.78)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'white', gap: '2px', fontSize: '8.5px', fontWeight: '800' }}>
                                    <i className="fa-solid fa-eye fa-bounce" style={{ fontSize: '13px' }} />
                                    <span>AI Vision đang xem...</span>
                                  </div>
                                )}
                              </div>
                              <div style={{ padding: '2px 3px' }}>
                                <input
                                  type="text"
                                  aria-label={`Chú thích ảnh sự kiện ${pidx + 1}`}
                                  value={p.caption || ''}
                                  onChange={e => updatePhotoCaption(pidx, e.target.value)}
                                  style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    border: '1px solid #E2E8F0',
                                    borderRadius: '3px',
                                    padding: '2px 4px',
                                    fontSize: '8.5px',
                                    fontWeight: '600',
                                    color: '#1E293B',
                                    background: '#F8FAFC'
                                  }}
                                  title="Bấm để chỉnh sửa tiêu đề chú thích ảnh"
                                  placeholder="AI Vision đang đặt tiêu đề..."
                                />
                                {p.visionError && (
                                  <div style={{ fontSize: '8px', color: '#DC2626', fontWeight: '700', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.visionError}>
                                    {p.visionError}
                                  </div>
                                )}
                              </div>
                              <div style={{ display: 'flex', gap: '2px', padding: '2px 4px', background: '#F8FAFC', borderTop: '1px solid #F1F5F9' }}>
                                <button type="button" onClick={() => insertPhoto(p.url, p.caption)} style={{ flex: 1, background: '#F7F8FA', color: '#004A99', border: 'none', borderRadius: '3px', fontSize: '8.5px', fontWeight: '700', padding: '2px', cursor: 'pointer' }} title="Chèn vào CKEditor 5">+ Chèn</button>
                                <button type="button" onClick={() => triggerAiVision(pidx)} disabled={p.isAnalyzingVision} style={{ background: '#F0FDF4', color: '#15803D', border: '1px solid #BBF7D0', borderRadius: '3px', fontSize: '8.5px', fontWeight: '700', padding: '2px 4px', cursor: 'pointer' }} title="Đặt lại chú thích bằng AI">Mô tả</button>
                                <button type="button" aria-label={p.isFeatured ? 'Đang là ảnh đại diện' : 'Đặt làm ảnh đại diện'} onClick={() => setFeaturedPhoto(pidx)} style={{ background: p.isFeatured ? '#004A99' : '#F1F5F9', color: p.isFeatured ? 'white' : '#475569', border: 'none', borderRadius: '3px', fontSize: '8.5px', fontWeight: '700', padding: '2px 5px', cursor: 'pointer' }} title={p.isFeatured ? 'Ảnh đại diện' : 'Đặt làm ảnh đại diện'}>
                                  <i className="fa-solid fa-bookmark" aria-hidden="true" />
                                </button>
                                <button type="button" aria-label="Xóa ảnh khỏi hồ sơ" onClick={() => removePhoto(pidx)} style={{ background: '#FFF1F2', color: '#B91C1C', border: 'none', borderRadius: '3px', fontSize: '8.5px', fontWeight: '700', padding: '2px 5px', cursor: 'pointer' }} title="Xóa ảnh này khỏi hồ sơ">
                                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                                </button>
                              </div>
                              {p.isFeatured && <span style={{ position: 'absolute', top: '2px', left: '2px', background: '#004A99', color: 'white', fontSize: '7px', fontWeight: '800', padding: '1px 3px', borderRadius: '2px' }}>Đại diện</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              if (msg.type === 'progress') {
                return (
                  <div key={msg.id} style={{ background: '#0F172A', color: 'white', borderRadius: '8px', padding: '10px 12px', fontSize: '11px', lineHeight: '1.6', boxShadow: '0 4px 16px rgba(0,0,0,0.2)' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#38BDF8', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-pen-nib" />
                      <span>{msg.title || 'Tiến độ xử lý AI'}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      {msg.steps.map((st, si) => (
                        <div key={si} style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          {st.status === 'running' ? (
                            <i className="fa-solid fa-circle-notch fa-spin" style={{ color: '#38BDF8', fontSize: '10px' }} />
                          ) : st.status === 'done' ? (
                            <i className="fa-solid fa-circle-check" style={{ color: '#34D399', fontSize: '10px' }} />
                          ) : (
                            <i className="fa-solid fa-circle-xmark" style={{ color: '#F87171', fontSize: '10px' }} />
                          )}
                          <span style={{ color: st.status === 'running' ? '#38BDF8' : st.status === 'done' ? '#E2E8F0' : '#F87171' }}>
                            {st.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              if (msg.type === 'diff') {
                return (
                  <div key={msg.id} style={{ background: '#FFF', border: '1.5px solid #38BDF8', borderRadius: '8px', padding: '10px 12px', boxShadow: '0 4px 12px rgba(56,189,248,0.15)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#004A99', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <i className="fa-solid fa-code-compare" />
                        <span>So sánh thay đổi ({msg.isSelection ? 'Đoạn bôi đen' : 'Toàn bài'})</span>
                      </div>
                    </div>
                    <div style={{ fontSize: '9.5px', color: '#64748B', marginBottom: '6px' }}>
                      <span style={{ color: '#DC2626', fontWeight: '700' }}>Đỏ: Đã xóa</span> • <span style={{ color: '#15803D', fontWeight: '700' }}>Xanh: Viết mới</span>
                    </div>
                    <div style={{ background: '#F8FAFC', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E2E8F0', fontSize: '11.5px', lineHeight: '1.6', maxHeight: '160px', overflowY: 'auto', marginBottom: '8px' }}>
                      {msg.diffParts.map((part, pi) => {
                        if (part.added) return <ins key={pi} style={{ background: '#DCFCE7', color: '#15803D', textDecoration: 'none', fontWeight: '600', padding: '1px 2px', borderRadius: '2px' }}>{part.value}</ins>;
                        if (part.removed) return <del key={pi} style={{ background: '#FEE2E2', color: '#B91C1C', padding: '1px 2px', borderRadius: '2px' }}>{part.value}</del>;
                        return <span key={pi}>{part.value}</span>;
                      })}
                    </div>
                    {msg.isAccepted ? (
                      <div style={{ background: '#DCFCE7', color: '#15803D', padding: '6px 10px', borderRadius: '5px', fontSize: '11px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="fa-solid fa-circle-check" /> Đã áp dụng vào bài viết
                      </div>
                    ) : msg.isDiscarded ? (
                      <div style={{ background: '#F1F5F9', color: '#64748B', padding: '6px 10px', borderRadius: '5px', fontSize: '11px', fontWeight: '700' }}>
                        Đã bỏ qua thay đổi
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button onClick={() => acceptDiff(msg)} style={{ flex: 1, background: '#16A34A', color: 'white', border: 'none', borderRadius: '5px', padding: '6px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>Chấp nhận áp dụng</button>
                        <button onClick={() => { setChatMessages(prev => prev.map(m => m.id === msg.id ? { ...m, isDiscarded: true } : m)); setActiveDiff(null); }} style={{ background: '#FFF', color: '#64748B', border: '1px solid #CBD5E1', borderRadius: '5px', padding: '6px 10px', fontSize: '11px', cursor: 'pointer' }}>Bỏ qua</button>
                      </div>
                    )}
                  </div>
                );
              }

              if (msg.sender === 'user') {
                if (editingMsgId === msg.id) {
                  return (
                    <div key={msg.id} style={{ alignSelf: 'flex-end', width: '94%', background: '#F8FAFC', border: '1.5px solid #004A99', borderRadius: '10px', padding: '10px 12px', boxShadow: '0 4px 12px rgba(2,132,199,0.15)' }}>
                      <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#004A99', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <i className="fa-solid fa-pen-to-square" />
                          <span>Chỉnh sửa câu lệnh</span>
                        </div>
                        <span style={{ fontSize: '9px', color: '#64748B' }}>Nhánh mới sẽ được tạo</span>
                      </div>
                      <textarea
                        aria-label="Chỉnh sửa nội dung câu lệnh"
                        value={editPromptText}
                        onChange={e => setEditPromptText(e.target.value)}
                        rows={3}
                        style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '8px', fontSize: '12px',  resize: 'vertical', fontFamily: 'inherit' }}
                        autoFocus
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '8px' }}>
                        <button onClick={cancelEditUserPrompt} style={{ background: '#FFF', border: '1px solid #CBD5E1', borderRadius: '4px', padding: '4px 10px', fontSize: '11px', color: '#64748B', cursor: 'pointer', fontWeight: '600' }}>Hủy</button>
                        <button onClick={() => submitEditUserPrompt(msg.id)} style={{ background: '#004A99', border: 'none', borderRadius: '4px', padding: '4px 12px', fontSize: '11px', color: '#FFF', cursor: 'pointer', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <i className="fa-solid fa-paper-plane" /> Lưu &amp; Chạy lại
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} style={{ alignSelf: 'flex-end', maxWidth: '92%', background: '#004A99', color: '#FFF', padding: '9px 12px', borderRadius: '12px 12px 2px 12px', fontSize: '11.5px', lineHeight: '1.5', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px' }}>
                      {msg.scope ? <div style={{ fontSize: '9.5px', color: '#CBD5E1' }}>{msg.scope}</div> : <div />}

                      {msg.versions && msg.versions.length > 1 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(255,255,255,0.18)', borderRadius: '10px', padding: '1px 6px', fontSize: '9px' }}>
                          <button type="button" aria-label="Phiên bản lệnh trước" onClick={() => navigateUserPromptVersion(msg.id, -1)} disabled={(msg.versionIndex || 0) === 0} style={{ background: 'none', border: 'none', color: '#FFF', opacity: (msg.versionIndex || 0) === 0 ? 0.3 : 1, cursor: (msg.versionIndex || 0) === 0 ? 'not-allowed' : 'pointer', padding: '0 2px' }} title="Phiên bản lệnh trước">
                            <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                          </button>
                          <span style={{ fontWeight: '700' }}>{(msg.versionIndex || 0) + 1} / {msg.versions.length}</span>
                          <button type="button" aria-label="Phiên bản lệnh sau" onClick={() => navigateUserPromptVersion(msg.id, 1)} disabled={(msg.versionIndex || 0) === msg.versions.length - 1} style={{ background: 'none', border: 'none', color: '#FFF', opacity: (msg.versionIndex || 0) === msg.versions.length - 1 ? 0.3 : 1, cursor: (msg.versionIndex || 0) === msg.versions.length - 1 ? 'not-allowed' : 'pointer', padding: '0 2px' }} title="Phiên bản lệnh sau">
                            <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.12)', fontSize: '9.5px', color: '#CBD5E1' }}>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => startEditUserPrompt(msg)} style={{ background: 'none', border: 'none', color: '#CBD5E1', cursor: 'pointer', padding: 0, fontSize: '10px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Chỉnh sửa lệnh này">
                          <i className="fa-solid fa-pen" /> Sửa
                        </button>
                        <button onClick={() => rollbackToTurn(msg.id)} style={{ background: 'none', border: 'none', color: '#CBD5E1', cursor: 'pointer', padding: 0, fontSize: '10px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Rollback cuộc trò chuyện và Canvas về lượt này">
                          <i className="fa-solid fa-clock-rotate-left" /> Rollback
                        </button>
                      </div>
                      <div>{msg.ts}</div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} style={{ alignSelf: 'flex-start', maxWidth: '92%', background: '#F1F5F9', color: '#0F172A', padding: '9px 12px', borderRadius: '12px 12px 12px 2px', fontSize: '11.5px', lineHeight: '1.5', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
                      {msg.toolCalls.map((tc, tci) => (
                        <div key={tci} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '6px', padding: '5px 8px', fontSize: '10.5px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                            {tc.status === 'running' ? (
                              <i className="fa-solid fa-gear fa-spin" style={{ color: '#004A99', fontSize: '10px' }} />
                            ) : (
                              <i className="fa-solid fa-circle-check" style={{ color: '#16A34A', fontSize: '10px' }} />
                            )}
                            <span style={{ fontWeight: '600', color: tc.status === 'running' ? '#004A99' : '#1E293B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {tc.statusText || tc.toolName}
                            </span>
                          </div>
                          {tc.result?.action === 'export_ready' && (
                            <a href={tc.result.downloadUrl} download style={{ background: tc.result.format === 'docx' ? '#15803D' : '#DC2626', color: 'white', padding: '2px 8px', borderRadius: '4px', textDecoration: 'none', fontSize: '10px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                              <i className={tc.result.format === 'docx' ? 'fa-solid fa-file-word' : 'fa-solid fa-file-pdf'} /> Tải {tc.result.format.toUpperCase()}
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid #E2E8F0', fontSize: '9.5px', color: '#64748B' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {msg.versions && msg.versions.length > 1 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '3px', background: '#E2E8F0', borderRadius: '10px', padding: '1px 5px', fontSize: '8.5px', color: '#334155' }}>
                          <button type="button" aria-label="Câu trả lời trước" onClick={() => navigateAiResponseVersion(msg.id, -1)} disabled={(msg.versionIndex || 0) === 0} style={{ background: 'none', border: 'none', color: '#334155', opacity: (msg.versionIndex || 0) === 0 ? 0.3 : 1, cursor: (msg.versionIndex || 0) === 0 ? 'not-allowed' : 'pointer', padding: '0 2px' }} title="Câu trả lời trước">
                            <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                          </button>
                          <span style={{ fontWeight: '700' }}>{(msg.versionIndex || 0) + 1} / {msg.versions.length}</span>
                          <button type="button" aria-label="Câu trả lời sau" onClick={() => navigateAiResponseVersion(msg.id, 1)} disabled={(msg.versionIndex || 0) === msg.versions.length - 1} style={{ background: 'none', border: 'none', color: '#334155', opacity: (msg.versionIndex || 0) === msg.versions.length - 1 ? 0.3 : 1, cursor: (msg.versionIndex || 0) === msg.versions.length - 1 ? 'not-allowed' : 'pointer', padding: '0 2px' }} title="Câu trả lời sau">
                            <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                          </button>
                        </div>
                      )}

                      <button onClick={() => regenerateAiResponse(msg.id)} disabled={aiLoading} style={{ background: 'none', border: 'none', color: '#004A99', cursor: 'pointer', padding: 0, fontSize: '10px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Tạo lại câu trả lời khác cho lệnh này">
                        <i className="fa-solid fa-rotate-right" /> Tạo lại
                      </button>

                      <button type="button" aria-label="Sao chép nội dung trả lời" onClick={() => { navigator.clipboard.writeText(msg.text); showRollbackToast('Đã sao chép nội dung.'); }} style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '0 3px', fontSize: '10px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Sao chép nội dung">
                        <i className="fa-regular fa-copy" aria-hidden="true" />
                      </button>

                      <button onClick={() => rollbackToTurn(msg.id)} style={{ background: '#F7F8FA', border: '1px solid #E2E8F0', color: '#004A99', borderRadius: '4px', padding: '2px 7px', fontSize: '9.5px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }} title="Hoàn tác toàn bộ thay đổi do AI thực hiện ở lượt này và quay lại trước đó">
                        <i className="fa-solid fa-clock-rotate-left" /> Hoàn tác
                      </button>
                    </div>
                    <div>{msg.ts}</div>
                  </div>
                </div>
              );
            })}
            {aiLoading && (
              <div style={{ alignSelf: 'flex-start', background: '#F1F5F9', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', color: '#64748B' }}>
                <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '5px' }} />Đang phân tích &amp; xử lý...
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          <div style={{ borderTop: '1px solid #E2E8F0', background: '#FAFAFA', flexShrink: 0 }}>
            {selectedText ? (
              <div style={{ padding: '10px 12px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ background: '#004A99', color: 'white', fontWeight: '800', padding: '2px 6px', borderRadius: '4px', fontSize: '9.5px' }}>TRỢ LÝ BIÊN TẬP</span>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#004A99' }}>Biên tập nhanh đoạn chọn</span>
                    <span style={{ color: '#475569', fontSize: '10px' }}>({selectedText.length} ký tự)</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Bỏ chọn đoạn văn bản"
                    onClick={clearSelection}
                    style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold', padding: '2px 6px' }}
                    title="Bỏ chọn"
                  >
                    <i className="fa-solid fa-xmark" aria-hidden="true" />
                  </button>
                </div>

                <div style={{ fontSize: '11px', color: '#334155', fontStyle: 'italic', background: '#FFFFFF', padding: '6px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', marginBottom: '8px', maxHeight: '48px', overflowY: 'auto', lineHeight: '1.4' }}>
                  &quot;{selectedText}&quot;
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  {[
                    { label: 'Sửa tự nhiên', prompt: 'Viết lại đoạn văn này tự nhiên, hấp dẫn, giữ nguyên ý nghĩa cốt lõi' },
                    { label: 'Rút gọn súc tích', prompt: 'Rút ngắn đoạn này còn 1-2 câu thật súc tích, giữ các số liệu và thông tin quan trọng' },
                    { label: 'Chuẩn trang trọng', prompt: 'Biên tập lại đoạn này theo văn phong báo chí hành chính trang trọng của Công đoàn' },
                    { label: 'Sửa chính tả & câu', prompt: 'Sửa toàn bộ lỗi chính tả, ngữ pháp và trau chuốt câu từ mượt mà' },
                    { label: 'Nhấn mạnh khí thế', prompt: 'Diễn đạt lại đoạn này nhấn mạnh tinh thần nhiệt huyết, đoàn kết và lan tỏa', span: true }
                  ].map(chip => (
                    <button
                      key={chip.label}
                      disabled={aiInlineLoading}
                      onClick={() => handleAiInlineEdit(selectedText, chip.prompt)}
                      style={{
                        gridColumn: chip.span ? 'span 2' : 'auto',
                        background: aiInlineLoading ? '#F1F5F9' : '#FFFFFF',
                        border: '1px solid #CBD5E1',
                        borderRadius: '8px',
                        padding: '6px 8px',
                        fontSize: '11px',
                        color: aiInlineLoading ? '#94A3B8' : '#1E40AF',
                        cursor: aiInlineLoading ? 'wait' : 'pointer',
                        fontWeight: '700',
                        textAlign: 'center',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={e => { if (!aiInlineLoading) { e.currentTarget.style.background = '#004A99'; e.currentTarget.style.color = '#FFF'; } }}
                      onMouseLeave={e => { if (!aiInlineLoading) { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.color = '#1E40AF'; } }}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {aiInlineLoading && (
                  <div style={{ marginTop: '8px', textAlign: 'center', fontSize: '11px', color: '#004A99', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-spinner fa-spin" /> Đang sửa bằng Trợ lý AI...
                  </div>
                )}
              </div>
            ) : quickChipsOpen ? (
              <div style={{ padding: '8px 10px', background: '#F8FAFC', display: 'flex', flexWrap: 'wrap', gap: '5px', borderBottom: '1px solid #E2E8F0' }}>
                {activeChannel === 'fb' && [
                  { icon: 'fa-pen-nib', label: 'Soạn Caption', action: () => generateFbWithAi() },
                  { icon: 'fa-link', label: 'Chèn Link Bài', action: () => insertArticleLinkToChannel('fb') },
                  { icon: 'fa-paperclip', label: 'Link Tài Liệu', action: () => insertDocLinksToChannel('fb') },
                  { icon: 'fa-hashtag', label: 'Thêm Hashtags', action: () => runAi('Thêm các hashtag nhận diện Công đoàn TDMU') },
                  { icon: 'fa-images', label: 'Link Album Ảnh', action: () => insertPhotoLinksToChannel() }
                ].map(chip => (
                  <button key={chip.label} type="button" onClick={() => { setQuickChipsOpen(false); chip.action(); }} style={{ background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', color: '#1E293B', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <i className={`fa-solid ${chip.icon}`} style={{ color: '#1877F2' }} aria-hidden="true" /> {chip.label}
                  </button>
                ))}

                {activeChannel === 'zalo' && [
                  { icon: 'fa-bullhorn', label: 'Soạn Tin Nhóm', action: () => generateZaloWithAi() },
                  { icon: 'fa-list-check', label: 'Tóm tắt 3 ý chính', action: () => runAi('Tóm tắt 3 ý chính súc tích nhất từ bài báo cho Zalo') },
                  { icon: 'fa-paperclip', label: 'Chèn Link Tài Liệu', action: () => insertDocLinksToChannel('zalo') },
                  { icon: 'fa-link', label: 'Chèn Link Bài', action: () => insertArticleLinkToChannel('zalo') }
                ].map(chip => (
                  <button key={chip.label} type="button" onClick={() => { setQuickChipsOpen(false); chip.action(); }} style={{ background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', color: '#1E293B', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <i className={`fa-solid ${chip.icon}`} style={{ color: '#0068FF' }} aria-hidden="true" /> {chip.label}
                  </button>
                ))}

                {(activeChannel === 'web' || activeChannel === 'schedule') && [
                  { icon: 'fa-shield-halved', label: 'Kiểm chứng Đúng/Sai', action: () => runAi('Hãy gọi verify_article_facts kiểm chứng toàn bộ tên cán bộ, chức vụ, địa chỉ và số liệu trong bài viết') },
                  { icon: 'fa-quote-left', label: 'Chèn hộp trích dẫn', action: () => runAi('Tra chức vụ chính xác từ CSDL TDMU và chèn 1 khối hộp trích dẫn phát biểu nổi bật vào bài bằng insert_design_block') },
                  { icon: 'fa-rectangle-list', label: 'Chèn hộp chính sách', action: () => runAi('Tóm tắt đối tượng, thời hạn và đầu mối liên hệ thành 1 khối policy_box chèn vào bài viết') },
                  { icon: 'fa-table', label: 'Chèn bảng từ Excel', action: () => runAi('Đọc dữ liệu kinh phí hoặc số liệu từ file đính kèm và chèn bảng chuẩn vào bài bằng insert_design_block') }
                ].map(chip => (
                  <button key={chip.label} type="button" onClick={() => { setQuickChipsOpen(false); chip.action(); }} style={{ background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', color: '#1E293B', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <i className={`fa-solid ${chip.icon}`} style={{ color: '#004A99' }} aria-hidden="true" /> {chip.label}
                  </button>
                ))}
              </div>
            ) : null}

            <div style={{ padding: '10px 12px', background: '#FFFFFF', borderTop: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label htmlFor="ai-prompt-input" style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}>
                Chỉ đạo biên tập
              </label>
              <textarea
                id="ai-prompt-input"
                value={aiPrompt}
                rows={3}
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                autoComplete="off"
                onChange={e => setAiPrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    runAi();
                  }
                }}
                placeholder={
                  selectedText
                    ? 'Nhập yêu cầu chỉnh sửa đoạn văn đang bôi đen...'
                    : activeChannel === 'fb'
                      ? 'Nhập yêu cầu biên tập bài Facebook...'
                      : activeChannel === 'zalo'
                        ? 'Nhập yêu cầu soạn bản tin Zalo...'
                        : 'Nhập chỉ đạo biên tập (Enter gửi, Shift+Enter xuống dòng)...'
                }
                style={{
                  width: '100%',
                  minHeight: '68px',
                  maxHeight: '160px',
                  padding: '9px 11px',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  fontSize: '12.5px',
                  lineHeight: '1.5', 
                  background: '#F8FAFC',
                  color: '#0F172A',
                  resize: 'vertical',
                  fontFamily: 'inherit',
                  boxSizing: 'border-box',
                  transition: 'border-color 0.15s, background-color 0.15s'
                }}
                onFocus={e => {
                  e.target.style.borderColor = '#004A99';
                  e.target.style.background = '#FFFFFF';
                }}
                onBlur={e => {
                  e.target.style.borderColor = '#CBD5E1';
                  e.target.style.background = '#F8FAFC';
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <button
                  type="button"
                  id="btn-toggle-ai-prompts"
                  aria-expanded={quickChipsOpen}
                  onClick={() => setQuickChipsOpen((v) => !v)}
                  style={{
                    background: quickChipsOpen ? '#F7F8FA' : '#F8FAFC',
                    color: quickChipsOpen ? '#004A99' : '#475569',
                    border: '1px solid #CBD5E1',
                    borderRadius: '6px',
                    padding: '5px 9px',
                    fontSize: '11px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <i className="fa-solid fa-sliders" aria-hidden="true" />
                  <span>Gợi ý lệnh</span>
                  <i className={`fa-solid fa-chevron-${quickChipsOpen ? 'up' : 'down'}`} style={{ fontSize: '9px' }} aria-hidden="true" />
                </button>
                <button
                  id="ai-send-btn"
                  type="button"
                  onClick={() => runAi()}
                  disabled={aiLoading}
                  style={{
                    background: aiLoading ? '#94A3B8' : '#004A99',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '7px 14px',
                    fontSize: '12px',
                    fontWeight: '700',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    cursor: aiLoading ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  title="Gửi chỉ đạo cho Trợ lý biên tập"
                >
                  {aiLoading ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                      <span>Đang xử lý...</span>
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                      <span>Gửi chỉ đạo</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
