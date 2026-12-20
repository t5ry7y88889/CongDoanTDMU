import { useState, useCallback, useEffect } from 'react';

export function useStudioDrafts({ authChecking, currentUser, onRestoreLocalDraft }) {
  const [draftsOpen, setDraftsOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1520 : false));
  const [draftsList, setDraftsList] = useState([]);
  const [draftsLoading, setDraftsLoading] = useState(false);

  const fetchDrafts = useCallback(async () => {
    try {
      setDraftsLoading(true);
      const res = await fetch('/api/articles/drafts');
      const data = await res.json();
      if (data.success) setDraftsList(data.data || []);
    } catch {}
    finally {
      setDraftsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authChecking || !currentUser) return;
    const t = setTimeout(() => {
      fetchDrafts();
      try {
        const saved = JSON.parse(localStorage.getItem('tdmu_react_studio_draft') || '{}');
        if (saved.title || saved.bodyHtml) {
          onRestoreLocalDraft?.(saved);
        }
      } catch {
        // ignore invalid local draft
      }
    }, 0);
    return () => clearTimeout(t);
  }, [authChecking, currentUser, fetchDrafts, onRestoreLocalDraft]);

  return {
    draftsOpen,
    setDraftsOpen,
    draftsList,
    draftsLoading,
    fetchDrafts
  };
}
