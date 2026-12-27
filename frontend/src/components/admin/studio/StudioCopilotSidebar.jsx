import React, { useState } from 'react';
import StudioEditorialBriefPanel from './StudioEditorialBriefPanel';

const AGENT_PROFILES = {
  web: {
    name: 'Trợ lý biên tập',
    sub: 'Chỉnh sửa & rà soát bài viết Web',
    icon: 'fa-solid fa-pen-nib',
    accent: '#0D3B6E'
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
  movePhoto,
  togglePhotoSelected,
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
  onClearFactReport,
  editorialBrief,
  setEditorialBrief,
  onAddCircularSource,
  onAppendPhotos,
  onGenerateFromBrief,
  onRunPassageAudit,
  passageAuditLoading,
  onOpenAiSettings,
  geminiKey,
  groqKey,
  cfAccountId,
  cfApiToken,
  falKey
}) {
  const currentAgent = AGENT_PROFILES[activeChannel] || AGENT_PROFILES.web;
  const [copilotTab, setCopilotTab] = useState('chat');
  const [workflowStep, setWorkflowStep] = useState(1);
  const [workflowPhotoTool, setWorkflowPhotoTool] = useState(null);
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [quickChipsOpen, setQuickChipsOpen] = useState(true);
  const totalAttachments = attachedFiles.length + eventPhotos.length;

  const openWorkflowPhotoTool = (toolName) => {
    setWorkflowStep(3);
    setWorkflowPhotoTool(toolName);
    setCopilotTab('workflow');
  };

  const handleQuickAuditClick = () => {
    if (selectedText && onRunPassageAudit) {
      onRunPassageAudit(selectedText);
      return;
    }
    runAi('Chỗ này có sao không? Hãy kiểm tra độ chính xác sự thật, chính tả và văn phong Công đoàn TDMU trên bài viết hiện tại, không ghi đè toàn bài.');
  };

  return (
    <aside
      aria-label="Trợ lý biên tập AI"
      onMouseEnter={() => setRightHovered(true)}
      onMouseLeave={() => setRightHovered(false)}
      style={{
        width: `${effectiveRightWidth}px`,
        background: '#FFF',
        borderLeft: '1px solid #E2E7EE',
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
          <div style={{ width: '30px', height: '30px', borderRadius: '6px', background: '#0D3B6E', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
            <i className={currentAgent.icon} aria-hidden="true" />
          </div>
          <button type="button" onClick={() => setRightPinned(true)} aria-label="Ghim mở Trợ lý biên tập" style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '13px' }} title="Ghim mở Trợ lý biên tập">
            <i className="fa-solid fa-thumbtack" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: `${Math.max(280, rightWidth)}px` }}>
          {/* Header */}
          <div style={{ padding: '10px 14px', borderBottom: '1px solid #E2E7EE', background: currentAgent.accent, color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
              <i className={currentAgent.icon} style={{ color: '#A5C9F2', fontSize: '14px', flexShrink: 0 }} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentAgent.name}
                </div>
                <div style={{ fontSize: '12px', color: '#CBD5E1', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  {(autopilotLoading || aiLoading || passageAuditLoading) && (
                    <span aria-hidden="true" style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#A5C9F2', display: 'inline-block' }} />
                  )}
                  <span>
                    {autopilotLoading
                      ? 'Đang tổng hợp bài viết...'
                      : passageAuditLoading
                        ? 'Đang soát đoạn văn bản...'
                        : aiLoading
                          ? 'Đang xử lý yêu cầu...'
                          : currentAgent.sub}
                  </span>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              <button
                type="button"
                aria-label="Làm mới hội thoại"
                onClick={() => setChatMessages([{ id: Date.now(), sender: 'ai', isWelcome: true, text: `${currentAgent.name} sẵn sàng hỗ trợ biên tập.`, ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }])}
                style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: '#E2E7EE', borderRadius: '5px', width: '26px', height: '26px', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                title="Làm mới hội thoại"
              >
                <i className="fa-solid fa-arrow-rotate-right" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={rightPinned ? 'Bỏ ghim thanh trợ lý' : 'Ghim thanh trợ lý'}
                aria-pressed={rightPinned}
                onClick={() => setRightPinned(!rightPinned)}
                style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: rightPinned ? '#A5C9F2' : '#E2E7EE', borderRadius: '5px', width: '26px', height: '26px', cursor: 'pointer', fontSize: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                title={rightPinned ? 'Bỏ ghim' : 'Ghim thanh trợ lý'}
              >
                <i className="fa-solid fa-thumbtack" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 2-Tab Underline Switch: Trợ lý Biên tập AI vs Quy trình Công văn */}
          <div className="copilot-tab-bar" role="tablist" aria-label="Chế độ thanh trợ lý">
            <button
              type="button"
              role="tab"
              aria-selected={copilotTab === 'chat'}
              onClick={() => setCopilotTab('chat')}
              className={`copilot-tab-btn ${copilotTab === 'chat' ? 'is-active' : ''}`}
            >
              <i className="fa-solid fa-comments" aria-hidden="true" />
              <span>Trợ lý Biên tập AI</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={copilotTab === 'workflow'}
              onClick={() => {
                setWorkflowPhotoTool(null);
                setCopilotTab('workflow');
              }}
              className={`copilot-tab-btn ${copilotTab === 'workflow' ? 'is-active' : ''}`}
            >
              <i className="fa-solid fa-file-signature" aria-hidden="true" />
              <span>Quy trình Công văn</span>
              {(editorialBrief?.timeline?.length > 0 || editorialBrief?.eventName) && (
                <span style={{ background: '#0D3B6E', color: '#FFFFFF', fontSize: '12px', fontWeight: '700', padding: '0 5px', borderRadius: '999px' }}>
                  {editorialBrief?.timeline?.length || 1}
                </span>
              )}
            </button>
          </div>

          {/* Always keep hidden file inputs mounted so ref clicks work from either tab */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xlsx,.xls,.pptx,.ppt,.zip,.txt,.csv,image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length) {
                Promise.resolve(processFiles(e.target.files, true)).catch((err) => {
                  console.warn('[StudioCopilot upload]', err?.message || err);
                });
              }
              e.target.value = '';
            }}
          />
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
            onChange={(e) => {
              if (e.target.files?.length) {
                Promise.resolve(processFiles(e.target.files, true)).catch((err) => {
                  console.warn('[StudioCopilot upload]', err?.message || err);
                });
              }
              e.target.value = '';
            }}
          />

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* TAB 2: QUY TRÌNH CÔNG VĂN (4-STEP EDITORIAL BRIEF PANEL) */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {copilotTab === 'workflow' ? (
            <StudioEditorialBriefPanel
              key={`${workflowStep}_${workflowPhotoTool || 'none'}`}
              variant="sidebar"
              attachedFiles={attachedFiles}
              eventPhotos={eventPhotos}
              editorialBrief={editorialBrief}
              setEditorialBrief={setEditorialBrief}
              onAddCircularSource={onAddCircularSource}
              onAppendPhotos={onAppendPhotos}
              onUploadFiles={(files) => processFiles(files, true)}
              onRemoveFile={removeAttachedFile}
              onUpdatePhotoCaption={updatePhotoCaption}
              onMovePhoto={movePhoto}
              onTogglePhotoSelected={togglePhotoSelected}
              onSetFeaturedPhoto={setFeaturedPhoto}
              onRemovePhoto={removePhoto}
              onGenerateFromBrief={(payload) => {
                setCopilotTab('chat');
                onGenerateFromBrief?.(payload);
              }}
              isGenerating={autopilotLoading || aiLoading}
              onOpenAiSettings={onOpenAiSettings}
              showRollbackToast={showRollbackToast}
              geminiKey={geminiKey}
              groqKey={groqKey}
              cfAccountId={cfAccountId}
              cfApiToken={cfApiToken}
              falKey={falKey}
              initialStep={workflowStep}
              initialPhotoTool={workflowPhotoTool}
            />
          ) : (
            <>
              {/* ══════════════════════════════════════════════════════════════ */}
              {/* TAB 1: TRỢ LÝ BIÊN TẬP AI */}
              {/* ══════════════════════════════════════════════════════════════ */}

              {/* Grounded Fact-Check Bar */}
              {activeChannel === 'web' && onRunFactCheck && (
                <div style={{ background: '#FFFFFF', borderBottom: '1px solid #E2E7EE', padding: '8px 12px', flexShrink: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#0D3B6E', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                      <span>Kiểm chứng Đúng/Sai</span>
                    </span>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button
                        type="button"
                        disabled={factCheckLoading}
                        onClick={() => onRunFactCheck(false)}
                        style={{ background: '#F8FAFC', border: '1px solid #CBD3DE', color: '#0D3B6E', borderRadius: '5px', padding: '3px 8px', fontSize: '12px', fontWeight: '700', cursor: factCheckLoading ? 'wait' : 'pointer' }}
                        title="Đối chiếu trực tiếp với CSDL TDMU và tài liệu đính kèm"
                      >
                        {factCheckLoading ? 'Đang soát...' : 'Soát CSDL'}
                      </button>
                      <button
                        type="button"
                        disabled={factCheckLoading}
                        onClick={() => onRunFactCheck(true)}
                        style={{ background: '#0D3B6E', border: '1px solid #0D3B6E', color: '#FFFFFF', borderRadius: '5px', padding: '3px 8px', fontSize: '12px', fontWeight: '700', cursor: factCheckLoading ? 'wait' : 'pointer' }}
                        title="Đối chiếu sâu 5 mức bằng Hybrid RAG + AI"
                      >
                        Soát sâu
                      </button>
                    </div>
                  </div>

                  {factCheckReport && (
                    <div style={{ marginTop: '8px', maxHeight: '170px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', padding: '4px 8px', borderRadius: '5px', background: factCheckReport.counts?.contradicted ? '#FEF2F2' : '#F0FDF4', border: `1px solid ${factCheckReport.counts?.contradicted ? '#FECACA' : '#BBF7D0'}` }}>
                        <strong style={{ color: factCheckReport.counts?.contradicted ? '#991B1B' : '#166534' }}>
                          Tin cậy {factCheckReport.trustScore}/100 ({factCheckReport.counts?.contradicted || 0} sai · {factCheckReport.counts?.unsupported || 0} thiếu nguồn)
                        </strong>
                        {onClearFactReport && (
                          <button type="button" aria-label="Đóng bảng kiểm chứng" onClick={onClearFactReport} style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '12px', padding: '0 2px' }}>
                            <i className="fa-solid fa-xmark" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {(factCheckReport.findings || []).map((f) => {
                        const isErr = f.status === 'CONTRADICTED' || f.status === 'OUTDATED';
                        const isWarn = f.status === 'UNSUPPORTED';
                        return (
                          <div key={f.id} style={{ fontSize: '12px', padding: '6px 8px', borderRadius: '5px', background: isErr ? '#FEF2F2' : (isWarn ? '#EFF6FF' : '#F8FAFC'), border: `1px solid ${isErr ? '#FECACA' : (isWarn ? '#BFDBFE' : '#E2E7EE')}` }}>
                            <div style={{ fontWeight: '700', color: isErr ? '#991B1B' : (isWarn ? '#1E3A8A' : '#166534') }}>
                              {isErr ? 'Sai lệch' : (isWarn ? 'Thiếu nguồn' : 'Khớp nguồn')}: {f.claim}
                            </div>
                            <div style={{ color: '#475569', marginTop: '2px', lineHeight: 1.4 }}>{f.evidence}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '3px', gap: '6px' }}>
                              <span style={{ fontSize: '12px', color: '#475569' }}>{f.sourceRef}</span>
                              {f.suggestedFix && onApplyFactFix && (
                                <button
                                  type="button"
                                  onClick={() => onApplyFactFix(f.suggestedFix)}
                                  style={{ background: '#0D3B6E', color: '#FFFFFF', border: 'none', borderRadius: '4px', padding: '2px 7px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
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

              {/* Collapsible Source Dossier & Autopilot synthesis drawer */}
              <div style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E7EE', flexShrink: 0 }}>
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
                    color: '#182230',
                    fontSize: '12px',
                    fontWeight: '700'
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                    <i className="fa-solid fa-folder-open" style={{ color: '#0D3B6E' }} aria-hidden="true" />
                    <span>Hồ sơ nguồn &amp; Tổng hợp bài</span>
                    {totalAttachments > 0 && (
                      <span style={{ background: '#E2E7EE', color: '#182230', fontSize: '12px', fontWeight: '700', padding: '1px 6px', borderRadius: '4px' }}>
                        {totalAttachments}
                      </span>
                    )}
                  </span>
                  <i className={`fa-solid fa-chevron-${sourcePanelOpen ? 'up' : 'down'}`} style={{ fontSize: '12px', color: '#52627A' }} aria-hidden="true" />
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
                          color: '#0D3B6E',
                          border: '1px solid #CBD3DE',
                          borderRadius: '6px',
                          padding: '7px 8px',
                          fontSize: '12px',
                          fontWeight: '600',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px'
                        }}
                        title="Nạp tệp Word, PDF, Excel, PowerPoint, ZIP hoặc ảnh chụp sự kiện"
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
                          color: '#182230',
                          border: '1px solid #CBD3DE',
                          borderRadius: '6px',
                          padding: '7px 8px',
                          fontSize: '12px',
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

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => openWorkflowPhotoTool('media')}
                        className="brief-btn-secondary"
                      >
                        <i className="fa-solid fa-images" aria-hidden="true" />
                        <span>Kho ảnh TDMU</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openWorkflowPhotoTool('flux')}
                        className="brief-btn-secondary"
                      >
                        <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
                        <span>Tạo ảnh FLUX</span>
                      </button>
                    </div>

                    <label htmlFor="autopilot-custom-direction" style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>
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
                        border: '1px solid #CBD3DE',
                        borderRadius: '6px',
                        fontSize: '12px',
                        lineHeight: '1.45',
                        background: '#FFFFFF',
                        resize: 'none',
                        fontFamily: 'inherit',
                        boxSizing: 'border-box',
                        color: '#182230'
                      }}
                    />

                    <button
                      id="btn-autopilot-start"
                      type="button"
                      onClick={() => runAutopilot()}
                      disabled={autopilotLoading}
                      style={{
                        width: '100%',
                        background: autopilotLoading ? '#94A3B8' : '#0D3B6E',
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
                      <div style={{ fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>Đã nạp:</span>
                        <strong style={{ color: '#182230' }}>{attachedFiles.length} tệp</strong>
                        <span>·</span>
                        <strong style={{ color: '#182230' }}>{eventPhotos.length} ảnh</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Chat & Dossier Message Feed */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {rollbackNotification && (() => {
                  const isErr = /lỗi|thất bại|không thể|thiếu|chưa/i.test(rollbackNotification);
                  return (
                    <div style={{ background: isErr ? '#FEF2F2' : '#F8FAFC', color: isErr ? '#B91C1C' : '#0D3B6E', border: isErr ? '1px solid #FECACA' : '1px solid #CBD3DE', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', fontWeight: '700', textAlign: 'center' }}>
                      {rollbackNotification}
                    </div>
                  );
                })()}

                {chatMessages.map(msg => {
                  if (msg.type === 'passage_audit') {
                    const verdictRaw = String(msg.verdict || '').trim();
                    const verdictUpper = verdictRaw.toUpperCase();
                    const isBlocked = verdictUpper === 'CHẶN' || verdictUpper.includes('CHẶN') || /FAIL|BLOCK|ERROR/i.test(verdictUpper);
                    const isNeedsVerify = !isBlocked && (verdictUpper === 'CẦN XÁC MINH' || verdictUpper.includes('XÁC MINH') || /WARN|VERIFY/i.test(verdictUpper));
                    const isPass = !isBlocked && !isNeedsVerify && (verdictUpper === 'QUA' || verdictUpper.includes('QUA') || /PASS|OK/i.test(verdictUpper));
                    const badgeStyle = isBlocked
                      ? { background: '#FEF2F2', color: '#B91C1C', border: '1px solid #FECACA' }
                      : isNeedsVerify
                        ? { background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE' }
                        : isPass
                          ? { background: '#F0FDF4', color: '#15803D', border: '1px solid #BBF7D0' }
                          : { background: '#F8FAFC', color: '#334155', border: '1px solid #CBD5E1' };

                    return (
                      <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #CBD3DE', borderRadius: '8px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: '700', color: '#0D3B6E', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-magnifying-glass-chart" aria-hidden="true" />
                            <span>Kiểm tra đoạn văn bản</span>
                          </span>
                          <span style={{ fontSize: '12px', fontWeight: '700', padding: '1px 7px', borderRadius: '4px', ...badgeStyle }}>
                            {verdictRaw || 'Đã soát'}
                          </span>
                        </div>
                        {msg.passage && (
                          <div style={{ fontSize: '12px', color: '#475569', fontStyle: 'italic', background: '#F8FAFC', borderLeft: '3px solid #165699', padding: '5px 8px', borderRadius: '0 4px 4px 0' }}>
                            &quot;{msg.passage.slice(0, 180)}{msg.passage.length > 180 ? '...' : ''}&quot;
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontSize: '12px' }}>
                          {typeof msg.trustScore === 'number' && (
                            <span className="brief-score-pill">Tin cậy: {msg.trustScore}/100</span>
                          )}
                          {typeof msg.slopScore === 'number' && (
                            <span className="brief-tag-slate">Độ tự nhiên báo chí: {msg.slopScore}/100</span>
                          )}
                        </div>
                        {msg.summary && (
                          <div style={{ fontSize: '12px', color: '#182230', lineHeight: 1.5 }}>{msg.summary}</div>
                        )}
                        {Array.isArray(msg.styleIssues) && msg.styleIssues.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ fontSize: '12px', fontWeight: '700', color: '#334155' }}>Lưu ý văn phong:</div>
                            {msg.styleIssues.map((st, idx) => (
                              <div key={idx} className="brief-alert-info">
                                {typeof st === 'string' ? st : (st.message || st.detail || st.issue || JSON.stringify(st))}
                              </div>
                            ))}
                          </div>
                        )}
                        {Array.isArray(msg.items) && msg.items.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {msg.items.map((it, idx) => {
                              const sev = String(it.severity || it.status || '').toLowerCase();
                              const rLevel = String(it.rubricLevel || it.level || '').toUpperCase();
                              const isItemErr = sev === 'critical' || rLevel === 'TRAI_NGUON' || /error|high|contradict|fail/.test(sev);
                              const isItemWarn = !isItemErr && (
                                sev === 'warning'
                                || rLevel === 'KHONG_CO_TRONG_NGUON'
                                || rLevel === 'TU_SUY'
                                || rLevel === 'GAN_NGUYEN_NHAN'
                                || /warn|unsupported|outdated/.test(sev)
                              );
                              const isItemOk = !isItemErr && !isItemWarn && (rLevel === 'KHOP_NGUON' || /ok|pass|verified|supported/.test(sev));
                              const itemLabel = it.rubricLabel || it.levelLabel || '';
                              const itemReason = it.reason || it.evidence || it.message || '';
                              const itemClass = isItemErr ? 'brief-alert-error' : isItemOk ? 'brief-alert-ok' : 'brief-alert-info';
                              return (
                                <div key={it.id || idx} className={itemClass}>
                                  {itemLabel && (
                                    <div style={{ fontSize: '12px', fontWeight: '700', marginBottom: '2px' }}>
                                      {itemLabel}
                                    </div>
                                  )}
                                  <div style={{ fontWeight: '600' }}>{it.claim || it.title || it.type || 'Chi tiết kiểm chứng'}</div>
                                  {itemReason && <div style={{ marginTop: '2px' }}>{itemReason}</div>}
                                  {it.suggestion && it.suggestion !== itemReason && (
                                    <div style={{ marginTop: '3px', fontSize: '12px', fontWeight: '600' }}>Gợi ý: {it.suggestion}</div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div style={{ fontSize: '12px', color: '#64748B', textAlign: 'right' }}>{msg.ts}</div>
                      </div>
                    );
                  }

                  if (msg.type === 'dossier') {
                    return (
                      <div key={msg.id} style={{ background: '#FFF', border: '1px solid #E2E7EE', borderRadius: '8px', padding: '10px 12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', borderBottom: '1px solid #E2E7EE', paddingBottom: '6px' }}>
                          <div style={{ fontSize: '12px', fontWeight: '700', color: '#0D3B6E', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                            <i className="fa-solid fa-folder-open" style={{ color: '#0D3B6E', flexShrink: 0 }} aria-hidden="true" />
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Hồ sơ tư liệu ({attachedFiles.length} tệp · {eventPhotos.length} ảnh)</span>
                          </div>
                          {attachedFiles.length > 0 && (
                            <button type="button" onClick={clearAllAttachments} style={{ background: '#FEF2F2', color: '#B91C1C', border: '1px solid #FECACA', borderRadius: '4px', padding: '3px 8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }} title="Xóa toàn bộ hồ sơ đã nạp">
                              Xóa hết
                            </button>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: eventPhotos.length > 0 ? '8px' : '0' }}>
                          {attachedFiles.filter(f => f.type !== 'image').length === 0 && eventPhotos.length === 0 ? (
                            <div style={{ fontSize: '12px', color: '#64748B', textAlign: 'center', padding: '10px 0', lineHeight: '1.5' }}>
                              Chưa có tài liệu. Mở <strong>&quot;Hồ sơ nguồn&quot;</strong> ở trên hoặc tab <strong>&quot;Quy trình Công văn&quot;</strong>.
                            </div>
                          ) : attachedFiles.filter(f => f.type !== 'image').map((f, fi) => (
                            <div key={fi} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#F8FAFC', border: '1px solid #E2E7EE', borderRadius: '4px', padding: '4px 8px', fontSize: '12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                                <span style={{ background: f.name.endsWith('.xlsx') ? '#15803D' : f.name.endsWith('.pdf') ? '#B91C1C' : f.name.endsWith('.pptx') ? '#165699' : '#0D3B6E', color: 'white', fontSize: '12px', fontWeight: '600', padding: '1px 4px', borderRadius: '2px' }}>
                                  {f.name.split('.').pop().toUpperCase()}
                                </span>
                                <span style={{ color: '#182230', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }} title={f.name}>{f.name}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '12px', color: '#15803D', fontWeight: '700' }}>Sẵn sàng</span>
                                <button type="button" aria-label={`Xóa tệp ${f.name}`} onClick={() => removeAttachedFile(f.name)} style={{ background: 'none', border: 'none', color: '#52627A', cursor: 'pointer', fontSize: '12px', padding: '2px 4px', lineHeight: '1' }} title="Xóa tệp này khỏi hồ sơ">
                                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                        {eventPhotos.length > 0 && (
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>ẢNH SỰ KIỆN ({eventPhotos.length})</span>
                              <div style={{ display: 'flex', gap: '4px' }}>
                                <button type="button" onClick={() => openWorkflowPhotoTool('media')} className="brief-btn-mini" title="Chọn thêm ảnh từ Kho ảnh TDMU">
                                  Kho TDMU
                                </button>
                                <button type="button" onClick={() => openWorkflowPhotoTool('flux')} className="brief-btn-mini" title="Tạo ảnh minh họa AI bằng FLUX">
                                  Tạo FLUX
                                </button>
                              </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px' }}>
                              {eventPhotos.map((p, pidx) => (
                                <div key={`${p.url}_${pidx}`} style={{ border: p.isFeatured ? '1.5px solid #0D3B6E' : p.visionError ? '1px solid #FCA5A5' : '1px solid #E2E7EE', borderRadius: '6px', overflow: 'hidden', background: '#FFF', position: 'relative' }}>
                                  <div style={{ position: 'relative' }}>
                                    <img width="400" height="68" src={p.url} alt={p.caption || ''} style={{ width: '100%', height: '68px', objectFit: 'cover', display: 'block' }} />
                                    {p.isAnalyzingVision && (
                                      <div style={{ position: 'absolute', inset: 0, background: 'rgba(13,59,110,0.82)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'white', gap: '2px', fontSize: '12px', fontWeight: '600' }}>
                                        <i className="fa-solid fa-eye fa-bounce" style={{ fontSize: '13px' }} aria-hidden="true" />
                                        <span>AI Vision...</span>
                                      </div>
                                    )}
                                  </div>
                                  <div style={{ padding: '4px' }}>
                                    {p.context && (
                                      <div style={{ fontSize: '12px', color: '#165699', background: '#EFF6FF', borderRadius: '3px', padding: '1px 5px', marginBottom: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.context}>
                                        {p.context}
                                      </div>
                                    )}
                                    <input
                                      type="text"
                                      aria-label={`Chú thích ảnh sự kiện ${pidx + 1}`}
                                      value={p.caption || ''}
                                      onChange={e => updatePhotoCaption(pidx, e.target.value)}
                                      style={{
                                        width: '100%',
                                        boxSizing: 'border-box',
                                        border: '1px solid #E2E7EE',
                                        borderRadius: '3px',
                                        padding: '2px 4px',
                                        fontSize: '12px',
                                        fontWeight: '600',
                                        color: '#182230',
                                        background: '#F8FAFC'
                                      }}
                                      title="Bấm để chỉnh sửa tiêu đề chú thích ảnh"
                                      placeholder="Chú thích ảnh..."
                                    />
                                    {p.visionError && (
                                      <div style={{ fontSize: '12px', color: '#B91C1C', fontWeight: '700', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.visionError}>
                                        {p.visionError}
                                      </div>
                                    )}
                                  </div>
                                  <div style={{ display: 'flex', gap: '2px', padding: '3px 4px', background: '#F8FAFC', borderTop: '1px solid #E2E7EE', flexWrap: 'wrap' }}>
                                    <button type="button" onClick={() => insertPhoto(p.url, p.caption)} style={{ flex: 1, background: '#EFF6FF', color: '#0D3B6E', border: 'none', borderRadius: '3px', fontSize: '12px', fontWeight: '700', padding: '2px 4px', cursor: 'pointer' }} title="Chèn vào bài viết">+ Chèn</button>
                                    {movePhoto && (
                                      <>
                                        <button type="button" disabled={pidx === 0} aria-label="Đưa ảnh lên trước" onClick={() => movePhoto(pidx, -1)} style={{ background: '#F1F5F9', color: '#334155', border: 'none', borderRadius: '3px', fontSize: '12px', padding: '2px 4px', cursor: pidx === 0 ? 'not-allowed' : 'pointer', opacity: pidx === 0 ? 0.4 : 1 }} title="Đưa lên">
                                          <i className="fa-solid fa-arrow-up" aria-hidden="true" />
                                        </button>
                                        <button type="button" disabled={pidx === eventPhotos.length - 1} aria-label="Đưa ảnh xuống sau" onClick={() => movePhoto(pidx, 1)} style={{ background: '#F1F5F9', color: '#334155', border: 'none', borderRadius: '3px', fontSize: '12px', padding: '2px 4px', cursor: pidx === eventPhotos.length - 1 ? 'not-allowed' : 'pointer', opacity: pidx === eventPhotos.length - 1 ? 0.4 : 1 }} title="Đưa xuống">
                                          <i className="fa-solid fa-arrow-down" aria-hidden="true" />
                                        </button>
                                      </>
                                    )}
                                    <button type="button" onClick={() => triggerAiVision(pidx)} disabled={p.isAnalyzingVision} style={{ background: '#F0FDF4', color: '#15803D', border: '1px solid #BBF7D0', borderRadius: '3px', fontSize: '12px', fontWeight: '700', padding: '2px 4px', cursor: 'pointer' }} title="Đặt lại chú thích bằng AI">Mô tả</button>
                                    <button type="button" aria-label={p.isFeatured ? 'Đang là ảnh đại diện' : 'Đặt làm ảnh đại diện'} onClick={() => setFeaturedPhoto(pidx)} style={{ background: p.isFeatured ? '#0D3B6E' : '#F1F5F9', color: p.isFeatured ? 'white' : '#475569', border: 'none', borderRadius: '3px', fontSize: '12px', fontWeight: '700', padding: '2px 5px', cursor: 'pointer' }} title={p.isFeatured ? 'Ảnh đại diện' : 'Đặt làm ảnh đại diện'}>
                                      <i className="fa-solid fa-bookmark" aria-hidden="true" />
                                    </button>
                                    <button type="button" aria-label="Xóa ảnh khỏi hồ sơ" onClick={() => removePhoto(pidx)} style={{ background: '#FEF2F2', color: '#B91C1C', border: 'none', borderRadius: '3px', fontSize: '12px', fontWeight: '700', padding: '2px 5px', cursor: 'pointer' }} title="Xóa ảnh này khỏi hồ sơ">
                                      <i className="fa-solid fa-xmark" aria-hidden="true" />
                                    </button>
                                  </div>
                                  {p.isFeatured && <span style={{ position: 'absolute', top: '2px', left: '2px', background: '#0D3B6E', color: 'white', fontSize: '12px', fontWeight: '600', padding: '1px 4px', borderRadius: '2px' }}>Đại diện</span>}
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
                      <div key={msg.id} style={{ background: '#182230', color: 'white', borderRadius: '8px', padding: '10px 12px', fontSize: '12px', lineHeight: '1.6', boxShadow: '0 4px 16px rgba(0,0,0,0.2)' }}>
                        <div style={{ fontSize: '12px', fontWeight: '600', color: '#A5C9F2', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <i className="fa-solid fa-pen-nib" aria-hidden="true" />
                          <span>{msg.title || 'Tiến độ xử lý AI'}</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          {msg.steps.map((st, si) => (
                            <div key={si} style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                              {st.status === 'running' ? (
                                <i className="fa-solid fa-circle-notch fa-spin" style={{ color: '#A5C9F2', fontSize: '12px' }} aria-hidden="true" />
                              ) : st.status === 'done' ? (
                                <i className="fa-solid fa-circle-check" style={{ color: '#34D399', fontSize: '12px' }} aria-hidden="true" />
                              ) : (
                                <i className="fa-solid fa-circle-xmark" style={{ color: '#F87171', fontSize: '12px' }} aria-hidden="true" />
                              )}
                              <span style={{ color: st.status === 'running' ? '#A5C9F2' : st.status === 'done' ? '#E2E7EE' : '#F87171' }}>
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
                      <div key={msg.id} style={{ background: '#FFF', border: '1.5px solid #0D3B6E', borderRadius: '8px', padding: '10px 12px', boxShadow: '0 4px 12px rgba(13,59,110,0.12)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <div style={{ fontSize: '12px', fontWeight: '600', color: '#0D3B6E', display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-code-compare" aria-hidden="true" />
                            <span>So sánh thay đổi ({msg.isSelection ? 'Đoạn bôi đen' : 'Toàn bài'})</span>
                          </div>
                        </div>
                        <div style={{ fontSize: '12px', color: '#52627A', marginBottom: '6px' }}>
                          <span style={{ color: '#DC2626', fontWeight: '700' }}>Đỏ: Đã xóa</span> · <span style={{ color: '#15803D', fontWeight: '700' }}>Xanh: Viết mới</span>
                        </div>
                        <div style={{ background: '#F8FAFC', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E2E7EE', fontSize: '12px', lineHeight: '1.6', maxHeight: '160px', overflowY: 'auto', marginBottom: '8px' }}>
                          {msg.diffParts.map((part, pi) => {
                            if (part.added) return <ins key={pi} style={{ background: '#DCFCE7', color: '#15803D', textDecoration: 'none', fontWeight: '600', padding: '1px 2px', borderRadius: '2px' }}>{part.value}</ins>;
                            if (part.removed) return <del key={pi} style={{ background: '#FEE2E2', color: '#B91C1C', padding: '1px 2px', borderRadius: '2px' }}>{part.value}</del>;
                            return <span key={pi}>{part.value}</span>;
                          })}
                        </div>
                        {msg.isAccepted ? (
                          <div style={{ background: '#DCFCE7', color: '#15803D', padding: '6px 10px', borderRadius: '5px', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <i className="fa-solid fa-circle-check" aria-hidden="true" /> Đã áp dụng vào bài viết
                          </div>
                        ) : msg.isDiscarded ? (
                          <div style={{ background: '#F1F5F9', color: '#52627A', padding: '6px 10px', borderRadius: '5px', fontSize: '12px', fontWeight: '700' }}>
                            Đã bỏ qua thay đổi
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button type="button" onClick={() => acceptDiff(msg)} style={{ flex: 1, background: '#16A34A', color: 'white', border: 'none', borderRadius: '5px', padding: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>Chấp nhận áp dụng</button>
                            <button type="button" onClick={() => { setChatMessages(prev => prev.map(m => m.id === msg.id ? { ...m, isDiscarded: true } : m)); setActiveDiff(null); }} style={{ background: '#FFF', color: '#52627A', border: '1px solid #CBD3DE', borderRadius: '5px', padding: '6px 10px', fontSize: '12px', cursor: 'pointer' }}>Bỏ qua</button>
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (msg.sender === 'user') {
                    if (editingMsgId === msg.id) {
                      return (
                        <div key={msg.id} style={{ alignSelf: 'flex-end', width: '94%', background: '#F8FAFC', border: '1.5px solid #0D3B6E', borderRadius: '10px', padding: '10px 12px', boxShadow: '0 4px 12px rgba(13,59,110,0.12)' }}>
                          <div style={{ fontSize: '12px', fontWeight: '600', color: '#0D3B6E', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                              <span>Chỉnh sửa câu lệnh</span>
                            </div>
                            <span style={{ fontSize: '12px', color: '#52627A' }}>Nhánh mới sẽ được tạo</span>
                          </div>
                          <textarea
                            aria-label="Chỉnh sửa nội dung câu lệnh"
                            value={editPromptText}
                            onChange={e => setEditPromptText(e.target.value)}
                            rows={3}
                            style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E2E7EE', borderRadius: '6px', padding: '8px', fontSize: '12px', resize: 'vertical', fontFamily: 'inherit' }}
                            autoFocus
                          />
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '8px' }}>
                            <button type="button" onClick={cancelEditUserPrompt} style={{ background: '#FFF', border: '1px solid #CBD3DE', borderRadius: '4px', padding: '4px 10px', fontSize: '12px', color: '#52627A', cursor: 'pointer', fontWeight: '600' }}>Hủy</button>
                            <button type="button" onClick={() => submitEditUserPrompt(msg.id)} style={{ background: '#0D3B6E', border: 'none', borderRadius: '4px', padding: '4px 12px', fontSize: '12px', color: '#FFF', cursor: 'pointer', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <i className="fa-solid fa-paper-plane" aria-hidden="true" /> Lưu &amp; Chạy lại
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} style={{ alignSelf: 'flex-end', maxWidth: '92%', background: '#0D3B6E', color: '#FFF', padding: '9px 12px', borderRadius: '12px 12px 2px 12px', fontSize: '12px', lineHeight: '1.5', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px' }}>
                          {msg.scope ? <div style={{ fontSize: '12px', color: '#CBD5E1' }}>{msg.scope}</div> : <div />}

                          {msg.versions && msg.versions.length > 1 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(255,255,255,0.18)', borderRadius: '10px', padding: '1px 6px', fontSize: '12px' }}>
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

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.12)', fontSize: '12px', color: '#CBD5E1' }}>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button type="button" onClick={() => startEditUserPrompt(msg)} style={{ background: 'none', border: 'none', color: '#CBD5E1', cursor: 'pointer', padding: 0, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Chỉnh sửa lệnh này">
                              <i className="fa-solid fa-pen" aria-hidden="true" /> Sửa
                            </button>
                            <button type="button" onClick={() => rollbackToTurn(msg.id)} style={{ background: 'none', border: 'none', color: '#CBD5E1', cursor: 'pointer', padding: 0, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Rollback cuộc trò chuyện và Canvas về lượt này">
                              <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> Rollback
                            </button>
                          </div>
                          <div>{msg.ts}</div>
                        </div>
                      </div>
                    );
                  }

                  const isWelcomeMsg = Boolean(
                    msg.isWelcome
                    || msg.id === 1
                    || (!msg.promptUserMsgId && !msg.initialArticleSnapshot && !msg.initialCanvasSnapshot && !(msg.versions?.length) && !(msg.toolCalls?.length))
                  );

                  return (
                    <div key={msg.id} style={{ alignSelf: 'flex-start', maxWidth: '92%', background: '#F1F5F9', color: '#182230', padding: '9px 12px', borderRadius: '12px 12px 12px 2px', fontSize: '12px', lineHeight: '1.5', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
                      {msg.toolCalls && msg.toolCalls.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
                          {msg.toolCalls.map((tc, tci) => (
                            <div key={tci} style={{ background: '#FFFFFF', border: '1px solid #E2E7EE', borderRadius: '6px', padding: '5px 8px', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                                {tc.status === 'running' ? (
                                  <i className="fa-solid fa-gear fa-spin" style={{ color: '#0D3B6E', fontSize: '12px' }} aria-hidden="true" />
                                ) : (
                                  <i className="fa-solid fa-circle-check" style={{ color: '#16A34A', fontSize: '12px' }} aria-hidden="true" />
                                )}
                                <span style={{ fontWeight: '600', color: tc.status === 'running' ? '#0D3B6E' : '#182230', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {tc.statusText || tc.toolName}
                                </span>
                              </div>
                              {tc.result?.action === 'export_ready' && (
                                <a href={tc.result.downloadUrl} download style={{ background: tc.result.format === 'docx' ? '#15803D' : '#DC2626', color: 'white', padding: '2px 8px', borderRadius: '4px', textDecoration: 'none', fontSize: '12px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                                  <i className={tc.result.format === 'docx' ? 'fa-solid fa-file-word' : 'fa-solid fa-file-pdf'} aria-hidden="true" /> Tải {tc.result.format.toUpperCase()}
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>

                      {isWelcomeMsg ? (
                        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid #E2E7EE', fontSize: '12px', color: '#52627A' }}>
                          <div>{msg.ts}</div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid #E2E7EE', fontSize: '12px', color: '#52627A' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {msg.versions && msg.versions.length > 1 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '3px', background: '#E2E7EE', borderRadius: '10px', padding: '1px 5px', fontSize: '12px', color: '#475569' }}>
                                <button type="button" aria-label="Câu trả lời trước" onClick={() => navigateAiResponseVersion(msg.id, -1)} disabled={(msg.versionIndex || 0) === 0} style={{ background: 'none', border: 'none', color: '#475569', opacity: (msg.versionIndex || 0) === 0 ? 0.3 : 1, cursor: (msg.versionIndex || 0) === 0 ? 'not-allowed' : 'pointer', padding: '0 2px' }} title="Câu trả lời trước">
                                  <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                                </button>
                                <span style={{ fontWeight: '700' }}>{(msg.versionIndex || 0) + 1} / {msg.versions.length}</span>
                                <button type="button" aria-label="Câu trả lời sau" onClick={() => navigateAiResponseVersion(msg.id, 1)} disabled={(msg.versionIndex || 0) === msg.versions.length - 1} style={{ background: 'none', border: 'none', color: '#475569', opacity: (msg.versionIndex || 0) === msg.versions.length - 1 ? 0.3 : 1, cursor: (msg.versionIndex || 0) === msg.versions.length - 1 ? 'not-allowed' : 'pointer', padding: '0 2px' }} title="Câu trả lời sau">
                                  <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                                </button>
                              </div>
                            )}

                            <button type="button" onClick={() => regenerateAiResponse(msg.id)} disabled={aiLoading} style={{ background: 'none', border: 'none', color: '#0D3B6E', cursor: 'pointer', padding: 0, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Tạo lại câu trả lời khác cho lệnh này">
                              <i className="fa-solid fa-rotate-right" aria-hidden="true" /> Tạo lại
                            </button>

                            <button type="button" aria-label="Sao chép nội dung trả lời" onClick={() => { navigator.clipboard.writeText(msg.text); showRollbackToast('Đã sao chép nội dung.'); }} style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '0 3px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '3px' }} title="Sao chép nội dung">
                              <i className="fa-regular fa-copy" aria-hidden="true" />
                            </button>

                            <button type="button" onClick={() => rollbackToTurn(msg.id)} style={{ background: '#F8FAFC', border: '1px solid #E2E7EE', color: '#0D3B6E', borderRadius: '4px', padding: '2px 7px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }} title="Hoàn tác toàn bộ thay đổi do AI thực hiện ở lượt này và quay lại trước đó">
                              <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> Hoàn tác
                            </button>
                          </div>
                          <div>{msg.ts}</div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {(aiLoading || passageAuditLoading) && (
                  <div style={{ alignSelf: 'flex-start', background: '#F1F5F9', padding: '6px 10px', borderRadius: '6px', fontSize: '12px', color: '#52627A' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '5px' }} aria-hidden="true" />
                    {passageAuditLoading ? 'Đang kiểm tra đoạn văn bản...' : 'Đang phân tích & xử lý...'}
                  </div>
                )}
                <div ref={chatBottomRef} />
              </div>

              {/* Bottom Selection / Quick Chips / Prompt Composer */}
              <div style={{ borderTop: '1px solid #E2E7EE', background: '#FAFAFA', flexShrink: 0 }}>
                {selectedText ? (
                  <div style={{ padding: '10px 12px', background: '#F8FAFC', borderBottom: '1px solid #E2E7EE' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ background: '#0D3B6E', color: 'white', fontWeight: '600', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>TRỢ LÝ BIÊN TẬP</span>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: '#0D3B6E' }}>Đoạn đang chọn</span>
                        <span style={{ color: '#475569', fontSize: '12px' }}>({selectedText.length} ký tự)</span>
                      </div>
                      <button
                        type="button"
                        aria-label="Bỏ chọn đoạn văn bản"
                        onClick={clearSelection}
                        style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '12px', fontWeight: '700', padding: '2px 6px' }}
                        title="Bỏ chọn"
                      >
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                      </button>
                    </div>

                    <div style={{ fontSize: '12px', color: '#475569', fontStyle: 'italic', background: '#FFFFFF', padding: '6px 10px', borderRadius: '6px', border: '1px solid #CBD3DE', marginBottom: '8px', maxHeight: '48px', overflowY: 'auto', lineHeight: '1.4' }}>
                      &quot;{selectedText}&quot;
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button
                        type="button"
                        disabled={passageAuditLoading || aiInlineLoading}
                        onClick={() => onRunPassageAudit ? onRunPassageAudit(selectedText) : handleQuickAuditClick()}
                        style={{
                          gridColumn: 'span 2',
                          background: '#0D3B6E',
                          border: '1px solid #0D3B6E',
                          borderRadius: '6px',
                          padding: '6px 10px',
                          fontSize: '12px',
                          color: '#FFFFFF',
                          cursor: passageAuditLoading ? 'wait' : 'pointer',
                          fontWeight: '700',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <i className="fa-solid fa-magnifying-glass-chart" aria-hidden="true" />
                        <span>{passageAuditLoading ? 'Đang soát đoạn này...' : 'Chỗ này có sao không?'}</span>
                      </button>

                      {[
                        { label: 'Sửa tự nhiên', prompt: 'Viết lại đoạn văn này tự nhiên, hấp dẫn, giữ nguyên ý nghĩa cốt lõi' },
                        { label: 'Rút gọn súc tích', prompt: 'Rút ngắn đoạn này còn 1-2 câu thật súc tích, giữ các số liệu và thông tin quan trọng' },
                        { label: 'Chuẩn trang trọng', prompt: 'Biên tập lại đoạn này theo văn phong báo chí hành chính trang trọng của Công đoàn' },
                        { label: 'Sửa chính tả & câu', prompt: 'Sửa toàn bộ lỗi chính tả, ngữ pháp và trau chuốt câu từ mượt mà' }
                      ].map(chip => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={aiInlineLoading}
                          onClick={() => handleAiInlineEdit(selectedText, chip.prompt)}
                          style={{
                            background: aiInlineLoading ? '#F1F5F9' : '#FFFFFF',
                            border: '1px solid #CBD3DE',
                            borderRadius: '6px',
                            padding: '6px 8px',
                            fontSize: '12px',
                            color: aiInlineLoading ? '#94A3B8' : '#0D3B6E',
                            cursor: aiInlineLoading ? 'wait' : 'pointer',
                            fontWeight: '600',
                            textAlign: 'center'
                          }}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    {aiInlineLoading && (
                      <div style={{ marginTop: '8px', textAlign: 'center', fontSize: '12px', color: '#0D3B6E', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> Đang sửa đoạn văn...
                      </div>
                    )}
                  </div>
                ) : quickChipsOpen ? (
                  <div style={{ padding: '8px 10px', background: '#F8FAFC', display: 'flex', flexWrap: 'wrap', gap: '5px', borderBottom: '1px solid #E2E7EE' }}>
                    {activeChannel === 'fb' && [
                      { icon: 'fa-pen-nib', label: 'Soạn Caption', action: () => generateFbWithAi() },
                      { icon: 'fa-link', label: 'Chèn Link Bài', action: () => insertArticleLinkToChannel('fb') },
                      { icon: 'fa-paperclip', label: 'Link Tài Liệu', action: () => insertDocLinksToChannel('fb') },
                      { icon: 'fa-hashtag', label: 'Thêm Hashtags', action: () => runAi('Thêm các hashtag nhận diện Công đoàn TDMU') },
                      { icon: 'fa-images', label: 'Link Album Ảnh', action: () => insertPhotoLinksToChannel() }
                    ].map(chip => (
                      <button key={chip.label} type="button" onClick={() => { setQuickChipsOpen(false); chip.action(); }} style={{ background: '#FFFFFF', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', color: '#182230', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <i className={`fa-solid ${chip.icon}`} style={{ color: '#1877F2' }} aria-hidden="true" /> {chip.label}
                      </button>
                    ))}

                    {activeChannel === 'zalo' && [
                      { icon: 'fa-bullhorn', label: 'Soạn Tin Nhóm', action: () => generateZaloWithAi() },
                      { icon: 'fa-list-check', label: 'Tóm tắt 3 ý chính', action: () => runAi('Tóm tắt 3 ý chính súc tích nhất từ bài báo cho Zalo') },
                      { icon: 'fa-paperclip', label: 'Chèn Link Tài Liệu', action: () => insertDocLinksToChannel('zalo') },
                      { icon: 'fa-link', label: 'Chèn Link Bài', action: () => insertArticleLinkToChannel('zalo') }
                    ].map(chip => (
                      <button key={chip.label} type="button" onClick={() => { setQuickChipsOpen(false); chip.action(); }} style={{ background: '#FFFFFF', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', color: '#182230', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <i className={`fa-solid ${chip.icon}`} style={{ color: '#0068FF' }} aria-hidden="true" /> {chip.label}
                      </button>
                    ))}

                    {(activeChannel === 'web' || activeChannel === 'schedule') && [
                      { icon: 'fa-magnifying-glass', label: 'Chỗ này có sao không?', action: handleQuickAuditClick },
                      { icon: 'fa-shield-halved', label: 'Soát chống bịa 5 mức', action: () => onRunFactCheck ? onRunFactCheck(true) : runAi('Hãy gọi verify_article_facts kiểm chứng toàn bộ tên cán bộ, chức vụ, địa chỉ và số liệu trong bài viết') },
                      { icon: 'fa-feather', label: 'Sửa giống giọng bài Công đoàn cũ', action: () => runAi('Hãy rà soát và chỉnh sửa câu chữ sao cho chuẩn giọng văn các bài tin Công đoàn TDMU trước đây, giữ nguyên số liệu và bố cục.') },
                      { icon: 'fa-images', label: 'Gợi ý ảnh từ kho TDMU', action: () => openWorkflowPhotoTool('media') },
                      { icon: 'fa-wand-magic-sparkles', label: 'Tạo ảnh FLUX', action: () => openWorkflowPhotoTool('flux') }
                    ].map(chip => (
                      <button key={chip.label} type="button" onClick={() => chip.action()} style={{ background: '#FFFFFF', border: '1px solid #CBD3DE', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', color: '#182230', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <i className={`fa-solid ${chip.icon}`} style={{ color: '#165699' }} aria-hidden="true" /> {chip.label}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div style={{ padding: '10px 12px', background: '#FFFFFF', borderTop: '1px solid #E2E7EE', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label htmlFor="ai-prompt-input" style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>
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
                      border: '1px solid #CBD3DE',
                      borderRadius: '6px',
                      fontSize: '12.5px',
                      lineHeight: '1.5',
                      background: '#F8FAFC',
                      color: '#182230',
                      resize: 'vertical',
                      fontFamily: 'inherit',
                      boxSizing: 'border-box',
                      transition: 'border-color 0.15s, background-color 0.15s'
                    }}
                    onFocus={e => {
                      e.target.style.borderColor = '#0D3B6E';
                      e.target.style.background = '#FFFFFF';
                    }}
                    onBlur={e => {
                      e.target.style.borderColor = '#CBD3DE';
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
                        background: quickChipsOpen ? '#EFF6FF' : '#F8FAFC',
                        color: quickChipsOpen ? '#0D3B6E' : '#475569',
                        border: '1px solid #CBD3DE',
                        borderRadius: '6px',
                        padding: '5px 9px',
                        fontSize: '12px',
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
                      <i className={`fa-solid fa-chevron-${quickChipsOpen ? 'up' : 'down'}`} style={{ fontSize: '12px' }} aria-hidden="true" />
                    </button>
                    <button
                      id="ai-send-btn"
                      type="button"
                      onClick={() => runAi()}
                      disabled={aiLoading}
                      style={{
                        background: aiLoading ? '#94A3B8' : '#0D3B6E',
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
            </>
          )}
        </div>
      )}
    </aside>
  );
}
