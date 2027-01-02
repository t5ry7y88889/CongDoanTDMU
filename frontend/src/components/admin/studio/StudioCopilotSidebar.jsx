import React, { useEffect, useState } from 'react';
import StudioEditorialBriefPanel from './StudioEditorialBriefPanel';

const AGENT_PROFILES = {
  web: {
    name: 'Trợ lý biên tập',
    sub: 'Hiệu đính và đối chiếu bài viết Web',
    icon: 'fa-solid fa-pen-nib'
  },
  fb: {
    name: 'Trợ lý biên tập Facebook',
    sub: 'Soạn nội dung và liên kết Fanpage',
    icon: 'fa-brands fa-facebook-f'
  },
  zalo: {
    name: 'Trợ lý biên tập Zalo',
    sub: 'Soạn bản tin ngắn cho nhóm Công đoàn',
    icon: 'fa-solid fa-comment-dots'
  },
  schedule: {
    name: 'Trợ lý điều phối lịch',
    sub: 'Hỗ trợ rà soát lịch phát hành đa kênh',
    icon: 'fa-solid fa-calendar-check'
  }
};

export default function StudioCopilotSidebar({
  activeChannel,
  effectiveRightWidth,
  rightWidth,
  isResizing,
  rightPinned,
  setRightPinned,
  rightHovered: _rightHovered,
  setRightHovered: _setRightHovered,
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
  editingMsgId: _editingMsgId,
  editPromptText: _editPromptText,
  setEditPromptText: _setEditPromptText,
  cancelEditUserPrompt: _cancelEditUserPrompt,
  submitEditUserPrompt: _submitEditUserPrompt,
  navigateUserPromptVersion: _navigateUserPromptVersion,
  startEditUserPrompt: _startEditUserPrompt,
  rollbackToTurn,
  navigateAiResponseVersion: _navigateAiResponseVersion,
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
  const [copilotTab, setCopilotTab] = useState('edit');
  const [showBriefWorkflow, setShowBriefWorkflow] = useState(false);
  const [workflowStep, setWorkflowStep] = useState(1);
  const [workflowPhotoTool, setWorkflowPhotoTool] = useState(null);
  const [quickChipsOpen, setQuickChipsOpen] = useState(false);

  const nonImageFiles = (attachedFiles || []).filter((f) => f.type !== 'image');
  const totalAttachments = nonImageFiles.length + (eventPhotos || []).length;
  const passageAudits = (chatMessages || []).filter((m) => m.type === 'passage_audit');
  const editorialFeed = (chatMessages || []).filter((m) => m.type !== 'dossier');
  const findingsCount = (factCheckReport?.counts?.contradicted || 0) + (factCheckReport?.counts?.unsupported || 0);

  useEffect(() => {
    if (!rightPinned) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('.admin-modal-backdrop')) return;
      setRightPinned?.(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rightPinned, setRightPinned]);

  const openWorkflowTool = (stepNum = 1, toolName = null) => {
    setWorkflowStep(stepNum);
    setWorkflowPhotoTool(toolName);
    setShowBriefWorkflow(true);
    setCopilotTab('dossier');
  };

  const handleQuickAuditClick = () => {
    if (selectedText && onRunPassageAudit) {
      onRunPassageAudit(selectedText);
      return;
    }
    runAi('Kiểm tra độ chính xác dữ kiện, chính tả và văn phong Công đoàn TDMU trên bài viết hiện tại, không ghi đè toàn bài.');
  };

  const headerStatusText = autopilotLoading
    ? 'Đang tổng hợp dữ kiện...'
    : passageAuditLoading
      ? 'Đang đối chiếu đoạn văn bản...'
      : factCheckLoading
        ? 'Đang kiểm chứng dữ kiện...'
        : aiLoading
          ? 'Đang xử lý yêu cầu...'
          : currentAgent.sub;

  const isWorking = Boolean(autopilotLoading || aiLoading || passageAuditLoading || factCheckLoading);
  const configuredProvidersCount = [geminiKey, groqKey, cfAccountId && cfApiToken, falKey].filter(Boolean).length;

  return (
    <aside
      aria-label="Trợ lý biên tập"
      style={{
        width: `${effectiveRightWidth}px`,
        background: '#FFFFFF',
        borderLeft: '1px solid #DCE6F2',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: isResizing ? 'none' : 'width 0.16s ease',
        flexShrink: 0,
        zIndex: 20
      }}
    >
      {!rightPinned ? (
        <div
          style={{
            width: '48px',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '12px 0',
            gap: '12px',
            background: '#F4F7FB'
          }}
        >
          <button
            type="button"
            aria-expanded={false}
            aria-label="Mở Trợ lý biên tập"
            onClick={() => setRightPinned?.(true)}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '6px',
              background: '#0F3D6E',
              color: '#FFFFFF',
              border: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '13px',
              cursor: 'pointer'
            }}
            title="Mở Trợ lý biên tập"
          >
            <i className={currentAgent.icon} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: `${Math.max(280, rightWidth)}px`,
            minWidth: 0
          }}
        >
          {/* Uniform TDMU Navy Header */}
          <div
            style={{
              padding: '10px 12px',
              borderBottom: '1px solid #0B2A4D',
              background: '#0F3D6E',
              color: '#FFFFFF',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              flexShrink: 0
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
              <i className={currentAgent.icon} style={{ color: '#E2E8F0', fontSize: '14px', flexShrink: 0 }} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentAgent.name}
                </div>
                <div style={{ fontSize: '12px', color: '#E2E8F0', display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {isWorking && (
                    <span aria-hidden="true" style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#E2E8F0', display: 'inline-block', flexShrink: 0 }} />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{headerStatusText}</span>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              <button
                type="button"
                aria-label="Làm mới phiên biên tập"
                onClick={() => setChatMessages([{
                  id: Date.now(),
                  sender: 'ai',
                  isWelcome: true,
                  text: `${currentAgent.name} sẵn sàng hỗ trợ biên tập.`,
                  ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                }])}
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  border: '1px solid rgba(226,232,240,0.28)',
                  color: '#FFFFFF',
                  borderRadius: '6px',
                  width: '28px',
                  height: '28px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Làm mới phiên biên tập"
              >
                <i className="fa-solid fa-arrow-rotate-right" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-expanded={rightPinned}
                aria-label="Đóng Trợ lý biên tập"
                onClick={() => setRightPinned?.(false)}
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  border: '1px solid rgba(226,232,240,0.28)',
                  color: '#FFFFFF',
                  borderRadius: '6px',
                  width: '28px',
                  height: '28px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Đóng Trợ lý biên tập (Esc)"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 3-Tab Editorial Drawer Bar */}
          <div
            className="copilot-tab-bar"
            role="tablist"
            aria-label="Chức năng trợ lý biên tập"
            style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={copilotTab === 'dossier'}
              onClick={() => setCopilotTab('dossier')}
              className={`copilot-tab-btn ${copilotTab === 'dossier' ? 'is-active' : ''}`}
            >
              <i className="fa-solid fa-folder-open" aria-hidden="true" />
              <span>Hồ sơ &amp; Ảnh</span>
              {totalAttachments > 0 && (
                <span style={{ background: '#EAF2FB', color: '#154E8A', fontSize: '12px', fontWeight: 700, padding: '0 5px', borderRadius: '4px' }}>
                  {totalAttachments}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={copilotTab === 'verify'}
              onClick={() => setCopilotTab('verify')}
              className={`copilot-tab-btn ${copilotTab === 'verify' ? 'is-active' : ''}`}
            >
              <i className="fa-solid fa-shield-halved" aria-hidden="true" />
              <span>Kiểm chứng</span>
              {findingsCount > 0 && (
                <span style={{ background: '#FEF2F2', color: '#B91C1C', fontSize: '12px', fontWeight: 700, padding: '0 5px', borderRadius: '4px' }}>
                  {findingsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={copilotTab === 'edit'}
              onClick={() => setCopilotTab('edit')}
              className={`copilot-tab-btn ${copilotTab === 'edit' ? 'is-active' : ''}`}
            >
              <i className="fa-solid fa-pen-nib" aria-hidden="true" />
              <span>Hiệu đính</span>
            </button>
          </div>

          {/* Persistent Hidden File Inputs */}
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

          {/* Rollback / Action Notice */}
          {rollbackNotification && (() => {
            const isErr = /lỗi|thất bại|không thể|thiếu|chưa/i.test(rollbackNotification);
            return (
              <div
                role="status"
                style={{
                  margin: '8px 10px 0',
                  background: isErr ? '#FEF2F2' : '#EAF2FB',
                  color: isErr ? '#B91C1C' : '#0F3D6E',
                  border: `1px solid ${isErr ? '#FECACA' : '#BFDBFE'}`,
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  fontWeight: 600
                }}
              >
                {rollbackNotification}
              </div>
            );
          })()}

          {/* TAB 1: HO SO & ANH */}
          {copilotTab === 'dossier' && (
            showBriefWorkflow ? (
              <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                <div
                  style={{
                    padding: '8px 10px',
                    background: '#F4F7FB',
                    borderBottom: '1px solid #DCE6F2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E' }}>
                    Quy trình lập phiếu công văn
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBriefWorkflow(false);
                      setWorkflowPhotoTool(null);
                    }}
                    className="brief-btn-mini"
                  >
                    Quay lại Hồ sơ &amp; Ảnh
                  </button>
                </div>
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
                    setShowBriefWorkflow(false);
                    setCopilotTab('edit');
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
              </div>
            ) : (
              <div style={{ flex: 1, overflowY: 'auto', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '12px', background: '#F4F7FB' }}>
                {/* Upload & Photo Source Actions */}
                <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E' }}>
                    Nạp tư liệu nguồn và hình ảnh
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      id="btn-upload-files"
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="brief-btn-secondary"
                      title="Nạp tệp Word, PDF, Excel, PowerPoint, ZIP hoặc ảnh sự kiện"
                    >
                      <i className="fa-solid fa-file-arrow-up" aria-hidden="true" />
                      <span>Chọn tệp{nonImageFiles.length > 0 ? ` (${nonImageFiles.length})` : ''}</span>
                    </button>
                    <button
                      id="btn-upload-folder"
                      type="button"
                      onClick={handlePickFolderStudio}
                      className="brief-btn-secondary"
                      title="Chọn thư mục hồ sơ tư liệu"
                    >
                      <i className="fa-solid fa-folder-open" aria-hidden="true" />
                      <span>Chọn thư mục</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openWorkflowTool(3, 'media')}
                      className="brief-btn-secondary"
                    >
                      <i className="fa-solid fa-images" aria-hidden="true" />
                      <span>Kho ảnh TDMU</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openWorkflowTool(3, 'flux')}
                      className="brief-btn-secondary"
                    >
                      <i className="fa-solid fa-image" aria-hidden="true" />
                      <span>Tạo ảnh FLUX</span>
                    </button>
                  </div>
                </div>

                {/* Brief Summary Card */}
                <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E' }}>
                      Phiếu tóm tắt công văn
                    </span>
                    <button
                      type="button"
                      onClick={() => openWorkflowTool(1, null)}
                      className="brief-btn-mini"
                    >
                      Mở quy trình
                    </button>
                  </div>
                  {editorialBrief?.eventName || editorialBrief?.documentRef || (editorialBrief?.timeline?.length > 0) ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#334155' }}>
                      {editorialBrief?.eventName && (
                        <div><strong>Sự kiện:</strong> {editorialBrief.eventName}</div>
                      )}
                      {editorialBrief?.documentRef && (
                        <div><strong>Căn cứ:</strong> {editorialBrief.documentRef}</div>
                      )}
                      {editorialBrief?.eventDate && (
                        <div><strong>Thời gian:</strong> {editorialBrief.eventDate}</div>
                      )}
                      <div><strong>Mốc diễn biến:</strong> {editorialBrief?.timeline?.length || 0} mốc</div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '12px', color: '#526277', lineHeight: 1.5 }}>
                      Chưa lập phiếu tóm tắt. Chọn công văn từ kho hoặc tải tài liệu để tổng hợp dữ kiện.
                    </div>
                  )}
                </div>

                {/* Autopilot Synthesis */}
                <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label htmlFor="autopilot-custom-direction" style={{ fontSize: '12px', fontWeight: 700, color: '#1E293B' }}>
                    Trọng tâm tổng hợp bài viết (tùy chọn)
                  </label>
                  <textarea
                    id="autopilot-custom-direction"
                    value={autopilotPrompt}
                    onChange={(e) => setAutopilotPrompt(e.target.value)}
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    rows={2}
                    placeholder="Nhập trọng tâm cần nhấn mạnh khi tổng hợp bài..."
                    style={{
                      width: '100%',
                      minHeight: '48px',
                      maxHeight: '88px',
                      padding: '7px 9px',
                      border: '1px solid #94A3B8',
                      borderRadius: '6px',
                      fontSize: '12px',
                      lineHeight: 1.45,
                      background: '#FFFFFF',
                      resize: 'vertical',
                      fontFamily: 'inherit',
                      boxSizing: 'border-box',
                      color: '#1E293B'
                    }}
                  />
                  <button
                    id="btn-autopilot-start"
                    type="button"
                    onClick={() => runAutopilot()}
                    disabled={autopilotLoading}
                    style={{
                      width: '100%',
                      background: autopilotLoading ? '#E2E8F0' : '#154E8A',
                      color: autopilotLoading ? '#475569' : '#FFFFFF',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '8px 12px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: autopilotLoading ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '7px'
                    }}
                    title="Tổng hợp dữ kiện từ hồ sơ và soạn thảo bài viết"
                  >
                    <i className={`fa-solid ${autopilotLoading ? 'fa-circle-notch fa-spin' : 'fa-file-pen'}`} aria-hidden="true" />
                    <span>{autopilotLoading ? 'Đang tổng hợp dữ kiện...' : 'Tổng hợp dữ kiện & soạn bài'}</span>
                  </button>
                </div>

                {/* Source Files List */}
                <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E' }}>
                      Tài liệu đính kèm ({nonImageFiles.length})
                    </span>
                    {attachedFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={clearAllAttachments}
                        style={{
                          background: '#FEF2F2',
                          color: '#B91C1C',
                          border: '1px solid #FECACA',
                          borderRadius: '4px',
                          padding: '2px 8px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Xóa hết
                      </button>
                    )}
                  </div>
                  {nonImageFiles.length === 0 ? (
                    <div style={{ fontSize: '12px', color: '#526277', lineHeight: 1.5 }}>
                      Chưa có tệp tài liệu. Bấm Chọn tệp hoặc Mở quy trình công văn ở trên.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      {nonImageFiles.map((f, fi) => (
                        <div
                          key={`${f.name}_${fi}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#F4F7FB',
                            border: '1px solid #DCE6F2',
                            borderRadius: '4px',
                            padding: '5px 8px',
                            fontSize: '12px',
                            gap: '6px'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                            <span
                              style={{
                                background: f.name.endsWith('.xlsx') ? '#15803D' : f.name.endsWith('.pdf') ? '#B91C1C' : '#0F3D6E',
                                color: '#FFFFFF',
                                fontSize: '12px',
                                fontWeight: 700,
                                padding: '1px 5px',
                                borderRadius: '4px',
                                flexShrink: 0
                              }}
                            >
                              {f.name.split('.').pop().toUpperCase()}
                            </span>
                            <span style={{ color: '#1E293B', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={f.name}>
                              {f.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            aria-label={`Xóa tệp ${f.name}`}
                            onClick={() => removeAttachedFile(f.name)}
                            style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '12px', padding: '2px 4px', flexShrink: 0 }}
                            title="Xóa tệp khỏi hồ sơ"
                          >
                            <i className="fa-solid fa-xmark" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Event Photos Grid */}
                <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E' }}>
                      Ảnh sự kiện ({eventPhotos.length})
                    </span>
                  </div>
                  {eventPhotos.length === 0 ? (
                    <div style={{ fontSize: '12px', color: '#526277', lineHeight: 1.5 }}>
                      Chưa có ảnh sự kiện. Có thể tải từ máy, chọn từ Kho ảnh TDMU hoặc tạo ảnh FLUX.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                      {eventPhotos.map((p, pidx) => (
                        <div
                          key={`${p.url}_${pidx}`}
                          style={{
                            border: p.isFeatured ? '1.5px solid #0F3D6E' : p.visionError ? '1px solid #FECACA' : '1px solid #DCE6F2',
                            borderRadius: '6px',
                            overflow: 'hidden',
                            background: '#FFFFFF',
                            position: 'relative'
                          }}
                        >
                          <div style={{ position: 'relative' }}>
                            <img
                              width="160"
                              height="72"
                              src={p.url}
                              alt={p.caption || `Ảnh sự kiện ${pidx + 1}`}
                              style={{ width: '100%', height: '72px', objectFit: 'cover', display: 'block' }}
                            />
                            {p.isAnalyzingVision && (
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  background: 'rgba(15, 61, 110, 0.85)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: '#FFFFFF',
                                  gap: '3px',
                                  fontSize: '12px',
                                  fontWeight: 600
                                }}
                              >
                                <i className="fa-solid fa-eye" style={{ fontSize: '13px' }} aria-hidden="true" />
                                <span>Đang phân tích...</span>
                              </div>
                            )}
                          </div>
                          <div style={{ padding: '5px' }}>
                            {p.context && (
                              <div style={{ fontSize: '12px', color: '#154E8A', background: '#EAF2FB', borderRadius: '4px', padding: '1px 5px', marginBottom: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.context}>
                                {p.context}
                              </div>
                            )}
                            <input
                              type="text"
                              aria-label={`Chú thích ảnh sự kiện ${pidx + 1}`}
                              value={p.caption || ''}
                              onChange={(e) => updatePhotoCaption(pidx, e.target.value)}
                              style={{
                                width: '100%',
                                boxSizing: 'border-box',
                                border: '1px solid #94A3B8',
                                borderRadius: '4px',
                                padding: '3px 5px',
                                fontSize: '12px',
                                fontWeight: 500,
                                color: '#1E293B',
                                background: '#FFFFFF'
                              }}
                              placeholder="Chú thích ảnh..."
                            />
                            {p.visionError && (
                              <div style={{ fontSize: '12px', color: '#B91C1C', fontWeight: 600, marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.visionError}>
                                {p.visionError}
                              </div>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: '3px', padding: '4px 5px', background: '#F4F7FB', borderTop: '1px solid #DCE6F2', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => insertPhoto(p.url, p.caption)}
                              style={{ flex: 1, background: '#EAF2FB', color: '#154E8A', border: '1px solid #BFDBFE', borderRadius: '4px', fontSize: '12px', fontWeight: 700, padding: '2px 5px', cursor: 'pointer' }}
                              title="Chèn vào bài viết"
                            >
                              + Chèn
                            </button>
                            {movePhoto && (
                              <>
                                <button
                                  type="button"
                                  disabled={pidx === 0}
                                  aria-label={`Đưa ảnh ${pidx + 1} lên trước`}
                                  onClick={() => movePhoto(pidx, -1)}
                                  style={{ background: '#FFFFFF', color: pidx === 0 ? '#526277' : '#334155', border: '1px solid #94A3B8', borderRadius: '4px', fontSize: '12px', padding: '2px 5px', cursor: pidx === 0 ? 'not-allowed' : 'pointer', opacity: pidx === 0 ? 0.5 : 1 }}
                                  title="Đưa lên"
                                >
                                  <i className="fa-solid fa-arrow-up" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={pidx === eventPhotos.length - 1}
                                  aria-label={`Đưa ảnh ${pidx + 1} xuống sau`}
                                  onClick={() => movePhoto(pidx, 1)}
                                  style={{ background: '#FFFFFF', color: pidx === eventPhotos.length - 1 ? '#526277' : '#334155', border: '1px solid #94A3B8', borderRadius: '4px', fontSize: '12px', padding: '2px 5px', cursor: pidx === eventPhotos.length - 1 ? 'not-allowed' : 'pointer', opacity: pidx === eventPhotos.length - 1 ? 0.5 : 1 }}
                                  title="Đưa xuống"
                                >
                                  <i className="fa-solid fa-arrow-down" aria-hidden="true" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => triggerAiVision(pidx)}
                              disabled={p.isAnalyzingVision}
                              style={{ background: '#F0FDF4', color: '#15803D', border: '1px solid #BBF7D0', borderRadius: '4px', fontSize: '12px', fontWeight: 700, padding: '2px 5px', cursor: p.isAnalyzingVision ? 'wait' : 'pointer' }}
                              title="Tạo chú thích ảnh tự động"
                            >
                              Mô tả
                            </button>
                            <button
                              type="button"
                              aria-label={p.isFeatured ? 'Đang là ảnh đại diện' : `Đặt ảnh ${pidx + 1} làm ảnh đại diện`}
                              onClick={() => setFeaturedPhoto(pidx)}
                              style={{ background: p.isFeatured ? '#0F3D6E' : '#FFFFFF', color: p.isFeatured ? '#FFFFFF' : '#475569', border: '1px solid #94A3B8', borderRadius: '4px', fontSize: '12px', padding: '2px 5px', cursor: 'pointer' }}
                              title={p.isFeatured ? 'Ảnh đại diện' : 'Đặt làm ảnh đại diện'}
                            >
                              <i className="fa-solid fa-bookmark" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Xóa ảnh ${pidx + 1} khỏi hồ sơ`}
                              onClick={() => removePhoto(pidx)}
                              style={{ background: '#FEF2F2', color: '#B91C1C', border: '1px solid #FECACA', borderRadius: '4px', fontSize: '12px', padding: '2px 5px', cursor: 'pointer' }}
                              title="Xóa ảnh này khỏi hồ sơ"
                            >
                              <i className="fa-solid fa-xmark" aria-hidden="true" />
                            </button>
                          </div>
                          {p.isFeatured && (
                            <span style={{ position: 'absolute', top: '4px', left: '4px', background: '#0F3D6E', color: '#FFFFFF', fontSize: '12px', fontWeight: 700, padding: '1px 5px', borderRadius: '4px' }}>
                              Đại diện
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {/* TAB 2: KIEM CHUNG */}
          {copilotTab === 'verify' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '12px', background: '#F4F7FB' }}>
              {/* Audit Controls */}
              <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F3D6E', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                  <span>Đối chiếu dữ kiện bài viết</span>
                </div>
                <p style={{ margin: 0, fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
                  Kiểm tra tên cán bộ, chức vụ, đơn vị, mốc thời gian và số liệu với cơ sở dữ liệu Công đoàn TDMU và hồ sơ đính kèm.
                </p>
                {onRunFactCheck ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      disabled={factCheckLoading}
                      onClick={() => onRunFactCheck(false)}
                      style={{
                        background: factCheckLoading ? '#E2E8F0' : '#FFFFFF',
                        border: '1px solid #94A3B8',
                        color: factCheckLoading ? '#475569' : '#0F3D6E',
                        borderRadius: '6px',
                        padding: '8px 10px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: factCheckLoading ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {factCheckLoading ? 'Đang soát...' : 'Soát nhanh CSDL'}
                    </button>
                    <button
                      type="button"
                      disabled={factCheckLoading}
                      onClick={() => onRunFactCheck(true)}
                      style={{
                        background: factCheckLoading ? '#E2E8F0' : '#154E8A',
                        border: 'none',
                        color: factCheckLoading ? '#475569' : '#FFFFFF',
                        borderRadius: '6px',
                        padding: '8px 10px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: factCheckLoading ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Đối chiếu dữ kiện
                    </button>
                  </div>
                ) : (
                  <div style={{ fontSize: '12px', color: '#526277' }}>
                    Chuyển sang kênh Bài báo Web để chạy đối chiếu toàn bài.
                  </div>
                )}

                {selectedText && (
                  <button
                    type="button"
                    disabled={passageAuditLoading}
                    onClick={handleQuickAuditClick}
                    style={{
                      background: passageAuditLoading ? '#E2E8F0' : '#EAF2FB',
                      border: '1px solid #BFDBFE',
                      color: passageAuditLoading ? '#475569' : '#154E8A',
                      borderRadius: '6px',
                      padding: '7px 10px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: passageAuditLoading ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <i className="fa-solid fa-magnifying-glass-chart" aria-hidden="true" />
                    <span>{passageAuditLoading ? 'Đang đối chiếu đoạn chọn...' : 'Đối chiếu đoạn văn đang chọn'}</span>
                  </button>
                )}
              </div>

              {/* Inline Findings from Fact Check */}
              {factCheckReport && (
                <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '12px',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      background: factCheckReport.counts?.contradicted ? '#FEF2F2' : '#F0FDF4',
                      border: `1px solid ${factCheckReport.counts?.contradicted ? '#FECACA' : '#BBF7D0'}`
                    }}
                  >
                    <strong style={{ color: factCheckReport.counts?.contradicted ? '#B91C1C' : '#15803D' }}>
                      Độ tin cậy {factCheckReport.trustScore}/100 ({factCheckReport.counts?.contradicted || 0} sai lệch · {factCheckReport.counts?.unsupported || 0} thiếu nguồn)
                    </strong>
                    {onClearFactReport && (
                      <button
                        type="button"
                        aria-label="Xóa kết quả kiểm chứng"
                        onClick={onClearFactReport}
                        style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '12px', padding: '0 4px' }}
                      >
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {(factCheckReport.findings || []).length === 0 ? (
                    <div style={{ fontSize: '12px', color: '#15803D', padding: '4px 2px' }}>
                      Không phát hiện sai lệch so với dữ liệu hiện có.
                    </div>
                  ) : (
                    (factCheckReport.findings || []).map((f) => {
                      const isErr = f.status === 'CONTRADICTED' || f.status === 'OUTDATED';
                      const isWarn = f.status === 'UNSUPPORTED';
                      return (
                        <div
                          key={f.id}
                          style={{
                            fontSize: '12px',
                            padding: '8px',
                            borderRadius: '6px',
                            background: isErr ? '#FEF2F2' : (isWarn ? '#EAF2FB' : '#F0FDF4'),
                            border: `1px solid ${isErr ? '#FECACA' : (isWarn ? '#BFDBFE' : '#BBF7D0')}`
                          }}
                        >
                          <div style={{ fontWeight: 700, color: isErr ? '#B91C1C' : (isWarn ? '#154E8A' : '#15803D') }}>
                            {isErr ? 'Sai lệch' : (isWarn ? 'Thiếu nguồn' : 'Khớp nguồn')}: {f.claim}
                          </div>
                          {f.evidence && (
                            <div style={{ color: '#334155', marginTop: '3px', lineHeight: 1.45 }}>{f.evidence}</div>
                          )}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px', gap: '6px' }}>
                            <span style={{ fontSize: '12px', color: '#526277' }}>{f.sourceRef}</span>
                            {f.suggestedFix && onApplyFactFix && (
                              <button
                                type="button"
                                onClick={() => onApplyFactFix(f.suggestedFix)}
                                style={{
                                  background: '#154E8A',
                                  color: '#FFFFFF',
                                  border: 'none',
                                  borderRadius: '4px',
                                  padding: '3px 8px',
                                  fontSize: '12px',
                                  fontWeight: 700,
                                  cursor: 'pointer'
                                }}
                              >
                                Sửa ngay
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Passage Audit Results */}
              {passageAudits.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                    Kết quả đối chiếu đoạn gần đây ({passageAudits.length})
                  </div>
                  {passageAudits.slice(-3).reverse().map((msg) => (
                    <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E' }}>Đối chiếu đoạn văn bản</span>
                        <span style={{ fontSize: '12px', fontWeight: 700, padding: '1px 7px', borderRadius: '4px', background: '#EAF2FB', color: '#154E8A', border: '1px solid #BFDBFE' }}>
                          {msg.verdict || 'Đã soát'}
                        </span>
                      </div>
                      {msg.summary && (
                        <div style={{ fontSize: '12px', color: '#1E293B', lineHeight: 1.5 }}>{msg.summary}</div>
                      )}
                      <div style={{ fontSize: '12px', color: '#526277', textAlign: 'right' }}>{msg.ts}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Compact Knowledge Base Status Card */}
              <div style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E' }}>
                    Kho tri thức &amp; cấu hình AI
                  </span>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#15803D', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '4px', padding: '1px 6px' }}>
                    {configuredProvidersCount > 0 ? `${configuredProvidersCount} khóa cục bộ` : 'Khóa máy chủ'}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#526277', lineHeight: 1.45 }}>
                  Dữ liệu kiểm chứng lấy từ danh mục nhân sự, đơn vị, công văn TDMU và tài liệu đã nạp.
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '2px' }}>
                  <a
                    href="#settings"
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#154E8A',
                      textDecoration: 'underline',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <i className="fa-solid fa-database" aria-hidden="true" />
                    <span>Mở Kho tri thức (#settings)</span>
                  </a>
                  {onOpenAiSettings && (
                    <button
                      type="button"
                      onClick={onOpenAiSettings}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#475569',
                        textDecoration: 'underline',
                        cursor: 'pointer'
                      }}
                    >
                      Cài đặt khóa AI
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: HIEU DINH */}
          {copilotTab === 'edit' && (
            <>
              <div style={{ flex: 1, overflowY: 'auto', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '10px', background: '#F4F7FB' }}>
                {editorialFeed.map((msg) => {
                  if (msg.type === 'passage_audit') {
                    const verdictRaw = String(msg.verdict || '').trim();
                    const verdictUpper = verdictRaw.toUpperCase();
                    const isBlocked = verdictUpper.includes('CHẶN') || /FAIL|BLOCK|ERROR/i.test(verdictUpper);
                    const isNeedsVerify = !isBlocked && (verdictUpper.includes('XÁC MINH') || /WARN|VERIFY/i.test(verdictUpper));
                    const isPass = !isBlocked && !isNeedsVerify && (verdictUpper.includes('QUA') || /PASS|OK/i.test(verdictUpper));
                    const badgeStyle = isBlocked
                      ? { background: '#FEF2F2', color: '#B91C1C', border: '1px solid #FECACA' }
                      : isNeedsVerify
                        ? { background: '#EAF2FB', color: '#154E8A', border: '1px solid #BFDBFE' }
                        : isPass
                          ? { background: '#F0FDF4', color: '#15803D', border: '1px solid #BBF7D0' }
                          : { background: '#F1F5F9', color: '#334155', border: '1px solid #CBD5E1' };

                    return (
                      <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-magnifying-glass-chart" aria-hidden="true" />
                            <span>Đối chiếu đoạn văn bản</span>
                          </span>
                          <span style={{ fontSize: '12px', fontWeight: 700, padding: '1px 7px', borderRadius: '4px', ...badgeStyle }}>
                            {verdictRaw || 'Đã soát'}
                          </span>
                        </div>
                        {msg.passage && (
                          <div style={{ fontSize: '12px', color: '#475569', fontStyle: 'italic', background: '#F4F7FB', borderLeft: '3px solid #154E8A', padding: '5px 8px', borderRadius: '0 4px 4px 0' }}>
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
                          <div style={{ fontSize: '12px', color: '#1E293B', lineHeight: 1.5 }}>{msg.summary}</div>
                        )}
                        {Array.isArray(msg.styleIssues) && msg.styleIssues.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>Lưu ý văn phong:</div>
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
                                    <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '2px' }}>
                                      {itemLabel}
                                    </div>
                                  )}
                                  <div style={{ fontWeight: 600 }}>{it.claim || it.title || it.type || 'Chi tiết kiểm chứng'}</div>
                                  {itemReason && <div style={{ marginTop: '2px' }}>{itemReason}</div>}
                                  {it.suggestion && it.suggestion !== itemReason && (
                                    <div style={{ marginTop: '3px', fontSize: '12px', fontWeight: 600 }}>Gợi ý: {it.suggestion}</div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div style={{ fontSize: '12px', color: '#526277', textAlign: 'right' }}>{msg.ts}</div>
                      </div>
                    );
                  }

                  if (msg.type === 'progress') {
                    return (
                      <div key={msg.id} style={{ background: '#FFFFFF', color: '#1E293B', border: '1px solid #DCE6F2', borderRadius: '8px', padding: '10px 12px', fontSize: '12px', lineHeight: 1.55 }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <i className="fa-solid fa-list-check" aria-hidden="true" />
                          <span>{msg.title || 'Tiến độ xử lý'}</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          {(msg.steps || []).map((st, si) => (
                            <div key={si} style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                              {st.status === 'running' ? (
                                <i className="fa-solid fa-circle-notch fa-spin" style={{ color: '#154E8A', fontSize: '12px' }} aria-hidden="true" />
                              ) : st.status === 'done' ? (
                                <i className="fa-solid fa-circle-check" style={{ color: '#15803D', fontSize: '12px' }} aria-hidden="true" />
                              ) : (
                                <i className="fa-solid fa-circle-xmark" style={{ color: '#B91C1C', fontSize: '12px' }} aria-hidden="true" />
                              )}
                              <span style={{ color: st.status === 'running' ? '#154E8A' : st.status === 'done' ? '#1E293B' : '#B91C1C', fontWeight: st.status === 'running' ? 600 : 400 }}>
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
                      <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #154E8A', borderRadius: '8px', padding: '10px 12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E', display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <i className="fa-solid fa-code-compare" aria-hidden="true" />
                            <span>So sánh thay đổi ({msg.isSelection ? 'Đoạn đang chọn' : 'Toàn bài'})</span>
                          </div>
                        </div>
                        <div style={{ fontSize: '12px', color: '#526277', marginBottom: '6px' }}>
                          <span style={{ color: '#B91C1C', fontWeight: 700 }}>Đỏ: Đã xóa</span> · <span style={{ color: '#15803D', fontWeight: 700 }}>Xanh: Viết mới</span>
                        </div>
                        <div style={{ background: '#F4F7FB', padding: '8px 10px', borderRadius: '6px', border: '1px solid #DCE6F2', fontSize: '12px', lineHeight: 1.6, maxHeight: '160px', overflowY: 'auto', marginBottom: '8px', color: '#1E293B' }}>
                          {(msg.diffParts || []).map((part, pi) => {
                            if (part.added) return <ins key={pi} style={{ background: '#F0FDF4', color: '#15803D', textDecoration: 'none', fontWeight: 600, padding: '1px 2px', borderRadius: '4px' }}>{part.value}</ins>;
                            if (part.removed) return <del key={pi} style={{ background: '#FEF2F2', color: '#B91C1C', padding: '1px 2px', borderRadius: '4px' }}>{part.value}</del>;
                            return <span key={pi}>{part.value}</span>;
                          })}
                        </div>
                        {msg.isAccepted ? (
                          <div style={{ background: '#F0FDF4', color: '#15803D', border: '1px solid #BBF7D0', padding: '6px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <i className="fa-solid fa-circle-check" aria-hidden="true" /> Đã áp dụng vào bài viết
                          </div>
                        ) : msg.isDiscarded ? (
                          <div style={{ background: '#F1F5F9', color: '#475569', padding: '6px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 600 }}>
                            Đã bỏ qua thay đổi
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => acceptDiff(msg)}
                              style={{ flex: 1, background: '#15803D', color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Chấp nhận áp dụng
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setChatMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, isDiscarded: true } : m)));
                                setActiveDiff(null);
                              }}
                              style={{ background: '#FFFFFF', color: '#475569', border: '1px solid #94A3B8', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Bỏ qua
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (msg.sender === 'user') {
                    return (
                      <div
                        key={msg.id}
                        style={{
                          alignSelf: 'flex-end',
                          maxWidth: '92%',
                          background: '#0F3D6E',
                          color: '#FFFFFF',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          fontSize: '12px',
                          lineHeight: 1.5
                        }}
                      >
                        {msg.scope && (
                          <div style={{ fontSize: '12px', color: '#E2E8F0', marginBottom: '4px' }}>{msg.scope}</div>
                        )}
                        <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid rgba(226,232,240,0.2)', fontSize: '12px', color: '#E2E8F0' }}>
                          <button
                            type="button"
                            onClick={() => rollbackToTurn(msg.id)}
                            style={{ background: 'none', border: 'none', color: '#E2E8F0', cursor: 'pointer', padding: 0, fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title="Hoàn tác nội dung về trước lượt này"
                          >
                            <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" />
                            <span>Hoàn tác</span>
                          </button>
                          <span>{msg.ts}</span>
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
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: 'flex-start',
                        maxWidth: '94%',
                        background: '#FFFFFF',
                        border: '1px solid #DCE6F2',
                        color: '#1E293B',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        lineHeight: 1.55
                      }}
                    >
                      {msg.toolCalls && msg.toolCalls.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
                          {msg.toolCalls.map((tc, tci) => (
                            <div key={tci} style={{ background: '#F4F7FB', border: '1px solid #DCE6F2', borderRadius: '6px', padding: '5px 8px', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                                {tc.status === 'running' ? (
                                  <i className="fa-solid fa-gear fa-spin" style={{ color: '#154E8A', fontSize: '12px' }} aria-hidden="true" />
                                ) : (
                                  <i className="fa-solid fa-circle-check" style={{ color: '#15803D', fontSize: '12px' }} aria-hidden="true" />
                                )}
                                <span style={{ fontWeight: 600, color: tc.status === 'running' ? '#154E8A' : '#1E293B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {tc.statusText || tc.toolName}
                                </span>
                              </div>
                              {tc.result?.action === 'export_ready' && (
                                <a
                                  href={tc.result.downloadUrl}
                                  download
                                  style={{
                                    background: tc.result.format === 'docx' ? '#15803D' : '#B91C1C',
                                    color: '#FFFFFF',
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    textDecoration: 'none',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    flexShrink: 0
                                  }}
                                >
                                  <i className={tc.result.format === 'docx' ? 'fa-solid fa-file-word' : 'fa-solid fa-file-pdf'} aria-hidden="true" /> Tải {tc.result.format.toUpperCase()}
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>

                      {isWelcomeMsg ? (
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px', paddingTop: '4px', borderTop: '1px solid #DCE6F2', fontSize: '12px', color: '#526277' }}>
                          {msg.ts}
                        </div>
                      ) : (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', paddingTop: '5px', borderTop: '1px solid #DCE6F2', fontSize: '12px', color: '#526277', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => regenerateAiResponse(msg.id)}
                              disabled={aiLoading}
                              style={{ background: 'none', border: 'none', color: aiLoading ? '#526277' : '#154E8A', cursor: aiLoading ? 'not-allowed' : 'pointer', padding: 0, fontSize: '12px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              title="Tạo lại phản hồi khác cho yêu cầu này"
                            >
                              <i className="fa-solid fa-rotate-right" aria-hidden="true" />
                              <span>Tạo lại</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Sao chép nội dung phản hồi"
                              onClick={() => {
                                navigator.clipboard.writeText(msg.text);
                                showRollbackToast('Đã sao chép nội dung.');
                              }}
                              style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '0 2px', fontSize: '12px', display: 'inline-flex', alignItems: 'center' }}
                              title="Sao chép nội dung"
                            >
                              <i className="fa-regular fa-copy" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => rollbackToTurn(msg.id)}
                              style={{ background: '#F4F7FB', border: '1px solid #94A3B8', color: '#0F3D6E', borderRadius: '4px', padding: '2px 7px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              title="Hoàn tác thay đổi về trước lượt này"
                            >
                              <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" />
                              <span>Hoàn tác</span>
                            </button>
                          </div>
                          <span>{msg.ts}</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {(aiLoading || passageAuditLoading) && (
                  <div style={{ alignSelf: 'flex-start', background: '#FFFFFF', border: '1px solid #DCE6F2', padding: '7px 10px', borderRadius: '6px', fontSize: '12px', color: '#475569' }}>
                    <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '6px', color: '#154E8A' }} aria-hidden="true" />
                    {passageAuditLoading ? 'Đang đối chiếu đoạn văn bản...' : 'Đang phân tích và xử lý...'}
                  </div>
                )}
                <div ref={chatBottomRef} />
              </div>

              {/* Contextual Selection Actions + Command Box */}
              <div style={{ borderTop: '1px solid #DCE6F2', background: '#FFFFFF', flexShrink: 0 }}>
                {selectedText ? (
                  <div style={{ padding: '10px 12px', background: '#F4F7FB', borderBottom: '1px solid #DCE6F2' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#0F3D6E' }}>Đoạn đang chọn</span>
                        <span style={{ color: '#526277', fontSize: '12px' }}>({selectedText.length} ký tự)</span>
                      </div>
                      <button
                        type="button"
                        aria-label="Bỏ chọn đoạn văn bản"
                        onClick={clearSelection}
                        style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: '12px', padding: '2px 6px' }}
                        title="Bỏ chọn"
                      >
                        <i className="fa-solid fa-xmark" aria-hidden="true" />
                      </button>
                    </div>

                    <div style={{ fontSize: '12px', color: '#475569', fontStyle: 'italic', background: '#FFFFFF', padding: '6px 9px', borderRadius: '6px', border: '1px solid #DCE6F2', marginBottom: '8px', maxHeight: '48px', overflowY: 'auto', lineHeight: 1.4 }}>
                      &quot;{selectedText}&quot;
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button
                        type="button"
                        disabled={passageAuditLoading || aiInlineLoading}
                        onClick={() => (onRunPassageAudit ? onRunPassageAudit(selectedText) : handleQuickAuditClick())}
                        style={{
                          gridColumn: 'span 2',
                          background: passageAuditLoading || aiInlineLoading ? '#E2E8F0' : '#154E8A',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '6px 10px',
                          fontSize: '12px',
                          color: passageAuditLoading || aiInlineLoading ? '#475569' : '#FFFFFF',
                          cursor: passageAuditLoading || aiInlineLoading ? 'not-allowed' : 'pointer',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <i className="fa-solid fa-magnifying-glass-chart" aria-hidden="true" />
                        <span>{passageAuditLoading ? 'Đang đối chiếu đoạn này...' : 'Đối chiếu đoạn này'}</span>
                      </button>

                      {[
                        { label: 'Sửa tự nhiên', prompt: 'Viết lại đoạn văn này tự nhiên, mạch lạc, giữ nguyên ý nghĩa cốt lõi' },
                        { label: 'Rút gọn súc tích', prompt: 'Rút ngắn đoạn này còn 1-2 câu súc tích, giữ nguyên số liệu và thông tin quan trọng' },
                        { label: 'Chuẩn trang trọng', prompt: 'Biên tập lại đoạn này theo văn phong báo chí hành chính trang trọng của Công đoàn' },
                        { label: 'Sửa chính tả & câu', prompt: 'Sửa toàn bộ lỗi chính tả, ngữ pháp và trau chuốt câu từ rõ nghĩa' }
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={aiInlineLoading}
                          onClick={() => handleAiInlineEdit(selectedText, chip.prompt)}
                          style={{
                            background: aiInlineLoading ? '#E2E8F0' : '#FFFFFF',
                            border: '1px solid #94A3B8',
                            borderRadius: '6px',
                            padding: '6px 8px',
                            fontSize: '12px',
                            color: aiInlineLoading ? '#475569' : '#0F3D6E',
                            cursor: aiInlineLoading ? 'not-allowed' : 'pointer',
                            fontWeight: 600,
                            textAlign: 'center'
                          }}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    {aiInlineLoading && (
                      <div style={{ marginTop: '7px', textAlign: 'center', fontSize: '12px', color: '#154E8A', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> Đang hiệu đính đoạn văn...
                      </div>
                    )}
                  </div>
                ) : quickChipsOpen ? (
                  <div style={{ padding: '8px 10px', background: '#F4F7FB', display: 'flex', flexWrap: 'wrap', gap: '5px', borderBottom: '1px solid #DCE6F2' }}>
                    {activeChannel === 'fb' && [
                      { icon: 'fa-pen-nib', label: 'Soạn nội dung Facebook', action: () => generateFbWithAi() },
                      { icon: 'fa-link', label: 'Chèn liên kết bài', action: () => insertArticleLinkToChannel('fb') },
                      { icon: 'fa-paperclip', label: 'Liên kết tài liệu', action: () => insertDocLinksToChannel('fb') },
                      { icon: 'fa-hashtag', label: 'Thêm hashtag TDMU', action: () => runAi('Thêm các hashtag nhận diện Công đoàn TDMU') },
                      { icon: 'fa-images', label: 'Liên kết album ảnh', action: () => insertPhotoLinksToChannel() }
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          setQuickChipsOpen(false);
                          chip.action();
                        }}
                        style={{ background: '#FFFFFF', border: '1px solid #94A3B8', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', color: '#1E293B', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <i className={`fa-solid ${chip.icon}`} style={{ color: '#154E8A' }} aria-hidden="true" /> {chip.label}
                      </button>
                    ))}

                    {activeChannel === 'zalo' && [
                      { icon: 'fa-bullhorn', label: 'Soạn tin nhóm Zalo', action: () => generateZaloWithAi() },
                      { icon: 'fa-list-check', label: 'Tóm tắt 3 ý chính', action: () => runAi('Tóm tắt 3 ý chính súc tích nhất từ bài báo cho Zalo') },
                      { icon: 'fa-paperclip', label: 'Chèn liên kết tài liệu', action: () => insertDocLinksToChannel('zalo') },
                      { icon: 'fa-link', label: 'Chèn liên kết bài', action: () => insertArticleLinkToChannel('zalo') }
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          setQuickChipsOpen(false);
                          chip.action();
                        }}
                        style={{ background: '#FFFFFF', border: '1px solid #94A3B8', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', color: '#1E293B', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <i className={`fa-solid ${chip.icon}`} style={{ color: '#154E8A' }} aria-hidden="true" /> {chip.label}
                      </button>
                    ))}

                    {(activeChannel === 'web' || activeChannel === 'schedule') && [
                      { icon: 'fa-magnifying-glass', label: 'Kiểm tra chính tả & dữ kiện', action: handleQuickAuditClick },
                      { icon: 'fa-shield-halved', label: 'Đối chiếu dữ kiện', action: () => (onRunFactCheck ? onRunFactCheck(true) : runAi('Kiểm chứng toàn bộ tên cán bộ, chức vụ, địa điểm và số liệu trong bài viết')) },
                      { icon: 'fa-feather', label: 'Chuẩn văn phong Công đoàn', action: () => runAi('Rà soát và chỉnh sửa câu chữ theo văn phong các bài tin Công đoàn TDMU, giữ nguyên số liệu và bố cục.') },
                      { icon: 'fa-images', label: 'Chọn ảnh kho TDMU', action: () => openWorkflowTool(3, 'media') },
                      { icon: 'fa-image', label: 'Tạo ảnh FLUX', action: () => openWorkflowTool(3, 'flux') }
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => chip.action()}
                        style={{ background: '#FFFFFF', border: '1px solid #94A3B8', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', color: '#1E293B', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <i className={`fa-solid ${chip.icon}`} style={{ color: '#154E8A' }} aria-hidden="true" /> {chip.label}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div style={{ padding: '10px 12px', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label htmlFor="ai-prompt-input" style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                    Yêu cầu hiệu đính
                  </label>
                  <textarea
                    id="ai-prompt-input"
                    value={aiPrompt}
                    rows={3}
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    autoComplete="off"
                    onChange={(e) => setAiPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        runAi();
                      }
                    }}
                    placeholder={
                      selectedText
                        ? 'Nhập yêu cầu chỉnh sửa đoạn đang chọn...'
                        : activeChannel === 'fb'
                          ? 'Nhập yêu cầu biên tập bài Facebook...'
                          : activeChannel === 'zalo'
                            ? 'Nhập yêu cầu soạn bản tin Zalo...'
                            : 'Nhập yêu cầu biên tập (Enter gửi, Shift+Enter xuống dòng)...'
                    }
                    style={{
                      width: '100%',
                      minHeight: '64px',
                      maxHeight: '150px',
                      padding: '8px 10px',
                      border: '1px solid #94A3B8',
                      borderRadius: '6px',
                      fontSize: '12.5px',
                      lineHeight: 1.5,
                      background: '#FFFFFF',
                      color: '#1E293B',
                      resize: 'vertical',
                      fontFamily: 'inherit',
                      boxSizing: 'border-box'
                    }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <button
                      type="button"
                      id="btn-toggle-ai-prompts"
                      aria-expanded={quickChipsOpen}
                      onClick={() => setQuickChipsOpen((v) => !v)}
                      style={{
                        background: quickChipsOpen ? '#EAF2FB' : '#FFFFFF',
                        color: quickChipsOpen ? '#0F3D6E' : '#475569',
                        border: '1px solid #94A3B8',
                        borderRadius: '6px',
                        padding: '5px 9px',
                        fontSize: '12px',
                        fontWeight: 600,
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
                        background: aiLoading ? '#E2E8F0' : '#154E8A',
                        color: aiLoading ? '#475569' : '#FFFFFF',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '7px 14px',
                        fontSize: '12px',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        cursor: aiLoading ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                      title="Gửi yêu cầu hiệu đính"
                    >
                      <i className={`fa-solid ${aiLoading ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`} aria-hidden="true" />
                      <span>{aiLoading ? 'Đang xử lý...' : 'Gửi yêu cầu'}</span>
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
