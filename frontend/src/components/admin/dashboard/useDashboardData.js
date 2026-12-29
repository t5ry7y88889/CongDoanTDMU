import { useState, useEffect, useCallback } from 'react';
import { EMPTY_OVERVIEW, normalizeOverview, normalizeAiTelemetry } from './dashboardData';

export default function useDashboardData() {
  const [stats, setStats] = useState({
    articlesCount: 0,
    publishedCount: 0,
    pendingReviewCount: 0,
    revisionCount: 0,
    fbDispatched: 0,
    zaloDispatched: 0,
    documentsCount: 0,
    welfareCount: 0,
    cadresCount: 0,
    unitsCount: 0,
    feedbackCount: 0,
    pendingFeedbackCount: 0,
    totalViews: 0
  });
  const [overview, setOverview] = useState(EMPTY_OVERVIEW);
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [fbStatus, setFbStatus] = useState({ state: 'checking', label: 'Đang kiểm tra...', pageName: 'Công đoàn', detail: '' });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [recentArticles, setRecentArticles] = useState([]);
  const [aiTelemetry, setAiTelemetry] = useState(null);
  const [recentAiRuns, setRecentAiRuns] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const checkFacebookStatus = useCallback(async () => {
    setFbStatus((prev) => ({ ...prev, state: 'checking', label: 'Đang kiểm tra...' }));
    try {
      const accRes = await fetch('/api/publish/accounts').then((r) => r.json());
      const fbList = Array.isArray(accRes?.data?.facebook) ? accRes.data.facebook : [];
      const defaultFb = fbList.find((a) => a.isDefault) || fbList[0] || null;

      if (!defaultFb) {
        setFbStatus({ state: 'idle', label: 'Chưa cấu hình Fanpage', pageName: '', detail: 'Chưa có tài khoản Facebook trong hệ thống.' });
        return;
      }

      const displayName = defaultFb.pageName || defaultFb.name || 'Công đoàn';
      if (!defaultFb.hasToken) {
        setFbStatus({ state: 'idle', label: `Fanpage "${displayName}": Chưa lưu token`, pageName: displayName, detail: 'Vào Phòng biên tập để cấu hình Page Access Token.' });
        return;
      }

      const testRes = await fetch('/api/publish/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'facebook', accountId: defaultFb.id, useStoredCredentials: true })
      }).then((r) => r.json()).catch(() => ({ success: false }));

      if (testRes?.success) {
        const liveName = testRes.pageName || testRes.data?.name || displayName;
        setFbStatus({ state: 'connected', label: `Fanpage "${liveName}": Đã kết nối`, pageName: liveName, detail: testRes.message || 'Kết nối Meta Graph API hoạt động.' });
      } else {
        setFbStatus({ state: 'error', label: `Fanpage "${displayName}": Lỗi kết nối`, pageName: displayName, detail: testRes?.message || testRes?.error || 'Không thể xác thực kết nối Fanpage.' });
      }
    } catch {
      setFbStatus({ state: 'error', label: 'Fanpage: Không kiểm tra được', pageName: '', detail: 'Lỗi kết nối máy chủ nội bộ.' });
    }
  }, []);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [overviewRes, artRes, docRes, welfRes, orgRes, fbRes, aiTelRes, aiRunsRes, auditRes] = await Promise.all([
        fetch('/api/analytics/overview').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/articles?summaryOnly=1').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/documents').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/welfare').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/org-full-tree').then((r) => r.json()).catch(() => ({ data: { cadres: [], units: [] } })),
        fetch('/api/feedback').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/ai/telemetry?days=30').then((r) => r.json()).catch(() => ({ data: null })),
        fetch('/api/ai/runs?limit=6').then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/audit-logs?limit=6').then((r) => r.json()).catch(() => ({ data: [] }))
      ]);

      const arts = Array.isArray(artRes?.data) ? artRes.data : [];
      const feedbacks = Array.isArray(fbRes?.data) ? fbRes.data : [];
      const parsedOverview = normalizeOverview(overviewRes);

      if (parsedOverview) {
        setOverview(parsedOverview);
        setOverviewLoaded(true);
      } else {
        setOverview(EMPTY_OVERVIEW);
        setOverviewLoaded(false);
      }

      setRecentArticles(arts.slice(0, 6));
      setAiTelemetry(normalizeAiTelemetry(parsedOverview?.aiTelemetry, aiTelRes));
      setRecentAiRuns(Array.isArray(aiRunsRes?.data) ? aiRunsRes.data : []);
      setAuditLogs(Array.isArray(auditRes?.data) ? auditRes.data : []);

      const fallbackViews = arts.reduce((acc, a) => acc + (parseInt(a.viewsCount || a.views_count || a.LuotXem, 10) || 0), 0);
      const fallbackPublished = arts.filter((a) => a.status === 'published' || !a.status).length;
      const fallbackPending = arts.filter((a) => a.status === 'pending_review').length;
      const fallbackRevision = arts.filter((a) => a.status === 'requires_revision').length;
      const fallbackFb = arts.filter((a) => Boolean(a.fbPostId)).length;
      const fallbackZalo = arts.filter((a) => Boolean(a.zaloMsgId)).length;
      const pendingFeedbackCount = feedbacks.filter((f) => !(f.reply || f.response || f.TraLoi)).length;

      const t = parsedOverview?.totals;
      setStats({
        articlesCount: t ? Number(t.totalArticles) || 0 : arts.length,
        publishedCount: t ? Number(t.published) || 0 : fallbackPublished,
        pendingReviewCount: t ? Number(t.pendingReview) || 0 : fallbackPending,
        revisionCount: t ? Number(t.requiresRevision) || 0 : fallbackRevision,
        fbDispatched: t ? Number(t.fbPosts) || 0 : fallbackFb,
        zaloDispatched: t ? Number(t.zaloPosts) || 0 : fallbackZalo,
        documentsCount: Array.isArray(docRes?.data) ? docRes.data.length : 0,
        welfareCount: Array.isArray(welfRes?.data) ? welfRes.data.length : 0,
        cadresCount: orgRes?.data?.cadres?.length || 0,
        unitsCount: orgRes?.data?.units?.length || 0,
        feedbackCount: feedbacks.length,
        pendingFeedbackCount,
        totalViews: t ? Number(t.totalViews) || 0 : fallbackViews
      });
    } catch {
      setErrorMsg('Không thể tải số liệu tổng quan. Vui lòng thử làm mới.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDashboard = () => {
    setLoading(true);
    setErrorMsg('');
    fetchDashboardData();
    checkFacebookStatus();
  };

  useEffect(() => {
    const t = setTimeout(() => {
      fetchDashboardData();
      checkFacebookStatus();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchDashboardData, checkFacebookStatus]);

  return {
    stats,
    overview,
    overviewLoaded,
    fbStatus,
    loading,
    errorMsg,
    recentArticles,
    aiTelemetry,
    recentAiRuns,
    auditLogs,
    loadDashboard
  };
}
