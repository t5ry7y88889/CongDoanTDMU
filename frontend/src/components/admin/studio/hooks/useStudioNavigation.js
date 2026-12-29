import { useState, useEffect, useCallback } from 'react';
import { normalizeNavTab } from './studioEditorUtils';

export default function useStudioNavigation({ portalIframeRef }) {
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

  // Switch tab in embedded portal instantly with zero reload
  const syncPortalTab = useCallback((tabId) => {
    const win = portalIframeRef.current?.contentWindow;
    if (tabId === 'ai-creator' || !win) return;
    try {
      if (typeof win.showAdminTab === 'function') {
        win.showAdminTab(tabId);
      } else {
        Reflect.set(win.location, 'hash', tabId);
      }
    } catch {}
  }, [portalIframeRef]);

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

  return {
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
  };
}
