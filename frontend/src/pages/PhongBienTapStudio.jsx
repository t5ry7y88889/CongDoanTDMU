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
import {
  getPublicArticleUrl as buildPublicArticleUrl,
  getDocumentFiles,
  buildArticleLinkSnippet,
  buildDocLinksSnippet,
  buildPhotoLinksSnippet,
  buildFacebookPost,
  buildZaloMessage
} from '../components/admin/studio/studioChannelText';
import { exportStudioArticleToWord, exportStudioArticleToPdf } from '../components/admin/studio/studioDocumentExport';
import { notify, confirmAction } from '../utils/dialog';
import { stripDuplicateLeadAndTitle } from '../utils/sanitizeHtml';
import {
  escHtml,
  createMessageId,
  nowTimeLabel,
  setEditorContent,
  getEditorContent,
  readAsDataURL,
  requestVisionCaption,
  getFilesFromDataTransferItems
} from '../components/admin/studio/studioHelpers';
import '../components/admin/studio/studio.css';

const EMPTY_EDITORIAL_BRIEF = {
  documentId: null,
  documentRef: '',
  eventName: '',
  eventDate: '',
  location: '',
  organizer: '',
  leaders: '',
  participants: '',
  resultsSummary: '',
  missingFields: [],
  timeline: [],
  preWriteChecks: null,
  styleExemplars: [],
  genre: 'tin_hoat_dong',
  editorNotes: ''
};

function shouldRouteToFullAutopilot(prompt, currentHtml, capturedSelected, activeChannel) {
  if (activeChannel !== 'web' || capturedSelected) return false;
  const text = String(prompt || '').trim();
  if (!text) return false;

  // Never hijack surgical edits, partial additions, audits, or questions
  const hasSurgicalIntent = /(đoạn|câu|chỗ\s*này|phần\s*này|mở\s*bài|kết\s*bài|sapo|tiêu\s*đề|viết\s*lại|viết\s*thêm|bổ\s*sung|chỉnh|sửa|rút\s*gọn|ngắn\s*gọn|mở\s*rộng|kiểm\s*tra|kiểm\s*chứng|soát|có\s*sao\s*không|đúng\s*không|sai\s*không|gợi\s*ý|chèn|đổi\s*ảnh|thay\s*ảnh|xóa)/i.test(text);
  if (hasSurgicalIntent) return false;

  const plainBody = String(currentHtml || '').replace(/<[^>]*>/g, ' ').trim();
  const isBodyEmpty = plainBody.length < 20;

  if (isBodyEmpty) {
    return /^(viết|lập|tạo|bắt\s*đầu\s*viết|chấp\s*bút|tổng\s*hợp|soạn|generate|write)/i.test(text);
  }

  return /^(viết\s+(một\s+)?(toàn\s*bộ\s+)?(bài\s*(báo|viết|tin)|tin\s*bài)\s*(mới|hoàn\s*chỉnh|từ\s*đầu|từ\s*hồ\s*sơ)?|tạo\s+(một\s+)?bài\s*(báo|viết|tin)\s*(mới|hoàn\s*chỉnh)?|lập\s+bài\s*(báo|viết)|bắt\s*đầu\s*viết\s*(toàn\s*bài|bài\s*mới)|chấp\s*bút\s*(toàn\s*bài|bài\s*(báo|viết)\s*mới)|viết\s*toàn\s*bài)/i.test(text);
}

function applyPhotoPlacementToHtml(currentHtml, { mode, blockId, imageUrl, caption }) {
  const safeCaption = caption || 'Hình ảnh hoạt động Công đoàn Trường Đại học Thủ Dầu Một';
  const figureHtml = `<figure class="image"><img src="${escHtml(imageUrl)}" alt="${escHtml(safeCaption)}" /><figcaption>${escHtml(safeCaption)}</figcaption></figure>`;
  if (typeof window === 'undefined' || !window.DOMParser) {
    return `${currentHtml || ''}\n${figureHtml}`;
  }
  const parser = new window.DOMParser();
  const doc = parser.parseFromString(currentHtml || '', 'text/html');
  const children = Array.from(doc.body.children);
  const parseBlockIndex = (rawId) => {
    if (!rawId) return -1;
    const match = String(rawId).match(/(\d+)/);
    return match ? Math.max(0, Number(match[1]) - 1) : -1;
  };
  const targetIdx = parseBlockIndex(blockId);

  const wrapper = doc.createElement('div');
  wrapper.innerHTML = figureHtml;
  const newFigure = wrapper.firstElementChild;

  if (mode === 'swap_block') {
    let targetEl = (targetIdx >= 0 && children[targetIdx]) ? children[targetIdx] : null;
    if (!targetEl) {
      targetEl = doc.body.querySelector('figure, img');
    }
    if (targetEl) {
      if (targetEl.tagName === 'IMG' && targetEl.parentElement?.tagName === 'FIGURE') {
        targetEl.parentElement.replaceWith(newFigure);
      } else {
        targetEl.replaceWith(newFigure);
      }
      return doc.body.innerHTML;
    }
    doc.body.appendChild(newFigure);
    return doc.body.innerHTML;
  }

  // insert_after
  if (targetIdx >= 0 && children[targetIdx]) {
    children[targetIdx].insertAdjacentElement('afterend', newFigure);
    return doc.body.innerHTML;
  }
  doc.body.appendChild(newFigure);
  return doc.body.innerHTML;
}

