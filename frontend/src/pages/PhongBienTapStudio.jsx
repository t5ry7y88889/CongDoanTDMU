import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getStoredToken, getStoredUser, isStaffUser, clearAuthSession } from '../utils/authFetch';
import StudioEditorialBriefPanel from '../components/admin/studio/StudioEditorialBriefPanel';
import HopThoaiDangNhap from '../components/admin/HopThoaiDangNhap.modal';
import StudioMasterSidebar from '../components/admin/studio/StudioMasterSidebar';
import StudioTopHeader from '../components/admin/studio/StudioTopHeader';
import StudioDraftsDrawer from '../components/admin/studio/StudioDraftsDrawer';
import StudioFacebookChannel from '../components/admin/studio/StudioFacebookChannel';
import StudioZaloChannel from '../components/admin/studio/StudioZaloChannel';
import StudioScheduleChannel from '../components/admin/studio/StudioScheduleChannel';
import StudioCopilotSidebar from '../components/admin/studio/StudioCopilotSidebar';
import StudioAiSettingsModal from '../components/admin/studio/StudioAiSettingsModal';
import StudioOmnichannelModal from '../components/admin/studio/StudioOmnichannelModal';
import StudioChannelConfigModal from '../components/admin/studio/StudioChannelConfigModal';
import StudioZaloQrModal from '../components/admin/studio/StudioZaloQrModal';
import StudioWebEditorCanvas from '../components/admin/studio/StudioWebEditorCanvas';
import StudioAdminModulesRouter from '../components/admin/studio/StudioAdminModulesRouter';
import StudioRestrictedAccess from '../components/admin/studio/StudioRestrictedAccess';
import useZaloBot from '../components/admin/studio/useZaloBot';
import useStudioChannels from '../components/admin/studio/useStudioChannels';
import { useStudioDrafts } from '../hooks/useStudioDrafts';
import { exportStudioArticleToWord, exportStudioArticleToPdf } from '../components/admin/studio/studioDocumentExport';
import {
  createMessageId,
  nowTimeLabel,
  getEditorContent
} from '../components/admin/studio/studioHelpers';
import useStudioNavigation from '../components/admin/studio/hooks/useStudioNavigation';
import useStudioAiSettings from '../components/admin/studio/hooks/useStudioAiSettings';
import useStudioMediaUpload from '../components/admin/studio/hooks/useStudioMediaUpload';
import useStudioDraftActions from '../components/admin/studio/hooks/useStudioDrafts';
import useStudioAgentChat from '../components/admin/studio/hooks/useStudioAgentChat';
import useStudioPublishing from '../components/admin/studio/hooks/useStudioPublishing';
import { EMPTY_EDITORIAL_BRIEF } from '../components/admin/studio/hooks/studioEditorUtils';
import '../components/admin/studio/studio.css';


