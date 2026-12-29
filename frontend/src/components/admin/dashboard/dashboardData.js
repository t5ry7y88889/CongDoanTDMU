export const EMPTY_OVERVIEW = {
  totals: {
    totalArticles: 0,
    published: 0,
    pendingReview: 0,
    requiresRevision: 0,
    draft: 0,
    totalViews: 0,
    totalLikes: 0,
    totalClaps: 0,
    fbPosts: 0,
    zaloPosts: 0
  },
  byMonth: [],
  byCategory: [],
  byChannel: {
    web: 0,
    facebook: 0,
    zalo: 0,
    scheduledPending: 0,
    scheduledPublished: 0,
    scheduledFailed: 0,
    scheduledCancelled: 0
  },
  topArticles: [],
  facebookInsights: null,
  aiTelemetry: null
};

export function normalizeOverview(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const payload = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) && (raw.data.totals || raw.data.byMonth)
    ? raw.data
    : raw;
  if (!payload.totals && !Array.isArray(payload.byMonth) && !payload.byChannel) return null;
  return {
    source: payload.source || raw.source || '',
    totals: { ...EMPTY_OVERVIEW.totals, ...(payload.totals || {}) },
    byMonth: Array.isArray(payload.byMonth) ? payload.byMonth : [],
    byCategory: Array.isArray(payload.byCategory) ? payload.byCategory : [],
    byChannel: { ...EMPTY_OVERVIEW.byChannel, ...(payload.byChannel || {}) },
    topArticles: Array.isArray(payload.topArticles) ? payload.topArticles : [],
    facebookInsights: payload.facebookInsights && typeof payload.facebookInsights === 'object' ? payload.facebookInsights : null,
    aiTelemetry: payload.aiTelemetry || null
  };
}

export function normalizeAiTelemetry(overviewAi, fallbackRes) {
  const fromFallback = fallbackRes?.data && typeof fallbackRes.data === 'object' ? fallbackRes.data : null;
  const candidate = overviewAi || fromFallback;
  if (!candidate || typeof candidate !== 'object') return null;

  const totals = candidate.totals && typeof candidate.totals === 'object'
    ? candidate.totals
    : candidate.summary && typeof candidate.summary === 'object'
      ? candidate.summary
      : candidate;

  const totalRuns = Number(totals.totalRuns) || 0;
  const successRuns = Number(totals.successRuns) || 0;
  const errorRuns = Number(totals.errorRuns) || Math.max(0, totalRuns - successRuns);
  const avgLatencyMs = Math.round(Number(totals.avgLatencyMs) || 0);
  const totalTokens = Number(totals.totalTokens) || 0;
  const successRate = typeof totals.successRate === 'number'
    ? totals.successRate
    : (totalRuns > 0 ? Math.round((successRuns / totalRuns) * 1000) / 10 : null);

  const byTaskType = Array.isArray(candidate.byTaskType)
    ? candidate.byTaskType
    : (Array.isArray(fromFallback?.byTaskType) ? fromFallback.byTaskType : []);

  const connected = candidate.connected !== undefined
    ? Boolean(candidate.connected)
    : Boolean(fromFallback?.connected ?? totalRuns > 0);

  return {
    connected,
    totalRuns,
    successRuns,
    errorRuns,
    successRate,
    avgLatencyMs,
    totalTokens,
    byTaskType
  };
}
