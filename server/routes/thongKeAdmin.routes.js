const express = require('express');
const router = express.Router();
const { loadDB } = require('../db');
const { requireStaff } = require('../middleware/auth.middleware');
const { getRecentAuditLogs, formatAuditEntry, parseDateBoundary, expandAuditActionFilter } = require('../services/auditLog.service');
const { getAiTelemetrySummary } = require('../services/aiTelemetry.service');
const { getArticleStatsFromDb, getMssqlPool, isMssqlConnected } = require('../mssql_db');
const { fetchFacebookPostInsights, fetchFacebookPageSummary } = require('../services/dichVuFacebook.service');
const { getChannelCredentials, getAccountsForChannel } = require('../services/dichVuCauHinhKenh.service');

const FB_INSIGHTS_CACHE_TTL_MS = 5 * 60 * 1000;
let fbInsightsCache = { fetchedAt: 0, data: null };

function getActiveFacebookCredentials() {
  try {
    const accounts = getAccountsForChannel('facebook') || [];
    const defaultAcc = accounts.find((a) => a.isDefault && a.accessToken && !String(a.accessToken).includes('YOUR_'))
      || accounts.find((a) => a.accessToken && !String(a.accessToken).includes('YOUR_'));
    if (defaultAcc?.accessToken) {
      return {
        pageId: String(defaultAcc.pageId || '').trim(),
        accessToken: String(defaultAcc.accessToken).trim()
      };
    }
  } catch {}
  try {
    const fb = getChannelCredentials().facebook || {};
    const globalToken = fb.accessToken || process.env.FACEBOOK_PAGE_ACCESS_TOKEN || '';
    const globalPageId = fb.pageId || process.env.FACEBOOK_PAGE_ID || '';
    if (globalToken && !String(globalToken).includes('YOUR_')) {
      return { pageId: String(globalPageId).trim(), accessToken: String(globalToken).trim() };
    }
  } catch {}
  return { pageId: '', accessToken: '' };
}

async function getCachedFacebookInsights(pool) {
  const now = Date.now();
  if (fbInsightsCache.data && (now - fbInsightsCache.fetchedAt < FB_INSIGHTS_CACHE_TTL_MS)) {
    return fbInsightsCache.data;
  }

  try {
    const fbRes = await pool.request().query(`
      SELECT TOP 8
        ArticleId AS id,
        TieuDe AS title,
        LTRIM(RTRIM(FbPostId)) AS fbPostId
      FROM dbo.ARTICLES
      WHERE DeletedAt IS NULL
        AND FbPostId IS NOT NULL
        AND LTRIM(RTRIM(FbPostId)) <> ''
      ORDER BY COALESCE(NgayXuatBan, NgayTao) DESC, ArticleId DESC
    `);
    const fbArticles = fbRes.recordset || [];
    const { pageId, accessToken } = getActiveFacebookCredentials();

    const pageSummary = (pageId && accessToken)
      ? await fetchFacebookPageSummary(pageId, accessToken)
      : null;

    if (!accessToken || fbArticles.length === 0) {
      const emptyResult = {
        available: false,
        configured: Boolean(accessToken),
        pageSummary,
        missingPermission: null,
        totalPosts: fbArticles.length,
        fetchedPosts: 0,
        totalReactions: 0,
        totalComments: 0,
        totalShares: 0,
        posts: [],
        publishedPosts: [],
        cachedAt: new Date().toISOString()
      };
      fbInsightsCache = { fetchedAt: now, data: emptyResult };
      return emptyResult;
    }

    const insightResults = await Promise.all(
      fbArticles.map(async (art) => {
        const metrics = await fetchFacebookPostInsights(art.fbPostId, accessToken);
        const fallbackUrl = String(art.fbPostId || '').includes('_')
          ? `https://www.facebook.com/${art.fbPostId.split('_')[0]}/posts/${art.fbPostId.split('_')[1]}`
          : `https://www.facebook.com/${art.fbPostId}`;
        return {
          articleId: Number(art.id),
          title: art.title || `Bài viết #${art.id}`,
          fbPostId: art.fbPostId,
          permalinkUrl: metrics?.permalinkUrl || fallbackUrl,
          metrics
        };
      })
    );

    const posts = insightResults
      .filter((r) => r.metrics && r.metrics.ok)
      .map((r) => ({
        articleId: r.articleId,
        title: r.title,
        fbPostId: r.metrics.postId,
        reactions: r.metrics.reactions,
        comments: r.metrics.comments,
        shares: r.metrics.shares,
        permalinkUrl: r.metrics.permalinkUrl,
        createdTime: r.metrics.createdTime
      }));

    const missingPermission = insightResults.find((r) => r.metrics?.missingPermission)?.metrics?.missingPermission || null;
    const totalReactions = posts.reduce((s, p) => s + p.reactions, 0);
    const totalComments = posts.reduce((s, p) => s + p.comments, 0);
    const totalShares = posts.reduce((s, p) => s + p.shares, 0);

    const result = {
      available: posts.length > 0,
      configured: true,
      pageSummary,
      missingPermission,
      totalPosts: fbArticles.length,
      fetchedPosts: posts.length,
      totalReactions,
      totalComments,
      totalShares,
      posts,
      publishedPosts: insightResults.map((r) => ({
        articleId: r.articleId,
        title: r.title,
        fbPostId: r.fbPostId,
        permalinkUrl: r.permalinkUrl
      })),
      cachedAt: new Date().toISOString()
    };
    fbInsightsCache = { fetchedAt: now, data: result };
    return result;
  } catch {
    return {
      available: false,
      configured: Boolean(getActiveFacebookCredentials().accessToken),
      pageSummary: null,
      missingPermission: null,
      totalPosts: 0,
      fetchedPosts: 0,
      totalReactions: 0,
      totalComments: 0,
      totalShares: 0,
      posts: [],
      publishedPosts: [],
      cachedAt: new Date().toISOString()
    };
  }
}

