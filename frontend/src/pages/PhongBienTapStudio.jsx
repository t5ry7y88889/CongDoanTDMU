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
  getEditorContent,
  setEditorContent
} from '../components/admin/studio/studioHelpers';
import useStudioNavigation from '../components/admin/studio/hooks/useStudioNavigation';
import useStudioAiSettings from '../components/admin/studio/hooks/useStudioAiSettings';
import useStudioMediaUpload from '../components/admin/studio/hooks/useStudioMediaUpload';
import useStudioDraftActions from '../components/admin/studio/hooks/useStudioDrafts';
import useStudioAgentChat from '../components/admin/studio/hooks/useStudioAgentChat';
import useStudioPublishing from '../components/admin/studio/hooks/useStudioPublishing';
import { EMPTY_EDITORIAL_BRIEF } from '../components/admin/studio/hooks/studioEditorUtils';
import '../components/admin/studio/studio.css';

const NOOP = () => {};

function createWelcomeChatMessages() {
  return [{
    id: createMessageId(),
    sender: 'ai',
    isWelcome: true,
    text: 'Trợ lý Biên tập Công đoàn TDMU đã sẵn sàng. Bôi đen đoạn văn để yêu cầu hiệu đính, hoặc gửi yêu cầu tổng hợp bài viết.',
    ts: nowTimeLabel()
  }];
}

