import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import * as Diff from 'diff';
import CKArticleEditor from '../components/editor/CKArticleEditor';
import QuanLyTinTuc from '../components/admin/QuanLyTinTuc';
import QuanLyCanBo from '../components/admin/QuanLyCanBo';
import QuanLyCoCauToChuc from '../components/admin/QuanLyCoCauToChuc';
import QuanLyBanners from '../components/admin/QuanLyBanners';
import QuanLyPhucLoi from '../components/admin/QuanLyPhucLoi';
import QuanLyBangDieuHanh from '../components/admin/QuanLyBangDieuHanh';
import QuanLyCauHinhHeThong from '../components/admin/QuanLyCauHinhHeThong';
import QuanLyHomThuGopY from '../components/admin/QuanLyHomThuGopY';
import QuanLyKhoVanBan from '../components/admin/QuanLyKhoVanBan';
import QuanLyNhatKyTacNghiep from '../components/admin/QuanLyNhatKyTacNghiep';
import QuanLyLichXuatBan from '../components/admin/QuanLyLichXuatBan';
import KhungKhoiDongBaiMoi from '../components/admin/KhungKhoiDongBaiMoi';
import HopThoaiDangNhap from '../components/admin/HopThoaiDangNhap.modal';
import StudioDraftsDrawer from '../components/admin/studio/StudioDraftsDrawer';
import StudioFacebookChannel from '../components/admin/studio/StudioFacebookChannel';
import StudioZaloChannel from '../components/admin/studio/StudioZaloChannel';
import StudioScheduleChannel from '../components/admin/studio/StudioScheduleChannel';
import StudioCopilotSidebar from '../components/admin/studio/StudioCopilotSidebar';
import StudioAiSettingsModal from '../components/admin/studio/StudioAiSettingsModal';
import StudioOmnichannelModal from '../components/admin/studio/StudioOmnichannelModal';
import StudioChannelConfigModal from '../components/admin/studio/StudioChannelConfigModal';
import StudioZaloQrModal from '../components/admin/studio/StudioZaloQrModal';
import { SAMPLE_DOSSIERS } from '../data/sampleDossiers';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function escHtml(s) {
  if (!s) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function readAsDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = e => res(e.target.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

async function requestVisionCaption({ imageUrl, fileName, context }) {
  const res = await fetch('/api/ai/vision-caption', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: imageUrl,
      fileName,
      context: context || 'Công đoàn Trường Đại học Thủ Dầu Một',
      apiKey: localStorage.getItem('gemini_custom_api_key') || '',
      groqApiKey: localStorage.getItem('groq_custom_api_key') || ''
    })
  });
  let data = {};
  try {
    data = await res.json();
  } catch {}
  if (!res.ok || !data.success || !data.caption) {
    throw new Error(data.error || `AI Vision lỗi HTTP ${res.status}`);
  }
  return data.caption;
}

async function getFilesFromDataTransferItems(items) {
  const fileList = [];
  const queue = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.webkitGetAsEntry) {
      const entry = item.webkitGetAsEntry();
      if (entry) queue.push(entry);
    } else if (item.kind === 'file') {
      const f = item.getAsFile();
      if (f) fileList.push(f);
    }
  }
  async function traverse(entry) {
    if (!entry) return;
    if (entry.isFile) {
      try {
        const file = await new Promise((res, rej) => entry.file(res, rej));
        if (!file.name.startsWith('.') && !file.name.startsWith('~$') && file.name !== 'Thumbs.db') fileList.push(file);
      } catch {}
    } else if (entry.isDirectory) {
      const dr = entry.createReader();
      const readE = () => new Promise((res, rej) => dr.readEntries(res, rej));
      try {
        let es = await readE();
        while (es && es.length > 0) {
          for (const ch of es) await traverse(ch);
          es = await readE();
        }
      } catch {}
    }
  }
  for (const e of queue) await traverse(e);
  return fileList;
}

// ─── Nav items ────────────────────────────────────────────────────────────────
const ROLE_PERMISSIONS = {
  admin: ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'organization', 'feedback', 'welfare', 'users', 'audits', 'banners', 'settings'],
  editor: ['dashboard', 'articles', 'ai-creator', 'schedule', 'documents', 'templates', 'feedback', 'welfare', 'settings'],
  contributor: ['dashboard', 'articles', 'ai-creator', 'documents', 'templates']
};

const navSections = [
  { label: 'TỔNG QUAN', items: [
    { id: 'dashboard', label: 'Bảng Điều Hành', icon: 'fa-solid fa-gauge-high', color: '#38BDF8' }
  ]},
  { label: 'TRUYỀN THÔNG ĐA KÊNH', items: [
    { id: 'articles', label: 'Quản Lý Tin Tức', icon: 'fa-solid fa-newspaper', color: '#60A5FA' },
    { id: 'ai-creator', label: 'Soạn Thảo & Biên Tập', icon: 'fa-solid fa-wand-magic-sparkles', color: '#F59E0B', badge: 'CMS' },
    { id: 'schedule', label: 'Lịch Xuất Bản', icon: 'fa-solid fa-calendar-check', color: '#C084FC' },
    { id: 'documents', label: 'Kho Văn Bản', icon: 'fa-solid fa-folder-open', color: '#34D399' },
    { id: 'templates', label: 'Kho Biểu Mẫu', icon: 'fa-solid fa-file-word', color: '#0284C7', count: '5' }
  ]},
  { label: 'NGHIỆP VỤ CÔNG ĐOÀN', items: [
    { id: 'organization', label: 'Cơ Cấu Tổ Chức', icon: 'fa-solid fa-sitemap', color: '#0EA5E9' },
    { id: 'feedback', label: 'Hòm Thư Góp Ý', icon: 'fa-solid fa-envelope-open-text', color: '#EC4899' },
    { id: 'welfare', label: 'Quản Lý Phúc Lợi', icon: 'fa-solid fa-hand-holding-heart', color: '#F59E0B' },
    { id: 'users', label: 'Cán Bộ & Phân Quyền', icon: 'fa-solid fa-users-gear', color: '#F87171' },
    { id: 'audits', label: 'Nhật Ký Tác Nghiệp', icon: 'fa-solid fa-clock-rotate-left', color: '#A78BFA' },
    { id: 'banners', label: 'Quản Trị Banners', icon: 'fa-solid fa-images', color: '#F43F5E', count: '2' },
    { id: 'settings', label: 'Cấu Hình & Tiện Ích', icon: 'fa-solid fa-sliders', color: '#10B981' }
  ]}
];