export default function AdminStudio() {


  // ── Content ──────────────────────────────────────────────────────────────────
  const [activeArticleId, setActiveArticleId] = useState(null);
  const [activeArticleStatus, setActiveArticleStatus] = useState('draft');
  const [activeArticleReviewNotes, setActiveArticleReviewNotes] = useState('');
  const [title, setTitle] = useState('');
  const [sapo, setSapo] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [activeChannel, setActiveChannel] = useState(() => {
    try {
      return (window.location.hash.includes('zalo') || window.location.search.includes('zalo')) ? 'zalo' : 'web';
    } catch {
      return 'web';
    }
  });

  // ── Facebook Studio ───────────────────────────────────────────────────────────
  const [fbCaption, setFbCaption] = useState('');
  const [fbSelectedPhotos, setFbSelectedPhotos] = useState([]);
  const [fbRatio, setFbRatio] = useState('1:1');

  // ── Zalo Studio ───────────────────────────────────────────────────────────────
  const [zaloText, setZaloText] = useState('');
  const [zaloPhoto, setZaloPhoto] = useState(null);
  const [zaloTargetMode] = useState('group');
  const [zaloGroupLinkDraft, setZaloGroupLinkDraft] = useState(null);

  // ── Schedule ──────────────────────────────────────────────────────────────────
  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduleChannels, setScheduleChannels] = useState({ web: true, fb: true, zalo: false });

  // ── Omnichannel Multi-channel Publishing ──────────────────────────────────────
  const [omnichannelModalOpen, setOmnichannelModalOpen] = useState(false);
  const [isPublishingNow, setIsPublishingNow] = useState(false);
  const [publishResult, setPublishResult] = useState(null);
  const [omniChannels, setOmniChannels] = useState({ web: true, fb: true, zalo: true });
  const [factCheckReport, setFactCheckReport] = useState(null);
  const [factCheckLoading, setFactCheckLoading] = useState(false);

  // ── Drafts drawer (tự thu gọn trên màn hình <= 1500px để nhường không gian soạn thảo rộng rãi) ──
  const [isStartingNewArticle, setIsStartingNewArticle] = useState(true);
  const navigate = useNavigate();
  const [authModalOpen, setAuthModalOpen] = useState(() => {
    try {
      return window.location.search.includes('login') || window.location.hash === '#login';
    } catch {
      return false;
    }
  });
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());

  const restoreLocalDraft = useCallback((saved) => {
    setTitle(saved.title || '');
    setSapo(saved.sapo || '');
    setBodyHtml(saved.bodyHtml || '');
    if (saved.activeArticleId) setActiveArticleId(saved.activeArticleId);
    if (saved.bodyHtml) editorRef.current?.setData?.(saved.bodyHtml);
  }, []);

  const { draftsOpen, setDraftsOpen, draftsList, draftsLoading, fetchDrafts } = useStudioDrafts({
    authChecking,
    currentUser,
    onRestoreLocalDraft: restoreLocalDraft
  });

  useEffect(() => {
    let cancelled = false;
    const token = getStoredToken();
    const cached = getStoredUser();
    if (!token || !isStaffUser(cached)) {
      clearAuthSession();
      navigate('/dang-nhap?redirect=/admin', { replace: true });
      return;
    }
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Unauthorized'))))
      .then((res) => {
        if (cancelled) return;
        if (res && res.success && res.user && isStaffUser(res.user)) {
          setCurrentUser(res.user);
          try { localStorage.setItem('tdmu_user', JSON.stringify(res.user)); } catch {}
          setAuthChecking(false);
        } else {
          clearAuthSession();
          navigate('/dang-nhap?redirect=/admin', { replace: true });
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearAuthSession();
        navigate('/dang-nhap?redirect=/admin', { replace: true });
      });
    return () => { cancelled = true; };
  }, [navigate]);

  // ── Right AI panel ────────────────────────────────────────────────────────────
  const [rightWidth, setRightWidth] = useState(320);
  const [rightPinned, setRightPinned] = useState(true);
  const [rightHovered, setRightHovered] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const isDragging = useRef(false);

  // ── Autosave ──────────────────────────────────────────────────────────────────
  const [lastSaveTime, setLastSaveTime] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // ── Selection + AI ────────────────────────────────────────────────────────────
  const [selectedText, setSelectedText] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInlineLoading, setAiInlineLoading] = useState(false); // Bubble Menu loading state

  // ── Unified Snapshot Stack (Rollback duy nhất cho cả Groq + Gemini + User) ──
  const [_snapshotStack, setSnapshotStack] = useState([]); // [{id, ts, label, by, title, sapo, bodyHtml}]
  const pushSnapshot = useCallback((label = 'Thay đổi', by = 'user') => {
    const snap = {
      id: createMessageId(),
      ts: nowTimeLabel(),
      label,
      by,
      title,
      sapo,
      bodyHtml: getEditorContent(editorRef.current, bodyHtml),
    };
    setSnapshotStack(prev => [...prev.slice(-19), snap]); // Giữ tối đa 20 snapshots
    return snap;
  }, [title, sapo, bodyHtml]);

  // ── Rollback & Branching Tree State ──────────────────────────────────────────
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editPromptText, setEditPromptText] = useState('');
  const [rollbackNotification, setRollbackNotification] = useState('');
  const [activeDiff, setActiveDiff] = useState(null);
  const [chatMessages, setChatMessages] = useState(() => [{
    id: 1, sender: 'ai', isWelcome: true,
    text: 'Trợ lý Biên tập Công đoàn TDMU đã sẵn sàng. Bôi đen đoạn văn để yêu cầu hiệu đính, hoặc gửi yêu cầu tổng hợp bài viết.',
    ts: nowTimeLabel()
  }]);

  // ── Files, Photos & Editorial Brief ───────────────────────────────────────────
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [eventPhotos, setEventPhotos] = useState([]); // [{url, caption, isFeatured, selected, context}]
  const [editorialBrief, setEditorialBrief] = useState(EMPTY_EDITORIAL_BRIEF);
  const [passageAuditLoading, setPassageAuditLoading] = useState(false);
  const featuredPhoto = eventPhotos.find(p => p.isFeatured) || eventPhotos[0];
  const activeDossier = draftsList.find(d => d.id === activeArticleId) || null;

  // ── Autopilot ─────────────────────────────────────────────────────────────────
  const [autopilotPrompt, setAutopilotPrompt] = useState('');
  const [autopilotLoading, setAutopilotLoading] = useState(false);

  // ── AI Settings Modal ─────────────────────────────────────────────────────────

  // ── Drop zone ─────────────────────────────────────────────────────────────────
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // ── Refs ──────────────────────────────────────────────────────────────────────
  const editorRef = useRef(null);
  const chatBottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const portalIframeRef = useRef(null);
  const fbFileInputRef = useRef(null);
  const zaloFileInputRef = useRef(null);

  // ═══════════════════════════════════════════════════════════════════════════
  // ACTIVITY LOG
  // ═══════════════════════════════════════════════════════════════════════════
  const log = useCallback((text, status = 'done') => {
    if (status === 'error') console.warn('[Studio]', text);
  }, []);

  // ═══════════════════════════════════════════════════════════════════════════
  // DRAFTS (hook initialized above activeDossier to avoid TDZ)
  // ═══════════════════════════════════════════════════════════════════════════



  // ═══════════════════════════════════════════════════════════════════════════
  // AUTOSAVE - chỉ lưu localStorage, KHÔNG tạo bản thảo DB mới
  // Logic giống ChatGPT: 1 khung làm bài = 1 draft, tự lưu vào chính nó
  // ═══════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const t = setTimeout(() => {
      if (!title && !bodyHtml && !sapo) return;
      // Chỉ lưu localStorage - không gọi API DB
      localStorage.setItem('tdmu_react_studio_draft', JSON.stringify({
        title, sapo, bodyHtml, activeArticleId, timestamp: new Date().toISOString()
      }));
      setLastSaveTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 2000);
    return () => clearTimeout(t);
  }, [title, sapo, bodyHtml, activeArticleId]);

  // Auto-scroll chat to bottom on new messages or progress updates
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // ═══════════════════════════════════════════════════════════════════════════
  // GLOBAL DRAG/DROP TRAP
  // ═══════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const stop = e => e.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); };
  }, []);

  // ═══════════════════════════════════════════════════════════════════════════
  // SPLIT-PANE RESIZER
  // ═══════════════════════════════════════════════════════════════════════════
  const startResize = (e) => {
    e.preventDefault(); isDragging.current = true; setIsResizing(true);
    document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
    const onMove = ev => { if (!isDragging.current) return; const w = window.innerWidth - ev.clientX; if (w >= 260 && w <= 700) setRightWidth(w); };
    const onUp = () => { isDragging.current = false; setIsResizing(false); document.body.style.cursor = 'default'; document.body.style.userSelect = 'auto'; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // SELECTION
  // ═══════════════════════════════════════════════════════════════════════════
  const clearSelection = useCallback(() => {
    setSelectedText('');
    if (editorRef.current?.clearSelection) {
      try { editorRef.current.clearSelection(); } catch {}
    }
    window.getSelection()?.removeAllRanges();
  }, []);

  const getCurrentEditorHtml = () => getEditorContent(editorRef.current, bodyHtml);

  const handleExportWord = () => exportStudioArticleToWord({ title, sapo, bodyHtml: getCurrentEditorHtml() });
  const handleExportPdf = () => exportStudioArticleToPdf({ title, sapo, bodyHtml: getCurrentEditorHtml() });

  const showRollbackToast = useCallback((text) => {
    setRollbackNotification(text);
    setTimeout(() => setRollbackNotification(''), 3000);
  }, []);

  const studioReady = !authChecking && Boolean(currentUser);
  const {
    zaloBotStatus,
    zaloQrModalOpen,
    zaloQrImage,
    zaloQrMessage,
    zaloQrStatus,
    startBotQrLogin,
    logoutZaloBot,
    closeQrModal
  } = useZaloBot({ enabled: studioReady, onToast: showRollbackToast });

  const {
    schedulesList,
    fetchSchedulesList,
    channelAccounts,
    selectedZaloAccId,
    setSelectedZaloAccId,
    selectedFbAccId,
    setSelectedFbAccId,
    senderPhoneInput,
    recipientPhoneInput,
    accountModalOpen,
    setAccountModalOpen,
    editingChannel,
    editingAccountData,
    setEditingAccountData,
    openNewAccountModal,
    openEditAccountModal,
    handleSaveAccount,
    handleDeleteAccount,
    saveZaloGroupLink,
    testChannelConnection,
    handleCancelSchedule
  } = useStudioChannels({ enabled: studioReady, onToast: showRollbackToast });

  const activeZaloAccount = channelAccounts.zalo?.find((a) => a.id === selectedZaloAccId) || channelAccounts.zalo?.[0];
  const zaloGroupLink = zaloGroupLinkDraft !== null && zaloGroupLinkDraft.accId === selectedZaloAccId
    ? zaloGroupLinkDraft.value
    : (activeZaloAccount?.groupLink || (() => {
      try { return localStorage.getItem('tdmu_zalo_group_link') || ''; } catch { return ''; }
    })());
  const setZaloGroupLink = useCallback((val) => {
    setZaloGroupLinkDraft({ accId: selectedZaloAccId, value: val });
  }, [selectedZaloAccId]);

  const {
    activeNav,
    handleNavClick,
    isMobileViewport,
    mobileNavOpen,
    setActiveNav,
    setMobileNavOpen,
    setSidebarCollapsed,
    setSidebarHovered,
    sidebarCollapsed,
    sidebarHovered
  } = useStudioNavigation({ portalIframeRef });
  const {
    cfAccountId,
    cfApiToken,
    falKey,
    geminiKey,
    groqKey,
    saveAiSettings,
    serverKeyInfo,
    setCfAccountId,
    setCfApiToken,
    setFalKey,
    setGeminiKey,
    setGroqKey,
    setSettingsOpen,
    settingsOpen
  } = useStudioAiSettings({ authChecking, currentUser });
  const {
    addCircularSource,
    appendPhotos,
    clearAllAttachments,
    handleDrop,
    handlePickFolderStudio,
    insertPhoto,
    movePhoto,
    processFiles,
    removeAttachedFile,
    removePhoto,
    setFeaturedPhoto,
    togglePhotoSelected,
    triggerAiVision,
    updatePhotoCaption
  } = useStudioMediaUpload({ aiPrompt, editorRef, eventPhotos, folderInputRef, setAttachedFiles, setBodyHtml, setChatMessages, setEventPhotos, setIsDraggingOver, showRollbackToast, title });
  const {
    deleteDraft,
    loadArticleToEditor,
    newArticle,
    saveDraft,
    submitForReview,
    switchDraft
  } = useStudioDraftActions({ activeArticleId, bodyHtml, currentUser, editorRef, eventPhotos, fbCaption, featuredPhoto, fetchDrafts, sapo, setActiveArticleId, setActiveArticleReviewNotes, setActiveArticleStatus, setActiveDiff, setActiveNav, setAttachedFiles, setBodyHtml, setEditorialBrief, setEventPhotos, setFactCheckReport, setFbCaption, setIsSaving, setIsStartingNewArticle, setLastSaveTime, setSapo, setSelectedText, setTitle, setZaloText, title, zaloText });
  const {
    acceptDiff,
    applySuggestedFactFix,
    cancelEditUserPrompt,
    handleAiInlineEdit,
    handleGenerateFromBrief,
    navigateAiResponseVersion,
    navigateUserPromptVersion,
    regenerateAiResponse,
    rollbackToTurn,
    runAi,
    runAutopilot,
    runFactCheck,
    runPassageAudit,
    startEditUserPrompt,
    submitEditUserPrompt
  } = useStudioAgentChat({ activeArticleId, activeChannel, activeDiff, aiPrompt, attachedFiles, autopilotPrompt, bodyHtml, chatBottomRef, chatMessages, clearSelection, editPromptText, editorRef, editorialBrief, eventPhotos, fbCaption, fetchDrafts, geminiKey, groqKey, insertPhoto, log, pushSnapshot, sapo, selectedText, setActiveArticleId, setActiveChannel, setActiveDiff, setAiInlineLoading, setAiLoading, setAiPrompt, setAutopilotLoading, setBodyHtml, setChatMessages, setEditPromptText, setEditingMsgId, setEventPhotos, setFactCheckLoading, setFactCheckReport, setFbCaption, setIsStartingNewArticle, setLastSaveTime, setPassageAuditLoading, setRollbackNotification, setSapo, setSnapshotStack, setTitle, setZaloText, showRollbackToast, title, zaloText });
  const {
    generateFbWithAi,
    generateZaloWithAi,
    getPublicArticleUrl,
    handleConfirmSchedule,
    handleFbPhotoUpload,
    handleOmnichannelPublishNow,
    handleZaloPhotoUpload,
    insertArticleLinkToChannel,
    insertDocLinksToChannel,
    insertFbEmoji,
    insertFbHashtag,
    insertPhotoLinksToChannel,
    sendZaloMessage,
    syncFbFromWeb,
    syncZaloFromWeb
  } = useStudioPublishing({ activeArticleId, attachedFiles, bodyHtml, channelAccounts, editorRef, eventPhotos, fbCaption, fbSelectedPhotos, fetchDrafts, fetchSchedulesList, omniChannels, recipientPhoneInput, runAi, sapo, scheduleChannels, scheduledAt, selectedFbAccId, selectedZaloAccId, senderPhoneInput, setActiveArticleId, setActiveChannel, setFbCaption, setFbSelectedPhotos, setIsPublishingNow, setPublishResult, setZaloPhoto, setZaloText, showRollbackToast, title, zaloBotStatus, zaloGroupLink, zaloPhoto, zaloTargetMode, zaloText });


  // ═══════════════════════════════════════════════════════════════════════════
  // FILE HANDLING & DOSSIER CARDS
  // ═══════════════════════════════════════════════════════════════════════════



  // ═══════════════════════════════════════════════════════════════════════════
  // AUTOPILOT GENERATE (SSE STREAM IN CHAT PROGRESS)
  // ═══════════════════════════════════════════════════════════════════════════

  // ═══════════════════════════════════════════════════════════════════════════
  // FB & ZALO TEXT HELPERS (delegated to studioChannelText.js)
  // ═══════════════════════════════════════════════════════════════════════════

  // ═══════════════════════════════════════════════════════════════════════════
  // METRICS
  const bodyText = (bodyHtml ? bodyHtml.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ') : '').trim();
  const isArticleEmpty = !title.trim() && !bodyText;
  const wordCount = bodyText ? bodyText.split(/\s+/).filter(Boolean).length : 0;
  const readTime = Math.max(1, Math.ceil(wordCount / 200));
  const effectiveRightWidth = rightPinned ? rightWidth : (rightHovered ? Math.max(340, rightWidth) : 48);
  // featuredPhoto is computed above at line 250

  // ═══════════════════════════════════════════════════════════════════════════
  // PUBLISH
  // ═══════════════════════════════════════════════════════════════════════════


  if (authChecking) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F8FAFC', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
        <div className="text-center text-muted">
          <i className="fa-solid fa-circle-notch fa-spin fa-2x  mb-2" />
          <div className="small">Đang xác thực phiên làm việc Cán bộ...</div>
        </div>
      </div>
    );
  }

  const userRole = (currentUser?.role || '').toLowerCase();
  const isAuthorizedCadre = ['admin', 'editor', 'moderator', 'contributor', 'branch_leader'].includes(userRole);

  if (!isAuthorizedCadre) {
    return (
      <StudioRestrictedAccess
        currentUser={currentUser}
        authModalOpen={authModalOpen}
        setAuthModalOpen={setAuthModalOpen}
        onLoginSuccess={(u) => {
          setCurrentUser(u);
          setAuthModalOpen(false);
        }}
      />
    );
  }

  return (
    <div className="admin-app-shell">
      <StudioMasterSidebar
        sidebarCollapsed={sidebarCollapsed}
        sidebarHovered={sidebarHovered}
        onHoverChange={setSidebarHovered}
        activeNav={activeNav}
        onNavClick={handleNavClick}
        currentUser={currentUser}
        isMobile={isMobileViewport}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        <StudioTopHeader
          activeNav={activeNav}
          sidebarCollapsed={isMobileViewport ? !mobileNavOpen : sidebarCollapsed}
          onToggleSidebar={() => {
            if (isMobileViewport) setMobileNavOpen((v) => !v);
            else setSidebarCollapsed((v) => !v);
          }}
          draftsOpen={draftsOpen}
          onToggleDrafts={() => setDraftsOpen(!draftsOpen)}
          draftsCount={draftsList.length}
          isSaving={isSaving}
          isArticleEmpty={isArticleEmpty}
          lastSaveTime={lastSaveTime}
          onNewArticle={newArticle}
          onExportWord={handleExportWord}
          onExportPdf={handleExportPdf}
          onOpenSettings={() => setSettingsOpen(true)}
          onSaveDraft={saveDraft}
          onSubmitForReview={submitForReview}
          activeArticleStatus={activeArticleStatus}
          onOpenCreator={() => handleNavClick('ai-creator')}
          currentUser={currentUser}
          onOpenAuthModal={() => setAuthModalOpen(true)}
        />

        <main className="studio-main-workspace">

        {activeNav === 'ai-creator' ? (
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
          {/* PANE 1: DRAFTS DRAWER (Khả dụng độc lập ở cả chế độ ban đầu và bàn soạn thảo) */}
          <StudioDraftsDrawer
            isOpen={draftsOpen}
            onClose={() => setDraftsOpen(false)}
            draftsList={draftsList}
            draftsLoading={draftsLoading}
            activeArticleId={activeArticleId}
            isStartingNewArticle={isStartingNewArticle}
            onStartNew={() => {
              setIsStartingNewArticle(true);
              setActiveArticleId(null);
              setTitle('');
              setSapo('');
              setBodyHtml('');
              if (editorRef.current?.setData) editorRef.current.setData('');
            }}
            onSelectDraft={(d) => {
              switchDraft(d);
              setIsStartingNewArticle(false);
            }}
            onDeleteDraft={deleteDraft}
          />

          {isStartingNewArticle && !activeArticleId && !title && !bodyHtml && activeChannel === 'web' ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
              <StudioEditorialBriefPanel
                variant="workspace"
                attachedFiles={attachedFiles}
                eventPhotos={eventPhotos}
                editorialBrief={editorialBrief}
                setEditorialBrief={setEditorialBrief}
                onAddCircularSource={addCircularSource}
                onAppendPhotos={appendPhotos}
                onUploadFiles={(files) => processFiles(files, true)}
                onRemoveFile={removeAttachedFile}
                onUpdatePhotoCaption={updatePhotoCaption}
                onMovePhoto={movePhoto}
                onTogglePhotoSelected={togglePhotoSelected}
                onSetFeaturedPhoto={setFeaturedPhoto}
                onRemovePhoto={removePhoto}
                onGenerateFromBrief={handleGenerateFromBrief}
                onManualStart={() => setIsStartingNewArticle(false)}
                onOpenDrafts={() => setDraftsOpen(true)}
                draftsCount={draftsList.length}
                toastMessage={rollbackNotification}
                isGenerating={autopilotLoading || aiLoading}
                onOpenAiSettings={() => setSettingsOpen(true)}
                showRollbackToast={showRollbackToast}
                geminiKey={geminiKey}
                groqKey={groqKey}
                cfAccountId={cfAccountId}
                cfApiToken={cfApiToken}
                falKey={falKey}
              />
            </div>
          ) : (
            <>

          {/* PANE 2: CENTER EDITOR CANVAS */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#FFF', position: 'relative' }}>

            {/* Channel tabs */}
            <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid #E2E7EE', background: '#F8FAFC', padding: '0 16px', height: '40px', flexShrink: 0 }}>
              <div style={{ display: 'flex', gap: '2px' }}>
                {[
                  { id: 'web', label: 'Website (Gốc)', cls: 'active-web' },
                  { id: 'fb', label: 'Facebook', cls: 'active-fb' },
                  { id: 'zalo', label: 'Zalo', cls: 'active-zalo' },
                  { id: 'schedule', label: 'Hẹn lịch', cls: 'active-sched' }
                ].map(tab => (
                  <button key={tab.id} type="button" onClick={() => setActiveChannel(tab.id)} className={`tab-btn ${activeChannel === tab.id ? tab.cls : ''}`}>{tab.label}</button>
                ))}
              </div>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#475569' }}>
                <span>{wordCount} từ</span><span>·</span><span>~{readTime} phút đọc</span>
              </div>
            </div>

            {/* ── WEB CANVAS ── */}
            {activeChannel === 'web' && (
              <StudioWebEditorCanvas
                isDraggingOver={isDraggingOver}
                setIsDraggingOver={setIsDraggingOver}
                handleDrop={handleDrop}
                activeArticleStatus={activeArticleStatus}
                activeArticleReviewNotes={activeArticleReviewNotes}
                currentUser={currentUser}
                submitForReview={submitForReview}
                title={title}
                setTitle={setTitle}
                sapo={sapo}
                setSapo={setSapo}
                editorRef={editorRef}
                bodyHtml={bodyHtml}
                setBodyHtml={setBodyHtml}
                setSelectedText={setSelectedText}
                handleAiInlineEdit={handleAiInlineEdit}
                aiInlineLoading={aiInlineLoading}
              />
            )}

            {/* ── FACEBOOK CHANNEL ────────────────────────────────────────── */}
            {activeChannel === 'fb' && (
              <StudioFacebookChannel
                title={title}
                activeArticleId={activeArticleId}
                activeDossier={activeDossier}
                attachedFiles={attachedFiles}
                eventPhotos={eventPhotos}
                channelAccounts={channelAccounts}
                selectedFbAccId={selectedFbAccId}
                setSelectedFbAccId={setSelectedFbAccId}
                openEditAccountModal={openEditAccountModal}
                openNewAccountModal={openNewAccountModal}
                testChannelConnection={testChannelConnection}
                generateFbWithAi={generateFbWithAi}
                syncFbFromWeb={syncFbFromWeb}
                insertArticleLinkToChannel={insertArticleLinkToChannel}
                insertDocLinksToChannel={insertDocLinksToChannel}
                fbRatio={fbRatio}
                setFbRatio={setFbRatio}
                fbCaption={fbCaption}
                setFbCaption={setFbCaption}
                insertFbHashtag={insertFbHashtag}
                insertFbEmoji={insertFbEmoji}
                fbFileInputRef={fbFileInputRef}
                handleFbPhotoUpload={handleFbPhotoUpload}
                fbSelectedPhotos={fbSelectedPhotos}
                setFbSelectedPhotos={setFbSelectedPhotos}
                showRollbackToast={showRollbackToast}
              />
            )}

            {/* ── KÊNH ZALO CÔNG ĐOÀN TDMU (TỰ ĐỘNG BẮN TIN VÀO NHÓM) ─────── */}
            {activeChannel === 'zalo' && (
              <StudioZaloChannel
                title={title}
                sapo={sapo}
                activeArticleId={activeArticleId}
                attachedFiles={attachedFiles}
                eventPhotos={eventPhotos}
                channelAccounts={channelAccounts}
                selectedZaloAccId={selectedZaloAccId}
                setSelectedZaloAccId={setSelectedZaloAccId}
                openEditAccountModal={openEditAccountModal}
                openNewAccountModal={openNewAccountModal}
                testChannelConnection={testChannelConnection}
                onSaveZaloGroupLink={saveZaloGroupLink}
                zaloBotStatus={zaloBotStatus}
                logoutZaloBot={logoutZaloBot}
                startBotQrLogin={startBotQrLogin}
                zaloGroupLink={zaloGroupLink}
                setZaloGroupLink={setZaloGroupLink}
                zaloText={zaloText}
                setZaloText={setZaloText}
                zaloPhoto={zaloPhoto}
                setZaloPhoto={setZaloPhoto}
                zaloFileInputRef={zaloFileInputRef}
                handleZaloPhotoUpload={handleZaloPhotoUpload}
                zaloTargetMode={zaloTargetMode}
                recipientPhoneInput={recipientPhoneInput}
                isPublishingNow={isPublishingNow}
                generateZaloWithAi={generateZaloWithAi}
                syncZaloFromWeb={syncZaloFromWeb}
                insertArticleLinkToChannel={insertArticleLinkToChannel}
                insertDocLinksToChannel={insertDocLinksToChannel}
                sendZaloMessage={sendZaloMessage}
                getPublicArticleUrl={getPublicArticleUrl}
                showRollbackToast={showRollbackToast}
              />
            )}

            {/* ── SCHEDULE CHANNEL ────────────────────────────────────────── */}
            {activeChannel === 'schedule' && (
              <StudioScheduleChannel
                scheduleChannels={scheduleChannels}
                setScheduleChannels={setScheduleChannels}
                scheduledAt={scheduledAt}
                setScheduledAt={setScheduledAt}
                onConfirmSchedule={handleConfirmSchedule}
                schedulesList={schedulesList}
                onRefreshSchedules={fetchSchedulesList}
                onCancelSchedule={handleCancelSchedule}
              />
            )}

          </div>

          {/* DRAGGABLE RESIZER */}
          <div onMouseDown={startResize} style={{ width: '6px', background: '#E2E7EE', cursor: 'col-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 40, flexShrink: 0 }} onMouseEnter={e => e.currentTarget.style.background = '#0B4F9C'} onMouseLeave={e => e.currentTarget.style.background = '#E2E7EE'} title="Kéo để điều chỉnh">
            <div style={{ width: '2px', height: '18px', background: '#94A3B8', borderRadius: '1px' }} />
          </div>

          {/* PANE 3: RIGHT AI COPILOT */}
          <StudioCopilotSidebar
            activeChannel={activeChannel}
            effectiveRightWidth={effectiveRightWidth}
            rightWidth={rightWidth}
            isResizing={isResizing}
            rightPinned={rightPinned}
            setRightPinned={setRightPinned}
            rightHovered={rightHovered}
            setRightHovered={setRightHovered}
            autopilotLoading={autopilotLoading}
            aiLoading={aiLoading}
            chatMessages={chatMessages}
            setChatMessages={setChatMessages}
            fileInputRef={fileInputRef}
            folderInputRef={folderInputRef}
            attachedFiles={attachedFiles}
            eventPhotos={eventPhotos}
            handlePickFolderStudio={handlePickFolderStudio}
            autopilotPrompt={autopilotPrompt}
            setAutopilotPrompt={setAutopilotPrompt}
            runAutopilot={runAutopilot}
            processFiles={processFiles}
            rollbackNotification={rollbackNotification}
            clearAllAttachments={clearAllAttachments}
            removeAttachedFile={removeAttachedFile}
            updatePhotoCaption={updatePhotoCaption}
            insertPhoto={insertPhoto}
            triggerAiVision={triggerAiVision}
            setFeaturedPhoto={setFeaturedPhoto}
            removePhoto={removePhoto}
            movePhoto={movePhoto}
            togglePhotoSelected={togglePhotoSelected}
            acceptDiff={acceptDiff}
            setActiveDiff={setActiveDiff}
            editingMsgId={editingMsgId}
            editPromptText={editPromptText}
            setEditPromptText={setEditPromptText}
            cancelEditUserPrompt={cancelEditUserPrompt}
            submitEditUserPrompt={submitEditUserPrompt}
            navigateUserPromptVersion={navigateUserPromptVersion}
            startEditUserPrompt={startEditUserPrompt}
            rollbackToTurn={rollbackToTurn}
            navigateAiResponseVersion={navigateAiResponseVersion}
            regenerateAiResponse={regenerateAiResponse}
            showRollbackToast={showRollbackToast}
            chatBottomRef={chatBottomRef}
            selectedText={selectedText}
            clearSelection={clearSelection}
            aiInlineLoading={aiInlineLoading}
            handleAiInlineEdit={handleAiInlineEdit}
            generateFbWithAi={generateFbWithAi}
            generateZaloWithAi={generateZaloWithAi}
            insertArticleLinkToChannel={insertArticleLinkToChannel}
            insertDocLinksToChannel={insertDocLinksToChannel}
            insertPhotoLinksToChannel={insertPhotoLinksToChannel}
            runAi={runAi}
            aiPrompt={aiPrompt}
            setAiPrompt={setAiPrompt}
            factCheckReport={factCheckReport}
            factCheckLoading={factCheckLoading}
            onRunFactCheck={runFactCheck}
            onApplyFactFix={applySuggestedFactFix}
            onClearFactReport={() => setFactCheckReport(null)}
            editorialBrief={editorialBrief}
            setEditorialBrief={setEditorialBrief}
            onAddCircularSource={addCircularSource}
            onAppendPhotos={appendPhotos}
            onGenerateFromBrief={handleGenerateFromBrief}
            onRunPassageAudit={runPassageAudit}
            passageAuditLoading={passageAuditLoading}
            onOpenAiSettings={() => setSettingsOpen(true)}
            geminiKey={geminiKey}
            groqKey={groqKey}
            cfAccountId={cfAccountId}
            cfApiToken={cfApiToken}
            falKey={falKey}
          />
            </>
          )}
        </div>
        ) : (
        <div style={{
          flex: 1,
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          background: '#F7F8FA',
          position: 'relative',
          display: 'flex'
        }}>
          <StudioAdminModulesRouter
            activeNav={activeNav}
            currentUser={currentUser}
            onEditArticle={loadArticleToEditor}
            onNewArticle={() => {
              setTitle('');
              setSapo('');
              setBodyHtml('');
              setActiveArticleId(null);
              setActiveArticleStatus('draft');
              setActiveArticleReviewNotes('');
              setSelectedText('');
              setActiveDiff(null);
              setAttachedFiles([]);
              setEventPhotos([]);
              setFbCaption('');
              setZaloText('');
              editorRef.current?.setData?.('');
              setIsStartingNewArticle(true);
              setActiveNav('ai-creator');
            }}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onGoToEditor={() => setActiveNav('ai-creator')}
          />
        </div>
        )}
        </main>
      </div>

      {/* ── AI SETTINGS MODAL ────────────────────────────────────────── */}
      <StudioAiSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        geminiKey={geminiKey}
        setGeminiKey={setGeminiKey}
        groqKey={groqKey}
        setGroqKey={setGroqKey}
        cfAccountId={cfAccountId}
        setCfAccountId={setCfAccountId}
        cfApiToken={cfApiToken}
        setCfApiToken={setCfApiToken}
        falKey={falKey}
        setFalKey={setFalKey}
        serverKeyInfo={serverKeyInfo}
        onSave={saveAiSettings}
      />

      {/* ── OMNICHANNEL MULTI-PUBLISH MODAL ───────────────────────────── */}
      <StudioOmnichannelModal
        isOpen={omnichannelModalOpen}
        onClose={() => setOmnichannelModalOpen(false)}
        title={title}
        sapo={sapo}
        omniChannels={omniChannels}
        setOmniChannels={setOmniChannels}
        channelAccounts={channelAccounts}
        selectedFbAccId={selectedFbAccId}
        setSelectedFbAccId={setSelectedFbAccId}
        selectedZaloAccId={selectedZaloAccId}
        setSelectedZaloAccId={setSelectedZaloAccId}
        publishResult={publishResult}
        isPublishingNow={isPublishingNow}
        onPublishNow={handleOmnichannelPublishNow}
      />

      {/* ── CHANNEL ACCOUNT CONFIGURATION MODAL ─────────────────────── */}
      <StudioChannelConfigModal
        isOpen={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        editingChannel={editingChannel}
        editingAccountData={editingAccountData}
        setEditingAccountData={setEditingAccountData}
        onSaveAccount={handleSaveAccount}
        onDeleteAccount={handleDeleteAccount}
      />

      {/* ── POPUP MODAL QUÉT MÃ QR KẾT NỐI BOT ZALO ──────────────────────── */}
      <StudioZaloQrModal
        isOpen={zaloQrModalOpen}
        onClose={closeQrModal}
        zaloQrImage={zaloQrImage}
        zaloQrStatus={zaloQrStatus}
        zaloQrMessage={zaloQrMessage}
        onRetryQr={startBotQrLogin}
      />

      {/* ── AUTHENTICATION & LOGIN MODAL ──────────────────────────── */}
      <HopThoaiDangNhap
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        onLoginSuccess={(u) => {
          setCurrentUser(u);
        }}
      />
    </div>
  );
}


