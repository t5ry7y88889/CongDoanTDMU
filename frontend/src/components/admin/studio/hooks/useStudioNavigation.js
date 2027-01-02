import { useState, useEffect, useCallback } from 'react';
import { normalizeNavTab } from './studioEditorUtils';

const VALID_NAV_TABS = new Set([
  'dashboard',
  'articles',
  'ai-creator',
  'schedule',
  'documents',
  'templates',
  'feedback',
  'welfare',
  'organization',
  'users',
  'audits',
  'banners',
  'settings'
]);

function readTabFromLocation() {
  try {
    const params = new URLSearchParams(window.location.search);
    const candidate = normalizeNavTab(params.get('tab') || window.location.hash);
    if (candidate && VALID_NAV_TABS.has(candidate)) {
      return candidate;
    }
  } catch {
    // ignore malformed URL state
  }
  return '';
}

export default function useStudioNavigation() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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

  const [activeNav, setActiveNav] = useState(() => readTabFromLocation() || 'dashboard');

  useEffect(() => {
    const syncFromLocation = () => {
      const nextTab = readTabFromLocation();
      if (nextTab) {
        setActiveNav((prev) => (prev === nextTab ? prev : nextTab));
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  const handleNavClick = useCallback((id) => {
    const target = normalizeNavTab(id) || 'dashboard';
    setActiveNav(target);
    try {
      window.location.hash = target;
    } catch {
      // ignore hash update failure
    }
  }, []);

  return {
    activeNav,
    handleNavClick,
    isMobileViewport,
    mobileNavOpen,
    setActiveNav,
    setMobileNavOpen,
    setSidebarCollapsed,
    sidebarCollapsed
  };
}