async function handleUnifiedAudits(req, res) {
  try {
    const safeLimit = Math.min(300, Math.max(1, parseInt(req.query.limit, 10) || 100));
    const entityType = req.query.entityType ? String(req.query.entityType).trim() : null;
    const action = req.query.action ? String(req.query.action).trim() : null;
    const q = req.query.q ? String(req.query.q).trim() : null;
    const from = req.query.from ? String(req.query.from).trim() : null;
    const to = req.query.to ? String(req.query.to).trim() : null;

    if (isMssqlConnected()) {
      const sqlLogs = await getRecentAuditLogs({ limit: safeLimit, entityType, action, q, from, to });
      const mapped = (sqlLogs || []).map((l) => formatAuditEntry(l));
      return res.json({ success: true, count: mapped.length, data: mapped });
    }

    const db = loadDB();
    let fallbackList = (db.article_audits || []).map((l) => formatAuditEntry({
      AuditLogId: l.id,
      EntityType: l.entityType || 'article',
      EntityId: l.entityId ?? l.article_id ?? null,
      Action: l.action || 'update',
      ActorName: l.actorName || l.user_name || 'Cán bộ Công đoàn',
      ActorEmail: l.actorEmail || l.user_email || 'system@tdmu.edu.vn',
      IpAddress: l.ipAddress || null,
      BeforeJson: l.beforeJson || null,
      AfterJson: l.afterJson || (l.details || l.target ? JSON.stringify({ title: l.target, note: l.details }) : null),
      CreatedAt: l.createdAt || l.created_at || null
    }));

    if (entityType && entityType.toLowerCase() !== 'all') {
      const etLower = entityType.toLowerCase();
      fallbackList = fallbackList.filter((item) => item.entityType.toLowerCase() === etLower);
    }
    if (action && action.toLowerCase() !== 'all') {
      const allowedActions = expandAuditActionFilter(action);
      fallbackList = fallbackList.filter((item) => allowedActions.includes(item.action.toLowerCase()));
    }
    if (q) {
      const qLower = q.toLowerCase();
      fallbackList = fallbackList.filter((item) =>
        String(item.actorName || '').toLowerCase().includes(qLower) ||
        String(item.actorEmail || '').toLowerCase().includes(qLower) ||
        String(item.entityType || '').toLowerCase().includes(qLower) ||
        String(item.entityId || '').toLowerCase().includes(qLower) ||
        String(item.action || '').toLowerCase().includes(qLower) ||
        String(item.summary || '').toLowerCase().includes(qLower) ||
        String(item.afterJson || '').toLowerCase().includes(qLower)
      );
    }
    const fromDate = parseDateBoundary(from, false);
    if (fromDate) {
      fallbackList = fallbackList.filter((item) => item.createdAt && new Date(item.createdAt) >= fromDate);
    }
    const toDate = parseDateBoundary(to, true);
    if (toDate) {
      fallbackList = fallbackList.filter((item) => item.createdAt && new Date(item.createdAt) <= toDate);
    }

    fallbackList = fallbackList.slice(0, safeLimit);
    return res.json({ success: true, count: fallbackList.length, data: fallbackList });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

router.get('/article-audits', requireStaff, handleUnifiedAudits);
router.get('/audits', requireStaff, handleUnifiedAudits);

const getDashboardStats = async (req, res) => {
  try {
    const mssqlStats = await getArticleStatsFromDb();
    if (mssqlStats) {
      const views = parseInt(mssqlStats.totalViews, 10) || 0;
      const likes = parseInt(mssqlStats.totalLikes, 10) || 0;
      const claps = parseInt(mssqlStats.totalClaps, 10) || 0;
      const total = parseInt(mssqlStats.totalArticles, 10) || 0;
      const published = parseInt(mssqlStats.publishedCount, 10) || 0;
      const draft = parseInt(mssqlStats.draftCount, 10) || 0;
      const pending = parseInt(mssqlStats.pendingCount, 10) || 0;

      return res.json({
        success: true,
        totalArticles: total,
        totalViews: views,
        totalLikes: likes,
        totalClaps: claps,
        publishedCount: published,
        online: 1,
        data: {
          tong_bai: total,
          da_xuat_ban: published,
          cho_duyet: pending,
          ban_nhap: draft,
          tong_luot_xem: views,
          tong_luot_thich: likes
        }
      });
    }
  } catch (err) {
    console.error('Lỗi nạp thống kê MSSQL:', err.message);
  }

  const db = loadDB();
  const arts = db.articles || [];
  const totalViews = arts.reduce((acc, a) => acc + (a.viewsCount || a.LuotXem || 0), 0);
  const totalLikes = arts.reduce((acc, a) => acc + (a.likesCount || a.LuotThich || 0), 0);
  const published = arts.filter((a) => a.status === 'published' || a.TrangThai === 'Published').length;
  return res.json({
    success: true,
    totalArticles: arts.length,
    totalViews,
    totalLikes,
    totalShares: 0,
    publishedCount: published,
    online: 1,
    data: {
      tong_bai: arts.length,
      da_xuat_ban: published,
      cho_duyet: arts.filter((a) => a.status === 'pending' || a.TrangThai === 'Pending').length,
      ban_nhap: arts.filter((a) => a.status === 'draft' || a.TrangThai === 'Draft').length,
      tong_luot_xem: totalViews,
      tong_luot_thich: totalLikes
    }
  });
};

router.get('/analytics', requireStaff, getDashboardStats);
router.get('/dashboard', requireStaff, getDashboardStats);

function formatMonthLabel(monthKey) {
  const parts = String(monthKey || '').split('-');
  if (parts.length !== 2) return String(monthKey || '');
  return `${parts[1]}/${parts[0]}`;
}

function summarizeScheduledList(list = []) {
  const counts = {
    scheduledPending: 0,
    scheduledPublished: 0,
    scheduledFailed: 0,
    scheduledCancelled: 0
  };
  for (const item of list) {
    const status = String(item?.status || item?.TrangThai || '').toLowerCase();
    if (status === 'pending' || status === 'processing') counts.scheduledPending += 1;
    else if (status === 'published') counts.scheduledPublished += 1;
    else if (status === 'failed') counts.scheduledFailed += 1;
    else if (status === 'cancelled') counts.scheduledCancelled += 1;
  }
  return counts;
}

function buildFallbackOverview() {
  const db = loadDB();
  const activeArticles = (db.articles || []).filter((a) => !a.deletedAt && !a.DeletedAt);
  const categories = db.categories || [];
  const statusOf = (a) => String(a.status || a.TrangThai || '').toLowerCase();
  const publishedArticles = activeArticles.filter((a) => statusOf(a) === 'published');

  const totals = {
    totalArticles: activeArticles.length,
    published: publishedArticles.length,
    pendingReview: activeArticles.filter((a) => ['pending', 'pending_review'].includes(statusOf(a))).length,
    requiresRevision: activeArticles.filter((a) => statusOf(a) === 'requires_revision').length,
    draft: activeArticles.filter((a) => statusOf(a) === 'draft').length,
    totalViews: activeArticles.reduce((s, a) => s + (Number(a.viewsCount ?? a.LuotXem) || 0), 0),
    totalLikes: activeArticles.reduce((s, a) => s + (Number(a.likesCount ?? a.LuotThich) || 0), 0),
    totalClaps: activeArticles.reduce((s, a) => s + (Number(a.clapsCount ?? a.LuotVoTay) || 0), 0),
    fbPosts: activeArticles.filter((a) => Boolean(String(a.fbPostId || a.FbPostId || '').trim())).length,
    zaloPosts: activeArticles.filter((a) => Boolean(String(a.zaloMsgId || a.ZaloMsgId || '').trim())).length
  };

  const now = new Date();
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const cutoffKey = `${cutoff.getUTCFullYear()}-${String(cutoff.getUTCMonth() + 1).padStart(2, '0')}`;
  const monthMap = new Map();
  for (const a of publishedArticles) {
    const rawDate = a.publishedAt || a.NgayXuatBan || a.createdAt || a.NgayTao;
    if (!rawDate) continue;
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (key < cutoffKey) continue;
    const entry = monthMap.get(key) || { month: key, label: formatMonthLabel(key), articles: 0, views: 0, likes: 0 };
    entry.articles += 1;
    entry.views += Number(a.viewsCount ?? a.LuotXem) || 0;
    entry.likes += Number(a.likesCount ?? a.LuotThich) || 0;
    monthMap.set(key, entry);
  }
  const byMonth = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  const catMap = new Map();
  for (const c of categories) {
    const cid = c.id ?? c.CategoryId;
    catMap.set(String(cid), { id: cid, name: c.name || c.TenChuyenMuc || 'Chuyên mục', articles: 0, views: 0, likes: 0, claps: 0 });
  }
  for (const a of activeArticles) {
    const cid = String(a.categoryId ?? a.CategoryId ?? '');
    if (!cid || !catMap.has(cid)) continue;
    const entry = catMap.get(cid);
    entry.articles += 1;
    entry.views += Number(a.viewsCount ?? a.LuotXem) || 0;
    entry.likes += Number(a.likesCount ?? a.LuotThich) || 0;
    entry.claps += Number(a.clapsCount ?? a.LuotVoTay) || 0;
  }

  const topArticles = publishedArticles
    .slice()
    .sort((a, b) => {
      const vd = (Number(b.viewsCount ?? b.LuotXem) || 0) - (Number(a.viewsCount ?? a.LuotXem) || 0);
      if (vd !== 0) return vd;
      const ld = (Number(b.likesCount ?? b.LuotThich) || 0) - (Number(a.likesCount ?? a.LuotThich) || 0);
      if (ld !== 0) return ld;
      return (Number(b.id ?? b.ArticleId) || 0) - (Number(a.id ?? a.ArticleId) || 0);
    })
    .slice(0, 6)
    .map((a) => ({
      id: a.id ?? a.ArticleId,
      title: a.title || a.TieuDe || '',
      category: a.categoryName || a.ChuyenMuc || 'Chung',
      views: Number(a.viewsCount ?? a.LuotXem) || 0,
      likes: Number(a.likesCount ?? a.LuotThich) || 0,
      claps: Number(a.clapsCount ?? a.LuotVoTay) || 0,
      hasFacebook: Boolean(String(a.fbPostId || a.FbPostId || '').trim()),
      hasZalo: Boolean(String(a.zaloMsgId || a.ZaloMsgId || '').trim()),
      publishedAt: a.publishedAt || a.NgayXuatBan || null
    }));

  const schedCounts = summarizeScheduledList(db.scheduledPosts || []);

  return {
    source: 'json_fallback',
    totals,
    byMonth,
    byCategory: Array.from(catMap.values()),
    byChannel: {
      web: totals.published,
      facebook: totals.fbPosts,
      zalo: totals.zaloPosts,
      ...schedCounts
    },
    topArticles,
    facebookInsights: null,
    aiTelemetry: {
      periodDays: 30,
      connected: false,
      totalRuns: 0,
      successRuns: 0,
      errorRuns: 0,
      successRate: 0,
      avgLatencyMs: 0,
      totalTokens: 0,
      byProvider: [],
      byTaskType: []
    }
  };
}

router.get('/analytics/overview', requireStaff, async (req, res) => {
  try {
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (isMssqlConnected() && pool && pool.connected) {
      const [totalsRes, byMonthRes, byCategoryRes, topArticlesRes, jobsRes, aiSummary, facebookInsights] = await Promise.all([
        pool.request().query(`
          SELECT
            COUNT(*) AS totalArticles,
            SUM(CASE WHEN TrangThai = 'published' THEN 1 ELSE 0 END) AS published,
            SUM(CASE WHEN TrangThai = 'pending_review' THEN 1 ELSE 0 END) AS pendingReview,
            SUM(CASE WHEN TrangThai = 'requires_revision' THEN 1 ELSE 0 END) AS requiresRevision,
            SUM(CASE WHEN TrangThai = 'draft' THEN 1 ELSE 0 END) AS draft,
            ISNULL(SUM(LuotXem), 0) AS totalViews,
            ISNULL(SUM(LuotThich), 0) AS totalLikes,
            ISNULL(SUM(LuotVoTay), 0) AS totalClaps,
            SUM(CASE WHEN FbPostId IS NOT NULL AND LTRIM(RTRIM(FbPostId)) <> '' THEN 1 ELSE 0 END) AS fbPosts,
            SUM(CASE WHEN ZaloMsgId IS NOT NULL AND LTRIM(RTRIM(ZaloMsgId)) <> '' THEN 1 ELSE 0 END) AS zaloPosts
          FROM dbo.ARTICLES
          WHERE DeletedAt IS NULL
        `),
        pool.request().query(`
          SELECT
            FORMAT(COALESCE(NgayXuatBan, NgayTao), 'yyyy-MM') AS monthKey,
            COUNT(*) AS articles,
            ISNULL(SUM(LuotXem), 0) AS views,
            ISNULL(SUM(LuotThich), 0) AS likes
          FROM dbo.ARTICLES
          WHERE DeletedAt IS NULL
            AND TrangThai = 'published'
            AND COALESCE(NgayXuatBan, NgayTao) >= DATEFROMPARTS(YEAR(DATEADD(MONTH, -11, SYSUTCDATETIME())), MONTH(DATEADD(MONTH, -11, SYSUTCDATETIME())), 1)
          GROUP BY FORMAT(COALESCE(NgayXuatBan, NgayTao), 'yyyy-MM')
          ORDER BY monthKey ASC
        `),
        pool.request().query(`
          SELECT
            c.CategoryId AS id,
            c.TenChuyenMuc AS name,
            COUNT(a.ArticleId) AS articles,
            ISNULL(SUM(a.LuotXem), 0) AS views,
            ISNULL(SUM(a.LuotThich), 0) AS likes,
            ISNULL(SUM(a.LuotVoTay), 0) AS claps
          FROM dbo.CATEGORIES c
          LEFT JOIN dbo.ARTICLES a ON a.CategoryId = c.CategoryId AND a.DeletedAt IS NULL
          GROUP BY c.CategoryId, c.TenChuyenMuc, c.ThuTu
          ORDER BY c.ThuTu ASC, c.CategoryId ASC
        `),
        pool.request().query(`
          SELECT TOP 6
            a.ArticleId AS id,
            a.TieuDe AS title,
            COALESCE(c.TenChuyenMuc, N'Chung') AS category,
            COALESCE(a.LuotXem, 0) AS views,
            COALESCE(a.LuotThich, 0) AS likes,
            COALESCE(a.LuotVoTay, 0) AS claps,
            CASE WHEN a.FbPostId IS NOT NULL AND LTRIM(RTRIM(a.FbPostId)) <> '' THEN 1 ELSE 0 END AS hasFacebook,
            CASE WHEN a.ZaloMsgId IS NOT NULL AND LTRIM(RTRIM(a.ZaloMsgId)) <> '' THEN 1 ELSE 0 END AS hasZalo,
            CONVERT(VARCHAR(19), a.NgayXuatBan, 120) AS publishedAt
          FROM dbo.ARTICLES a
          LEFT JOIN dbo.CATEGORIES c ON a.CategoryId = c.CategoryId
          WHERE a.DeletedAt IS NULL AND a.TrangThai = 'published'
          ORDER BY COALESCE(a.LuotXem, 0) DESC, COALESCE(a.LuotThich, 0) DESC, a.ArticleId DESC
        `),
        pool.request().query(`
          SELECT TrangThai AS status, COUNT(*) AS cnt
          FROM dbo.PUBLISH_JOBS
          GROUP BY TrangThai
        `),
        getAiTelemetrySummary(30),
        getCachedFacebookInsights(pool)
      ]);

      const t = totalsRes.recordset?.[0] || {};
      const totals = {
        totalArticles: Number(t.totalArticles) || 0,
        published: Number(t.published) || 0,
        pendingReview: Number(t.pendingReview) || 0,
        requiresRevision: Number(t.requiresRevision) || 0,
        draft: Number(t.draft) || 0,
        totalViews: Number(t.totalViews) || 0,
        totalLikes: Number(t.totalLikes) || 0,
        totalClaps: Number(t.totalClaps) || 0,
        fbPosts: Number(t.fbPosts) || 0,
        zaloPosts: Number(t.zaloPosts) || 0
      };

      const byMonth = (byMonthRes.recordset || []).map((r) => ({
        month: r.monthKey,
        label: formatMonthLabel(r.monthKey),
        articles: Number(r.articles) || 0,
        views: Number(r.views) || 0,
        likes: Number(r.likes) || 0
      }));

      const byCategory = (byCategoryRes.recordset || []).map((r) => ({
        id: Number(r.id),
        name: r.name,
        articles: Number(r.articles) || 0,
        views: Number(r.views) || 0,
        likes: Number(r.likes) || 0,
        claps: Number(r.claps) || 0
      }));

      const jobRows = jobsRes.recordset || [];
      const schedCounts = {
        scheduledPending: 0,
        scheduledPublished: 0,
        scheduledFailed: 0,
        scheduledCancelled: 0
      };
      for (const r of jobRows) {
        const st = String(r.status || '').toLowerCase();
        const cnt = Number(r.cnt) || 0;
        if (st === 'pending' || st === 'processing') schedCounts.scheduledPending += cnt;
        else if (st === 'published') schedCounts.scheduledPublished += cnt;
        else if (st === 'failed') schedCounts.scheduledFailed += cnt;
        else if (st === 'cancelled') schedCounts.scheduledCancelled += cnt;
      }

      const topArticles = (topArticlesRes.recordset || []).map((r) => ({
        id: Number(r.id),
        title: r.title,
        category: r.category,
        views: Number(r.views) || 0,
        likes: Number(r.likes) || 0,
        claps: Number(r.claps) || 0,
        hasFacebook: Boolean(r.hasFacebook),
        hasZalo: Boolean(r.hasZalo),
        publishedAt: r.publishedAt || null
      }));

      const aiTotals = aiSummary?.totals || {};
      const aiTelemetry = {
        periodDays: aiSummary?.periodDays || 30,
        connected: Boolean(aiSummary?.connected),
        totalRuns: Number(aiTotals.totalRuns) || 0,
        successRuns: Number(aiTotals.successRuns) || 0,
        errorRuns: Number(aiTotals.errorRuns) || 0,
        successRate: Number(aiTotals.successRate) || 0,
        avgLatencyMs: Number(aiTotals.avgLatencyMs) || 0,
        totalTokens: Number(aiTotals.totalTokens) || 0,
        byProvider: aiSummary?.byProvider || [],
        byTaskType: aiSummary?.byTaskType || []
      };

      return res.json({
        success: true,
        source: 'mssql',
        totals,
        byMonth,
        byCategory,
        byChannel: {
          web: totals.published,
          facebook: totals.fbPosts,
          zalo: totals.zaloPosts,
          ...schedCounts
        },
        topArticles,
        facebookInsights,
        aiTelemetry
      });
    }
  } catch (err) {
    console.error('Lỗi nạp analytics/overview từ MSSQL, dùng fallback JSON:', err.message);
  }

  return res.json({
    success: true,
    ...buildFallbackOverview()
  });
});

router.get('/analytics/monthly', requireStaff, (req, res) => {
  const db = loadDB();
  const list = db.media_analytics_monthly || [];
  const { month } = req.query;
  if (month) {
    const found = list.find((m) => m.monthKey === month || String(m.monthNumber) === String(month));
    if (found) {
      return res.json({
        success: true,
        data: found,
        months: list,
        allMonths: list.map((m) => ({ monthKey: m.monthKey, label: m.label, isCurrentMonth: !!m.isCurrentMonth }))
      });
    }
  }
  const current = list.find((m) => m.isCurrentMonth) || list[list.length - 1];
  return res.json({
    success: true,
    currentMonth: current,
    months: list,
    allMonths: list.map((m) => ({ monthKey: m.monthKey, label: m.label, isCurrentMonth: !!m.isCurrentMonth }))
  });
});

module.exports = router;
