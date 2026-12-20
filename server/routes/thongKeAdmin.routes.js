const express = require('express');
const router = express.Router();
const { loadDB } = require('../db');
const { requireStaff } = require('../middleware/auth.middleware');
const { getRecentAuditLogs } = require('../services/auditLog.service');
const { getArticleStatsFromDb } = require('../mssql_db');

async function handleUnifiedAudits(req, res) {
  try {
    const sqlLogs = await getRecentAuditLogs(req.query.limit || 80, req.query.entityType || null);
    if (sqlLogs && sqlLogs.length > 0) {
      const mapped = sqlLogs.map((l) => {
        let parsed = {};
        try { parsed = l.AfterJson ? JSON.parse(l.AfterJson) : {}; } catch {}
        return {
          id: Number(l.AuditLogId),
          created_at: l.CreatedAt,
          user_name: l.ActorName || 'Cán bộ Công đoàn',
          user_email: l.ActorEmail || 'system@tdmu.edu.vn',
          action: String(l.Action || '').toUpperCase(),
          target: parsed.title || `${l.EntityType} #${l.EntityId || ''}`.trim(),
          details: parsed.note || (l.AfterJson ? String(l.AfterJson).slice(0, 200) : '')
        };
      });
      return res.json({ success: true, count: mapped.length, data: mapped });
    }
    const db = loadDB();
    return res.json({ success: true, count: (db.article_audits || []).length, data: db.article_audits || [] });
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