export default function AdminStudio() {
  // Content state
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

  // Facebook Studio
  const [fbCaption, setFbCaption] = useState('');
  const [fbSelectedPhotos, setFbSelectedPhotos] = useState([]);
  const [fbRatio, setFbRatio] = useState('1:1');

  // Zalo Studio
  const [zaloText, setZaloText] = useState('');
  const [zaloPhoto, setZaloPhoto] = useState(null);
  const [zaloTargetMode] = useState('group');
  const [zaloGroupLinkDraft, setZaloGroupLinkDraft] = useState(null);

  // Schedule & Publishing
  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduleChannels, setScheduleChannels] = useState({ web: true, fb: true, zalo: false });
  const [isPublishingNow, setIsPublishingNow] = useState(false);
  const [factCheckReport, setFactCheckReport] = useState(null);
  const [factCheckLoading, setFactCheckLoading] = useState(false);

  // Drafts & Auth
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

  const handleLogout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // best-effort logout
    }
    clearAuthSession();
    navigate('/dang-nhap', { replace: true });
  }, [navigate]);

  // Right AI panel (closed by default so editor canvas has full breathing room)
  const [rightWidth, setRightWidth] = useState(320);
  const [rightPinned, setRightPinned] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const isDragging = useRef(false);

  // Autosave
  const [lastSaveTime, setLastSaveTime] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Selection + AI
  const [selectedText, setSelectedText] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInlineLoading, setAiInlineLoading] = useState(false);

  // Unified Snapshot Stack
  const [_snapshotStack, setSnapshotStack] = useState([]);
  const pushSnapshot = useCallback((label = 'Thay đổi', by = 'user') => {
    const snap = {
      id: createMessageId(),
      ts: nowTimeLabel(),
      label,
      by,
      title,
      sapo,
      bodyHtml: getEditorContent(editorRef.current, bodyHtml)
    };
    setSnapshotStack(prev => [...prev.slice(-19), snap]);
    return snap;
  }, [title, sapo, bodyHtml]);

  // Rollback & Chat State
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editPromptText, setEditPromptText] = useState('');
  const [rollbackNotification, setRollbackNotification] = useState('');
  const [activeDiff, setActiveDiff] = useState(null);
  const [chatMessages, setChatMessages] = useState(() => createWelcomeChatMessages());

  // Files, Photos & Editorial Brief
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [eventPhotos, setEventPhotos] = useState([]);
  const [editorialBrief, setEditorialBrief] = useState(EMPTY_EDITORIAL_BRIEF);
  const [passageAuditLoading, setPassageAuditLoading] = useState(false);
  const featuredPhoto = eventPhotos.find(p => p.isFeatured) || eventPhotos[0];
  const activeDossier = draftsList.find(d => d.id === activeArticleId) || null;

  // Autopilot
  const [autopilotPrompt, setAutopilotPrompt] = useState('');
  const [autopilotLoading, setAutopilotLoading] = useState(false);

  // Drop zone
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Refs
  const editorRef = useRef(null);
  const chatBottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const fbFileInputRef = useRef(null);
  const zaloFileInputRef = useRef(null);

  const log = useCallback((text, status = 'done') => {
    if (status === 'error') console.warn('[Studio]', text);
  }, []);

  // Local autosave
  useEffect(() => {
    const t = setTimeout(() => {
      if (!title && !bodyHtml && !sapo) return;
      localStorage.setItem('tdmu_react_studio_draft', JSON.stringify({
        title, sapo, bodyHtml, activeArticleId, timestamp: new Date().toISOString()
      }));
      setLastSaveTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 2000);
    return () => clearTimeout(t);
  }, [title, sapo, bodyHtml, activeArticleId]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Global drag/drop trap
  useEffect(() => {
    const stop = e => e.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); };
  }, []);

  // Split-pane resizer (desktop mouse + keyboard)
  const startResize = (e) => {
    e.preventDefault();
    isDragging.current = true;
    setIsResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    const onMove = (ev) => {
      if (!isDragging.current) return;
      const w = window.innerWidth - ev.clientX;
      if (w >= 260 && w <= 700) setRightWidth(w);
    };
    const onUp = () => {
      isDragging.current = false;
      setIsResizing(false);
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleResizerKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setRightWidth((w) => Math.min(700, w + 24));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setRightWidth((w) => Math.max(260, w - 24));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setRightWidth(260);
    } else if (e.key === 'End') {
      e.preventDefault();
      setRightWidth(700);
    }
  };

  // Selection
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
    sidebarCollapsed
  } = useStudioNavigation();

  useEffect(() => {
    if (!isMobileViewport || !rightPinned) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setRightPinned(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileViewport, rightPinned]);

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
    handleZaloPhotoUpload,
    insertArticleLinkToChannel,
    insertDocLinksToChannel,
    insertFbEmoji,
    insertFbHashtag,
    insertPhotoLinksToChannel,
    sendZaloMessage,
    syncFbFromWeb,
    syncZaloFromWeb
  } = useStudioPublishing({ activeArticleId, attachedFiles, bodyHtml, channelAccounts, editorRef, eventPhotos, fbCaption, fbSelectedPhotos, fetchDrafts, fetchSchedulesList, recipientPhoneInput, runAi, sapo, scheduleChannels, scheduledAt, selectedFbAccId, selectedZaloAccId, senderPhoneInput, setActiveArticleId, setActiveChannel, setFbCaption, setFbSelectedPhotos, setIsPublishingNow, setZaloPhoto, setZaloText, showRollbackToast, title, zaloBotStatus, zaloGroupLink, zaloPhoto, zaloTargetMode, zaloText });

  // Unified new-article reset callback used everywhere to prevent cross-article state leaks
  const handleStartNewArticle = useCallback(async ({ saveCurrentDraft = false } = {}) => {
    if (saveCurrentDraft) {
      await newArticle();
    }
    setActiveArticleId(null);
    setActiveArticleStatus('draft');
    setActiveArticleReviewNotes('');
    setTitle('');
    setSapo('');
    setBodyHtml('');
    setSelectedText('');
    setActiveDiff(null);
    setAttachedFiles([]);
    setEventPhotos([]);
    setEditorialBrief(EMPTY_EDITORIAL_BRIEF);
    setFactCheckReport(null);
    setFbCaption('');
    setFbSelectedPhotos([]);
    setZaloText('');
    setZaloPhoto(null);
    setActiveChannel('web');
    setChatMessages(createWelcomeChatMessages());
    setIsStartingNewArticle(true);
    setEditorContent(editorRef.current, '');
    try {
      localStorage.removeItem('tdmu_react_studio_draft');
    } catch {
      // ignore storage errors
    }
  }, [newArticle]);

  const handleToggleCopilot = useCallback(() => {
    setIsStartingNewArticle(false);
    setRightPinned((prev) => !prev);
  }, []);

  // Metrics
  const bodyText = (bodyHtml ? bodyHtml.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ') : '').trim();
  const isArticleEmpty = !title.trim() && !bodyText;
  const wordCount = bodyText ? bodyText.split(/\s+/).filter(Boolean).length : 0;
  const readTime = Math.max(1, Math.ceil(wordCount / 200));
  const mobileCopilotWidth = typeof window !== 'undefined' ? Math.min(360, Math.floor(window.innerWidth * 0.92)) : 340;

  if (authChecking) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F8FAFC', fontFamily: "'Be Vietnam Pro', system-ui, sans-serif" }}>
        <div className="text-center text-muted">
          <i className="fa-solid fa-circle-notch fa-spin fa-2x mb-2" aria-hidden="true" />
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
        onLogout={handleLogout}
      />
    );
  }

  const copilotProps = {
    activeChannel,
    effectiveRightWidth: isMobileViewport ? mobileCopilotWidth : rightWidth,
    rightWidth: isMobileViewport ? mobileCopilotWidth : rightWidth,
    isResizing,
    rightPinned: true,
    setRightPinned,
    rightHovered: false,
    setRightHovered: NOOP,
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
    onRunFactCheck: runFactCheck,
    onApplyFactFix: applySuggestedFactFix,
    onClearFactReport: () => setFactCheckReport(null),
    editorialBrief,
    setEditorialBrief,
    onAddCircularSource: addCircularSource,
    onAppendPhotos: appendPhotos,
    onGenerateFromBrief: handleGenerateFromBrief,
    onRunPassageAudit: runPassageAudit,
    passageAuditLoading,
    onOpenAiSettings: () => setSettingsOpen(true),
    geminiKey,
    groqKey,
    cfAccountId,
    cfApiToken,
    falKey
  };

  const draftsDrawerElement = (
    <StudioDraftsDrawer
      isOpen={draftsOpen}
      onClose={() => setDraftsOpen(false)}
      draftsList={draftsList}
      draftsLoading={draftsLoading}
      activeArticleId={activeArticleId}
      isStartingNewArticle={isStartingNewArticle}
      onStartNew={() => {
        handleStartNewArticle();
        if (isMobileViewport) setDraftsOpen(false);
      }}
      onSelectDraft={(d) => {
        switchDraft(d);
        setIsStartingNewArticle(false);
        if (isMobileViewport) setDraftsOpen(false);
      }}
      onDeleteDraft={deleteDraft}
    />
  );

  return (
    <div className="admin-app-shell">
      <StudioMasterSidebar
        sidebarCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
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
          onNewArticle={() => handleStartNewArticle({ saveCurrentDraft: true })}
          onExportWord={handleExportWord}
          onExportPdf={handleExportPdf}
          onOpenSettings={() => setSettingsOpen(true)}
          onSaveDraft={saveDraft}
          onSubmitForReview={submitForReview}
          activeArticleStatus={activeArticleStatus}
          onOpenCreator={() => handleNavClick('ai-creator')}
          currentUser={currentUser}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onLogout={handleLogout}
          copilotOpen={rightPinned}
          onToggleCopilot={handleToggleCopilot}
        />

        <main className="studio-main-workspace">
          {activeNav === 'ai-creator' ? (
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
              {/* PANE 1: DRAFTS DRAWER */}
              {isMobileViewport && draftsOpen ? (
                <div style={{ position: 'fixed', inset: 0, zIndex: 992, display: 'flex' }}>
                  <div style={{ position: 'relative', zIndex: 1, display: 'flex', height: '100%', boxShadow: '8px 0 28px rgba(15, 23, 42, 0.25)' }}>
                    {draftsDrawerElement}
                  </div>
                  <button
                    type="button"
                    aria-label="Đóng tủ bản thảo"
                    onClick={() => setDraftsOpen(false)}
                    style={{ flex: 1, background: 'rgba(15, 61, 110, 0.48)', border: 'none', padding: 0 }}
                  />
                </div>
              ) : (
                draftsDrawerElement
              )}

              {isStartingNewArticle && !activeArticleId && !title && !bodyHtml && activeChannel === 'web' ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0, minWidth: 0 }}>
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
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#FFFFFF', position: 'relative' }}>
                    {/* Channel tabs + Copilot toggle */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        borderBottom: '1px solid #E2E7EE',
                        background: '#F8FAFC',
                        padding: isMobileViewport ? '0 10px' : '0 16px',
                        minHeight: '42px',
                        flexShrink: 0,
                        overflowX: 'auto'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
                        {[
                          { id: 'web', label: isMobileViewport ? 'Web' : 'Website (Gốc)', cls: 'active-web' },
                          { id: 'fb', label: 'Facebook', cls: 'active-fb' },
                          { id: 'zalo', label: 'Zalo', cls: 'active-zalo' },
                          { id: 'schedule', label: 'Hẹn lịch', cls: 'active-sched' }
                        ].map(tab => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveChannel(tab.id)}
                            className={`tab-btn ${activeChannel === tab.id ? tab.cls : ''}`}
                            style={isMobileViewport ? { padding: '8px 10px', fontSize: '12px' } : undefined}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                        {!isMobileViewport && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#475569', whiteSpace: 'nowrap' }}>
                            <span>{wordCount} từ</span>
                            <span>·</span>
                            <span>~{readTime} phút đọc</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setRightPinned((v) => !v)}
                          aria-expanded={rightPinned}
                          aria-label={rightPinned ? 'Đóng Trợ lý biên tập' : 'Mở Trợ lý biên tập'}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: isMobileViewport ? '0 12px' : '0 11px',
                            height: isMobileViewport ? '44px' : '30px',
                            borderRadius: '6px',
                            border: rightPinned ? '1px solid #0F3D6E' : '1px solid #94A3B8',
                            background: rightPinned ? '#0F3D6E' : '#FFFFFF',
                            color: rightPinned ? '#FFFFFF' : '#154E8A',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <i className="fa-solid fa-pen-ruler" aria-hidden="true" />
                          <span>{isMobileViewport ? 'Trợ lý' : 'Trợ lý biên tập'}</span>
                        </button>
                      </div>
                    </div>

                    {/* WEB CANVAS */}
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

                    {/* FACEBOOK CHANNEL */}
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

                    {/* ZALO CHANNEL */}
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

                    {/* SCHEDULE CHANNEL */}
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

                  {/* DESKTOP RESIZER + DOCKED COPILOT */}
                  {rightPinned && !isMobileViewport && (
                    <>
                      <div
                        role="separator"
                        aria-orientation="vertical"
                        aria-label="Điều chỉnh độ rộng Trợ lý biên tập"
                        aria-valuemin={260}
                        aria-valuemax={700}
                        aria-valuenow={rightWidth}
                        tabIndex={0}
                        onMouseDown={startResize}
                        onKeyDown={handleResizerKeyDown}
                        style={{
                          width: '6px',
                          background: '#E2E7EE',
                          cursor: 'col-resize',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: 40,
                          flexShrink: 0
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#0F3D6E'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#E2E7EE'; }}
                        title="Kéo hoặc dùng phím mũi tên để điều chỉnh độ rộng"
                      >
                        <div style={{ width: '2px', height: '18px', background: '#94A3B8', borderRadius: '1px' }} />
                      </div>
                      <StudioCopilotSidebar {...copilotProps} />
                    </>
                  )}

                  {/* MOBILE SLIDE-OVER COPILOT DRAWER */}
                  {rightPinned && isMobileViewport && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Trợ lý biên tập AI"
                      style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 995,
                        display: 'flex',
                        justifyContent: 'flex-end'
                      }}
                    >
                      <button
                        type="button"
                        aria-label="Đóng Trợ lý biên tập"
                        onClick={() => setRightPinned(false)}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'rgba(15, 61, 110, 0.48)',
                          border: 'none',
                          padding: 0
                        }}
                      />
                      <div
                        style={{
                          position: 'relative',
                          zIndex: 1,
                          height: '100%',
                          width: `${mobileCopilotWidth}px`,
                          maxWidth: '92vw',
                          display: 'flex',
                          boxShadow: '-8px 0 28px rgba(15, 23, 42, 0.25)'
                        }}
                      >
                        <StudioCopilotSidebar {...copilotProps} />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div
              style={{
                flex: 1,
                width: '100%',
                height: '100%',
                overflow: 'hidden',
                background: '#F7F8FA',
                position: 'relative',
                display: 'flex'
              }}
            >
              <StudioAdminModulesRouter
                activeNav={activeNav}
                currentUser={currentUser}
                onEditArticle={loadArticleToEditor}
                onNewArticle={() => {
                  handleStartNewArticle();
                  handleNavClick('ai-creator');
                }}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onGoToEditor={() => handleNavClick('ai-creator')}
              />
            </div>
          )}
        </main>
      </div>

      {/* AI SETTINGS MODAL */}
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

      {/* CHANNEL ACCOUNT CONFIGURATION MODAL */}
      <StudioChannelConfigModal
        isOpen={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        editingChannel={editingChannel}
        editingAccountData={editingAccountData}
        setEditingAccountData={setEditingAccountData}
        onSaveAccount={handleSaveAccount}
        onDeleteAccount={handleDeleteAccount}
      />

      {/* ZALO QR MODAL */}
      <StudioZaloQrModal
        isOpen={zaloQrModalOpen}
        onClose={closeQrModal}
        zaloQrImage={zaloQrImage}
        zaloQrStatus={zaloQrStatus}
        zaloQrMessage={zaloQrMessage}
        onRetryQr={startBotQrLogin}
      />

      {/* AUTHENTICATION & LOGIN MODAL */}
      <HopThoaiDangNhap
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        onLoginSuccess={(u) => {
          setCurrentUser(u);
        }}
        onLogout={handleLogout}
      />
    </div>
  );
}
