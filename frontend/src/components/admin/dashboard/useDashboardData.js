import { useState, useEffect, useCallback } from 'react';
import { EMPTY_OVERVIEW, normalizeOverview } from './dashboardData';

async function fetchJsonStrict(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data && data.success === false) {
    throw new Error(data.message || data.error || 'Yêu cầu thất bại');
  }
  return data;
}

export default function useDashboardData() {
  const [stats, setStats] = useState({
    articlesCount: 0,
    publishedCount: 0,
    pendingReviewCount: 0,
    revisionCount: 0,
    fbDispatched: 0,
    zaloDispatched: 0,
    feedbackCount: 0,
    pendingFeedbackCount: 0,
    scheduledPendingCount: 0,
    scheduledFailedCount: 0,
    totalViews: 0
  });
  const [overview, setOverview] = useState(EMPTY_OVERVIEW);
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [hasFatalError, setHasFatalError] = useState(false);
  const [recentArticles, setRecentArticles] = useState([]);
  const [pendingArticles, setPendingArticles] = useState([]);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    setHasFatalError(false);

    const results = await Promise.allSettled([
      fetchJsonStrict('/api/analytics/overview'),
      fetchJsonStrict('/api/articles?summaryOnly=1'),
      fetchJsonStrict('/api/feedback'),
      fetchJsonStrict('/api/publish/schedules')
    ]);

    const [overviewResult, articlesResult, feedbackResult, schedulesResult] = results;
    const failedCount = results.filter((r) => r.status === 'rejected').length;

    const overviewOk = overviewResult.status === 'fulfilled';
    const articlesOk = articlesResult.status === 'fulfilled';
    const feedbackOk = feedbackResult.status === 'fulfilled';
    const schedulesOk = schedulesResult.status === 'fulfilled';

    if (!overviewOk && !articlesOk) {
      setHasFatalError(true);
      setErrorMsg('Không thể tải dữ liệu bảng điều hành từ máy chủ. Vui lòng kiểm tra kết nối và thử lại.');
      setLoading(false);
      return;
    }

    if (failedCount > 0) {
      setErrorMsg('Một số nguồn dữ liệu chưa đồng bộ được. Bấm "Cập nhật số liệu" để tải lại đầy đủ.');
    }

    const overviewRes = overviewOk ? overviewResult.value : null;
    const arts = articlesOk && Array.isArray(articlesResult.value?.data) ? articlesResult.value.data : [];
    const feedbacks = feedbackOk && Array.isArray(feedbackResult.value?.data) ? feedbackResult.value.data : [];
    const schedules = schedulesOk && Array.isArray(schedulesResult.value?.data) ? schedulesResult.value.data : [];

    const parsedOverview = normalizeOverview(overviewRes);
    if (parsedOverview) {
      setOverview(parsedOverview);
      setOverviewLoaded(true);
    } else {
      setOverview(EMPTY_OVERVIEW);
      setOverviewLoaded(false);
    }

    const pendingList = arts
      .filter((a) => a.status === 'pending_review')
      .slice(0, 5);
    setPendingArticles(pendingList);
    setRecentArticles(arts.slice(0, 6));

    const fallbackViews = arts.reduce((acc, a) => acc + (parseInt(a.viewsCount || a.views_count || a.LuotXem, 10) || 0), 0);
    const fallbackPublished = arts.filter((a) => a.status === 'published' || !a.status).length;
    const fallbackPending = arts.filter((a) => a.status === 'pending_review').length;
    const fallbackRevision = arts.filter((a) => a.status === 'requires_revision').length;
    const fallbackFb = arts.filter((a) => Boolean(a.fbPostId)).length;
    const fallbackZalo = arts.filter((a) => Boolean(a.zaloMsgId)).length;
    const pendingFeedbackCount = feedbacks.filter((f) => !(f.reply || f.response || f.TraLoi)).length;

    const fallbackSchedPending = schedules.filter((s) => {
      const st = String(s.status || 'pending').toLowerCase();
      return st === 'pending' || st === 'processing';
    }).length;
    const fallbackSchedFailed = schedules.filter((s) => String(s.status || '').toLowerCase() === 'failed').length;

    const t = parsedOverview?.totals;
    const ch = parsedOverview?.byChannel;

    setStats({
      articlesCount: t ? Number(t.totalArticles) || 0 : arts.length,
      publishedCount: t ? Number(t.published) || 0 : fallbackPublished,
      pendingReviewCount: arts.length > 0 ? fallbackPending : (t ? Number(t.pendingReview) || 0 : 0),
      revisionCount: t ? Number(t.requiresRevision) || 0 : fallbackRevision,
      fbDispatched: t ? Number(t.fbPosts) || 0 : fallbackFb,
      zaloDispatched: t ? Number(t.zaloPosts) || 0 : fallbackZalo,
      feedbackCount: feedbacks.length,
      pendingFeedbackCount,
      scheduledPendingCount: schedulesOk ? fallbackSchedPending : (Number(ch?.scheduledPending) || 0),
      scheduledFailedCount: schedulesOk ? fallbackSchedFailed : (Number(ch?.scheduledFailed) || 0),
      totalViews: t ? Number(t.totalViews) || 0 : fallbackViews
    });

    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchDashboardData();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchDashboardData]);

  return {
    stats,
    overview,
    overviewLoaded,
    loading,
    errorMsg,
    hasFatalError,
    recentArticles,
    pendingArticles,
    refresh: fetchDashboardData,
    loadDashboard: fetchDashboardData
  };
}