const navTitles = {
  'dashboard': 'Bảng Điều Hành & Thống Kê',
  'articles': 'Quản Lý Tin Tức & Bài Viết',
  'ai-creator': 'Soạn Thảo & Biên Tập',
  'schedule': 'Lịch Xuất Bản Đa Kênh',
  'documents': 'Kho Văn Bản Chỉ Đạo & Điều Hành',
  'templates': 'Kho Biểu Mẫu Nghiệp Vụ Công Đoàn',
  'feedback': 'Hòm Thư Góp Ý & Nguyện Vọng',
  'organization': 'Quản Lý Cơ Cấu Tổ Chức & Cán Bộ',
    'welfare': 'Quản Lý Văn Bản & Chính Sách Phúc Lợi',
  'users': 'Cán Bộ & Phân Quyền',
  'audits': 'Nhật Ký Tác Nghiệp Hệ Thống',
  'banners': 'Quản Trị Banners & Slider Trình Chiếu Trang Chủ',
  'settings': 'Cấu Hình Hệ Thống & Tiện Ích Động (Thông Báo Ticker, Liên Kết Ngoài, Chuyên Mục, Hotline)'
};

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
export default function AdminStudio() {

  // ── Sidebar ─────────────────────────────────────────────────────────────────
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [activeNav, setActiveNav] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const t = p.get('tab') || window.location.hash.replace('#', '');
      if (t) return t;
    } catch {}
    return 'ai-creator';
  });

  useEffect(() => {
    const handleUrlChange = () => {
      try {
        const p = new URLSearchParams(window.location.search);
        const t = p.get('tab') || window.location.hash.replace('#', '');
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
  const [senderPhoneInput, setSenderPhoneInput] = useState('0912345678');
  const [recipientPhoneInput, setRecipientPhoneInput] = useState('0386543483');
  const [zaloTargetMode, setZaloTargetMode] = useState('group'); // 'group' | 'personal'
  const [zaloGroupLink, setZaloGroupLink] = useState('https://zalo.me/g/wdhpzaoap7wkxb074exv');
  const [zaloGroupName, setZaloGroupName] = useState('Nhóm Công Đoàn TDMU');
  const [zaloBotStatus, setZaloBotStatus] = useState({ isConnected: false, botInfo: null });
  const [zaloQrModalOpen, setZaloQrModalOpen] = useState(false);
  const [zaloQrImage, setZaloQrImage] = useState('');
  const [zaloQrMessage, setZaloQrMessage] = useState('');
  const [zaloQrStatus, setZaloQrStatus] = useState('');

  // ── Schedule ──────────────────────────────────────────────────────────────────
  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduleChannels, setScheduleChannels] = useState({ web: true, fb: true, zalo: false });
  const [schedulesList, setSchedulesList] = useState([]);

  // ── Omnichannel Multi-channel Publishing ──────────────────────────────────────
  const [omnichannelModalOpen, setOmnichannelModalOpen] = useState(false);
  const [isPublishingNow, setIsPublishingNow] = useState(false);
  const [publishResult, setPublishResult] = useState(null);
  const [omniChannels, setOmniChannels] = useState({ web: true, fb: true, zalo: true });

  // ── Multi-Account Selection State (Zalo & Facebook) ─────────────────────────
  const [channelAccounts, setChannelAccounts] = useState({ zalo: [], facebook: [] });
  const [selectedZaloAccId, setSelectedZaloAccId] = useState('zalo-default');
  const [selectedFbAccId, setSelectedFbAccId] = useState('fb-default');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState('zalo');
  const [editingAccountData, setEditingAccountData] = useState({
    id: '',
    name: '',
    type: 'personal',
    oaId: '',
    accessToken: '',
    pageId: '',
    pageName: '',
    oaName: '',
    senderPhone: '0912345678',
    recipientPhone: '0386543483',
    recipientUserId: '',
    isDefault: false
  });

  // ── Drafts drawer ─────────────────────────────────────────────────────────────
  const [draftsOpen, setDraftsOpen] = useState(true);
  const [draftsList, setDraftsList] = useState([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [isStartingNewArticle, setIsStartingNewArticle] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(() => {
    try {
      return window.location.search.includes('login') || window.location.hash === '#login';
    } catch {
      return false;
    }
  });
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const u = localStorage.getItem('tdmu_user');
      const parsed = u ? JSON.parse(u) : null;
      if (parsed && parsed.ho_ten && !parsed.ho_ten.includes('Kim Út') && !parsed.email?.includes('utltk')) {
        return parsed;
      }
    } catch {}
    const defaultAdmin = {
      id: 1,
      ho_ten: 'Quản Trị Viên Hệ Thống',
      email: 'admin@tdmu.edu.vn',
      role: 'admin',
      roleName: 'Quản Trị Viên (Admin)',
      unit: 'Ban Quản Trị Công Đoàn TDMU'
    };
    try { localStorage.setItem('tdmu_user', JSON.stringify(defaultAdmin)); } catch {}
    return defaultAdmin;
  });

  // ── Right AI panel ────────────────────────────────────────────────────────────
  const [rightWidth, setRightWidth] = useState(360);
  const [rightPinned, setRightPinned] = useState(true);
  const [rightHovered, setRightHovered] = useState(false);
  const isDragging = useRef(false);

  // ── Autosave ──────────────────────────────────────────────────────────────────
  const [lastSaveTime, setLastSaveTime] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // ── Selection + AI ────────────────────────────────────────────────────────────
  const [selectedText, setSelectedText] = useState('');
  const [selectionRange, setSelectionRange] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInlineLoading, setAiInlineLoading] = useState(false); // Bubble Menu loading state

  // ── Unified Snapshot Stack (Rollback duy nhất cho cả Groq + Gemini + User) ──
  const [snapshotStack, setSnapshotStack] = useState([]); // [{id, ts, label, by, title, sapo, bodyHtml}]
  const pushSnapshot = useCallback((label = 'Thay đổi', by = 'user') => {
    const snap = {
      id: Date.now(),
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      label,
      by,
      title: titleRef.current?.value ?? title,
      sapo: sapoRef.current?.value ?? sapo,
      bodyHtml: editorRef.current?.getHTML?.() ?? editorRef.current?.getData?.() ?? editorRef.current?.innerHTML ?? bodyHtml,
    };
    setSnapshotStack(prev => [...prev.slice(-19), snap]); // Giữ tối đa 20 snapshots
    return snap;
  }, [title, sapo, bodyHtml]);

  // ── Rollback & Branching Tree State ──────────────────────────────────────────
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editPromptText, setEditPromptText] = useState('');
  const [rollbackNotification, setRollbackNotification] = useState('');
  const [activeDiff, setActiveDiff] = useState(null);
  const [chatMessages, setChatMessages] = useState([{
    id: 1, sender: 'ai',
    text: 'Trợ lý Biên tập Công đoàn TDMU đã sẵn sàng. Bôi đen đoạn văn để yêu cầu hiệu đính, hoặc gửi yêu cầu tổng hợp bài viết.',
    ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }]);

  // ── Files & Photos ────────────────────────────────────────────────────────────
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [eventPhotos, setEventPhotos] = useState([]); // [{url, caption, isFeatured}]
  const featuredPhoto = eventPhotos.find(p => p.isFeatured) || eventPhotos[0];
  const [activeDossier, setActiveDossier] = useState(null);

  // ── Autopilot ─────────────────────────────────────────────────────────────────
  const [autopilotPrompt, setAutopilotPrompt] = useState('');
  const [autopilotLoading, setAutopilotLoading] = useState(false);
  const [activityLog, setActivityLog] = useState([]);

  // ── Inspector modal ───────────────────────────────────────────────────────────
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState('text');

  // ── AI Settings Modal ─────────────────────────────────────────────────────────
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => {
    return (localStorage.getItem('gemini_custom_api_key') || '').trim();
  });
  const [groqKey, setGroqKey] = useState(() => {
    return (localStorage.getItem('groq_custom_api_key') || '').trim();
  });
  const [serverKeyInfo, setServerKeyInfo] = useState({ geminiAvailable: true, groqAvailable: true, geminiKey: '', groqKey: '' });

  useEffect(() => {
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
  }, []);

  const saveAiSettings = (gKey, qKey) => {
    const cleanG = (gKey || '').trim();
    const cleanQ = (qKey || '').trim();
    if (cleanG) localStorage.setItem('gemini_custom_api_key', cleanG);
    else localStorage.removeItem('gemini_custom_api_key');
    if (cleanQ) localStorage.setItem('groq_custom_api_key', cleanQ);
    else localStorage.removeItem('groq_custom_api_key');
    setGeminiKey(cleanG);
    setGroqKey(cleanQ);
    setSettingsOpen(false);
    alert('✅ Đã cập nhật cấu hình API Key cho AI Vision & Biên tập tin bài thành công!');
  };

  // ── Drop zone ─────────────────────────────────────────────────────────────────
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // ── Refs ──────────────────────────────────────────────────────────────────────
  const editorRef = useRef(null);
  const titleRef = useRef(null);
  const sapoRef = useRef(null);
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
    setActivityLog(prev => [...prev.slice(-29), { text, status, id: Date.now() }]);
  }, []);

  // ═══════════════════════════════════════════════════════════════════════════
  // DRAFTS
  // ═══════════════════════════════════════════════════════════════════════════
  const fetchDrafts = useCallback(async () => {
    try {
      setDraftsLoading(true);
      const res = await fetch('/api/articles/drafts');
      const data = await res.json();
      if (data.success) setDraftsList(data.data || []);
    } catch {}
    finally { setDraftsLoading(false); }
  }, []);

  useEffect(() => {
    fetchDrafts();
    try {
      const saved = JSON.parse(localStorage.getItem('tdmu_react_studio_draft') || '{}');
      if (saved.title || saved.bodyHtml) {
        setTitle(saved.title || ''); setSapo(saved.sapo || ''); setBodyHtml(saved.bodyHtml || '');
        if (saved.activeArticleId) setActiveArticleId(saved.activeArticleId);
        if (editorRef.current && saved.bodyHtml) editorRef.current.innerHTML = saved.bodyHtml;
      }
    } catch {}
  }, []);

  // Auto-expand Headline & Sapo textareas according to text content
  useEffect(() => {
    if (titleRef.current && activeNav === 'ai-creator') {
      titleRef.current.style.height = 'auto';
      titleRef.current.style.height = `${Math.max(54, titleRef.current.scrollHeight)}px`;
    }
  }, [title, activeChannel, activeNav]);

  useEffect(() => {
    if (sapoRef.current && activeNav === 'ai-creator') {
      sapoRef.current.style.height = 'auto';
      sapoRef.current.style.height = `${Math.max(80, sapoRef.current.scrollHeight)}px`;
    }
  }, [sapo, activeChannel, activeNav]);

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
      const hash = window.location.hash.replace('#', '').trim();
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
        const tab = e.data.tab || 'ai-creator';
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

  const handlePortalIframeLoad = () => {
    if (activeNav !== 'ai-creator') {
      syncPortalTab(activeNav);
    }
  };

  const newArticle = async () => {
    // Giống ChatGPT: lưu bản hiện tại vào DB trước khi tạo mới
    if (title.trim() || bodyHtml.trim()) {
      setIsSaving(true);
      try {
        const payload = {
          title: title.trim() || 'Bản Thảo Chưa Đặt Tên',
          summary: sapo, content: editorRef.current?.innerHTML || bodyHtml,
          status: 'draft', author: 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một', image: featuredPhoto?.url || ''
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
    // Clear canvas — bắt đầu bài mới
    setTitle(''); setSapo(''); setBodyHtml(''); setActiveArticleId(null);
    setActiveArticleStatus('draft'); setActiveArticleReviewNotes('');
    setSelectedText(''); setActiveDiff(null); setAttachedFiles([]); setEventPhotos([]);
    setFbCaption(''); setZaloText(''); setActivityLog([]);
    if (editorRef.current) {
      if (editorRef.current.setData) editorRef.current.setData('');
      else editorRef.current.innerHTML = '';
    }
    localStorage.removeItem('tdmu_react_studio_draft');
  };

  const resetArticle = () => {
    if (!window.confirm('Bạn có chắc muốn xóa trắng toàn bộ bài viết để làm lại từ đầu không? Mọi nội dung chưa lưu sẽ bị xóa.')) return;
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
    setActivityLog([]);
    setIsStartingNewArticle(true);
    if (editorRef.current) {
      if (editorRef.current.setData) editorRef.current.setData('');
      else editorRef.current.innerHTML = '';
    }
    localStorage.removeItem('tdmu_react_studio_draft');
    setChatMessages([
      {
        id: Date.now(),
        sender: 'ai',
        text: 'Trợ lý Biên tập sẵn sàng hỗ trợ. Quý Thầy/Cô có thể nạp hồ sơ tư liệu hoặc nhập yêu cầu biên tập tin bài!',
        ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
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
    if (editorRef.current) {
      if (editorRef.current.setData) editorRef.current.setData(contentToSet);
      else editorRef.current.innerHTML = contentToSet;
    }
  };

  const handleHeroAiGenerate = async () => {
    setIsStartingNewArticle(false);
    const p = autopilotPrompt || aiPrompt || 'Tổng hợp bài viết sự kiện từ hồ sơ tài liệu theo chuẩn báo chí 5W1H';
    await runAutopilot(p);
  };

  const handleLoadSampleDossier = async (dossier, autoGenerate = false) => {
    if (!dossier) return;
    try {
      setAutopilotLoading(true);
      // Nạp tệp tài liệu Word .docx thực tế của hồ sơ
      const docRes = await fetch(dossier.docPath);
      if (!docRes.ok) throw new Error('Không thể tải tệp tài liệu Word');
      const docBlob = await docRes.blob();
      const docFile = new File([docBlob], dossier.docName, {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });

      // Bóc tách tự động 100% nội dung và ảnh nhúng trực tiếp từ chính file Word
      const dossierData = await processFiles([docFile], false);

      const pText = `Phân tích toàn diện hồ sơ tài liệu Word "${dossier.docName}" và chấp bút bài báo chính luận hoàn chỉnh theo chuẩn báo chí Công đoàn ĐH Thủ Dầu Một.`;
      setAutopilotPrompt(pText);
      setAiPrompt(pText);

      if (autoGenerate) {
        setIsStartingNewArticle(false);
        await runAutopilot(pText, { ...dossierData, sourceText: '' });
      }
    } catch (err) {
      console.error('Error loading sample dossier:', err);
      alert('Lỗi nạp hồ sơ: ' + err.message);
    } finally {
      setAutopilotLoading(false);
    }
  };

  const formatDateTime = (val) => {
    if (!val) return 'Chưa ghi nhận';
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return 'Bản nháp';
      const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `${time} ${date}`;
    } catch {
      return 'Bản nháp';
    }
  };

  const switchDraft = (d) => {
    setTitle(d.title || ''); setSapo(d.summary || d.sapo || ''); setBodyHtml(d.content || '');
    setActiveArticleId(d.id);
    setActiveArticleStatus(d.status || 'draft');
    setActiveArticleReviewNotes(d.reviewNotes || d.ghi_chu_kiem_duyet || '');
    setSelectedText(''); setActiveDiff(null);
    setIsStartingNewArticle(false);
    setAttachedFiles([]);
    setEventPhotos([]);

    // Đồng bộ tức thì cả 3 định dạng: Web, Facebook, Zalo
    const fbCap = d.noi_dung_fb || d.NoiDungFB || d.packageData?.facebook?.caption || (d.title ? `${d.title}\n\n${d.summary || ''}\n\n#CongDoanTDMU #TDMU` : '');
    const zaloMsg = d.noi_dung_zalo || d.NoiDungZalo || d.packageData?.zalo?.message || (d.title ? `${d.title}\n\n${d.summary || ''}` : '');
    setFbCaption(fbCap);
    setZaloText(zaloMsg);

    if (editorRef.current) {
      if (editorRef.current.setData) editorRef.current.setData(d.content || '');
      else editorRef.current.innerHTML = d.content || '';
    }
  };

  const deleteDraft = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Xóa bản thảo này?')) return;
    try {
      await fetch(`/api/articles/${id}`, { method: 'DELETE' });
      if (activeArticleId === id) newArticle();
      fetchDrafts();
    } catch (err) { alert('Lỗi xóa: ' + err.message); }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTOSAVE — chỉ lưu localStorage, KHÔNG tạo bản thảo DB mới
  // Logic giống ChatGPT: 1 khung làm bài = 1 draft, tự lưu vào chính nó
  // ═══════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    const t = setTimeout(() => {
      if (!title && !bodyHtml && !sapo) return;
      // Chỉ lưu localStorage — không gọi API DB
      localStorage.setItem('tdmu_react_studio_draft', JSON.stringify({
        title, sapo, bodyHtml, activeArticleId, timestamp: new Date().toISOString()
      }));
      setLastSaveTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 2000);
    return () => clearTimeout(t);
  }, [title, sapo, bodyHtml, activeArticleId]);

  // title auto-resize (dãn theo chữ)
  useEffect(() => {
    if (titleRef.current) {
      titleRef.current.style.height = 'auto';
      titleRef.current.style.height = `${Math.max(50, titleRef.current.scrollHeight)}px`;
    }
  }, [title]);

  // sapo auto-resize
  useEffect(() => {
    if (sapoRef.current) {
      sapoRef.current.style.height = 'auto';
      sapoRef.current.style.height = `${Math.max(68, sapoRef.current.scrollHeight)}px`;
    }
  }, [sapo]);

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
    e.preventDefault(); isDragging.current = true;
    document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
    const onMove = ev => { if (!isDragging.current) return; const w = window.innerWidth - ev.clientX; if (w >= 260 && w <= 700) setRightWidth(w); };
    const onUp = () => { isDragging.current = false; document.body.style.cursor = 'default'; document.body.style.userSelect = 'auto'; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // SELECTION
  // ═══════════════════════════════════════════════════════════════════════════
  const handleEditorSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().trim();
    if (text.length > 2 && editorRef.current && editorRef.current.contains(sel.anchorNode)) {
      setSelectedText(text);
      try { setSelectionRange(sel.getRangeAt(0).cloneRange()); } catch {}
    }
  };
  const clearSelection = () => {
    setSelectedText('');
    setSelectionRange(null);
    if (editorRef.current?.clearSelection) {
      try { editorRef.current.clearSelection(); } catch {}
    }
    window.getSelection()?.removeAllRanges();
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // AI COPILOT
  // ═══════════════════════════════════════════════════════════════════════════
  // ═══════════════════════════════════════════════════════════════════════════
  // AI COPILOT ENGINE - SERVER-SIDE AUTONOMOUS AGENT
  // ═══════════════════════════════════════════════════════════════════════════
  const handleExportWord = async () => {
    try {
      const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
      const res = await fetch('/api/articles/export/word', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, sapo, bodyHtml: currentHtml, author: 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một' })
      });
      if (!res.ok) throw new Error('Không thể xuất tệp Word');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(title || 'BaiBao_TDMU').replace(/[^a-zA-Z0-9\u00C0-\u024F\u1EA0-\u1EF9]/g, '_')}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Lỗi xuất Word: ' + err.message);
    }
  };

  const handleExportPdf = async () => {
    try {
      const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
      const res = await fetch('/api/articles/export/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, sapo, bodyHtml: currentHtml, author: 'Ban Thường Vụ Công Đoàn Trường Đại học Thủ Dầu Một' })
      });
      if (!res.ok) throw new Error('Không thể xuất tệp PDF');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(title || 'BaiBao_TDMU').replace(/[^a-zA-Z0-9\u00C0-\u024F\u1EA0-\u1EF9]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Lỗi xuất PDF: ' + err.message);
    }
  };

  const showRollbackToast = (text) => {
    setRollbackNotification(text);
    setTimeout(() => setRollbackNotification(''), 3000);
  };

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
            selectedText: activeSelectedText,
            channelContent: {
              fbCaption,
              zaloText
            }
          },
          apiKey: localStorage.getItem('gemini_custom_api_key') || '',
          groqApiKey: localStorage.getItem('groq_custom_api_key') || ''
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
                    showRollbackToast('✨ Đã sửa đoạn văn bản trực tiếp trên Canvas!');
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
                    const nextSapo = sapo.replaceAll(findText, replaceWith);
                    setSapo(nextSapo);
                    if (sapoRef.current) sapoRef.current.value = nextSapo;
                  }

                  // 3. Thay thế trên Tiêu đề bài viết
                  if ((scope === 'all' || scope === 'title') && title && title.includes(findText)) {
                    const nextTitle = title.replaceAll(findText, replaceWith);
                    setTitle(nextTitle);
                    if (titleRef.current) titleRef.current.value = nextTitle;
                  }

                  showRollbackToast(`✨ Đã thay thế "${findText}" thành "${replaceWith}" trên toàn bài!`);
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
                  showRollbackToast(ev.result.isFullReplace || !target || target === 'undefined' ? '📰 Đã cập nhật toàn bộ nội dung bài viết!' : '📝 Đã thay thế phân đoạn trên Canvas!');
                } else if (ev.result.action === 'insert_block' && ev.result.contentHtml) {
                  const curData = editorRef.current?.getData ? editorRef.current.getData() : bodyHtml;
                  const nextHtml = ev.result.position === 'top' ? (ev.result.contentHtml + '\n' + curData) : (curData + '\n' + ev.result.contentHtml);
                  if (editorRef.current?.setData) editorRef.current.setData(nextHtml);
                  setBodyHtml(nextHtml);
                } else if (ev.result.action === 'update_headline' && ev.result.headline) {
                  setTitle(ev.result.headline);
                  if (titleRef.current) {
                    titleRef.current.value = ev.result.headline;
                    titleRef.current.style.height = 'auto';
                    titleRef.current.style.height = `${Math.max(54, titleRef.current.scrollHeight)}px`;
                  }
                  showRollbackToast(`📰 Đã cập nhật tiêu đề mới: "${ev.result.headline.slice(0, 35)}..."`);
                } else if (ev.result.action === 'update_sapo' && ev.result.sapo) {
                  setSapo(ev.result.sapo);
                  if (sapoRef.current) {
                    sapoRef.current.value = ev.result.sapo;
                    sapoRef.current.style.height = 'auto';
                    sapoRef.current.style.height = `${Math.max(68, sapoRef.current.scrollHeight)}px`;
                  }
                  showRollbackToast(`📝 Đã cập nhật đoạn mở đầu Sapo 5W1H!`);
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
                } else if (ev.result.action === 'insert_photo') {
                  insertPhoto(ev.result.imageUrl, ev.result.caption);
                } else if (ev.result.action === 'draft_saved') {
                  fetchDrafts();
                  setLastSaveTime('Đã lưu ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
                }
              }
            } else if (ev.type === 'finish') {
              // Lưu snapshot phiên bản câu trả lời của AI bao gồm đầy đủ Tiêu đề, Sapo, Canvas và Đa kênh
              setChatMessages(prev => prev.map(m => {
                if (m.id === assistantMsgId) {
                  const finalHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
                  const finalSnap = {
                    title: titleRef.current?.value !== undefined ? titleRef.current.value : (title || ''),
                    sapo: sapoRef.current?.value !== undefined ? sapoRef.current.value : (sapo || ''),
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
        text: (m.text ? m.text + '\n\n' : '') + '⚠️ Lỗi Trợ lý AI: ' + err.message
      } : m));
      showRollbackToast('❌ Lỗi Trợ lý AI: ' + err.message);
    } finally {
      setAiLoading(false);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // ── Article Snapshot Helpers (Title, Sapo, Canvas, Facebook, Zalo) ───────────
  const captureArticleSnapshot = () => ({
    title: titleRef.current?.value !== undefined ? titleRef.current.value : (title || ''),
    sapo: sapoRef.current?.value !== undefined ? sapoRef.current.value : (sapo || ''),
    bodyHtml: editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml || ''),
    fbCaption: fbCaption || '',
    zaloText: zaloText || ''
  });

  const restoreArticleSnapshot = (snap) => {
    if (!snap) return;
    if (typeof snap === 'string') {
      setBodyHtml(snap);
      if (editorRef.current?.setData) editorRef.current.setData(snap);
      return;
    }
    if (snap.title !== undefined) {
      setTitle(snap.title);
      if (titleRef.current) {
        titleRef.current.value = snap.title;
        titleRef.current.style.height = 'auto';
        titleRef.current.style.height = `${Math.max(54, titleRef.current.scrollHeight)}px`;
      }
    }
    if (snap.sapo !== undefined) {
      setSapo(snap.sapo);
      if (sapoRef.current) {
        sapoRef.current.value = snap.sapo;
        sapoRef.current.style.height = 'auto';
        sapoRef.current.style.height = `${Math.max(68, sapoRef.current.scrollHeight)}px`;
      }
    }
    const body = snap.bodyHtml !== undefined ? snap.bodyHtml : null;
    if (body !== null && body !== undefined) {
      setBodyHtml(body);
      if (editorRef.current?.setData) editorRef.current.setData(body);
    }
    if (snap.fbCaption !== undefined) setFbCaption(snap.fbCaption);
    if (snap.zaloText !== undefined) setZaloText(snap.zaloText);
  };

  // Cập nhật restoreArticleSnapshot để tương thích TiptapEditor (getHTML/setHTML)
  const restoreEditorHTML = (html) => {
    if (!html) return;
    setBodyHtml(html);
    if (editorRef.current) {
      // Tiptap: dùng setHTML
      if (typeof editorRef.current.setHTML === 'function') editorRef.current.setHTML(html);
      // CKEditor fallback: dùng setData
      else if (typeof editorRef.current.setData === 'function') editorRef.current.setData(html);
      // Plain fallback
      else editorRef.current.innerHTML = html;
    }
  };

  // ── Rollback từ Snapshot Stack (nút Hoàn tác toàn cầu) ──────────────────────
  const rollbackFromStack = useCallback(() => {
    if (snapshotStack.length === 0) return;
    const prev = snapshotStack[snapshotStack.length - 1];
    setSnapshotStack(s => s.slice(0, -1));
    // Restore
    if (prev.title !== undefined) {
      setTitle(prev.title);
      if (titleRef.current) { titleRef.current.value = prev.title; titleRef.current.style.height = 'auto'; titleRef.current.style.height = `${Math.max(54, titleRef.current.scrollHeight)}px`; }
    }
    if (prev.sapo !== undefined) {
      setSapo(prev.sapo);
      if (sapoRef.current) { sapoRef.current.value = prev.sapo; sapoRef.current.style.height = 'auto'; sapoRef.current.style.height = `${Math.max(68, sapoRef.current.scrollHeight)}px`; }
    }
    if (prev.bodyHtml !== undefined) restoreEditorHTML(prev.bodyHtml);
    const byLabel = { groq: '⚡ Groq', gemini: '🧠 Gemini', user: '✏️ Bạn', autopilot: '🤖 Autopilot' }[prev.by] || prev.by;
    setRollbackNotification(`↩️ Đã hoàn tác về "${prev.label}" (${byLabel} · ${prev.ts})`);
    setTimeout(() => setRollbackNotification(''), 4000);
    log(`↩️ Hoàn tác về: ${prev.label}`, 'done');
  }, [snapshotStack, log]);

  // ── AI Inline Edit (Bubble Menu → Groq qwen3.8-27b) ─────────────────────────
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
      log(`✨ Groq Qwen sửa tại chỗ: "${selectedText.slice(0, 30)}..."`, 'done');
      showRollbackToast('✨ Đã sửa đoạn văn bản thành công!');
    } catch (err) {
      // Rollback nếu lỗi
      setSnapshotStack(s => s.slice(0, -1));
      setRollbackNotification(`❌ Lỗi inline edit: ${err.message}`);
      setTimeout(() => setRollbackNotification(''), 3000);
      log(`❌ Inline edit thất bại: ${err.message}`, 'error');
    } finally {
      setAiInlineLoading(false);
    }
  }, [bodyHtml, groqKey, pushSnapshot, log, clearSelection]);

  const runAi = async (overridePrompt = null) => {
    const prompt = (overridePrompt || aiPrompt).trim();
    if (!prompt) return;
    setAiPrompt('');

    // Nhận diện intent: Nếu là lệnh viết toàn bài tự động -> chuyển sang runAutopilot
    const isWritingCommand = /^(viết\s*(đi|bài|báo|tin)?|lập\s*(bài|báo)?|tạo\s*bài|bắt\s*đầu\s*viết|chấp\s*bút|generate|write)/i.test(prompt);
    if (isWritingCommand && !selectedText && activeChannel === 'web') {
      runAutopilot(prompt);
      return;
    }

    setAiLoading(true);
    const capturedSelected = selectedText || editorRef.current?.getSelectedText?.() || '';
    const isSelection = Boolean(capturedSelected);
    const userMsgId = Date.now();
    const assistantMsgId = userMsgId + 1;
    const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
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

    const assistantMsgId = Date.now() + 1;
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
      showRollbackToast('↩️ Đã hoàn tác toàn bộ thay đổi của AI và đưa bài viết về trạng thái trước đó!');
    } else {
      // Cắt bỏ lượt lệnh này và các câu trả lời sau nó, đưa text lệnh vào ô nhập để người dùng gõ lại
      setChatMessages(chatMessages.slice(0, msgIdx));
      setAiPrompt(msg.text || '');
      showRollbackToast('↩️ Đã rollback bài viết về trước lượt lệnh này!');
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
        const url = await readAsDataURL(f);
        newPhotos.push({
          url,
          caption: '👁️ AI Vision đang xem ảnh...',
          isFeatured: false,
          fileName: f.name,
          isAnalyzingVision: true
        });
      } else {
        let extractedText = f.extractedText || '';
        if (!extractedText) {
          try {
            const b64 = await readAsDataURL(f);
            const pRes = await fetch('/api/documents/parse-document', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fileBase64: b64, fileName: f.name })
            }).then(r => r.json());
            if (!pRes.success || !pRes.text?.trim()) {
              throw new Error(pRes.error || 'Không đọc được nội dung tài liệu');
            }
            if (pRes.success && pRes.text) {
              extractedText = pRes.text;
            }
            // TỰ ĐỘNG TRÍCH XUẤT ẢNH TỪ FILE WORD/PDF ĐƯA VÀO KHO TƯ LIỆU ẢNH
            if (pRes.success && Array.isArray(pRes.images) && pRes.images.length > 0) {
              pRes.images.forEach((img, imgIdx) => {
                newPhotos.push({
                  url: img.url,
                  caption: img.caption || `Ảnh trích xuất từ tài liệu Word: ${f.name}`,
                  isFeatured: false,
                  fileName: img.fileName || `${f.name}_anh_${imgIdx + 1}.png`,
                  isAnalyzingVision: false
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
          text: extractedText
        });
      }
    }
    setAttachedFiles(prev => {
      const base = append ? prev : [];
      // CHỐNG TRÙNG LẶP FILE: Lọc theo tên file (case-insensitive)
      const existingNames = new Set(base.map(f => f.name.toLowerCase()));
      const filteredNew = newFileObjs.filter(f => !existingNames.has(f.name.toLowerCase()));
      return [...base, ...filteredNew];
    });
    setEventPhotos(prev => {
      const base = append ? prev : [];
      // CHỐNG TRÙNG LẶP ẢNH: Lọc theo cả URL dữ liệu ảnh và Tên tệp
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

    // Tự động phân tích ảnh đa phương thức (Multimodal AI Vision) trong nền
    newPhotos.forEach(async (photo) => {
      try {
        const caption = await requestVisionCaption({
          imageUrl: photo.url,
          fileName: photo.fileName,
          context: title || 'Công đoàn Trường Đại học Thủ Dầu Một'
        });
        setEventPhotos(prev => prev.map(p => (p.url === photo.url ? { ...p, caption, visionError: '', isAnalyzingVision: false } : p)));
      } catch (err) {
        console.error('[Vision Caption Frontend Error]:', err);
        setEventPhotos(prev => prev.map(p => (p.url === photo.url ? { ...p, visionError: err.message, isAnalyzingVision: false } : p)));
        showRollbackToast(`❌ AI Vision lỗi (${photo.fileName}): ${err.message}`);
      }
    });

    // CHỐNG CHỒNG THẺ HỒ SƠ: Xóa thẻ dossier cũ, chỉ giữ 1 thẻ duy nhất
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
  }, [title]);

  const handleDrop = async (e) => {
    e?.preventDefault?.(); e?.stopPropagation?.(); setIsDraggingOver(false);
    if (e.dataTransfer?.items) {
      const files = await getFilesFromDataTransferItems(e.dataTransfer.items);
      if (files.length > 0) { await processFiles(files, true); return; }
    }
    if (e.dataTransfer?.files) await processFiles(e.dataTransfer.files, true);
  };

  const insertPhoto = (url, caption = '') => {
    if (!editorRef.current) return;
    if (editorRef.current.insertPhoto) {
      editorRef.current.insertPhoto(url, caption);
    } else {
      const html = `<figure class="image"><img src="${url}" alt="${escHtml(caption)}" /><figcaption>${escHtml(caption || 'Hình ảnh sự kiện tại Trường Đại học Thủ Dầu Một')}</figcaption></figure><p></p>`;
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
      showRollbackToast(`❌ AI Vision lỗi: ${e.message}`);
      window.alert(`❌ Không thể phân tích ảnh bằng AI Vision:\n${e.message}`);
    }
  };

  const removeAttachedFile = (fileName) => {
    setAttachedFiles(prev => prev.filter(f => f.name !== fileName));
  };

  const clearAllAttachments = () => {
    if (!window.confirm('Bạn có chắc muốn xóa sạch toàn bộ hồ sơ tư liệu và ảnh đã nạp?')) return;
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
      alert('Vui lòng nạp hồ sơ tư liệu hoặc nhập yêu cầu chỉ đạo trong ô chat!');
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
        title: '⚡ Trợ lý AI: Đang soạn thảo bài viết tự động',
        steps: [
          { id: 'read', text: 'Đang đọc hiểu & bóc tách toàn bộ tư liệu nguồn...', status: 'running' }
        ],
        ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);

    try {
      const payload = {
        sourceText: dossierData?.sourceText ?? (bodyHtml ? `Tiêu đề: ${title}\nSapo: ${sapo}\nNội dung: ${bodyHtml.replace(/<[^>]*>/g, ' ')}` : ''),
        userPrompt: promptToUse || 'Lập bài báo website truyền thông Công Đoàn TDMU hoàn chỉnh, trang trọng từ hồ sơ tư liệu.',
        filesInfo: files.map(f => ({ name: f.name, size: f.size, type: f.type, text: f.text || '' })),
        photos,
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
              if (editorRef.current) {
                if (editorRef.current.setData) editorRef.current.setData(webHtml);
                else editorRef.current.innerHTML = webHtml;
              }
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
              if (evt.title) setTitle(evt.title);
              if (evt.summary) setSapo(evt.summary);
              const finalHtml = evt.webContent || webHtml;
              setBodyHtml(finalHtml);
              if (editorRef.current?.setData) editorRef.current.setData(finalHtml);
              setActiveArticleId(evt.articleId || null);
              fetchDrafts();
              setChatMessages(p => p.map(m => m.id === progressMsgId ? {
                ...m,
                steps: [
                  ...m.steps.map(s => ({ ...s, status: 'done' })),
                  { id: 'done', text: '✅ Hoàn tất bài báo! Đã lưu CSDL & Tủ Bản Thảo.', status: 'done' }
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
      showRollbackToast('❌ Lỗi AI viết bài: ' + err.message);
      window.alert('❌ Không thể tạo bài viết bằng AI:\n' + err.message);
    } finally {
      setAutopilotLoading(false);
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // FB HELPERS
  // ═══════════════════════════════════════════════════════════════════════════
  const insertFbEmoji = (emoji) => {
    setFbCaption(prev => prev + emoji);
  };
  const insertFbHashtag = (tag) => {
    setFbCaption(prev => prev.includes(tag) ? prev : prev.trim() + '\n\n' + tag);
  };
  // Helper sinh URL bài viết công khai
  const getPublicArticleUrl = () => {
    const origin = window.location.origin;
    return activeArticleId ? `${origin}/bai-viet.html?id=${activeArticleId}` : `${origin}/bai-viet.html`;
  };

  // Helper chèn link bài báo 1-click
  const insertArticleLinkToChannel = (target) => {
    const url = getPublicArticleUrl();
    const snippet = target === 'fb' 
      ? `\n\n👉 Đọc toàn văn bài viết tại: ${url}` 
      : `\n\n🔗 *Đọc toàn văn bài viết tại:*\n${url}`;
    
    if (target === 'fb') {
      setFbCaption(prev => prev ? prev.trim() + snippet : snippet.trim());
      showRollbackToast('Đã chèn link bài báo vào Facebook!');
    } else {
      setZaloText(prev => prev ? prev.trim() + snippet : snippet.trim());
      showRollbackToast('Đã chèn link bài báo vào Zalo OA!');
    }
  };

  // Helper chèn link tài liệu 1-click
  const insertDocLinksToChannel = (target) => {
    const docs = (attachedFiles || []).filter(f => f.type !== 'image');
    if (docs.length === 0) {
      alert('Chưa có tệp tài liệu nào trong hồ sơ! Hãy nạp tệp Word, Excel hoặc PDF trước.');
      return;
    }
    const origin = window.location.origin;
    const links = docs.map(f => {
      const fileUrl = f.url || `/api/documents/download/${f.id || encodeURIComponent(f.name)}`;
      const fullUrl = fileUrl.startsWith('http') ? fileUrl : `${origin}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
      return `• ${f.name}: ${fullUrl}`;
    }).join('\n');

    const snippet = target === 'fb'
      ? `\n\n📥 TÀI LIỆU / VĂN BẢN ĐÍNH KÈM:\n${links}`
      : `\n\n📥 *TÀI LIỆU HƯỚNG DẪN / BIỂU MẪU ĐÍNH KÈM:*\n${links}`;

    if (target === 'fb') {
      setFbCaption(prev => prev ? prev.trim() + snippet : snippet.trim());
      showRollbackToast(`Đã chèn link ${docs.length} tài liệu vào Facebook!`);
    } else {
      setZaloText(prev => prev ? prev.trim() + snippet : snippet.trim());
      showRollbackToast(`Đã chèn link ${docs.length} tài liệu vào Zalo OA!`);
    }
  };

  // Helper chèn link ảnh sự kiện
  const insertPhotoLinksToChannel = () => {
    if (!eventPhotos || eventPhotos.length === 0) {
      alert('Chưa có ảnh sự kiện nào trong hồ sơ!');
      return;
    }
    const origin = window.location.origin;
    const links = eventPhotos.slice(0, 5).map((p, i) => {
      const fullUrl = p.url.startsWith('http') ? p.url : `${origin}${p.url.startsWith('/') ? '' : '/'}${p.url}`;
      return `📸 Ảnh ${i + 1}${p.caption ? ` (${p.caption})` : ''}: ${fullUrl}`;
    }).join('\n');

    const snippet = `\n\n🖼️ ALBUM HÌNH ẢNH SỰ KIỆN:\n${links}`;
    setFbCaption(prev => prev ? prev.trim() + snippet : snippet.trim());
    showRollbackToast(`Đã chèn link ${Math.min(eventPhotos.length, 5)} ảnh vào Facebook!`);
  };

  // Đồng bộ nhanh từ bài Web (Deterministic instant sync với link bài và tài liệu)
  const syncFbFromWeb = () => {
    if (!title && !sapo && !bodyHtml) { alert('Chưa có nội dung bài viết trên Canvas để đồng bộ!'); return; }
    const cleanTitle = (title || 'Bản Tin Hoạt Động Công Đoàn TDMU').toUpperCase();
    let summary = sapo ? sapo.trim() : '';
    if (!summary && bodyHtml) {
      summary = bodyHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
    }
    const articleUrl = getPublicArticleUrl();
    const docFiles = (attachedFiles || []).filter(f => f.type !== 'image');
    let docSection = '';
    if (docFiles.length > 0) {
      const origin = window.location.origin;
      docSection = '\n\n📥 TÀI LIỆU ĐÍNH KÈM:\n' + docFiles.map(f => {
        const fileUrl = f.url || `/api/documents/download/${f.id || encodeURIComponent(f.name)}`;
        const fullUrl = fileUrl.startsWith('http') ? fileUrl : `${origin}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
        return `• ${f.name}: ${fullUrl}`;
      }).join('\n');
    }
    let photoNotice = eventPhotos.length > 0 ? `\n\n📸 (Xem trọn bộ album ${Math.min(eventPhotos.length, 4)} ảnh hoạt động bên dưới 👇)` : '';

    setFbCaption(`📢 [TIN HOẠT ĐỘNG CÔNG ĐOÀN TDMU]\n\n🔥 ${cleanTitle}\n\n✨ ${summary}\n\n👉 Kính mời quý Thầy/Cô và Đoàn viên xem toàn văn tại:\n${articleUrl}${docSection}${photoNotice}\n\n#CongDoanTDMU #TDMU2026 #HoatDongDoanVien #ChamLoDoanVien`);
    showRollbackToast('Đã đồng bộ nội dung bài báo lên Facebook!');
  };

  const syncZaloFromWeb = () => {
    if (!title && !sapo && !bodyHtml) { alert('Chưa có nội dung bài viết trên Canvas để đồng bộ!'); return; }
    const cleanTitle = title || 'Thông Báo Hoạt Động Công Đoàn';
    let summary = sapo ? sapo.trim() : '';
    if (!summary && bodyHtml) {
      summary = bodyHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    }
    const articleUrl = getPublicArticleUrl();
    const docFiles = (attachedFiles || []).filter(f => f.type !== 'image');
    let docSection = '';
    if (docFiles.length > 0) {
      const origin = window.location.origin;
      docSection = '\n\n📥 *TÀI LIỆU HƯỚNG DẪN / BIỂU MẪU:*\n' + docFiles.map(f => {
        const fileUrl = f.url || `/api/documents/download/${f.id || encodeURIComponent(f.name)}`;
        const fullUrl = fileUrl.startsWith('http') ? fileUrl : `${origin}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
        return `• ${f.name}: ${fullUrl}`;
      }).join('\n');
    }

    setZaloText(`*THÔNG BÁO TỪ CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT*\n\n📌 Về việc: *${cleanTitle}*\n\n${summary}\n\n🔗 *Đọc toàn văn bài viết tại Cổng thông tin:*\n${articleUrl}${docSection}\n\nTrân trọng kính thông báo!\n— BAN THƯỜNG VỤ CÔNG ĐOÀN TRƯỜNG`);
    showRollbackToast('Đã đồng bộ nội dung bài báo lên Zalo OA!');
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
  const bodyText = (editorRef.current?.innerText || (bodyHtml ? bodyHtml.replace(/<[^>]*>/g, ' ') : '')).trim();
  const wordCount = bodyText ? bodyText.split(/\s+/).filter(Boolean).length : 0;
  const readTime = Math.max(1, Math.ceil(wordCount / 200));
  const effectiveRightWidth = rightPinned ? rightWidth : (rightHovered ? Math.max(340, rightWidth) : 48);
  // featuredPhoto is computed above at line 250

  // ═══════════════════════════════════════════════════════════════════════════
  // PUBLISH
  // ═══════════════════════════════════════════════════════════════════════════
  const saveDraft = async () => {
    if (!title && !bodyHtml) { alert('Vui lòng nhập nội dung!'); return; }
    setIsSaving(true);
    try {
      const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
      const payload = {
        title: title || 'Bản Thảo Chưa Đặt Tên',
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
    } catch (err) { alert('Lỗi: ' + err.message); }
    finally { setIsSaving(false); }
  };

  const fetchSchedulesList = useCallback(async () => {
    try {
      const res = await fetch('/api/publish/schedules').then(r => r.json());
      if (res.success) setSchedulesList(res.data || []);
    } catch {}
  }, []);

  const fetchChannelAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/publish/accounts').then(r => r.json());
      if (res.success && res.data) {
        setChannelAccounts(res.data);
        const defaultZalo = res.data.zalo?.find(a => a.isDefault)?.id || res.data.zalo?.[0]?.id || 'zalo-default';
        const defaultFb = res.data.facebook?.find(a => a.isDefault)?.id || res.data.facebook?.[0]?.id || 'fb-default';
        setSelectedZaloAccId(prev => (res.data.zalo?.some(a => a.id === prev) ? prev : defaultZalo));
        setSelectedFbAccId(prev => (res.data.facebook?.some(a => a.id === prev) ? prev : defaultFb));
        const activeZalo = res.data.zalo?.find(a => a.id === (res.data.zalo?.some(a => a.id === selectedZaloAccId) ? selectedZaloAccId : defaultZalo));
        if (activeZalo?.recipientPhone) {
          setRecipientPhoneInput(activeZalo.recipientPhone);
        }
        if (activeZalo?.senderPhone) {
          setSenderPhoneInput(activeZalo.senderPhone);
        }
      }
    } catch {}
  }, [selectedZaloAccId]);

  const handleSelectZaloAcc = (id) => {
    setSelectedZaloAccId(id);
    const found = channelAccounts.zalo?.find(a => a.id === id);
    if (found?.recipientPhone) {
      setRecipientPhoneInput(found.recipientPhone);
    }
    if (found?.senderPhone) {
      setSenderPhoneInput(found.senderPhone);
    }
  };

  useEffect(() => {
    fetchSchedulesList();
    fetchChannelAccounts();
  }, [fetchSchedulesList, fetchChannelAccounts]);

  const openNewAccountModal = (channel) => {
    setEditingChannel(channel);
    setEditingAccountData({
      id: '',
      name: channel === 'zalo' ? 'Zalo Cá Nhân (Gửi giữa 2 SĐT)' : 'Trang Facebook của tôi',
      type: 'personal',
      oaId: '',
      accessToken: '',
      pageId: '',
      pageName: '',
      oaName: '',
      senderPhone: '0912345678',
      recipientPhone: '0386543483',
      recipientUserId: '',
      isDefault: false
    });
    setAccountModalOpen(true);
  };

  const openEditAccountModal = (channel, accId) => {
    const list = channel === 'facebook' ? channelAccounts.facebook : channelAccounts.zalo;
    const found = list?.find(a => a.id === accId) || list?.[0] || {};
    setEditingChannel(channel);
    setEditingAccountData({
      id: found.id || accId || (channel === 'facebook' ? 'fb-default' : 'zalo-default'),
      name: found.name || (channel === 'zalo' ? 'Zalo Cá Nhân (Gửi giữa 2 SĐT)' : 'Fanpage Công đoàn (Mặc định)'),
      type: found.type || (channel === 'facebook' ? 'page' : 'personal'),
      oaId: found.oaId || '',
      accessToken: found.accessToken || '',
      pageId: found.pageId || (channel === 'facebook' ? '1417956021396650' : ''),
      pageName: found.pageName || (channel === 'facebook' ? 'Công đoàn' : ''),
      oaName: found.oaName || '',
      senderPhone: found.senderPhone || senderPhoneInput || '0912345678',
      recipientPhone: found.recipientPhone || recipientPhoneInput || '0386543483',
      recipientUserId: found.recipientUserId || '',
      isDefault: Boolean(found.isDefault !== undefined ? found.isDefault : true)
    });
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async () => {
    if (!editingAccountData.name.trim()) {
      alert('Vui lòng nhập tên tài khoản hiển thị!');
      return;
    }
    const cleanAccount = {
      ...editingAccountData,
      name: editingAccountData.name.trim(),
      accessToken: (editingAccountData.accessToken || '').trim(),
      pageId: (editingAccountData.pageId || '').trim(),
      oaId: (editingAccountData.oaId || '').trim(),
      senderPhone: (editingAccountData.senderPhone || '').trim(),
      recipientPhone: (editingAccountData.recipientPhone || '').trim()
    };
    try {
      const res = await fetch('/api/publish/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: editingChannel,
          account: cleanAccount
        })
      }).then(r => r.json());

      if (res.success) {
        showRollbackToast(`✅ ${res.message}`);
        await fetchChannelAccounts();
        setAccountModalOpen(false);
      } else {
        alert('Lỗi lưu tài khoản: ' + res.error);
      }
    } catch (e) {
      alert('Lỗi: ' + e.message);
    }
  };

  const handleDeleteAccount = async (channel, accId) => {
    if (!window.confirm('Bạn có chắc muốn xóa tài khoản này khỏi danh sách?')) return;
    try {
      const res = await fetch(`/api/publish/accounts/${channel}/${accId}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        showRollbackToast('Đã xóa tài khoản');
        await fetchChannelAccounts();
        setAccountModalOpen(false);
      }
    } catch (e) {
      alert('Lỗi xóa: ' + e.message);
    }
  };

  const handleQuickSavePhone = async () => {
    const phoneToSave = recipientPhoneInput.trim();
    const sPhone = senderPhoneInput.trim();
    if (!phoneToSave) {
      alert('Vui lòng nhập số điện thoại Zalo của bạn!');
      return;
    }
    const currentAcc = channelAccounts.zalo?.find(a => a.id === selectedZaloAccId) || channelAccounts.zalo?.[0] || {};
    const updated = { 
      ...currentAcc, 
      recipientPhone: phoneToSave,
      senderPhone: sPhone || '0912345678',
      type: 'personal',
      name: `Zalo Cá Nhân (${sPhone || 'Biên tập'})`
    };
    try {
      const res = await fetch('/api/publish/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'zalo', account: updated })
      }).then(r => r.json());
      if (res.success) {
        showRollbackToast(`✅ Đã lưu SĐT gửi (${sPhone}) & SĐT nhận (${phoneToSave})`);
        await fetchChannelAccounts();
      }
    } catch (e) {
      alert('Lỗi lưu số điện thoại: ' + e.message);
    }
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

  // ── Logic Điều Khiển Bot Zalo Đẩy Tin Vào Nhóm ──────────────────────────────
  const fetchZaloBotStatus = async () => {
    try {
      const res = await fetch('/api/publish/zalo/bot-status');
      const json = await res.json();
      if (json.success && json.data) {
        setZaloBotStatus(json.data);
      }
    } catch {}
  };

  useEffect(() => {
    fetchZaloBotStatus();
  }, []);

  // Bắt đầu tạo QR quét kết nối Bot Zalo
  const startBotQrLogin = async () => {
    setZaloQrModalOpen(true);
    setZaloQrStatus('generating');
    setZaloQrMessage('Đang khởi tạo mã QR từ máy chủ Zalo...');
    setZaloQrImage('');

    try {
      const res = await fetch('/api/publish/zalo/bot-login-qr', { method: 'POST' });
      const json = await res.json();
      if (json.success && json.data) {
        if (json.data.status === 'already_connected') {
          showRollbackToast('Bot Zalo đã được kết nối từ trước!');
          setZaloQrModalOpen(false);
          fetchZaloBotStatus();
          return;
        }
        if (json.data.qrImage) {
          setZaloQrImage(json.data.qrImage);
          setZaloQrStatus('waiting');
          setZaloQrMessage('Vui lòng mở Zalo trên điện thoại, quét mã QR và bấm "Xác nhận đăng nhập"');
        }
      }

      // Polling kiểm tra trạng thái mỗi 2 giây
      const pollTimer = setInterval(async () => {
        try {
          const checkRes = await fetch('/api/publish/zalo/bot-status');
          const checkJson = await checkRes.json();
          if (checkJson.success && checkJson.data?.isConnected) {
            clearInterval(pollTimer);
            setZaloBotStatus(checkJson.data);
            setZaloQrStatus('success');
            setZaloQrMessage(`🎉 Kết nối thành công với tài khoản: ${checkJson.data.botInfo?.name || 'Bot Zalo'}!`);
            setTimeout(() => {
              setZaloQrModalOpen(false);
              showRollbackToast(`✅ Đã kết nối Bot: ${checkJson.data.botInfo?.name}`);
            }, 1500);
          } else if (checkJson.data?.qrState?.status === 'scanned') {
            setZaloQrStatus('scanned');
            setZaloQrMessage(`📱 Đã quét bởi [${checkJson.data.qrState.displayName || 'Bạn'}]. Vui lòng bấm Xác nhận trên điện thoại!`);
          } else if (checkJson.data?.qrState?.status === 'expired') {
            setZaloQrStatus('expired');
            setZaloQrMessage('Mã QR đã hết hạn, vui lòng bấm "Tạo lại mã"!');
          } else if (checkJson.data?.qrState?.status === 'declined') {
            setZaloQrStatus('declined');
            setZaloQrMessage('Đăng nhập bị từ chối trên điện thoại.');
          } else if (checkJson.data?.qrState?.status === 'error') {
            setZaloQrStatus('error');
            setZaloQrMessage(checkJson.data.qrState.message || 'Lỗi kết nối Zalo');
          }
        } catch {}
      }, 2000);

      // Tự hủy polling sau 90 giây
      setTimeout(() => clearInterval(pollTimer), 90000);
    } catch (err) {
      setZaloQrStatus('error');
      setZaloQrMessage('Lỗi kết nối tới dịch vụ Bot: ' + err.message);
    }
  };

  const logoutZaloBot = async () => {
    if (!confirm('Bạn có chắc chắn muốn ngắt kết nối Bot Zalo này không?')) return;
    try {
      await fetch('/api/publish/zalo/bot-logout', { method: 'POST' });
      setZaloBotStatus({ isConnected: false, botInfo: null });
      showRollbackToast('Đã ngắt kết nối Bot Zalo');
    } catch {}
  };

  const sendZaloMessage = async () => {
    const fullContent = (zaloText || `[CÔNG ĐOÀN TDMU] ${title || 'Bản tin'}\n\n${sapo || ''}`).trim();
    const linkUrl = getPublicArticleUrl();
    const finalMsg = `${fullContent}\n\n🔗 Xem chi tiết: ${linkUrl}`;

    // NẾU LÀ CHẾ ĐỘ GỬI VÀO NHÓM ZALO
    if (zaloTargetMode === 'group') {
      const targetLink = zaloGroupLink.trim() || 'https://zalo.me/g/wdhpzaoap7wkxb074exv';

      // NẾU BOT ĐÃ KẾT NỐI -> BẮN TIN TỰ ĐỘNG 100% NGẦM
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
            alert(`🎉 BOT ĐÃ TỰ ĐỘNG ĐẨY TIN VÀO NHÓM ZALO THÀNH CÔNG 100%!\n\n🤖 Tài khoản Bot: "${json.data?.botName || zaloBotStatus.botInfo?.name}"\n👥 Nhóm nhận: ${targetLink}\n⏰ Thời gian: ${new Date().toLocaleTimeString('vi-VN')}`);
            showRollbackToast('🚀 Đã gửi bài viết vào Nhóm Zalo qua Bot tự động!');
            return;
          } else {
            throw new Error(json.error || 'Không thể gửi tin');
          }
        } catch (err) {
          alert(`⚠️ Bot chưa gửi được vào nhóm: ${err.message}\n\nHệ thống sẽ chuyển sang chế độ mở nhóm 1-chạm giúp bạn gửi ngay!`);
        } finally {
          setIsPublishingNow(false);
        }
      }

      // NẾU BOT CHƯA KẾT NỐI HOẶC GỬI DỰ PHÒNG 1-CHẠM:
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try { await navigator.clipboard.writeText(finalMsg); } catch {}
      }
      showRollbackToast(`📋 Đã copy nội dung gửi vào Nhóm Zalo!`);
      window.open(targetLink, '_blank');
      alert(`🎉 ĐÃ CHUẨN BỊ GỬI VÀO NHÓM ZALO!\n\n1. Toàn bộ nội dung bài viết và đường link đã được tự động copy vào bộ nhớ đệm (Clipboard).\n2. Nhóm Zalo đang được mở trên trình duyệt/ứng dụng của bạn.\n\n👉 Bạn chỉ cần nhấn tổ hợp phím "Ctrl + V" (Dán) rồi bấm "Enter" là tin nhắn được gửi ngay vào nhóm!\n\n💡 MẸO: Bạn có thể bấm nút "Quét Mã QR Kết Nối Bot" để từ lần sau Bot tự động gửi ngầm 100% không cần làm thủ công.`);
      return;
    }

    // NẾU LÀ CHẾ ĐỘ CÁ NHÂN P2P
    const sPhone = senderPhoneInput.trim() || '0912345678';
    const rPhone = recipientPhoneInput.trim() || '0386543483';
    const phoneClean = rPhone.replace(/^0/, '84');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(finalMsg); } catch {}
    }
    showRollbackToast(`📋 Đã copy nội dung gửi tới ${rPhone}!`);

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
    alert(`🎉 ĐÃ CHUẨN BỊ GỬI TIN TỪ SĐT [${sPhone}] SANG [${rPhone}]!\n\n1. Toàn bộ nội dung tin nhắn và liên kết bài viết đã được tự động copy vào bộ nhớ đệm (Clipboard).\n2. Cửa sổ chat Zalo với số ${rPhone} đang được mở.\n\n👉 Bạn chỉ cần nhấn tổ hợp phím "Ctrl + V" (Dán) rồi bấm "Enter" là tin nhắn được gửi thật 100%!`);
  };

  const sendZaloP2P = sendZaloMessage;

  const testSendToMyZalo = sendZaloP2P;
  const openDirectZaloShare = sendZaloP2P;

  const publishToFacebookDirect = async () => {
    if (!title.trim() && !fbCaption.trim()) { alert('Vui lòng nhập tiêu đề hoặc caption Facebook!'); return; }
    setIsPublishingNow(true);
    try {
      const currentAcc = channelAccounts.facebook?.find(a => a.id === selectedFbAccId) || {};
      const allPhotos = fbSelectedPhotos.length > 0 
        ? fbSelectedPhotos 
        : (eventPhotos.map(p => p.url).filter(Boolean));

      const res = await fetch('/api/publish/facebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caption: fbCaption || `${title}\n\n${sapo}\n\n#CongDoanTDMU #TDMU`,
          imageUrl: allPhotos[0] || '',
          imageUrls: allPhotos,
          articleTitle: title,
          articleId: activeArticleId,
          accountId: selectedFbAccId
        })
      }).then(r => r.json());

      if (res.success) {
        alert(`🎉 ${res.message}\n\nTài khoản: ${res.data?.accountName || currentAcc.name}\nMã bài đăng: ${res.data?.postId || 'Thành công'}\nLink: ${res.data?.permalinkUrl || ''}`);
      } else {
        alert('Lỗi đăng Facebook: ' + (res.error || 'Không xác định'));
      }
    } catch (e) {
      alert('Lỗi kết nối Facebook: ' + e.message);
    } finally {
      setIsPublishingNow(false);
    }
  };

  const publishToZaloDirect = async () => {
    if (!title.trim() && !zaloText.trim()) { alert('Vui lòng nhập nội dung bản tin Zalo OA!'); return; }
    setIsPublishingNow(true);
    try {
      const currentAcc = channelAccounts.zalo?.find(a => a.id === selectedZaloAccId) || {};
      const res = await fetch('/api/publish/zalo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: zaloText || `[BẢN TIN CÔNG ĐOÀN TDMU]\n${title}\n\n${sapo}`,
          title: title,
          articleId: activeArticleId,
          imageUrl: zaloPhoto || (eventPhotos[0]?.url) || '',
          accountId: selectedZaloAccId,
          recipientPhone: recipientPhoneInput.trim() || currentAcc.recipientPhone || '',
          recipientUserId: currentAcc.recipientUserId || ''
        })
      }).then(r => r.json());

      if (res.success) {
        alert(`🎉 ${res.message}\n\nTài khoản: ${res.data?.accountName || currentAcc.name}\nMã tin nhắn Zalo: ${res.data?.messageId || 'Thành công'}`);
      } else {
        alert('Lỗi gửi Zalo: ' + (res.error || 'Không xác định'));
      }
    } catch (e) {
      alert('Lỗi kết nối Zalo: ' + e.message);
    } finally {
      setIsPublishingNow(false);
    }
  };

  const testChannelConnection = async (ch) => {
    try {
      const accId = ch === 'facebook' ? selectedFbAccId : selectedZaloAccId;
      const res = await fetch('/api/publish/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: ch, accountId: accId })
      }).then(r => r.json());
      alert(res.message || (res.error ? 'Lỗi: ' + res.error : 'Kết nối thành công!'));
      if (res.success) {
        await fetchChannelAccounts();
      }
    } catch (e) {
      alert('Lỗi kiểm tra kết nối: ' + e.message);
    }
  };

  const handleConfirmSchedule = async () => {
    if (!scheduledAt) { alert('Vui lòng chọn thời gian xuất bản!'); return; }
    const chs = Object.entries(scheduleChannels).filter(([, v]) => v).map(([k]) => k === 'fb' ? 'facebook' : k);
    if (!chs.length) { alert('Vui lòng chọn ít nhất một kênh để hẹn lịch!'); return; }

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
        alert(`✅ ${res.message}`);
        fetchSchedulesList();
      } else {
        alert('Lỗi hẹn lịch: ' + res.error);
      }
    } catch (e) {
      alert('Lỗi hẹn lịch: ' + e.message);
    }
  };

  const handleCancelSchedule = async (id) => {
    if (!window.confirm('Bạn có chắc muốn hủy lịch hẹn xuất bản này?')) return;
    try {
      const res = await fetch(`/api/publish/schedule/${id}`, { method: 'DELETE' }).then(r => r.json());
      if (res.success) {
        alert('✅ Đã hủy lịch hẹn thành công!');
        fetchSchedulesList();
      }
    } catch (e) {
      alert('Lỗi: ' + e.message);
    }
  };

  const handleOmnichannelPublishNow = async () => {
    const chs = [];
    if (omniChannels.web) chs.push('web');
    if (omniChannels.fb) chs.push('facebook');
    if (omniChannels.zalo) chs.push('zalo');
    if (!chs.length) { alert('Vui lòng chọn ít nhất 1 kênh để xuất bản!'); return; }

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
        alert('Lỗi xuất bản: ' + res.error);
      }
    } catch (e) {
      alert('Lỗi: ' + e.message);
    } finally {
      setIsPublishingNow(false);
    }
  };

  const publishLive = () => {
    if (!title.trim()) { alert('Vui lòng nhập tiêu đề bài viết!'); return; }
    setPublishResult(null);
    setOmnichannelModalOpen(true);
  };

  const submitForReview = async () => {
    if (!title.trim()) { alert('Vui lòng nhập tiêu đề bài viết!'); return; }
    setIsSaving(true);
    try {
      const currentHtml = editorRef.current?.getData ? editorRef.current.getData() : (editorRef.current?.innerHTML || bodyHtml);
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
        alert('🎉 Đã gửi bài viết chờ duyệt thành công! Bộ 3 bài (Web, Facebook, Zalo) đã được lưu đồng bộ để Ban Biên Tập thẩm định.');
        fetchDrafts();
      } else {
        alert('Lỗi: ' + (res.error || res.message || 'Không thể gửi bài'));
      }
    } catch (err) {
      alert('Lỗi kết nối: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const userRole = (currentUser?.role || '').toLowerCase();
  const isAuthorizedCadre = ['admin', 'editor', 'contributor'].includes(userRole);

  if (!isAuthorizedCadre) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F8FAFC', padding: '24px', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
        <div style={{ maxWidth: '520px', width: '100%', background: '#FFFFFF', borderRadius: '16px', padding: '36px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', textAlign: 'center', border: '1px solid #E2E8F0' }}>
          <div style={{ width: '68px', height: '68px', borderRadius: '50%', background: '#FEF2F2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: '30px' }}>
            <i className="fa-solid fa-shield-halved" />
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#002855', margin: '0 0 10px 0' }}>Khu Vực Hạn Chế Quyền Truy Cập</h2>
          <div style={{ display: 'inline-block', background: '#F1F5F9', color: '#475569', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '700', marginBottom: '16px' }}>
            Vai trò hiện tại: {currentUser?.role || 'Đoàn Viên Cơ Sở'}
          </div>
          <p style={{ fontSize: '13.5px', color: '#64748B', lineHeight: '1.6', margin: '0 0 24px 0' }}>
            Tài khoản <strong>{currentUser?.ho_ten || currentUser?.email || 'Đoàn viên'}</strong> không có quyền quản trị hoặc biên tập tin bài trong Phòng Biên tập Studio. Vui lòng quay lại Cổng thông tin đoàn viên hoặc đăng nhập bằng tài khoản Cán bộ có thẩm quyền (Admin, Editor, Contributor).
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="/" style={{ background: '#002855', color: '#FFF', padding: '10px 18px', borderRadius: '8px', textDecoration: 'none', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-solid fa-house" /> Về Cổng Thông Tin
            </a>
            <a href="/ho-so.html" style={{ background: '#F8FAFC', color: '#334155', border: '1px solid #CBD5E1', padding: '10px 18px', borderRadius: '8px', textDecoration: 'none', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-solid fa-id-card" /> Hồ Sơ Cá Nhân
            </a>
            <button type="button" onClick={() => setAuthModalOpen(true)} style={{ background: 'linear-gradient(135deg, #0284C7, #0369A1)', color: '#FFF', border: 'none', padding: '10px 18px', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-solid fa-arrow-right-to-bracket" /> Đổi Tài Khoản Cán Bộ
            </button>
          </div>
        </div>
        {authModalOpen && (
          <HopThoaiDangNhap
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            currentUser={currentUser}
            onLoginSuccess={(u) => {
              setCurrentUser(u);
              setAuthModalOpen(false);
            }}
          />
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div style={{ background: '#F8FAFC', height: '100vh', display: 'flex', overflow: 'hidden', color: '#0F172A', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <style>{`
        /* VÔ HIỆU HÓA HOÀN TOÀN GẠCH ĐỎ CHÍNH TẢ TRÌNH DUYỆT (SPELLCHECK OFF) */
        textarea, input, [contenteditable], .ck-editor__editable, .ck-editor__editable * {
          spellcheck: false !important;
          -webkit-spellcheck: false !important;
        }
        ::spelling-error {
          display: none !important;
          text-decoration: none !important;
          -webkit-text-decoration: none !important;
        }
        ::grammar-error {
          display: none !important;
          text-decoration: none !important;
          -webkit-text-decoration: none !important;
        }

        .nav-item { display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:8px;color:#CBD5E1;font-size:13px;font-weight:600;transition:all 0.2s;border:1px solid transparent;cursor:pointer;position:relative;white-space:nowrap; }
        .nav-item:hover { background:rgba(255,255,255,0.12)!important;color:#FFF!important;transform:translateX(4px); }
        .nav-item.active { background:rgba(2,132,199,0.25)!important;color:#FFF!important;border-color:rgba(56,189,248,0.5)!important;font-weight:700!important;box-shadow:0 2px 10px rgba(0,40,85,0.25); }
        .nav-item[data-tip]:hover::after { content:attr(data-tip);position:absolute;left:calc(100% + 12px);top:50%;transform:translateY(-50%);background:#0F172A;color:#FFF;font-size:11.5px;font-weight:700;padding:6px 12px;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,0.35);white-space:nowrap;z-index:2500;border:1px solid rgba(255,255,255,0.15);pointer-events:none; }
        .nav-item[data-tip]:hover::before { content:'';position:absolute;left:calc(100% + 6px);top:50%;transform:translateY(-50%);border-width:5px 6px 5px 0;border-style:solid;border-color:transparent #0F172A transparent transparent;z-index:2500;pointer-events:none; }
        .photo-card { border-radius:8px;overflow:hidden;border:1.5px solid #E2E8F0;background:white;position:relative;transition:border-color 0.15s; }
        .photo-card:hover { border-color:#CBD5E1; }
        .photo-card.featured { border-color:#2563EB!important; }
        .tab-btn { background:transparent;border:none;border-bottom:2.5px solid transparent;padding:8px 12px;font-size:12px;font-weight:600;cursor:pointer;color:#64748B;transition:all 0.15s; }
        .tab-btn.active-web { border-bottom-color:#002855;color:#002855;font-weight:800;background:white; }
        .tab-btn.active-fb { border-bottom-color:#1877F2;color:#1877F2;font-weight:800;background:white; }
        .tab-btn.active-zalo { border-bottom-color:#0068FF;color:#0068FF;font-weight:800;background:white; }
        .tab-btn.active-sched { border-bottom-color:#8B5CF6;color:#8B5CF6;font-weight:800;background:white; }
        .fbpill { background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;border-radius:20px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer;transition:all 0.15s;white-space:nowrap; }
        .fbpill:hover { background:#DBEAFE; }
        .emoji-btn { background:none;border:1px solid #E2E8F0;border-radius:5px;width:28px;height:28px;cursor:pointer;font-size:14px;transition:transform 0.1s;display:flex;align-items:center;justify-content:center; }
        .emoji-btn:hover { transform:scale(1.2); }
        .top-studio-header {
          height: 52px;
          background: #FFF;
          border-bottom: 1px solid #E2E8F0;
          padding: 0 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-shrink: 0;
          z-index: 50;
          gap: 10px;
          overflow-x: auto;
          overflow-y: hidden;
          scrollbar-width: thin;
        }
        .top-studio-header::-webkit-scrollbar {
          height: 3px;
        }
        .top-studio-header::-webkit-scrollbar-thumb {
          background: #CBD5E1;
          border-radius: 3px;
        }
        .top-studio-header, .top-studio-header * {
          white-space: nowrap !important;
        }

        .header-left-cluster {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
          min-width: 0;
        }

        .header-breadcrumb {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12.5px;
          color: #64748B;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .header-action-cluster {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
          flex-wrap: nowrap;
        }

        .action-btn {
          white-space: nowrap !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          gap: 5px !important;
          flex-shrink: 0 !important;
          padding: 6px 12px !important;
          border-radius: 6px !important;
          font-size: 12px !important;
          font-weight: 700 !important;
          cursor: pointer !important;
          border: none !important;
          transition: all 0.15s ease !important;
          height: 33px !important;
          box-sizing: border-box !important;
          line-height: 1 !important;
        }
        .action-btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 2px 8px rgba(0,0,0,0.08);
        }

        .header-save-status {
          font-size: 11.5px;
          color: #475569;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          white-space: nowrap;
          flex-shrink: 0;
          padding: 5px 8px;
          background: #F8FAFC;
          border-radius: 6px;
          border: 1px solid #E2E8F0;
        }

        /* ─── CƠ CHẾ CĂN CHỈNH THU GỌN CHỦ ĐỘNG THEO MÀN HÌNH (ANTI-WRAPPING & AUTO-FIT) ─── */
        @media (max-width: 1440px) {
          .btn-text-export { display: none !important; }
          .btn-text-settings { display: none !important; }
          .status-time-detail { display: none !important; }
        }

        @media (max-width: 1220px) {
          .breadcrumb-prefix { display: none !important; }
          .btn-text-draft { display: none !important; }
          .action-btn { padding: 5px 8px !important; font-size: 11px !important; }
          .header-action-cluster { gap: 5px !important; }
          .header-save-status { padding: 4px 6px !important; font-size: 11px !important; }
        }

        @media (max-width: 1024px) {
          .header-breadcrumb { display: none !important; }
          .btn-text-new { display: none !important; }
          .btn-text-publish { display: none !important; }
          .action-btn { padding: 5px 7px !important; height: 30px !important; }
          .header-action-cluster { gap: 4px !important; }
        }
        .dropzone-active { border-color:#2563EB!important;background:#EFF6FF!important; }
        [contenteditable]:empty:before { content:attr(data-placeholder);color:#94A3B8;pointer-events:none; }
        .log-item-running { color:#0369A1; } .log-item-done { color:#16A34A; } .log-item-error { color:#DC2626; }
      `}</style>

      {/* ─── LEFT MASTER ADMIN SIDEBAR ────────────────────────────────────── */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        style={{ width: sidebarCollapsed ? (sidebarHovered ? '240px' : '64px') : '240px', background: 'linear-gradient(180deg,#002855 0%,#001A38 100%)', color: '#FFF', transition: 'width 0.25s cubic-bezier(0.16,1,0.3,1)', display: 'flex', flexDirection: 'column', boxShadow: '4px 0 20px rgba(0,40,85,0.15)', zIndex: 100, flexShrink: 0, overflow: 'hidden' }}
      >
        <div style={{ height: '54px', padding: '0 16px', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
          <img src="/images/logo_cong_doan.png" alt="Logo" style={{ height: '36px', width: 'auto', objectFit: 'contain', flexShrink: 0, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))' }} onError={e => { e.target.style.display = 'none'; }} />
          {(!sidebarCollapsed || sidebarHovered) && (
            <div style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#FFF', letterSpacing: '0.3px' }}>CÔNG ĐOÀN TDMU</div>
              <div style={{ fontSize: '9.5px', color: '#93C5FD' }}>HỆ THỐNG TRUYỀN THÔNG</div>
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {navSections
            .map(sec => ({
              ...sec,
              items: sec.items.filter(item => (ROLE_PERMISSIONS[currentUser?.role?.toLowerCase()] || ROLE_PERMISSIONS['admin']).includes(item.id))
            }))
            .filter(sec => sec.items.length > 0)
            .map((sec, si) => (
            <div key={si}>
              {(!sidebarCollapsed || sidebarHovered) && (
                <div style={{ fontSize: '9.5px', fontWeight: '800', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.8px', padding: '10px 8px 4px 8px' }}>{sec.label}</div>
              )}
              {sec.items.map(item => {
                const collapsed = sidebarCollapsed && !sidebarHovered;
                return (
                  <div key={item.id} onClick={() => handleNavClick(item.id)}
                    className={`nav-item ${activeNav === item.id ? 'active' : ''}`}
                    data-tip={collapsed ? item.label : undefined}
                    style={{ justifyContent: collapsed ? 'center' : 'flex-start', padding: collapsed ? '10px 0' : '9px 12px', cursor: 'pointer' }}
                  >
                    <i className={`${item.icon}`} style={{ color: item.color, fontSize: collapsed ? '16px' : '14px', width: collapsed ? '100%' : '18px', textAlign: 'center', flexShrink: 0 }} />
                    {(!sidebarCollapsed || sidebarHovered) && (
                      <>
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
                        {item.badge && <span style={{ background: 'linear-gradient(135deg,#F59E0B,#D97706)', color: 'white', fontSize: '9px', fontWeight: '800', padding: '1px 5px', borderRadius: '4px' }}>{item.badge}</span>}
                        {item.count && <span style={{ background: '#0284C7', color: 'white', fontSize: '9px', fontWeight: '800', padding: '1px 5px', borderRadius: '4px' }}>{item.count}</span>}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div style={{ padding: '10px 14px', borderTop: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.15)', fontSize: '10px', color: '#94A3B8', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {(!sidebarCollapsed || sidebarHovered) && <span>Phiên bản 2.5 Chính thức</span>}
          <span style={{ background: 'rgba(16,185,129,0.2)', color: '#34D399', fontSize: '9px', fontWeight: '700', padding: '2px 5px', borderRadius: '3px' }}>HOẠT ĐỘNG</span>
        </div>
      </aside>

      {/* ─── MAIN WORKSPACE ───────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* TOP HEADER */}
        <header className="top-studio-header">
          <div className="header-left-cluster">
            <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} style={{ background: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', color: '#334155', cursor: 'pointer', flexShrink: 0 }} title="Thu gọn / Mở rộng Danh mục">
              <i className="fa-solid fa-bars" />
            </button>
            <div className="header-breadcrumb">
              <span className="breadcrumb-prefix">Trang Quản Trị</span>
              <span className="breadcrumb-prefix">/</span>
              <strong style={{ color: '#002855' }}>
                {navTitles[activeNav] || 'Soạn Thảo & Biên Tập'}
              </strong>
            </div>
            {activeNav === 'ai-creator' && (
              <button onClick={() => setDraftsOpen(!draftsOpen)} style={{ background: draftsOpen ? '#EFF6FF' : '#F8FAFC', border: '1px solid #CBD5E1', color: draftsOpen ? '#1D4ED8' : '#64748B', borderRadius: '6px', padding: '5px 10px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap', flexShrink: 0 }} title="Mở / Đóng Tủ Bản Thảo">
                <i className="fa-solid fa-box-archive" /> <span>Tủ Bản Thảo ({draftsList.length})</span>
              </button>
            )}
          </div>

          <div className="header-action-cluster">
            {activeNav === 'ai-creator' ? (
              <>
                <div className="header-save-status">
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: isSaving ? '#F59E0B' : '#10B981', display: 'inline-block', flexShrink: 0 }} />
                  <span>{isSaving ? 'Đang lưu...' : (lastSaveTime ? <span><span className="status-time-detail">Lưu tự động: </span>{lastSaveTime}</span> : 'Sẵn sàng')}</span>
                </div>
                <button onClick={newArticle} className="action-btn" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1D4ED8', fontWeight: '700' }} title="Tạo bài mới (tự động lưu bài hiện tại vào Tủ Bản Thảo)">
                  <i className="fa-solid fa-plus" /> <span className="btn-text-new">Bài mới</span>
                </button>
                <button id="btn-export-word" onClick={handleExportWord} className="action-btn" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#15803D', fontWeight: '700' }} title="Tải bài viết về máy dưới dạng Microsoft Word (.docx)">
                  <i className="fa-solid fa-file-word" /> <span className="btn-text-export">Xuất Word</span>
                </button>
                <button id="btn-export-pdf" onClick={handleExportPdf} className="action-btn" style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontWeight: '700' }} title="Tải bài viết về máy dưới dạng Adobe PDF (.pdf)">
                  <i className="fa-solid fa-file-pdf" /> <span className="btn-text-export">Xuất PDF</span>
                </button>
                <button onClick={() => setSettingsOpen(true)} className="action-btn" style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', color: '#475569' }} title="Cài đặt API Key cho Gemini Vision và Groq">
                  <i className="fa-solid fa-gear" /> <span className="btn-text-settings">Cài Đặt AI</span>
                </button>
                <button onClick={saveDraft} disabled={isSaving} className="action-btn" style={{ background: '#FFF', border: '1px solid #CBD5E1', color: '#002855' }} title="Lưu bản thảo hiện tại">
                  <i className="fa-regular fa-floppy-disk" /> <span className="btn-text-draft">{isSaving ? 'Đang lưu...' : 'Lưu Bản Thảo'}</span>
                </button>
                <button
                  onClick={submitForReview}
                  disabled={isSaving}
                  className="action-btn"
                  style={{
                    background: activeArticleStatus === 'requires_revision'
                      ? 'linear-gradient(135deg,#DC2626,#991B1B)'
                      : 'linear-gradient(135deg,#D97706,#B45309)',
                    color: 'white',
                    fontWeight: '700',
                    boxShadow: '0 2px 8px rgba(217,119,6,0.3)'
                  }}
                  title="Gửi toàn bộ bộ bài (Web, Facebook, Zalo) vào Danh mục Quản lý tin tức để Ban Biên Tập thẩm định"
                >
                  <i className="fa-solid fa-paper-plane" />
                  <span className="btn-text-publish">
                    {activeArticleStatus === 'requires_revision' ? 'Gửi Lại Thẩm Định' : 'Gửi Bài Chờ Duyệt'}
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => handleNavClick('ai-creator')}
                  className="action-btn"
                  style={{ background: 'linear-gradient(135deg,#002855,#2563EB)', color: 'white', fontWeight: '700' }}
                  title="Mở Soạn Thảo & Biên Tập Tin Bài AI"
                >
                  <i className="fa-solid fa-wand-magic-sparkles" /> Soạn Thảo Tin Bài AI
                </button>
                <button onClick={() => setSettingsOpen(true)} className="action-btn" style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', color: '#475569' }} title="Cài đặt API Key cho Gemini Vision và Groq">
                  <i className="fa-solid fa-gear" /> <span className="btn-text-settings">Cài Đặt AI</span>
                </button>
              </>
            )}
            {/* User Profile & Auth Trigger */}
            <div
              onClick={() => setAuthModalOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '4px 10px',
                borderRadius: '20px',
                background: '#F1F5F9',
                border: '1px solid #CBD5E1',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                userSelect: 'none'
              }}
              title="Bấm để Đăng nhập / Chuyển tài khoản / Phân quyền cán bộ"
            >
              <div style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                background: currentUser?.role === 'admin' ? '#002855' : (currentUser?.role === 'editor' ? '#0284C7' : '#D97706'),
                color: '#FFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '10.5px',
                fontWeight: '800'
              }}>
                {(currentUser?.ho_ten || 'CB').split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}
              </div>
              <div style={{ textAlign: 'left', lineHeight: '1.2' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#002855', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {currentUser?.ho_ten || 'Cán Bộ TDMU'}
                </div>
                <div style={{ fontSize: '9.5px', color: currentUser?.role === 'admin' ? '#DC2626' : (currentUser?.role === 'editor' ? '#2563EB' : '#D97706'), fontWeight: '700' }}>
                  {currentUser?.role === 'admin' ? 'Quản Trị Viên' : (currentUser?.role === 'editor' ? 'Biên Tập Viên' : 'Cộng Tác Viên')}
                </div>
              </div>
              <i className="fa-solid fa-chevron-down" style={{ fontSize: '9px', color: '#94A3B8', marginLeft: '2px' }} />
            </div>

            <Link to="/" style={{ color: '#002855', fontSize: '12px', textDecoration: 'none', marginLeft: '2px' }} title="Xem Website"><i className="fa-solid fa-arrow-up-right-from-square" /></Link>
          </div>
        </header>

        {/* 3-PANE STUDIO CANVAS */}
        <div style={{ flex: 1, display: activeNav === 'ai-creator' ? 'flex' : 'none', overflow: 'hidden', position: 'relative' }}>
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
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <KhungKhoiDongBaiMoi
                onStartWriting={handleHeroAiGenerate}
                onLoadSampleDossier={handleLoadSampleDossier}
                onManualStart={() => setIsStartingNewArticle(false)}
                onOpenDrafts={() => setDraftsOpen(true)}
                draftsCount={draftsList.length}
                attachedFiles={attachedFiles}
                eventPhotos={eventPhotos}
                onDropFiles={handleDrop}
                onRemoveFile={(idx) => setAttachedFiles(prev => prev.filter((_, i) => i !== idx))}
                onRemovePhoto={removePhoto}
                promptInput={autopilotPrompt || aiPrompt}
                setPromptInput={(val) => { setAutopilotPrompt(val); setAiPrompt(val); }}
                isGenerating={autopilotLoading || aiLoading}
              />
            </div>
          ) : (
            <>

          {/* PANE 2: CENTER EDITOR CANVAS */}
          <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#FFF', position: 'relative' }}>

            {/* Channel tabs */}
            <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC', padding: '0 16px', height: '40px', flexShrink: 0 }}>
              <div style={{ display: 'flex', gap: '2px' }}>
                {[
                  { id: 'web', label: '📰 Website (Gốc)', cls: 'active-web' },
                  { id: 'fb', label: '📘 Facebook', cls: 'active-fb' },
                  { id: 'zalo', label: '💬 Zalo', cls: 'active-zalo' },
                  { id: 'schedule', label: '⏰ Hẹn Lịch', cls: 'active-sched' }
                ].map(tab => (
                  <button key={tab.id} onClick={() => setActiveChannel(tab.id)} className={`tab-btn ${activeChannel === tab.id ? tab.cls : ''}`}>{tab.label}</button>
                ))}
              </div>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: '#64748B' }}>
                <span>{wordCount} từ</span><span>•</span><span>~{readTime} phút đọc</span>
              </div>
            </div>

            {/* ── WEB CANVAS (DISTRACTION-FREE GOOGLE DOCS / NOTION STYLE) ── */}
            {activeChannel === 'web' && (
              <div
                style={{ flex: 1, overflowY: 'auto', background: '#F8FAFC', padding: '32px 24px 100px', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
                onDragOver={e => { e.preventDefault(); setIsDraggingOver(true); }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={handleDrop}
              >
                {/* Drop overlay */}
                {isDraggingOver && (
                  <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(37,99,235,0.15)', border: '3px dashed #2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                    <div style={{ background: 'white', borderRadius: '16px', padding: '24px 40px', fontSize: '18px', fontWeight: '800', color: '#2563EB', boxShadow: '0 10px 30px rgba(0,0,0,0.15)' }}>
                      📂 Thả tài liệu hoặc ảnh vào đây để nạp vào Trợ lý Biên tập
                    </div>
                  </div>
                )}

                {/* World-Class Editorial Paper Canvas (Medium / Notion / Newsroom Style) */}
                <div style={{
                  width: '100%',
                  maxWidth: '920px',
                  minHeight: '100%',
                  height: 'fit-content',
                  background: '#FFFFFF',
                  borderRadius: '12px',
                  boxShadow: '0 4px 25px -4px rgba(0, 0, 0, 0.06), 0 1px 3px rgba(0, 0, 0, 0.04)',
                  border: '1px solid #E2E8F0',
                  padding: '36px 44px 60px',
                  display: 'flex',
                  flexDirection: 'column',
                  boxSizing: 'border-box'
                }}>
                  {/* Banners thông báo trạng thái kiểm duyệt */}
                  {activeArticleStatus === 'requires_revision' && (
                    <div style={{
                      background: '#FEF2F2',
                      border: '1.5px solid #FCA5A5',
                      borderRadius: '8px',
                      padding: '12px 16px',
                      marginBottom: '18px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px'
                    }}>
                      <i className="fa-solid fa-triangle-exclamation" style={{ color: '#DC2626', fontSize: '18px', marginTop: '2px' }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: '800', color: '#991B1B', fontSize: '13px', marginBottom: '2px' }}>
                          BÀI VIẾT BỊ TRẢ VỀ YÊU CẦU CHỈNH SỬA
                        </div>
                        <div style={{ color: '#7F1D1D', fontSize: '12.5px', lineHeight: 1.4 }}>
                          <strong>Ý kiến Ban Biên Tập:</strong> "{activeArticleReviewNotes || 'Cán bộ vui lòng rà soát và bổ sung hoàn thiện nội dung trước khi gửi lại thẩm định.'}"
                        </div>
                      </div>
                      {currentUser?.role?.toLowerCase() === 'contributor' && (
                        <button
                          onClick={submitForReview}
                          style={{
                            background: '#DC2626',
                            color: '#FFF',
                            border: 'none',
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontWeight: '700',
                            fontSize: '11.5px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <i className="fa-solid fa-paper-plane" /> Gửi lại thẩm định
                        </button>
                      )}
                    </div>
                  )}

                  {activeArticleStatus === 'approved' && (
                    <div style={{
                      background: '#F0FDF4',
                      border: '1.5px solid #86EFAC',
                      borderRadius: '8px',
                      padding: '10px 16px',
                      marginBottom: '18px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px'
                    }}>
                      <i className="fa-solid fa-circle-check" style={{ color: '#16A34A', fontSize: '16px' }} />
                      <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#166534' }}>
                        Bài viết đã được Ban Biên Tập phê duyệt đạt chuẩn! Vui lòng sang danh mục "Quản Lý Tin Tức" để tiến hành Xuất Bản Đa Kênh.
                      </div>
                    </div>
                  )}

                  {activeArticleStatus === 'pending_review' && (
                    <div style={{
                      background: '#FFFBEB',
                      border: '1.5px solid #FCD34D',
                      borderRadius: '8px',
                      padding: '10px 16px',
                      marginBottom: '18px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px'
                    }}>
                      <i className="fa-solid fa-clock-rotate-left" style={{ color: '#D97706', fontSize: '16px' }} />
                      <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#92400E' }}>
                        Bài viết đang trong trạng thái chờ Ban Biên Tập thẩm định và phê duyệt.
                      </div>
                    </div>
                  )}
                  
                  {/* Seamless Headline (Title) */}
                  <textarea
                    id="article-title"
                    ref={titleRef}
                    value={title}
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    autoComplete="off"
                    onChange={e => setTitle(e.target.value)}
                    onInput={e => {
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.max(48, e.target.scrollHeight)}px`;
                    }}
                    placeholder="Nhập tiêu đề bài báo..."
                    style={{
                      width: '100%',
                      minHeight: '48px',
                      fontSize: 'clamp(20px, 2.2vw, 26px)',
                      fontWeight: '800',
                      color: '#002855',
                      border: 'none',
                      borderBottom: '1px solid transparent',
                      outline: 'none',
                      fontFamily: 'inherit',
                      padding: '0 0 10px 0',
                      lineHeight: '1.35',
                      background: 'transparent',
                      boxSizing: 'border-box',
                      resize: 'none',
                      overflowY: 'hidden',
                      transition: 'border-color 0.2s',
                      marginBottom: '14px',
                      wordBreak: 'normal',
                      overflowWrap: 'break-word'
                    }}
                    onFocus={e => { e.target.style.borderBottomColor = '#BFDBFE'; }}
                    onBlur={e => { e.target.style.borderBottomColor = 'transparent'; }}
                  />

                  {/* Seamless Sapo (Lead Deck) */}
                  <div style={{
                    background: '#F8FAFC',
                    borderLeft: '4px solid #2563EB',
                    borderRadius: '0 8px 8px 0',
                    padding: '12px 18px',
                    marginBottom: '20px',
                    transition: 'background 0.2s'
                  }}>
                    <textarea
                      id="article-sapo"
                      ref={sapoRef}
                      value={sapo}
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="off"
                      autoComplete="off"
                      onChange={e => setSapo(e.target.value)}
                      onInput={e => {
                        e.target.style.height = 'auto';
                        e.target.style.height = `${Math.max(64, e.target.scrollHeight)}px`;
                      }}
                      placeholder="Tóm tắt ngắn gọn nội dung trọng tâm của sự kiện..."
                      style={{
                        width: '100%',
                        minHeight: '64px',
                        border: 'none',
                        background: 'transparent',
                        fontSize: 'clamp(13.5px, 1.1vw, 15px)',
                        fontStyle: 'italic',
                        lineHeight: '1.65',
                        color: '#334155',
                        outline: 'none',
                        resize: 'none',
                        overflowY: 'hidden',
                        fontFamily: 'inherit',
                        boxSizing: 'border-box',
                        padding: '0',
                        wordBreak: 'normal',
                        overflowWrap: 'break-word'
                      }}
                    />
                  </div>

                  {/* CKEditor 5 Core Canvas */}
                  <div id="article-content" style={{ display: 'flex', flexDirection: 'column' }}>
                    <CKArticleEditor
                      ref={editorRef}
                      value={bodyHtml}
                      onChange={setBodyHtml}
                      onSelectionChange={(text) => setSelectedText(text)}
                      onAiInlineEdit={handleAiInlineEdit}
                      aiLoading={aiInlineLoading}
                      placeholder="Nhập nội dung chi tiết bài viết..."
                    />
                  </div>

                </div>
              </div>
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

          </main>

          {/* DRAGGABLE RESIZER */}
          <div onMouseDown={startResize} style={{ width: '6px', background: '#E2E8F0', cursor: 'col-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 40, flexShrink: 0 }} onMouseEnter={e => e.currentTarget.style.background = '#2563EB'} onMouseLeave={e => e.currentTarget.style.background = '#E2E8F0'} title="Kéo để điều chỉnh">
            <div style={{ width: '2px', height: '18px', background: '#94A3B8', borderRadius: '1px' }} />
          </div>

          {/* PANE 3: RIGHT AI COPILOT */}
          <StudioCopilotSidebar
            activeChannel={activeChannel}
            effectiveRightWidth={effectiveRightWidth}
            rightWidth={rightWidth}
            isDraggingRef={isDragging}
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
          />
            </>
          )}
        </div>
        {/* PERSISTENT EMBEDDED MODULE CANVAS (Zero-reload, instant 0ms switching) */}
        <div style={{
          flex: 1,
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          background: '#F8FAFC',
          position: 'relative',
          display: activeNav === 'ai-creator' ? 'none' : 'flex'
        }}>
          {activeNav === 'articles' ? (
            <QuanLyTinTuc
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
                if (editorRef.current) {
                  if (editorRef.current.setData) editorRef.current.setData('');
                  else editorRef.current.innerHTML = '';
                }
                setIsStartingNewArticle(true);
                setActiveNav('ai-creator');
              }}
            />
          ) : activeNav === 'dashboard' ? (
            <QuanLyBangDieuHanh />
          ) : activeNav === 'organization' ? (
            <QuanLyCoCauToChuc currentUser={currentUser} />
          ) : activeNav === 'users' ? (
            <QuanLyCanBo onOpenAuthModal={() => setAuthModalOpen(true)} currentUser={currentUser} />
          ) : activeNav === 'banners' ? (
            <QuanLyBanners />
          ) : activeNav === 'welfare' ? (
            <QuanLyPhucLoi />
          ) : activeNav === 'documents' ? (
            <QuanLyKhoVanBan initialTab="documents" />
          ) : activeNav === 'templates' ? (
            <QuanLyKhoVanBan initialTab="templates" />
          ) : activeNav === 'feedback' ? (
            <QuanLyHomThuGopY />
          ) : activeNav === 'schedule' ? (
            <QuanLyLichXuatBan onGoToEditor={() => setActiveNav('ai-creator')} />
          ) : activeNav === 'audits' ? (
            <QuanLyNhatKyTacNghiep />
          ) : activeNav === 'settings' ? (
            <QuanLyCauHinhHeThong />
          ) : (
            <QuanLyBangDieuHanh />
          )}
        </div>
      </div>

      {/* ── AI SETTINGS MODAL ────────────────────────────────────────── */}
      <StudioAiSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        geminiKey={geminiKey}
        setGeminiKey={setGeminiKey}
        groqKey={groqKey}
        setGroqKey={setGroqKey}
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
        onClose={() => setZaloQrModalOpen(false)}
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