function normalizeNavTab(raw) {
  const clean = String(raw || '').replace(/^#/, '').trim();
  return clean === 'schedules' ? 'schedule' : clean;
}

export default function AdminStudio() {

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 960 : false));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 960px)');
    const onChange = (e) => {
      setIsMobileViewport(e.matches);
      if (!e.matches) setMobileNavOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [activeNav, setActiveNav] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const t = normalizeNavTab(p.get('tab') || window.location.hash);
      if (t) return t;
    } catch {}
    return 'ai-creator';
  });

  useEffect(() => {
    const handleUrlChange = () => {
      try {
        const p = new URLSearchParams(window.location.search);
        const t = normalizeNavTab(p.get('tab') || window.location.hash);
        if (t && t !== activeNav) setActiveNav(t);
      } catch {}
    };
    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, [activeNav]);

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
  const [zaloGroupLink, setZaloGroupLink] = useState('');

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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => {
    return (localStorage.getItem('gemini_custom_api_key') || '').trim();
  });
  const [groqKey, setGroqKey] = useState(() => {
    return (localStorage.getItem('groq_custom_api_key') || '').trim();
  });
  const [cfAccountId, setCfAccountId] = useState(() => {
    return (localStorage.getItem('tdmu_cf_account_id') || '').trim();
  });
  const [cfApiToken, setCfApiToken] = useState(() => {
    return (localStorage.getItem('tdmu_cf_api_token') || '').trim();
  });
  const [falKey, setFalKey] = useState(() => {
    return (localStorage.getItem('tdmu_fal_key') || '').trim();
  });
  const [serverKeyInfo, setServerKeyInfo] = useState({
    geminiAvailable: true,
    groqAvailable: true,
    cloudflareImageAvailable: false,
    falAvailable: false,
    geminiKey: '',
    groqKey: ''
  });

  useEffect(() => {
    if (authChecking || !currentUser) return;
    // Dọn khóa cũ lưu trong localStorage để luôn ưu tiên khóa cấu hình .env của máy chủ
    localStorage.removeItem('gemini_api_key');
    localStorage.removeItem('groq_api_key');

    fetch('/api/ai/key-status')
      .then(r => r.json())
      .then(d => {
        if (d.success) {
          setServerKeyInfo(d);
        }
      })
      .catch(() => {});
  }, [authChecking, currentUser]);

  const saveAiSettings = (gKey, qKey, nextCfAcc = cfAccountId, nextCfTok = cfApiToken, nextFal = falKey) => {
    const cleanG = (gKey || '').trim();
    const cleanQ = (qKey || '').trim();
    const cleanCfAcc = (nextCfAcc || '').trim();
    const cleanCfTok = (nextCfTok || '').trim();
    const cleanFal = (nextFal || '').trim();

    if (cleanG) localStorage.setItem('gemini_custom_api_key', cleanG);
    else localStorage.removeItem('gemini_custom_api_key');
    if (cleanQ) localStorage.setItem('groq_custom_api_key', cleanQ);
    else localStorage.removeItem('groq_custom_api_key');
    if (cleanCfAcc) localStorage.setItem('tdmu_cf_account_id', cleanCfAcc);
    else localStorage.removeItem('tdmu_cf_account_id');
    if (cleanCfTok) localStorage.setItem('tdmu_cf_api_token', cleanCfTok);
    else localStorage.removeItem('tdmu_cf_api_token');
    if (cleanFal) localStorage.setItem('tdmu_fal_key', cleanFal);
    else localStorage.removeItem('tdmu_fal_key');

    setGeminiKey(cleanG);
    setGroqKey(cleanQ);
    setCfAccountId(cleanCfAcc);
    setCfApiToken(cleanCfTok);
    setFalKey(cleanFal);
    setSettingsOpen(false);
    notify('Đã cập nhật cấu hình API Key cho AI Biên tập & Tạo ảnh thành công!');
  };

  // ── Drop zone ─────────────────────────────────────────────────────────────────
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // ── Refs ──────────────────────────────────────────────────────────────────────
  const editorRef = useRef(null);
  const chatBottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const handlePickFolderStudio = async (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    if (typeof window !== 'undefined' && window.showDirectoryPicker) {
      try {
        const dirHandle = await window.showDirectoryPicker();
        const files = [];
        async function readDir(handle) {
          for await (const entry of handle.values()) {
            if (entry.kind === 'file') {
              try {
                const file = await entry.getFile();
                files.push(file);
              } catch {}
            } else if (entry.kind === 'directory') {
              await readDir(entry);
            }
          }
        }
        await readDir(dirHandle);
        if (files.length > 0) {
          await processFiles(files, true);
        }
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.warn('showDirectoryPicker error:', err);
      }
    }

    if (folderInputRef.current) {
      try {
        folderInputRef.current.webkitdirectory = true;
        folderInputRef.current.directory = true;
        folderInputRef.current.setAttribute('webkitdirectory', '');
        folderInputRef.current.setAttribute('directory', '');
        folderInputRef.current.setAttribute('mozdirectory', '');
      } catch {}
      folderInputRef.current.click();
    }
  };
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

  // Switch tab in embedded portal instantly with zero reload
  const syncPortalTab = useCallback((tabId) => {
    if (tabId === 'ai-creator' || !portalIframeRef.current?.contentWindow) return;
    try {
      if (typeof portalIframeRef.current.contentWindow.showAdminTab === 'function') {
        portalIframeRef.current.contentWindow.showAdminTab(tabId);
      } else {
        portalIframeRef.current.contentWindow.location.hash = tabId;
      }
    } catch {}
  }, []);

  // Sync activeNav with URL hash (#dashboard, #articles, #schedule, etc.)
  useEffect(() => {
    const handleHash = () => {
      const hash = normalizeNavTab(window.location.hash);
      const validTabs = ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'feedback', 'welfare', 'organization', 'users', 'audits', 'banners', 'settings'];
      if (hash && validTabs.includes(hash)) {
        setActiveNav(hash);
        syncPortalTab(hash);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [syncPortalTab]);

  // Listen for navigation messages from embedded admin portal
  useEffect(() => {
    const handleMsg = (e) => {
      if (e.data && e.data.type === 'NAVIGATE_TAB') {
        const tab = normalizeNavTab(e.data.tab) || 'ai-creator';
        setActiveNav(tab);
        window.location.hash = tab;
      }
    };
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, []);

  const handleNavClick = (id) => {
    setActiveNav(id);
    window.location.hash = id;
    syncPortalTab(id);
  };

  const newArticle = async () => {
    // Giống ChatGPT: lưu bản hiện tại vào DB trước khi tạo mới
    if (title.trim() || bodyHtml.trim()) {
      setIsSaving(true);
      try {
        const payload = {
          title: title.trim() || 'Bản Thảo Chưa Đặt Tên',
          summary: sapo, content: getEditorContent(editorRef.current, bodyHtml),
          status: 'draft', author: currentUser?.ho_ten || 'Ban Biên Tập Công đoàn TDMU', image: featuredPhoto?.url || ''
        };
        if (activeArticleId) {
          await fetch(`/api/articles/${activeArticleId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        } else {
          const res = await fetch('/api/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json());
          if (res.success && res.data?.id) {
            // Ghi nhớ ID vào localStorage để tránh tạo trùng
            localStorage.setItem('tdmu_react_studio_draft', JSON.stringify({ title: payload.title, sapo, bodyHtml: payload.content, activeArticleId: res.data.id, timestamp: new Date().toISOString() }));
          }
        }
      } catch {}
      setIsSaving(false);
      fetchDrafts();
    }
    // Clear canvas - bắt đầu bài mới
    setTitle(''); setSapo(''); setBodyHtml(''); setActiveArticleId(null);
    setActiveArticleStatus('draft'); setActiveArticleReviewNotes('');
    setSelectedText(''); setActiveDiff(null); setAttachedFiles([]); setEventPhotos([]);
    setEditorialBrief(EMPTY_EDITORIAL_BRIEF);
    setFactCheckReport(null);
    setIsStartingNewArticle(true);
    setFbCaption(''); setZaloText('');
    setEditorContent(editorRef.current, '');
    localStorage.removeItem('tdmu_react_studio_draft');
  };

  const loadArticleToEditor = async (article) => {
    setActiveArticleId(article.id);
    setActiveArticleStatus(article.status || 'draft');
    setActiveArticleReviewNotes(article.reviewNotes || article.ghi_chu_kiem_duyet || '');
    setTitle(article.title || '');
    setSapo(article.sapo || article.summary || '');
    setSelectedText('');
    setActiveDiff(null);

    // Đồng bộ 3 kênh truyền thông
    const fbCap = article.noi_dung_fb || article.NoiDungFB || article.fbCaption || `${article.title || ''}\n\n${article.sapo || article.summary || ''}\n\n#CongDoanTDMU #TDMU`;
    const zaloMsg = article.noi_dung_zalo || article.NoiDungZalo || article.zaloText || `${article.title || ''}\n\n${article.sapo || article.summary || ''}`;
    setFbCaption(fbCap);
    setZaloText(zaloMsg);

    setIsStartingNewArticle(false);
    setActiveNav('ai-creator');
    let contentToSet = article.content || "";
    if (!contentToSet && article.id) {
      try {
        const res = await fetch(`/api/bai-viet/${article.id}`).then(r => r.json());
        if (res.success && res.data) {
          contentToSet = res.data.content || "";
          if (res.data.sapo) setSapo(res.data.sapo);
          if (res.data.title) setTitle(res.data.title);
          if (res.data.status) setActiveArticleStatus(res.data.status);
          if (res.data.reviewNotes || res.data.ghi_chu_kiem_duyet) setActiveArticleReviewNotes(res.data.reviewNotes || res.data.ghi_chu_kiem_duyet);
          if (res.data.noi_dung_fb || res.data.NoiDungFB) setFbCaption(res.data.noi_dung_fb || res.data.NoiDungFB);
          if (res.data.noi_dung_zalo || res.data.NoiDungZalo) setZaloText(res.data.noi_dung_zalo || res.data.NoiDungZalo);
        }
      } catch (err) {
        console.warn("Lỗi tải chi tiết bài viết:", err);
      }
    }
    setBodyHtml(contentToSet);
    setEditorContent(editorRef.current, contentToSet);
  };

  const switchDraft = (d) => {
    const nextTitle = d.title || '';
    const nextSapo = d.summary || d.sapo || '';
    const cleanBody = stripDuplicateLeadAndTitle(d.content || '', nextTitle, nextSapo);
    setTitle(nextTitle); setSapo(nextSapo); setBodyHtml(cleanBody);
    setActiveArticleId(d.id);
    setActiveArticleStatus(d.status || 'draft');
    setActiveArticleReviewNotes(d.reviewNotes || d.ghi_chu_kiem_duyet || '');
    setSelectedText(''); setActiveDiff(null);
    setIsStartingNewArticle(false);
    setAttachedFiles([]);
    setEventPhotos([]);

    // Đồng bộ 3 định dạng: Web, Facebook, Zalo
    const fbCap = d.noi_dung_fb || d.NoiDungFB || d.packageData?.facebook?.caption || (nextTitle ? `${nextTitle}\n\n${nextSapo}\n\n#CongDoanTDMU #TDMU` : '');
    const zaloMsg = d.noi_dung_zalo || d.NoiDungZalo || d.packageData?.zalo?.message || (nextTitle ? `${nextTitle}\n\n${nextSapo}` : '');
    setFbCaption(fbCap);
    setZaloText(zaloMsg);

    setEditorContent(editorRef.current, cleanBody);
  };

  const deleteDraft = async (id, e) => {
    e.stopPropagation();
    if (!await confirmAction('Xóa bản thảo này?')) return;
    try {
      await fetch(`/api/articles/${id}`, { method: 'DELETE' });
      if (activeArticleId === id) newArticle();
      fetchDrafts();
    } catch (err) { notify('Lỗi xóa: ' + err.message); }
  };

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
    testChannelConnection,
    handleCancelSchedule
  } = useStudioChannels({ enabled: studioReady, onToast: showRollbackToast });

  const streamAgentResponse = async ({ prompt, assistantMsgId, historyMessages = [], baseContextHtml, overrideSelectedText }) => {
    try {
      const currentHtml = baseContextHtml !== undefined ? baseContextHtml : (editorRef.current?.getData ? editorRef.current.getData() : bodyHtml);
      const activeSelectedText = overrideSelectedText !== undefined 
        ? overrideSelectedText 
        : (selectedText || editorRef.current?.getSelectedText?.() || '');

      const res = await fetch('/api/ai/agent-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            ...historyMessages.filter(m => (m.sender === 'user' || m.sender === 'ai') && m.text).map(m => ({ sender: m.sender, text: m.text })),
            { sender: 'user', text: prompt }
          ],
          context: {
            platform: activeChannel,
            article: { 
              id: activeArticleId, 
              title, 
              sapo, 
              bodyHtml: currentHtml 
            },
            attachedFiles,
            eventPhotos,
            editorialBrief,
            selectedText: activeSelectedText,
            channelContent: {
              fbCaption,
              zaloText
            }
          },
          apiKey: localStorage.getItem('gemini_custom_api_key') || '',
          groqApiKey: localStorage.getItem('groq_custom_api_key') || '',
          cloudflareAccountId: localStorage.getItem('tdmu_cf_account_id') || '',
          cloudflareApiToken: localStorage.getItem('tdmu_cf_api_token') || '',
          falApiKey: localStorage.getItem('tdmu_fal_key') || ''
        })
      });

      if (!res.ok) {
        let errText = `Máy chủ trả về lỗi HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.error) errText = errJson.error;
        } catch {}
        throw new Error(errText);
      }
      if (!res.body) throw new Error('Không nhận được stream từ Agent Server');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let agentError = '';

      while (true) {
        const { done, value } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: !done });
        else if (done) buffer += decoder.decode();
        const lines = buffer.split('\n');
        buffer = done ? '' : (lines.pop() ?? '');

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const ev = JSON.parse(line.slice(6));
            if (ev.type === 'error' || ev.error) {
              agentError = ev.error || 'Agent xử lý thất bại';
            } else if (ev.type === 'text-delta') {
              setChatMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                ...m,
                text: (m.text || '') + (ev.delta || '')
              } : m));
            } else if (ev.type === 'tool-status' || ev.type === 'tool-call') {
              setChatMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                ...m,
                toolCalls: [
                  ...(m.toolCalls || []).filter(tc => tc.toolName !== ev.toolName),
                  { toolName: ev.toolName, statusText: ev.statusText || `Đang gọi ${ev.toolName}...`, status: 'running' }
                ]
              } : m));
            } else if (ev.type === 'tool-result') {
              setChatMessages(prev => prev.map(m => m.id === assistantMsgId ? {
                ...m,
                toolCalls: (m.toolCalls || []).map(tc => tc.toolName === ev.toolName ? {
                  ...tc,
                  status: 'done',
                  result: ev.result
                } : tc)
              } : m));

              // Tác động trực tiếp vào Canvas hoặc giao diện dựa trên kết quả Tool
              if (ev.result && ev.result.action) {
                pushSnapshot(`AI Copilot: ${ev.result.action}`, 'gemini');
                if (ev.result.action === 'replace_selection' && ev.result.revisedText) {
                  let applied = false;
                  let cleanText = (ev.result.revisedText || '').trim();

                  // Vệ sinh & phòng thủ: Nếu phản hồi dính tiền tố xin lỗi hoặc prompt markers
                  if (/^(tôi xin lỗi|xin lỗi|dưới đây là|kết quả:)/i.test(cleanText) || cleanText.includes('YÊU CẦU CHỈNH SỬA') || cleanText.includes('ĐOẠN VĂN MỚI ĐÃ SỬA')) {
                    const quotedMatch = cleanText.match(/["'“]([^"'“”]{2,})["'”]$/);
                    if (quotedMatch && quotedMatch[1]) {
                      cleanText = quotedMatch[1].trim();
                    } else {
                      console.warn('[AdminStudio] Bỏ qua kết quả AI lỗi hoặc dính lời xin lỗi:', cleanText);
                      cleanText = '';
                    }
                  }

                  if (!cleanText) return;

                  // 1. Thử thay thế trực tiếp qua CKEditor model selection/range
                  if (editorRef.current?.replaceSelection) {
                    try {
                      editorRef.current.replaceSelection(cleanText);
                      const checkData = editorRef.current.getData?.() || '';
                      if (checkData.includes(cleanText)) applied = true;
                    } catch {}
                  }

                  // 2. Thử thay thế chuỗi trên HTML nội dung
                  const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                  const targetStr = (ev.result.targetText || selectedText || '').trim();
                  if (!applied && targetStr && curData) {
                    if (curData.includes(targetStr)) {
                      const nextHtml = curData.replace(targetStr, cleanText);
                      if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                      setBodyHtml(nextHtml);
                      applied = true;
                    } else {
                      // Tìm đoạn paragraph tương đồng nhất trong HTML và thay thế
                      const targetSnippet = targetStr.slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                      const pReg = new RegExp(`<p\\b[^>]*>[^<]*${targetSnippet}[^<]*<\\/p>`, 'i');
                      if (pReg.test(curData)) {
                        const nextHtml = curData.replace(pReg, `<p>${cleanText}</p>`);
                        if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                        setBodyHtml(nextHtml);
                        applied = true;
                      }
                    }
                  }

                  if (applied) {
                    const updated = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || '');
                    setBodyHtml(updated);
                    showRollbackToast('Đã sửa đoạn văn bản trực tiếp trên Canvas!');
                  } else {
                    console.warn('[AdminStudio] Không tìm thấy vị trí targetText để tự thay thế, không tự ý chèn xuống cuối bài.');
                  }

                  clearSelection();
                } else if (ev.result.action === 'find_and_replace' && ev.result.findText) {
                  const { findText, replaceWith = '', scope = 'all' } = ev.result;

                  // 1. Thay thế trên thân bài Canvas (CKEditor)
                  if (scope === 'all' || scope === 'body') {
                    const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                    if (curData && curData.includes(findText)) {
                      const nextData = curData.replaceAll(findText, replaceWith);
                      if (editorRef.current?.setData) editorRef.current.setData(nextData);
                      setBodyHtml(nextData);
                    } else if (curData) {
                      const safeEsc = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                      const reg = new RegExp(safeEsc, 'gi');
                      if (reg.test(curData)) {
                        const nextData = curData.replace(reg, replaceWith);
                        if (editorRef.current?.setData) editorRef.current.setData(nextData);
                        setBodyHtml(nextData);
                      }
                    }
                  }

                  // 2. Thay thế trên đoạn mở đầu Sapo
                  if ((scope === 'all' || scope === 'sapo') && sapo && sapo.includes(findText)) {
                    setSapo(sapo.replaceAll(findText, replaceWith));
                  }

                  // 3. Thay thế trên Tiêu đề bài viết
                  if ((scope === 'all' || scope === 'title') && title && title.includes(findText)) {
                    setTitle(title.replaceAll(findText, replaceWith));
                  }

                  showRollbackToast(`Đã thay thế "${findText}" thành "${replaceWith}" trên toàn bài!`);
                } else if (ev.result.action === 'replace_block' && ev.result.newBlockHtml) {
                  const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                  let nextHtml = curData;
                  const target = (ev.result.headingTarget || '').trim();
                  if (ev.result.isFullReplace || !target || target === 'undefined') {
                    nextHtml = ev.result.newBlockHtml;
                  } else if (curData.includes(target)) {
                    nextHtml = curData.replaceAll(target, ev.result.newBlockHtml);
                  } else {
                    const safeEsc = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const reg = new RegExp(safeEsc, 'i');
                    if (reg.test(curData)) {
                      nextHtml = curData.replace(reg, ev.result.newBlockHtml);
                    } else {
                      nextHtml = curData ? `${curData}\n${ev.result.newBlockHtml}` : ev.result.newBlockHtml;
                    }
                  }
                  if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                  setBodyHtml(nextHtml);
                  showRollbackToast(ev.result.isFullReplace || !target || target === 'undefined' ? 'Đã cập nhật toàn bộ nội dung bài viết!' : 'Đã thay thế phân đoạn trên Canvas!');
                } else if (ev.result.action === 'insert_block' && ev.result.contentHtml) {
                  const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                  const nextHtml = ev.result.position === 'top' ? (ev.result.contentHtml + '\n' + curData) : (curData + '\n' + ev.result.contentHtml);
                  if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                  setBodyHtml(nextHtml);
                } else if (ev.result.action === 'update_headline' && ev.result.headline) {
                  setTitle(ev.result.headline);
                  showRollbackToast(`Đã cập nhật tiêu đề mới: "${ev.result.headline.slice(0, 35)}..."`);
                } else if (ev.result.action === 'update_sapo' && ev.result.sapo) {
                  setSapo(ev.result.sapo);
                  showRollbackToast('Đã cập nhật đoạn mở đầu Sapo 5W1H.');
                } else if (ev.result.action === 'update_facebook' && ev.result.content) {
                  setFbCaption(ev.result.content);
                } else if (ev.result.action === 'update_zalo' && ev.result.content) {
                  setZaloText(ev.result.content);
                } else if (ev.result.action === 'insert_channel_links') {
                  if (activeChannel === 'fb' && ev.result.facebookSnippet) {
                    setFbCaption(prev => prev ? prev.trim() + '\n\n' + ev.result.facebookSnippet : ev.result.facebookSnippet);
                    showRollbackToast('Đã chèn liên kết vào Facebook!');
                  } else if (activeChannel === 'zalo' && ev.result.zaloSnippet) {
                    setZaloText(prev => prev ? prev.trim() + '\n\n' + ev.result.zaloSnippet : ev.result.zaloSnippet);
                    showRollbackToast('Đã chèn liên kết vào Zalo OA!');
                  }
                } else if (ev.result.action === 'apply_block_patches' && typeof ev.result.nextHtml === 'string') {
                  if (editorRef.current?.setData) editorRef.current.setData(ev.result.nextHtml);
                  setBodyHtml(ev.result.nextHtml);
                  showRollbackToast(ev.result.reason || `Đã cập nhật ${ev.result.appliedCount || 1} khối nội dung trên bài viết.`);
                } else if (ev.result.action === 'fact_check_report' && ev.result.report) {
                  setFactCheckReport(ev.result.report);
                  showRollbackToast(`Kiểm chứng xong: Độ tin cậy ${ev.result.report.trustScore}/100.`);
                } else if (ev.result.action === 'insert_photo') {
                  insertPhoto(ev.result.imageUrl, ev.result.caption);
                } else if (ev.result.action === 'place_or_swap_photo' && ev.result.imageUrl) {
                  const { mode = 'insert_after', blockId, imageUrl, caption = '' } = ev.result;
                  if (mode === 'set_cover') {
                    setEventPhotos((prev) => {
                      const exists = prev.some((p) => p.url === imageUrl);
                      if (exists) {
                        return prev.map((p) => ({ ...p, isFeatured: p.url === imageUrl }));
                      }
                      return [
                        { url: imageUrl, caption: caption || 'Ảnh đại diện sự kiện', isFeatured: true, selected: true, fileName: `cover_${Date.now()}.jpg` },
                        ...prev.map((p) => ({ ...p, isFeatured: false }))
                      ];
                    });
                    showRollbackToast('Đã cập nhật ảnh đại diện bài viết.');
                  } else {
                    const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                    const nextHtml = applyPhotoPlacementToHtml(curData, { mode, blockId, imageUrl, caption });
                    if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                    setBodyHtml(nextHtml);
                    setEventPhotos((prev) => (
                      prev.some((p) => p.url === imageUrl)
                        ? prev
                        : [...prev, { url: imageUrl, caption: caption || 'Ảnh minh họa', isFeatured: prev.length === 0, selected: true, fileName: `placed_${Date.now()}.jpg` }]
                    ));
                    showRollbackToast(mode === 'swap_block' ? 'Đã thay ảnh tại khối nội dung trên bài viết.' : 'Đã chèn ảnh vào đúng vị trí trong bài viết.');
                  }
                } else if ((ev.result.action === 'ai_image_generated' || ev.result.action === 'generate_ai_image') && (ev.result.url || ev.result.imageUrl)) {
                  const genUrl = ev.result.url || ev.result.imageUrl;
                  const genCaption = ev.result.caption || 'Ảnh minh họa tạo bởi AI FLUX';
                  setEventPhotos((prev) => (
                    prev.some((p) => p.url === genUrl)
                      ? prev
                      : [...prev, { url: genUrl, caption: genCaption, context: `Ảnh AI (${ev.result.provider || 'FLUX'})`, isFeatured: prev.length === 0, selected: true, fileName: `ai_flux_${Date.now()}.png` }]
                  ));
                  showRollbackToast('Đã tạo ảnh AI (FLUX) và đưa vào kho ảnh sự kiện.');
                } else if (ev.result.action === 'draft_saved') {
                  fetchDrafts();
                  setLastSaveTime('Đã lưu ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
                }
              }
            } else if (ev.type === 'finish') {
              // Lưu snapshot phiên bản câu trả lời của AI bao gồm đầy đủ Tiêu đề, Sapo, Canvas và Đa kênh
              setChatMessages(prev => prev.map(m => {
                if (m.id === assistantMsgId) {
                  const finalHtml = getEditorContent(editorRef.current, bodyHtml);
                  const finalSnap = {
                    title: title || '',
                    sapo: sapo || '',
                    bodyHtml: finalHtml,
                    fbCaption: fbCaption || '',
                    zaloText: zaloText || ''
                  };
                  const newVer = {
                    text: m.text,
                    toolCalls: m.toolCalls || [],
                    ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    canvasSnapshot: finalHtml,
                    articleSnapshot: finalSnap
                  };
                  const currentVers = m.versions || [];
                  const updatedVers = [...currentVers, newVer];
                  return {
                    ...m,
                    canvasSnapshot: finalHtml,
                    articleSnapshot: finalSnap,
                    versions: updatedVers,
                    versionIndex: updatedVers.length - 1
                  };
                }
                return m;
              }));
            }
          } catch {}
        }
        if (done) break;
      }
      if (agentError) throw new Error(agentError);
    } catch (err) {
      setChatMessages(p => p.map(m => m.id === assistantMsgId ? {
        ...m,
        text: (m.text ? m.text + '\n\n' : '') + 'Lỗi Trợ lý AI: ' + err.message
      } : m));
      showRollbackToast('Lỗi Trợ lý AI: ' + err.message);
    } finally {
      setAiLoading(false);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // ── Article Snapshot Helpers (Title, Sapo, Canvas, Facebook, Zalo) ───────────
  const captureArticleSnapshot = () => ({
    title: title || '',
    sapo: sapo || '',
    bodyHtml: getEditorContent(editorRef.current, bodyHtml || ''),
    fbCaption: fbCaption || '',
    zaloText: zaloText || ''
  });

  const restoreArticleSnapshot = (snap) => {
    if (!snap) return;
    if (typeof snap === 'string') {
      setBodyHtml(snap);
      setEditorContent(editorRef.current, snap);
      return;
    }
    if (snap.title !== undefined) setTitle(snap.title);
    if (snap.sapo !== undefined) setSapo(snap.sapo);
    const body = snap.bodyHtml !== undefined ? snap.bodyHtml : null;
    if (body !== null && body !== undefined) {
      setBodyHtml(body);
      setEditorContent(editorRef.current, body);
    }
    if (snap.fbCaption !== undefined) setFbCaption(snap.fbCaption);
    if (snap.zaloText !== undefined) setZaloText(snap.zaloText);
  };

  const restoreEditorHTML = useCallback((html) => {
    if (!html) return;
    setBodyHtml(html);
    setEditorContent(editorRef.current, html);
  }, []);

  // AI Inline Edit (Bubble Menu: Groq qwen3.8-27b)
  const handleAiInlineEdit = useCallback(async (selectedText, instruction) => {
    if (!selectedText?.trim() || !instruction?.trim()) return;
    setAiInlineLoading(true);

    // Capture snapshot TRƯỚC khi sửa
    pushSnapshot(`Sửa tại chỗ: "${selectedText.slice(0, 30)}..."`, 'groq');

    try {
      const res = await fetch('/api/ai/inline-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedText,
          instruction,
          action: 'rewrite',
          fullContext: editorRef.current?.getHTML?.() ?? editorRef.current?.getData?.() ?? bodyHtml,
          apiKey: groqKey || undefined,
          preferGroq: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi server');

      const rewritten = (data.rewrittenText || data.result || '').trim();
      if (!rewritten) throw new Error('AI không trả về kết quả');

      // Apply vào đúng chỗ selection của CKEditor
      let applied = false;
      if (editorRef.current?.replaceSelection) {
        applied = editorRef.current.replaceSelection(rewritten);
      }
      if (!applied) {
        // Fallback: thay thế chuỗi trên HTML
        const currentHtml = editorRef.current?.getHTML?.() ?? editorRef.current?.getData?.() ?? bodyHtml;
        if (currentHtml.includes(selectedText)) {
          const newHtml = currentHtml.replace(selectedText, rewritten);
          restoreEditorHTML(newHtml);
        }
      }
      setTimeout(() => {
        const newHtml = editorRef.current?.getHTML?.() ?? editorRef.current?.getData?.() ?? '';
        if (newHtml) setBodyHtml(newHtml);
      }, 50);
      clearSelection();
      log(`Trợ lý AI sửa tại chỗ: "${selectedText.slice(0, 30)}..."`, 'done');
      showRollbackToast('Đã sửa đoạn văn bản thành công!');
    } catch (err) {
      // Rollback nếu lỗi
      setSnapshotStack(s => s.slice(0, -1));
      setRollbackNotification(`Lỗi inline edit: ${err.message}`);
      setTimeout(() => setRollbackNotification(''), 3000);
      log(`Inline edit thất bại: ${err.message}`, 'error');
    } finally {
      setAiInlineLoading(false);
    }
  }, [bodyHtml, groqKey, pushSnapshot, log, clearSelection, restoreEditorHTML, showRollbackToast]);

  const runPassageAudit = useCallback(async (passageOverride = '') => {
    const passage = String(passageOverride || selectedText || editorRef.current?.getSelectedText?.() || '').trim();
    if (!passage) {
      showRollbackToast('Hãy bôi đen đoạn văn cần kiểm tra hoặc hỏi trực tiếp trong ô chat.');
      return;
    }
    setPassageAuditLoading(true);
    const currentHtml = getEditorContent(editorRef.current, bodyHtml);
    const userMsgId = createMessageId();
    const ts = nowTimeLabel();
    setChatMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        sender: 'user',
        text: 'Chỗ này có sao không?',
        scope: `Đoạn (${passage.length} ký tự)`,
        selectedText: passage,
        ts,
        canvasSnapshot: currentHtml
      }
    ]);
    try {
      const res = await fetch('/api/ai/passage-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passage,
          fullArticle: [title, sapo, currentHtml.replace(/<[^>]*>/g, ' ')].filter(Boolean).join('\n\n'),
          sourceText: editorialBrief?.resultsSummary || '',
          attachedFiles: attachedFiles.filter((f) => f.type !== 'image').map((f) => ({
            name: f.name,
            text: (f.text || f.rawText || '').slice(0, 10000)
          })),
          apiKey: geminiKey || localStorage.getItem('gemini_custom_api_key') || '',
          groqApiKey: groqKey || localStorage.getItem('groq_custom_api_key') || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Lỗi kiểm tra đoạn văn (HTTP ${res.status})`);
      }
      setChatMessages((prev) => [
        ...prev,
        {
          id: createMessageId(),
          sender: 'ai',
          type: 'passage_audit',
          passage,
          verdict: data.verdict,
          summary: data.summary,
          trustScore: data.trustScore,
          slopScore: data.slopScore,
          styleIssues: Array.isArray(data.styleIssues) ? data.styleIssues : [],
          items: Array.isArray(data.items) ? data.items : [],
          ts: nowTimeLabel()
        }
      ]);
      showRollbackToast('Đã kiểm tra đoạn văn bản (không ghi đè bài viết).');
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: createMessageId(),
          sender: 'ai',
          text: `Không thể kiểm tra đoạn văn: ${err.message}`,
          ts: nowTimeLabel()
        }
      ]);
      showRollbackToast(`Lỗi soát đoạn: ${err.message}`);
    } finally {
      setPassageAuditLoading(false);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedText, bodyHtml, title, sapo, editorialBrief, attachedFiles, geminiKey, groqKey, showRollbackToast]);

  const runAi = async (overridePrompt = null) => {
    const prompt = (overridePrompt || aiPrompt).trim();
    if (!prompt) return;
    setAiPrompt('');

    const currentHtml = getEditorContent(editorRef.current, bodyHtml);
    const capturedSelected = selectedText || editorRef.current?.getSelectedText?.() || '';

    // Chỉ chuyển sang runAutopilot khi thân bài trống hoặc yêu cầu lập toàn bài mới rõ ràng
    if (shouldRouteToFullAutopilot(prompt, currentHtml, capturedSelected, activeChannel)) {
      runAutopilot(prompt);
      return;
    }

    setAiLoading(true);
    const isSelection = Boolean(capturedSelected);
    const userMsgId = createMessageId();
    const assistantMsgId = createMessageId();
    const currentSnap = captureArticleSnapshot();

    const newUserMsg = {
      id: userMsgId,
      sender: 'user',
      text: prompt,
      scope: isSelection ? `Đoạn (${capturedSelected.length} ký tự)` : 'Toàn bài',
      selectedText: capturedSelected,
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap,
      versions: [
        {
          text: prompt,
          selectedText: capturedSelected,
          ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          canvasSnapshot: currentHtml,
          articleSnapshot: currentSnap,
          subsequentMessages: []
        }
      ],
      versionIndex: 0
    };

    const newAssistantMsg = {
      id: assistantMsgId,
      sender: 'ai',
      text: '',
      toolCalls: [],
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      promptUserMsgId: userMsgId,
      initialCanvasSnapshot: currentHtml,
      initialArticleSnapshot: currentSnap,
      selectedText: capturedSelected,
      versions: [],
      versionIndex: 0
    };

    const historyMessages = [...chatMessages];
    setChatMessages(p => [...p, newUserMsg, newAssistantMsg]);

    await streamAgentResponse({
      prompt,
      assistantMsgId,
      historyMessages,
      baseContextHtml: currentHtml,
      overrideSelectedText: capturedSelected
    });
  };

  // 1. Chỉnh sửa lệnh của User (Edit Prompt)
  const startEditUserPrompt = (msg) => {
    setEditingMsgId(msg.id);
    setEditPromptText(msg.text || '');
  };

  const cancelEditUserPrompt = () => {
    setEditingMsgId(null);
    setEditPromptText('');
  };

  const submitEditUserPrompt = async (msgId) => {
    const newPrompt = editPromptText.trim();
    if (!newPrompt) return;

    const msgIdx = chatMessages.findIndex(m => m.id === msgId);
    if (msgIdx === -1) return;

    const userMsg = chatMessages[msgIdx];
    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const currentSnap = captureArticleSnapshot();

    // Snapshot nhánh hiện tại vào phiên bản hiện tại trước khi rẽ nhánh mới
    const currentVerIdx = userMsg.versionIndex || 0;
    const existingVersions = userMsg.versions && userMsg.versions.length > 0 
      ? [...userMsg.versions]
      : [{ text: userMsg.text, ts: userMsg.ts, canvasSnapshot: userMsg.canvasSnapshot || currentHtml, articleSnapshot: userMsg.articleSnapshot || currentSnap, subsequentMessages: chatMessages.slice(msgIdx + 1) }];

    existingVersions[currentVerIdx] = {
      ...existingVersions[currentVerIdx],
      subsequentMessages: chatMessages.slice(msgIdx + 1),
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap
    };

    const activeSelectedText = userMsg.selectedText || selectedText || editorRef.current?.getSelectedText?.() || '';
    const restoreSnap = userMsg.articleSnapshot || userMsg.canvasSnapshot || currentSnap;
    const restoreCanvas = restoreSnap?.bodyHtml || (typeof restoreSnap === 'string' ? restoreSnap : currentHtml);

    const newVersion = {
      text: newPrompt,
      selectedText: activeSelectedText,
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      canvasSnapshot: restoreCanvas,
      articleSnapshot: restoreSnap,
      subsequentMessages: []
    };
    const updatedVersions = [...existingVersions, newVersion];
    const newVerIdx = updatedVersions.length - 1;

    // Khôi phục canvas & toàn bộ bài viết về trạng thái trước khi chạy các lệnh sau
    restoreArticleSnapshot(restoreSnap);

    const assistantMsgId = createMessageId();
    const newAssistantMsg = {
      id: assistantMsgId,
      sender: 'ai',
      text: '',
      toolCalls: [],
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      promptUserMsgId: userMsg.id,
      initialCanvasSnapshot: restoreCanvas,
      initialArticleSnapshot: restoreSnap,
      selectedText: activeSelectedText,
      versions: [],
      versionIndex: 0
    };

    const updatedUserMsg = {
      ...userMsg,
      text: newPrompt,
      selectedText: activeSelectedText,
      articleSnapshot: restoreSnap,
      canvasSnapshot: restoreCanvas,
      versions: updatedVersions,
      versionIndex: newVerIdx
    };

    const historyMessages = chatMessages.slice(0, msgIdx);
    setChatMessages([...historyMessages, updatedUserMsg, newAssistantMsg]);
    setEditingMsgId(null);
    setEditPromptText('');
    setAiLoading(true);

    showRollbackToast(`Đã tạo nhánh phiên bản lệnh mới (${newVerIdx + 1}/${updatedVersions.length})`);
    await streamAgentResponse({
      prompt: newPrompt,
      assistantMsgId,
      historyMessages,
      baseContextHtml: restoreCanvas,
      overrideSelectedText: activeSelectedText
    });
  };

  // 2. Chuyển đổi giữa các phiên bản lệnh của User (< 1 / 3 >)
  const navigateUserPromptVersion = (msgId, direction) => {
    const msgIdx = chatMessages.findIndex(m => m.id === msgId);
    if (msgIdx === -1) return;

    const userMsg = chatMessages[msgIdx];
    if (!userMsg.versions || userMsg.versions.length <= 1) return;

    const curIdx = userMsg.versionIndex || 0;
    const targetIdx = curIdx + direction;
    if (targetIdx < 0 || targetIdx >= userMsg.versions.length) return;

    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const currentSnap = captureArticleSnapshot();

    // Lưu snapshot nhánh hiện tại
    const updatedVersions = [...userMsg.versions];
    updatedVersions[curIdx] = {
      ...updatedVersions[curIdx],
      subsequentMessages: chatMessages.slice(msgIdx + 1),
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap
    };

    const targetVer = updatedVersions[targetIdx];
    const restoredUserMsg = {
      ...userMsg,
      text: targetVer.text,
      versionIndex: targetIdx,
      versions: updatedVersions
    };

    // Khôi phục toàn bộ bài viết (Title, Sapo, Canvas, FB, Zalo)
    restoreArticleSnapshot(targetVer.articleSnapshot || targetVer.canvasSnapshot);

    // Khôi phục chat branch
    setChatMessages([
      ...chatMessages.slice(0, msgIdx),
      restoredUserMsg,
      ...(targetVer.subsequentMessages || [])
    ]);

    showRollbackToast(`Đã chuyển sang phiên bản lệnh ${targetIdx + 1}/${updatedVersions.length}`);
  };

  // 3. Tạo lại câu trả lời AI (Regenerate Response)
  const regenerateAiResponse = async (aiMsgId) => {
    const aiIdx = chatMessages.findIndex(m => m.id === aiMsgId);
    if (aiIdx === -1) return;

    const aiMsg = chatMessages[aiIdx];
    const prevUserMsg = chatMessages.slice(0, aiIdx).reverse().find(m => m.sender === 'user');
    if (!prevUserMsg) return;

    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const currentSnap = captureArticleSnapshot();

    // Khôi phục canvas & bài viết về trước khi AI này can thiệp
    const baseSnap = aiMsg.initialArticleSnapshot || prevUserMsg.articleSnapshot || aiMsg.initialCanvasSnapshot || prevUserMsg.canvasSnapshot || currentSnap;
    restoreArticleSnapshot(baseSnap);

    const baseCanvas = baseSnap?.bodyHtml || (typeof baseSnap === 'string' ? baseSnap : currentHtml);
    const activeSelectedText = aiMsg.selectedText || prevUserMsg.selectedText || selectedText || editorRef.current?.getSelectedText?.() || '';

    // Lưu câu trả lời hiện tại vào versions nếu chưa có
    const curVer = {
      text: aiMsg.text,
      toolCalls: aiMsg.toolCalls || [],
      ts: aiMsg.ts,
      canvasSnapshot: currentHtml,
      articleSnapshot: currentSnap
    };
    const existingVersions = aiMsg.versions && aiMsg.versions.length > 0
      ? [...aiMsg.versions]
      : [curVer];

    // Reset nội dung đang hiển thị để chuẩn bị stream lượt mới
    setChatMessages(prev => prev.map(m => m.id === aiMsgId ? {
      ...m,
      text: '',
      toolCalls: [],
      selectedText: activeSelectedText,
      versions: existingVersions,
      versionIndex: existingVersions.length
    } : m));

    setAiLoading(true);
    showRollbackToast('Đang tạo lại phương án trả lời mới...');

    const historyMessages = chatMessages.slice(0, aiIdx - 1);
    await streamAgentResponse({
      prompt: prevUserMsg.text,
      assistantMsgId: aiMsgId,
      historyMessages,
      baseContextHtml: baseCanvas,
      overrideSelectedText: activeSelectedText
    });
  };

  // 4. Chuyển đổi giữa các câu trả lời của AI (< 1 / 2 >)
  const navigateAiResponseVersion = (aiMsgId, direction) => {
    const aiMsg = chatMessages.find(m => m.id === aiMsgId);
    if (!aiMsg || !aiMsg.versions || aiMsg.versions.length <= 1) return;

    const curIdx = aiMsg.versionIndex || 0;
    const targetIdx = curIdx + direction;
    if (targetIdx < 0 || targetIdx >= aiMsg.versions.length) return;

    const targetVer = aiMsg.versions[targetIdx];
    setChatMessages(prev => prev.map(m => m.id === aiMsgId ? {
      ...m,
      text: targetVer.text,
      toolCalls: targetVer.toolCalls || [],
      versionIndex: targetIdx
    } : m));

    restoreArticleSnapshot(targetVer.articleSnapshot || targetVer.canvasSnapshot);

    showRollbackToast(`Đã chuyển sang câu trả lời ${targetIdx + 1}/${aiMsg.versions.length}`);
  };

  // 5. Rollback nhiều lượt quay lại thời điểm này
  const rollbackToTurn = (msgId) => {
    const msgIdx = chatMessages.findIndex(m => m.id === msgId);
    if (msgIdx === -1) return;

    const msg = chatMessages[msgIdx];
    // NẾU là tin nhắn AI: Người dùng bấm rollback để HOÀN TÁC thay đổi của AI này,
    // nên cần khôi phục trạng thái TRƯỚC KHI AI CHẠY (initialArticleSnapshot) và xóa bỏ lượt trả lời này!
    // NẾU là tin nhắn User: Khôi phục trạng thái trước khi gửi lệnh này (articleSnapshot)
    const isAi = msg.sender === 'ai';
    const snap = isAi
      ? (msg.initialArticleSnapshot || msg.initialCanvasSnapshot || msg.articleSnapshot)
      : (msg.articleSnapshot || msg.canvasSnapshot || msg.initialArticleSnapshot);

    if (snap) {
      restoreArticleSnapshot(snap);
    }

    if (isAi) {
      // Cắt bỏ lượt trả lời của AI này và tất cả tin nhắn sau nó
      setChatMessages(chatMessages.slice(0, msgIdx));
      showRollbackToast('Đã hoàn tác toàn bộ thay đổi của AI và đưa bài viết về trạng thái trước đó.');
    } else {
      // Cắt bỏ lượt lệnh này và các câu trả lời sau nó, đưa text lệnh vào ô nhập để người dùng gõ lại
      setChatMessages(chatMessages.slice(0, msgIdx));
      setAiPrompt(msg.text || '');
      showRollbackToast('Đã đưa bài viết về trước lượt lệnh này.');
    }
  };

  const runFactCheck = async (useLlm = false) => {
    const currentHtml = getEditorContent(editorRef.current, bodyHtml);
    if (!String(title || sapo || currentHtml).trim()) {
      showRollbackToast('Bài viết chưa có nội dung để kiểm chứng.');
      return;
    }
    setFactCheckLoading(true);
    try {
      const res = await fetch('/api/ai/fact-check-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          sapo,
          bodyHtml: currentHtml,
          attachedFiles: attachedFiles.filter((f) => f.type !== 'image').map((f) => ({
            name: f.name,
            rawText: (f.rawText || f.text || '').slice(0, 8000),
            markdown: (f.markdown || '').slice(0, 8000)
          })),
          apiKey: geminiKey || '',
          groqApiKey: groqKey || '',
          useLlm
        })
      }).then((r) => r.json());
      if (res.success && res.data) {
        setFactCheckReport(res.data);
        showRollbackToast(`Kiểm chứng xong: ${res.data.trustScore}/100 (${res.data.counts?.contradicted || 0} sai lệch).`);
      } else {
        showRollbackToast(res.error || 'Không thể chạy kiểm chứng.');
      }
    } catch {
      showRollbackToast('Lỗi kết nối máy chủ khi kiểm chứng.');
    } finally {
      setFactCheckLoading(false);
    }
  };

  const applySuggestedFactFix = (fix) => {
    if (!fix?.findText || !fix?.replaceWith) return;
    const { findText, replaceWith } = fix;
    let changed = false;
    if (title && title.includes(findText)) {
      setTitle(title.replaceAll(findText, replaceWith));
      changed = true;
    }
    if (sapo && sapo.includes(findText)) {
      setSapo(sapo.replaceAll(findText, replaceWith));
      changed = true;
    }
    const curHtml = getEditorContent(editorRef.current, bodyHtml);
    if (curHtml && curHtml.includes(findText)) {
      const nextHtml = curHtml.replaceAll(findText, replaceWith);
      if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
      setBodyHtml(nextHtml);
      changed = true;
    }
    if (changed) {
      showRollbackToast(`Đã sửa "${findText}" thành "${replaceWith}".`);
      setTimeout(() => runFactCheck(false), 150);
    } else {
      showRollbackToast('Không tìm thấy cụm từ gốc trên bài để sửa tự động.');
    }
  };

  const acceptDiff = (targetDiff = null) => {
    const diff = targetDiff || activeDiff;
    if (!diff) return;
    if (diff.isSelection) {
      if (editorRef.current?.replaceSelection) {
        editorRef.current.replaceSelection(diff.rewritten);
      }
      clearSelection();
      const updated = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || '');
      setBodyHtml(updated);
    } else {
      if (editorRef.current?.setData) {
        const clean = diff.rewritten.split('\n\n').filter(p => p.trim()).map(p => `<p>${p.trim()}</p>`).join('');
        editorRef.current.setData(clean);
        setBodyHtml(clean);
      }
    }
    // Cập nhật trạng thái tại chỗ trong thẻ Diff, ngăn spam nút bấm và spam tin nhắn lặp lại
    setChatMessages(prev => prev.map(m => (m.id === diff.id) ? { ...m, isAccepted: true } : m));
    setActiveDiff(null);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // FILE HANDLING & DOSSIER CARDS
  // ═══════════════════════════════════════════════════════════════════════════
  const processFiles = useCallback(async (files, append = false) => {
    const validFiles = Array.from(files).filter(f => !f.name.startsWith('~$') && !f.name.startsWith('.') && f.name !== 'Thumbs.db');
    if (!validFiles.length) return;

    const newFileObjs = []; const newPhotos = [];
    for (const f of validFiles) {
      if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) {
        const dataUrl = await readAsDataURL(f);
        let persistedUrl = dataUrl;
        let photoMeta = {};
        try {
          const upRes = await fetch('/api/documents/upload-photo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              base64Data: dataUrl,
              fileName: f.name,
              mimeType: f.type || 'image/jpeg',
              context: title || ''
            })
          });
          const upJson = await upRes.json().catch(() => ({}));
          if (upRes.ok && upJson?.success && upJson?.url) {
            persistedUrl = upJson.url;
            photoMeta = {
              width: upJson.width || null,
              height: upJson.height || null,
              sha256: upJson.sha256 || ''
            };
          }
        } catch {
          // Graceful fallback to dataUrl when offline
        }
        newPhotos.push({
          url: persistedUrl,
          caption: 'AI Vision đang xem ảnh...',
          context: '',
          isFeatured: false,
          selected: true,
          fileName: f.name,
          isAnalyzingVision: true,
          ...photoMeta
        });
      } else {
        let extractedText = f.extractedText || '';
        let extractedImgCount = 0;
        if (!extractedText) {
          try {
            const formData = new FormData();
            formData.append('file', f, f.name);
            const rawRes = await fetch('/api/ai/upload-and-parse', {
              method: 'POST',
              body: formData
            });
            const pRes = await rawRes.json().catch(() => null);
            if (!rawRes.ok || !pRes) {
              throw new Error(pRes?.error || `Máy chủ trả lỗi HTTP ${rawRes.status} khi đọc tệp`);
            }
            const parsedImages = Array.isArray(pRes.images) ? pRes.images : [];
            const hasImages = parsedImages.length > 0;
            if (!pRes.success || (!pRes.text?.trim() && !hasImages)) {
              throw new Error(pRes.error || 'Không đọc được nội dung hoặc hình ảnh từ tài liệu');
            }
            extractedText = pRes.text || '';
            if (hasImages) {
              extractedImgCount = parsedImages.length;
              parsedImages.forEach((img, imgIdx) => {
                const imgContext = img.context || (img.pageOrSlide ? `Trang/Slide ${img.pageOrSlide} - ${f.name}` : `Trích xuất từ ${f.name}`);
                newPhotos.push({
                  url: img.url,
                  caption: img.caption || (img.context ? img.context.slice(0, 120) : `Ảnh trích xuất từ ${f.name}`),
                  context: imgContext,
                  pageOrSlide: img.pageOrSlide || null,
                  sourceFile: img.sourceFile || f.name,
                  width: img.width || null,
                  height: img.height || null,
                  isFeatured: false,
                  selected: true,
                  fileName: img.fileName || `${f.name}_anh_${imgIdx + 1}.png`,
                  isAnalyzingVision: true
                });
              });
            }
          } catch (pErr) {
            throw new Error(`Không thể đọc ${f.name}: ${pErr.message}`);
          }
        }
        newFileObjs.push({
          name: f.name,
          size: (f.size / 1024).toFixed(1) + ' KB',
          type: f.type || 'document',
          text: extractedText,
          imageCount: extractedImgCount
        });
      }
    }
    setAttachedFiles(prev => {
      const base = append ? prev : [];
      const existingNames = new Set(base.map(f => f.name.toLowerCase()));
      const filteredNew = newFileObjs.filter(f => !existingNames.has(f.name.toLowerCase()));
      return [...base, ...filteredNew];
    });
    setEventPhotos(prev => {
      const base = append ? prev : [];
      const existingUrls = new Set(base.map(p => p.url));
      const existingNames = new Set(base.map(p => (p.fileName || '').toLowerCase()));
      const seenUrls = new Set();
      const seenNames = new Set();
      const filteredNew = newPhotos.filter(p => {
        const nameK = (p.fileName || '').toLowerCase();
        if (existingUrls.has(p.url) || seenUrls.has(p.url)) return false;
        if (nameK && (existingNames.has(nameK) || seenNames.has(nameK))) return false;
        seenUrls.add(p.url);
        if (nameK) seenNames.add(nameK);
        return true;
      });
      const combined = [...base, ...filteredNew];
      if (combined.length > 0 && !combined.some(p => p.isFeatured)) combined[0].isFeatured = true;
      return combined;
    });

    // Tự động phân tích ảnh đa phương thức (Multimodal AI Vision) kèm context slide/trang trong nền
    newPhotos.forEach(async (photo) => {
      try {
        const visionContext = [photo.context, title].filter(Boolean).join(' | ') || 'Công đoàn Trường Đại học Thủ Dầu Một';
        const caption = await requestVisionCaption({
          imageUrl: photo.url,
          fileName: photo.fileName,
          context: visionContext
        });
        setEventPhotos(prev => prev.map(p => (p.url === photo.url ? { ...p, caption, visionError: '', isAnalyzingVision: false } : p)));
      } catch (err) {
        console.error('[Vision Caption Frontend Error]:', err);
        setEventPhotos(prev => prev.map(p => (p.url === photo.url ? { ...p, visionError: err.message, isAnalyzingVision: false } : p)));
        showRollbackToast(`AI Vision lỗi (${photo.fileName}): ${err.message}`);
      }
    });

    setChatMessages(p => {
      const withoutOld = p.filter(m => m.type !== 'dossier');
      return [
        ...withoutOld,
        {
          id: Date.now(),
          sender: 'ai',
          type: 'dossier',
          fileCount: validFiles.length,
          photoCount: newPhotos.length,
          ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ];
    });
    return { files: newFileObjs, photos: newPhotos };
  }, [title, showRollbackToast]);

  const handleDrop = async (e) => {
    e?.preventDefault?.(); e?.stopPropagation?.(); setIsDraggingOver(false);
    try {
      if (e.dataTransfer?.items) {
        const files = await getFilesFromDataTransferItems(e.dataTransfer.items);
        if (files.length > 0) { await processFiles(files, true); return; }
      }
      if (e.dataTransfer?.files) await processFiles(e.dataTransfer.files, true);
    } catch (err) {
      showRollbackToast(err?.message || 'Không thể xử lý tệp vừa kéo thả.');
    }
  };

  const insertPhoto = (url, caption = '') => {
    if (!editorRef.current) return;
    if (editorRef.current.insertPhoto) {
      editorRef.current.insertPhoto(url, caption);
    } else {
      const html = `<figure class="image"><img width="400" height="240" src="${url}" alt="${escHtml(caption)}" /><figcaption>${escHtml(caption || 'Hình ảnh sự kiện tại Trường Đại học Thủ Dầu Một')}</figcaption></figure><p></p>`;
      document.execCommand('insertHTML', false, html);
    }
    const updated = editorRef.current.getData ? editorRef.current.getData() : (editorRef.current.innerHTML || '');
    setBodyHtml(updated);
  };

  const setFeaturedPhoto = (idx) => {
    setEventPhotos(prev => prev.map((p, i) => ({ ...p, isFeatured: i === idx })));
  };

  const removePhoto = (idx) => {
    setEventPhotos(prev => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some(p => p.isFeatured)) next[0].isFeatured = true;
      return next;
    });
  };

  const updatePhotoCaption = (idx, newCap) => {
    setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, caption: newCap } : p));
  };

  const movePhoto = (idx, direction) => {
    setEventPhotos((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const togglePhotoSelected = (idx) => {
    setEventPhotos((prev) => prev.map((p, i) => (i === idx ? { ...p, selected: p.selected === false } : p)));
  };

  const appendPhotos = useCallback((items = []) => {
    if (!Array.isArray(items) || items.length === 0) return;
    setEventPhotos((prev) => {
      const existingUrls = new Set(prev.map((p) => p.url));
      const toAdd = items.filter((item) => item?.url && !existingUrls.has(item.url)).map((item) => ({
        selected: true,
        isFeatured: false,
        ...item
      }));
      if (toAdd.length === 0) return prev;
      const combined = [...prev, ...toAdd];
      if (!combined.some((p) => p.isFeatured)) combined[0].isFeatured = true;
      return combined;
    });
  }, []);

  const addCircularSource = useCallback(({ document: docObj, documentId = null, text = '', images = [] }) => {
    const resolvedDocId = documentId || docObj?.id || null;
    const docName = docObj?.code
      ? `${docObj.code} - ${docObj.title || 'Công văn TDMU'}`
      : (docObj?.title || `Cong_van_${resolvedDocId || Date.now()}.pdf`);
    if (text || docObj) {
      setAttachedFiles((prev) => {
        const lower = docName.toLowerCase();
        const filtered = prev.filter((f) => f.name.toLowerCase() !== lower && (!resolvedDocId || String(f.documentId || '') !== String(resolvedDocId)));
        return [
          ...filtered,
          {
            name: docName,
            size: `${Math.max(1, Math.round((text || '').length / 1024))} KB`,
            type: 'circular',
            documentId: resolvedDocId,
            text: text || ''
          }
        ];
      });
    }
    if (Array.isArray(images) && images.length > 0) {
      appendPhotos(
        images.map((img, i) => ({
          url: img.url,
          caption: img.caption || img.context || `Ảnh trích xuất từ ${docName}`,
          context: img.context || (img.pageOrSlide ? `Trang ${img.pageOrSlide} - ${docName}` : docName),
          pageOrSlide: img.pageOrSlide || null,
          sourceFile: img.sourceFile || docName,
          width: img.width || null,
          height: img.height || null,
          fileName: img.fileName || `circular_${docObj?.id || 'doc'}_${i + 1}.png`,
          selected: true,
          isFeatured: false
        }))
      );
    }
  }, [appendPhotos]);

  const handleGenerateFromBrief = async ({ brief, selectedPhotos = [] }) => {
    setIsStartingNewArticle(false);
    setActiveChannel('web');
    const promptSummary = brief?.eventName
      ? `Chấp bút bài báo chuẩn giọng Công đoàn TDMU cho sự kiện "${brief.eventName}" tuân thủ nghiêm ngặt Phiếu Tóm Tắt, dòng thời gian và bộ ảnh đã duyệt.`
      : 'Chấp bút bài báo chuẩn giọng Công đoàn TDMU từ Phiếu Tóm Tắt và các ảnh minh chứng đã chọn.';
    await runAutopilot(promptSummary, {
      editorialBrief: brief,
      genre: brief?.genre || 'tin_hoat_dong',
      selectedPhotos,
      files: attachedFiles,
      photos: selectedPhotos.length > 0 ? selectedPhotos : eventPhotos
    });
  };

  const triggerAiVision = async (idx) => {
    const photo = eventPhotos[idx];
    if (!photo) return;
    setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, isAnalyzingVision: true, visionError: '' } : p));
    try {
      const caption = await requestVisionCaption({
        imageUrl: photo.url,
        fileName: photo.fileName,
        context: title || aiPrompt || 'Công đoàn Trường Đại học Thủ Dầu Một'
      });
      setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, caption, visionError: '', isAnalyzingVision: false } : p));
    } catch (e) {
      setEventPhotos(prev => prev.map((p, i) => i === idx ? { ...p, visionError: e.message, isAnalyzingVision: false } : p));
      showRollbackToast(`AI Vision lỗi: ${e.message}`);
      notify(`Không thể phân tích ảnh bằng AI Vision:\n${e.message}`);
    }
  };

  const removeAttachedFile = (fileName) => {
    setAttachedFiles(prev => prev.filter(f => f.name !== fileName));
  };

  const clearAllAttachments = async () => {
    if (!await confirmAction('Bạn có chắc muốn xóa sạch toàn bộ hồ sơ tư liệu và ảnh đã nạp?')) return;
    setAttachedFiles([]);
    setEventPhotos([]);
    setChatMessages(prev => prev.filter(m => m.type !== 'dossier'));
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTOPILOT GENERATE (SSE STREAM IN CHAT PROGRESS)
  // ═══════════════════════════════════════════════════════════════════════════
  const runAutopilot = async (customPrompt = null, dossierData = null) => {
    const files = dossierData?.files ?? attachedFiles;
    const photos = dossierData?.photos ?? eventPhotos;
    const promptToUse = customPrompt || autopilotPrompt || aiPrompt;
    if (!promptToUse && !files.length && !bodyHtml) {
      notify('Vui lòng nạp hồ sơ tư liệu hoặc nhập yêu cầu chỉ đạo trong ô chat!');
      return;
    }
    pushSnapshot(`Trước khi chạy Autopilot: "${(promptToUse || 'Chấp bút').slice(0, 30)}..."`, 'autopilot');
    setAutopilotLoading(true);
    setAiPrompt('');

    const progressMsgId = Date.now();
    setChatMessages(p => [
      ...p,
      {
        id: progressMsgId,
        sender: 'ai',
        type: 'progress',
        title: 'Trợ lý AI: Đang soạn thảo bài viết tự động',
        steps: [
          { id: 'read', text: 'Đang đọc hiểu & bóc tách toàn bộ tư liệu nguồn...', status: 'running' }
        ],
        ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);

    try {
      const activeBrief = dossierData?.editorialBrief || (editorialBrief?.eventName || editorialBrief?.timeline?.length ? editorialBrief : undefined);
      const selectedPhotosPayload = dossierData?.selectedPhotos
        || photos.filter((p) => p.selected !== false).map((p) => ({
          url: p.url,
          caption: p.caption || '',
          timelineId: p.timelineId || null,
          placement: p.isFeatured ? 'cover' : (p.placement || 'auto')
        }));

      const payload = {
        sourceText: dossierData?.sourceText ?? (bodyHtml ? `Tiêu đề: ${title}\nSapo: ${sapo}\nNội dung: ${bodyHtml.replace(/<[^>]*>/g, ' ')}` : ''),
        userPrompt: promptToUse || 'Lập bài báo website truyền thông Công Đoàn TDMU hoàn chỉnh, trang trọng từ hồ sơ tư liệu.',
        genre: dossierData?.genre || activeBrief?.genre || editorialBrief?.genre || 'tin_hoat_dong',
        filesInfo: files.map(f => ({ name: f.name, size: f.size, type: f.type, documentId: f.documentId || undefined, text: f.text || '' })),
        photos,
        editorialBrief: activeBrief,
        selectedPhotos: selectedPhotosPayload,
        apiKey: localStorage.getItem('gemini_custom_api_key') || '',
        groqApiKey: localStorage.getItem('groq_custom_api_key') || ''
      };
      const response = await fetch('/api/ai/autopilot-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        let errText = `Máy chủ trả về lỗi HTTP ${response.status}`;
        try {
          const errJson = await response.json();
          if (errJson?.error) errText = errJson.error;
        } catch {}
        throw new Error(errText);
      }
      if (!response.body) throw new Error('Không nhận được stream từ server');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;
      let streamError = '';
      let webHtml = '';
      let fbCap = '';
      let zaloMsg = '';

      setChatMessages(p => p.map(m => m.id === progressMsgId ? {
        ...m,
        steps: [
          { id: 'read', text: 'Đã phân tích hồ sơ tư liệu nguồn', status: 'done' },
          { id: 'stream', text: 'Đang chấp bút Master Article & stream lên Canvas...', status: 'running' }
        ]
      } : m));

      while (true) {
        const { done, value } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: !done });
        else if (done) buffer += decoder.decode();
        const lines = buffer.split('\n');
        buffer = done ? '' : (lines.pop() ?? '');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (evt.error || evt.step === 'error') {
              streamError = evt.error || 'Không thể hoàn tất bài viết';
            } else if (evt.step === 'web_reset') {
              webHtml = '';
              setBodyHtml('');
              if (editorRef.current?.setData) editorRef.current.setData('');
            } else if (evt.step === 'web_chunk') {
              webHtml += evt.chunk || '';
              
              // Trích xuất Title và Sapo theo thời gian thực để cập nhật các ô thông tin phía trên
              const tMatch = webHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
              if (tMatch) {
                const extTitle = tMatch[1].replace(/<[^>]*>/g, '').trim();
                if (extTitle) setTitle(extTitle);
              }
              const sMatch = webHtml.match(/<p class="sapo"[^>]*>([\s\S]*?)<\/p>/i);
              if (sMatch) {
                const extSapo = sMatch[1].replace(/<[^>]*>/g, '').trim();
                if (extSapo) setSapo(extSapo);
              }

              // Cập nhật state bài viết đồng bộ liên tục
              setBodyHtml(webHtml);
              setEditorContent(editorRef.current, webHtml);
            } else if (evt.step === 'social_done') {
              fbCap = evt.facebook?.caption || '';
              zaloMsg = evt.zalo?.message || '';
              setFbCaption(fbCap);
              setZaloText(zaloMsg);
              setChatMessages(p => p.map(m => m.id === progressMsgId ? {
                ...m,
                steps: [
                  ...m.steps.map(s => s.id === 'stream' ? { ...s, status: 'done' } : s),
                  { id: 'social', text: 'Chuyển thể thành công FB Fanpage & Zalo OA', status: 'done' },
                  { id: 'finalize', text: 'Đang hoàn tất và lưu trữ bản thảo...', status: 'running' }
                ]
              } : m));
            } else if (evt.step === 'all_done') {
              completed = true;
              const nextTitle = evt.title || title;
              const nextSapo = evt.summary || sapo;
              if (evt.title) setTitle(evt.title);
              if (evt.summary) setSapo(evt.summary);
              const finalHtml = stripDuplicateLeadAndTitle(evt.webContent || webHtml, nextTitle, nextSapo);
              setBodyHtml(finalHtml);
              if (editorRef.current?.setData) editorRef.current.setData(finalHtml);
              setActiveArticleId(evt.articleId || null);
              if (evt.factCheck) {
                setFactCheckReport(evt.factCheck);
              }
              fetchDrafts();
              const trustNote = typeof evt.factCheck?.trustScore === 'number'
                ? ` (Kiểm chứng tự động: ${evt.factCheck.trustScore}/100)`
                : '';
              setChatMessages(p => p.map(m => m.id === progressMsgId ? {
                ...m,
                steps: [
                  ...m.steps.map(s => ({ ...s, status: 'done' })),
                  { id: 'done', text: `Đã hoàn tất bài viết và lưu vào cơ sở dữ liệu${trustNote}.`, status: 'done' }
                ]
              } : m));
            }
          } catch {}
        }
        if (done) break;
      }
      if (streamError) throw new Error(streamError);
      if (!completed) throw new Error('Kết nối bị ngắt trước khi hoàn tất và lưu bài. Vui lòng thử lại.');
      if (!webHtml.trim()) throw new Error('AI không trả về nội dung');
    } catch (err) {
      setChatMessages(p => p.map(m => m.id === progressMsgId ? {
        ...m,
        steps: [
          ...m.steps.map(s => s.status === 'running' ? { ...s, status: 'error' } : s),
          { id: 'err', text: 'Lỗi: ' + err.message, status: 'error' }
        ]
      } : m));
      showRollbackToast('Lỗi AI viết bài: ' + err.message);
      notify('Không thể tạo bài viết bằng AI:\n' + err.message);
    } finally {
      setAutopilotLoading(false);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // FB & ZALO TEXT HELPERS (delegated to studioChannelText.js)
  // ═══════════════════════════════════════════════════════════════════════════
  const insertFbEmoji = (emoji) => setFbCaption((prev) => prev + emoji);
  const insertFbHashtag = (tag) => setFbCaption((prev) => (prev.includes(tag) ? prev : `${prev.trim()}\n\n${tag}`));
  const getPublicArticleUrl = () => buildPublicArticleUrl(activeArticleId);

  const insertArticleLinkToChannel = (target) => {
    const snippet = buildArticleLinkSnippet(target, activeArticleId);
    if (target === 'fb') {
      setFbCaption((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast('Đã chèn link bài báo vào Facebook.');
    } else {
      setZaloText((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast('Đã chèn link bài báo vào Zalo OA.');
    }
  };

  const insertDocLinksToChannel = (target) => {
    const docs = getDocumentFiles(attachedFiles);
    if (docs.length === 0) {
      notify('Chưa có tệp tài liệu nào trong hồ sơ. Hãy nạp tệp Word, Excel hoặc PDF trước.');
      return;
    }
    const snippet = buildDocLinksSnippet(target, attachedFiles);
    if (target === 'fb') {
      setFbCaption((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast(`Đã chèn link ${docs.length} tài liệu vào Facebook.`);
    } else {
      setZaloText((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
      showRollbackToast(`Đã chèn link ${docs.length} tài liệu vào Zalo OA.`);
    }
  };

  const insertPhotoLinksToChannel = () => {
    if (!eventPhotos || eventPhotos.length === 0) {
      notify('Chưa có ảnh sự kiện nào trong hồ sơ.');
      return;
    }
    const snippet = buildPhotoLinksSnippet(eventPhotos, 5);
    setFbCaption((prev) => (prev ? prev.trim() + snippet : snippet.trim()));
    showRollbackToast(`Đã chèn link ${Math.min(eventPhotos.length, 5)} ảnh vào Facebook.`);
  };

  const syncFbFromWeb = () => {
    if (!title && !sapo && !bodyHtml) { notify('Chưa có nội dung bài viết trên bàn soạn thảo để đồng bộ.'); return; }
    setFbCaption(buildFacebookPost({ title, sapo, bodyHtml, articleId: activeArticleId, attachedFiles, eventPhotos }));
    showRollbackToast('Đã đồng bộ nội dung bài báo lên Facebook.');
  };

  const syncZaloFromWeb = () => {
    if (!title && !sapo && !bodyHtml) { notify('Chưa có nội dung bài viết trên bàn soạn thảo để đồng bộ.'); return; }
    setZaloText(buildZaloMessage({ title, sapo, bodyHtml, articleId: activeArticleId, attachedFiles }));
    showRollbackToast('Đã đồng bộ nội dung bài báo lên Zalo OA.');
  };

  // Đồng bộ bằng AI chuyên biệt (AI-powered Smart Sync)
  const generateFbWithAi = () => {
    setActiveChannel('fb');
    runAi('Soạn thảo nội dung bài đăng Facebook hấp dẫn, chuẩn viral từ bài báo mới nhất, tự động trích xuất link bài báo và toàn bộ tài liệu đính kèm.');
  };

  const generateZaloWithAi = () => {
    setActiveChannel('zalo');
    runAi('Soạn thảo thông báo phát thanh Zalo OA trang trọng, súc tích từ bài báo mới nhất, tóm tắt ý chính và đính kèm đầy đủ link tài liệu cùng link bài báo.');
  };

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
  const saveDraft = async () => {
    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const plainBody = String(currentHtml || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
    if (!title.trim() && !plainBody) {
      notify('Vui lòng nhập tiêu đề hoặc nội dung bài viết trước khi lưu nháp.');
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        title: title.trim() || 'Bản Thảo Chưa Đặt Tên',
        summary: sapo,
        content: currentHtml,
        status: 'draft',
        author: currentUser?.ho_ten || currentUser?.name || 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một',
        image: featuredPhoto?.url || '/images/banner.jpg',
        noi_dung_fb: fbCaption || '',
        noi_dung_zalo: zaloText || ''
      };
      let res;
      if (activeArticleId) {
        res = await fetch(`/api/articles/${activeArticleId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json());
      } else {
        res = await fetch('/api/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json());
        if (res.success && res.data?.id) {
          setActiveArticleId(res.data.id);
          // Cập nhật localStorage với ID mới để autosave sau biết dùng PUT
          localStorage.setItem('tdmu_react_studio_draft', JSON.stringify({ title, sapo, bodyHtml: currentHtml, activeArticleId: res.data.id, timestamp: new Date().toISOString() }));
        }
      }
      if (res.success) {
        setActiveArticleStatus('draft');
        fetchDrafts();
        setLastSaveTime('Đã lưu ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } else throw new Error(res.error || res.message || 'Lỗi lưu');
    } catch (err) { notify('Lỗi: ' + err.message); }
    finally { setIsSaving(false); }
  };

  const handleFbPhotoUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setFbSelectedPhotos(prev => [...prev, ev.target.result]);
      };
      reader.readAsDataURL(file);
    });
    showRollbackToast(`Đã thêm ${files.length} ảnh vào bài Facebook`);
    e.target.value = '';
  };

  const handleZaloPhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setZaloPhoto(ev.target.result);
      showRollbackToast('Đã nạp ảnh đính kèm cho tin Zalo');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const sendZaloMessage = async () => {
    const fullContent = (zaloText || `[CÔNG ĐOÀN TDMU] ${title || 'Bản tin'}\n\n${sapo || ''}`).trim();
    const linkUrl = getPublicArticleUrl();
    const finalMsg = `${fullContent}\n\nXem chi tiết: ${linkUrl}`;

    // NẾU LÀ CHẾ ĐỘ GỬI VÀO NHÓM ZALO
    if (zaloTargetMode === 'group') {
      const targetLink = zaloGroupLink.trim();
      if (!targetLink) {
        showRollbackToast('Vui lòng cấu hình liên kết nhóm Zalo trước khi gửi.');
        return;
      }

      // Nếu bot đã kết nối thì gửi qua endpoint backend
      if (zaloBotStatus.isConnected) {
        setIsPublishingNow(true);
        try {
          const res = await fetch('/api/publish/zalo/send-group', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              groupLink: targetLink,
              content: finalMsg,
              imageUrl: zaloPhoto || '',
              articleTitle: title,
              articleId: activeArticleId
            })
          });
          const json = await res.json();
          if (json.success) {
            notify(`Bot đã gửi tin vào nhóm Zalo thành công.\n\nTài khoản Bot: "${json.data?.botName || zaloBotStatus.botInfo?.name}"\nNhóm nhận: ${targetLink}\nThời gian: ${new Date().toLocaleTimeString('vi-VN')}`);
            showRollbackToast('Đã gửi bài viết vào Nhóm Zalo qua Bot tự động.');
            return;
          } else {
            throw new Error(json.error || 'Không thể gửi tin');
          }
        } catch (err) {
          notify(`Bot chưa gửi được vào nhóm: ${err.message}\n\nHệ thống sẽ chuyển sang chế độ mở nhóm 1-chạm giúp bạn gửi ngay!`);
        } finally {
          setIsPublishingNow(false);
        }
      }

      // NẾU BOT CHƯA KẾT NỐI HOẶC GỬI DỰ PHÒNG 1-CHẠM:
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try { await navigator.clipboard.writeText(finalMsg); } catch {}
      }
      showRollbackToast(`Đã copy nội dung gửi vào Nhóm Zalo!`);
      window.open(targetLink, '_blank');
      notify(`ĐÃ CHUẨN BỊ GỬI VÀO NHÓM ZALO!\n\n1. Toàn bộ nội dung bài viết và đường link đã được tự động copy vào bộ nhớ đệm (Clipboard).\n2. Nhóm Zalo đang được mở trên trình duyệt/ứng dụng của bạn.\n\nBạn chỉ cần nhấn tổ hợp phím "Ctrl + V" (Dán) rồi bấm "Enter" là tin nhắn được gửi ngay vào nhóm!\n\nMẸO: Bạn có thể bấm nút "Quét Mã QR Kết Nối Bot" để từ lần sau Bot tự động gửi ngầm 100% không cần làm thủ công.`);
      return;
    }

    // NẾU LÀ CHẾ ĐỘ CÁ NHÂN P2P
    const sPhone = senderPhoneInput.trim();
    const rPhone = recipientPhoneInput.trim();
    if (!rPhone) {
      showRollbackToast('Vui lòng nhập số điện thoại Zalo người nhận trước khi gửi.');
      return;
    }
    const phoneClean = rPhone.replace(/\D/g, '').replace(/^0/, '84');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(finalMsg); } catch {}
    }
    showRollbackToast(`Đã copy nội dung gửi tới ${rPhone}!`);

    setIsPublishingNow(true);
    try {
      await fetch('/api/publish/zalo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: finalMsg,
          title: title || 'Bản tin Zalo',
          articleId: activeArticleId || 1,
          recipientPhone: rPhone,
          senderPhone: sPhone,
          imageUrl: zaloPhoto || ''
        })
      });
    } catch (e) {
      console.warn('Lỗi ghi nhận publish zalo:', e);
    } finally {
      setIsPublishingNow(false);
    }

    window.open(`https://zalo.me/${phoneClean}`, '_blank');
    const senderLabel = sPhone ? `TỪ SĐT [${sPhone}] ` : '';
    notify(`ĐÃ CHUẨN BỊ GỬI TIN ${senderLabel}SANG [${rPhone}]!\n\n1. Toàn bộ nội dung tin nhắn và liên kết bài viết đã được tự động copy vào bộ nhớ đệm (Clipboard).\n2. Cửa sổ chat Zalo với số ${rPhone} đang được mở.\n\nBạn chỉ cần nhấn tổ hợp phím "Ctrl + V" (Dán) rồi bấm "Enter" là tin nhắn được gửi thật 100%!`);
  };

  const handleConfirmSchedule = async () => {
    if (!scheduledAt) { notify('Vui lòng chọn thời gian xuất bản!'); return; }
    const chs = Object.entries(scheduleChannels).filter(([, v]) => v).map(([k]) => k === 'fb' ? 'facebook' : k);
    if (!chs.length) { notify('Vui lòng chọn ít nhất một kênh để hẹn lịch!'); return; }

    try {
      let artId = activeArticleId;
      if (!artId) {
        const createRes = await fetch('/api/articles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim() || ('Bản thảo hẹn lịch ' + new Date().toLocaleDateString('vi-VN')),
            summary: sapo,
            content: editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml),
            status: 'draft'
          })
        }).then(r => r.json());
        if (createRes.success && createRes.data?.id) {
          artId = createRes.data.id;
          setActiveArticleId(artId);
        }
      }

      const res = await fetch('/api/publish/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: artId,
          channels: chs,
          scheduledAt,
          title: title || 'Bản tin hẹn lịch',
          facebook: { caption: fbCaption },
          zalo: { content: zaloText }
        })
      }).then(r => r.json());

      if (res.success) {
        notify(`${res.message}`);
        fetchSchedulesList();
      } else {
        notify('Lỗi hẹn lịch: ' + res.error);
      }
    } catch (e) {
      notify('Lỗi hẹn lịch: ' + e.message);
    }
  };

  const handleOmnichannelPublishNow = async () => {
    const chs = [];
    if (omniChannels.web) chs.push('web');
    if (omniChannels.fb) chs.push('facebook');
    if (omniChannels.zalo) chs.push('zalo');
    if (!chs.length) { notify('Vui lòng chọn ít nhất 1 kênh để xuất bản!'); return; }

    setIsPublishingNow(true);
    setPublishResult(null);

    try {
      const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
      let artId = activeArticleId;

      if (!artId) {
        const createRes = await fetch('/api/articles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim() || 'Bản tin Công Đoàn TDMU',
            summary: sapo,
            content: currentHtml,
            status: 'draft',
            author: 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một'
          })
        }).then(r => r.json());
        if (createRes.success && createRes.data?.id) {
          artId = createRes.data.id;
          setActiveArticleId(artId);
        }
      }

      const allFbPhotos = fbSelectedPhotos.length > 0 
        ? fbSelectedPhotos 
        : (eventPhotos.map(p => p.url).filter(Boolean));

      const res = await fetch('/api/publish/now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: artId,
          channels: chs,
          web: { title, summary: sapo, content: currentHtml, image: (eventPhotos[0]?.url) || '/images/banner.jpg' },
          facebook: { 
            caption: fbCaption || `${title}\n\n${sapo}\n\n#CongDoanTDMU #TDMU`, 
            imageUrl: allFbPhotos[0] || (eventPhotos[0]?.url) || '',
            imageUrls: allFbPhotos
          },
          zalo: { content: zaloText || `[BẢN TIN CÔNG ĐOÀN TDMU]\n${title}\n\n${sapo}` },
          facebookAccountId: selectedFbAccId,
          zaloAccountId: selectedZaloAccId
        })
      }).then(r => r.json());

      if (res.success) {
        setPublishResult(res.data);
        fetchDrafts();
      } else {
        notify('Lỗi xuất bản: ' + res.error);
      }
    } catch (e) {
      notify('Lỗi: ' + e.message);
    } finally {
      setIsPublishingNow(false);
    }
  };

  const submitForReview = async () => {
    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
    const plainBody = String(currentHtml || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
    if (!title.trim() && !plainBody) {
      notify('Vui lòng soạn tiêu đề và nội dung bài viết trước khi gửi chờ duyệt.');
      return;
    }
    if (!title.trim()) { notify('Vui lòng nhập tiêu đề bài viết!'); return; }
    setIsSaving(true);
    try {
      const payload = {
        title: title || 'Bản Thảo Chờ Duyệt',
        summary: sapo,
        content: currentHtml,
        status: 'pending_review',
        author: currentUser?.ho_ten || currentUser?.name || 'Cán Bộ Công Đoàn TDMU',
        image: featuredPhoto?.url || (eventPhotos[0]?.url) || '/images/banner.jpg',
        noi_dung_fb: fbCaption || '',
        noi_dung_zalo: zaloText || ''
      };
      let res;
      if (activeArticleId) {
        res = await fetch(`/api/articles/${activeArticleId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
      } else {
        res = await fetch('/api/articles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());
        if (res.success && res.data?.id) {
          setActiveArticleId(res.data.id);
        }
      }
      if (res.success) {
        setActiveArticleStatus('pending_review');
        notify('Đã gửi bài viết chờ duyệt thành công! Bộ 3 bài (Web, Facebook, Zalo) đã được lưu đồng bộ để Ban Biên Tập thẩm định.');
        fetchDrafts();
      } else {
        notify('Lỗi: ' + (res.error || res.message || 'Không thể gửi bài'));
      }
    } catch (err) {
      notify('Lỗi kết nối: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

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


