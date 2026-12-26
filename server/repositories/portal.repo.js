const sql = require('mssql');
const { loadDB, saveDB } = require('../db');
const { isMssqlConnected, getMssqlPool } = require('./connection');

// 3. CATEGORIES (dbo.CATEGORIES)
// =========================================================================
async function getCategoriesFromDb() {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const result = await getMssqlPool().request().query(`
        SELECT CategoryId AS id, TenChuyenMuc AS name, Slug AS slug, MoTa AS description
        FROM dbo.CATEGORIES
        ORDER BY ThuTu ASC
      `);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL Categories Error:", err.message);
    }
  }
  return loadDB().categories || [];
}

// =========================================================================

// 9. INBOX_FEEDBACK (dbo.INBOX_FEEDBACK)
async function getFeedbackFromDb(status = 'all', search = '') {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      let query = `
        SELECT 
          FeedbackId AS id,
          HoTen AS sender_name,
          Email AS email,
          COALESCE(SoDienThoai, '') AS phone,
          DonVi AS unit,
          ChuDe AS category,
          TieuDe AS title,
          NoiDung AS content,
          TepDinhKem AS attachment,
          TrangThai AS status,
          TraLoi AS response,
          COALESCE(SubmittedByUserId, 0) AS submitted_by_user_id,
          CAST(COALESCE(IsAnonymous, 0) AS BIT) AS is_anonymous,
          CONVERT(VARCHAR(19), NgayGui, 120) AS submitted_at
        FROM dbo.INBOX_FEEDBACK
        WHERE 1=1
      `;
      const req = getMssqlPool().request();
      if (status && status !== 'all') {
        query += " AND TrangThai = @status";
        req.input('status', sql.VarChar, status);
      }
      if (search) {
        query += " AND (HoTen LIKE @search OR DonVi LIKE @search OR TieuDe LIKE @search OR NoiDung LIKE @search)";
        req.input('search', sql.NVarChar, `%${search}%`);
      }
      query += " ORDER BY FeedbackId DESC";
      const res = await req.query(query);
      return res.recordset;
    } catch (err) {
      console.error("MSSQL Feedback Error:", err.message);
    }
  }
  return null;
}

async function insertFeedbackToDb(data) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('senderName', sql.NVarChar, data.sender_name);
      req.input('email', sql.VarChar, data.email || '');
      req.input('phone', sql.VarChar, data.phone || '');
      req.input('unit', sql.NVarChar, data.unit || 'Đoàn viên TDMU');
      req.input('category', sql.NVarChar, data.category || 'Góp ý chung');
      req.input('title', sql.NVarChar, data.title);
      req.input('content', sql.NVarChar, data.content);
      req.input('status', sql.VarChar, data.status || 'pending');
      req.input('submittedByUserId', sql.Int, Number(data.submitted_by_user_id) || null);
      req.input('isAnonymous', sql.Bit, data.is_anonymous ? 1 : 0);

      const query = `
        INSERT INTO dbo.INBOX_FEEDBACK (HoTen, Email, SoDienThoai, DonVi, ChuDe, TieuDe, NoiDung, TrangThai, SubmittedByUserId, IsAnonymous, NgayGui)
        OUTPUT INSERTED.FeedbackId AS id
        VALUES (@senderName, @email, @phone, @unit, @category, @title, @content, @status, @submittedByUserId, @isAnonymous, SYSDATETIME())
      `;
      const res = await req.query(query);
      data.id = res.recordset[0].id;
      return data;
    } catch (err) {
      console.error("MSSQL Insert Feedback Error:", err.message);
    }
  }
  return null;
}

async function updateFeedbackInDb(id, data) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, id);
      req.input('status', sql.VarChar, data.status || null);
      req.input('response', sql.NVarChar, data.response !== undefined ? data.response : null);

      await req.query(`
        UPDATE dbo.INBOX_FEEDBACK
        SET TrangThai = COALESCE(@status, TrangThai),
            TraLoi = COALESCE(@response, TraLoi)
        WHERE FeedbackId = @id
      `);
      return true;
    } catch (err) {
      console.error("MSSQL Update Feedback Error:", err.message);
    }
  }
  return false;
}

async function getUserFeedbackThrottleInfo(userId) {
  const uid = parseInt(userId, 10);
  if (!uid || !(isMssqlConnected() && getMssqlPool())) {
    return null;
  }
  try {
    const req = getMssqlPool().request();
    req.input('userId', sql.Int, uid);
    const res = await req.query(`
      SELECT
        COUNT(CASE WHEN NgayGui >= DATEADD(MINUTE, -10, SYSDATETIME()) THEN 1 END) AS recentCount,
        MAX(CASE WHEN NgayGui >= DATEADD(SECOND, -30, SYSDATETIME()) THEN 1 ELSE 0 END) AS withinCooldown
      FROM dbo.INBOX_FEEDBACK
      WHERE SubmittedByUserId = @userId
    `);
    return res.recordset?.[0] || { recentCount: 0, withinCooldown: 0 };
  } catch (err) {
    console.warn('MSSQL getUserFeedbackThrottleInfo warning:', err.message);
    return null;
  }
}

async function deleteFeedbackFromDb(id) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, id);
      await req.query("DELETE FROM dbo.INBOX_FEEDBACK WHERE FeedbackId = @id");
      return true;
    } catch (err) {
      console.error("MSSQL Delete Feedback Error:", err.message);
    }
  }
  return false;
}

async function getUserFeedbackThrottleInfo(userId) {
  const uid = parseInt(userId, 10);
  if (!uid || !(isMssqlConnected() && getMssqlPool())) {
    return null;
  }
  try {
    const req = getMssqlPool().request();
    req.input('userId', sql.Int, uid);
    const res = await req.query(`
      SELECT
        COUNT(CASE WHEN NgayGui >= DATEADD(MINUTE, -10, SYSDATETIME()) THEN 1 END) AS recentCount,
        MAX(CASE WHEN NgayGui >= DATEADD(SECOND, -30, SYSDATETIME()) THEN 1 ELSE 0 END) AS withinCooldown
      FROM dbo.INBOX_FEEDBACK
      WHERE SubmittedByUserId = @userId
    `);
    return res.recordset?.[0] || { recentCount: 0, withinCooldown: 0 };
  } catch (err) {
    console.warn('MSSQL getUserFeedbackThrottleInfo warning:', err.message);
    return null;
  }
}

// =========================================================================

// 15. DYNAMIC BANNERS & SLIDERS (dbo.BANNERS)
// =========================================================================
async function getBannersFromDb(onlyActive = true) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      let query = `
        SELECT 
          BannerId AS id,
          TieuDe AS title,
          PhuDe AS subtitle,
          HinhAnhUrl AS image,
          DuongDanLienKet AS linkUrl,
          ThuTu AS orderIndex,
          IsActive AS isActive,
          MaNguoiCapNhat AS updatedBy,
          CONVERT(VARCHAR(19), NgayTao, 120) AS createdAt
        FROM dbo.BANNERS
      `;
      if (onlyActive) {
        query += " WHERE IsActive = 1";
      }
      query += " ORDER BY ThuTu ASC, BannerId DESC";
      const result = await getMssqlPool().request().query(query);
      return result.recordset;
    } catch (err) {
      console.warn("MSSQL getBannersFromDb warning (fallback JSON):", err.message);
    }
  }

  const db = loadDB();
  let list = db.banners || [];
  if (onlyActive) {
    list = list.filter(b => b.isActive !== false);
  }
  return list.sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
}

async function insertBannerToDb(data) {
  const title = (data.title || 'Banner Công đoàn TDMU').trim();
  const subtitle = (data.subtitle || '').trim();
  const image = data.image || data.hinh_anh_url || 'images/banner.jpg';
  const linkUrl = data.linkUrl || data.duong_dan_lien_ket || '/tin-tuc';
  const orderIndex = parseInt(data.orderIndex) || 1;
  const isActive = data.isActive !== undefined ? Boolean(data.isActive) : true;
  const updatedBy = data.updatedBy || data.userId ? parseInt(data.updatedBy || data.userId) : null;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('title', sql.NVarChar, title);
      req.input('subtitle', sql.NVarChar, subtitle);
      req.input('image', sql.NVarChar, image);
      req.input('linkUrl', sql.NVarChar, linkUrl);
      req.input('orderIndex', sql.Int, orderIndex);
      req.input('isActive', sql.Bit, isActive ? 1 : 0);
      req.input('updatedBy', sql.Int, updatedBy);

      const res = await req.query(`
        INSERT INTO dbo.BANNERS (TieuDe, PhuDe, HinhAnhUrl, DuongDanLienKet, ThuTu, IsActive, NgayTao, MaNguoiCapNhat)
        OUTPUT INSERTED.BannerId AS id
        VALUES (@title, @subtitle, @image, @linkUrl, @orderIndex, @isActive, GETDATE(), @updatedBy)
      `);
      return { id: res.recordset[0].id, title, subtitle, image, linkUrl, orderIndex, isActive, updatedBy };
    } catch (err) {
      console.error("MSSQL insertBannerToDb error:", err.message);
    }
  }

  const db = loadDB();
  db.banners = db.banners || [];
  const nextId = db.banners.length > 0 ? Math.max(...db.banners.map(b => b.id || 0)) + 1 : 1;
  const newBanner = {
    id: nextId,
    title,
    subtitle,
    image,
    linkUrl,
    orderIndex,
    isActive,
    updatedBy,
    createdAt: new Date().toISOString()
  };
  db.banners.push(newBanner);
  saveDB(db);
  return newBanner;
}

async function updateBannerInDb(id, data) {
  const bannerId = parseInt(id);
  const updatedBy = data.updatedBy || data.userId ? parseInt(data.updatedBy || data.userId) : null;
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, bannerId);
      req.input('title', sql.NVarChar, data.title);
      req.input('subtitle', sql.NVarChar, data.subtitle);
      req.input('image', sql.NVarChar, data.image);
      req.input('linkUrl', sql.NVarChar, data.linkUrl);
      req.input('orderIndex', sql.Int, parseInt(data.orderIndex) || 1);
      req.input('isActive', sql.Bit, data.isActive ? 1 : 0);
      req.input('updatedBy', sql.Int, updatedBy);

      await req.query(`
        UPDATE dbo.BANNERS
        SET TieuDe = COALESCE(@title, TieuDe),
            PhuDe = COALESCE(@subtitle, PhuDe),
            HinhAnhUrl = COALESCE(@image, HinhAnhUrl),
            DuongDanLienKet = COALESCE(@linkUrl, DuongDanLienKet),
            ThuTu = COALESCE(@orderIndex, ThuTu),
            IsActive = COALESCE(@isActive, IsActive),
            MaNguoiCapNhat = COALESCE(@updatedBy, MaNguoiCapNhat)
        WHERE BannerId = @id
      `);
    } catch (err) {
      console.error("MSSQL updateBannerInDb error:", err.message);
    }
  }

  const db = loadDB();
  db.banners = db.banners || [];
  const idx = db.banners.findIndex(b => b.id === bannerId);
  if (idx !== -1) {
    db.banners[idx] = { ...db.banners[idx], ...data, id: bannerId };
    saveDB(db);
    return db.banners[idx];
  }
  return null;
}

async function deleteBannerFromDb(id) {
  const bannerId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, bannerId);
      await req.query("DELETE FROM dbo.BANNERS WHERE BannerId = @id");
    } catch (err) {
      console.error("MSSQL deleteBannerFromDb error:", err.message);
    }
  }

  const db = loadDB();
  db.banners = (db.banners || []).filter(b => b.id !== bannerId);
  saveDB(db);
  return true;
}

// =========================================================================
// 16. DYNAMIC SITE SETTINGS (dbo.SITE_SETTINGS)
// =========================================================================
async function getSiteSettingsFromDb() {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const res = await getMssqlPool().request().query("SELECT SettingKey, SettingValue FROM dbo.SITE_SETTINGS");
      if (res.recordset && res.recordset.length > 0) {
        const settings = {};
        res.recordset.forEach(r => { settings[r.SettingKey] = r.SettingValue; });
        return settings;
      }
    } catch (err) {
      console.warn("MSSQL getSiteSettingsFromDb warning:", err.message);
    }
  }

  const db = loadDB();
  return db.site_settings || {
    brandTitle: "CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT",
    brandSub: "THU DAU MOT UNIVERSITY TRADE UNION",
    hotline: "(0274) 3.815.184",
    email: "congdoan@tdmu.edu.vn",
    address: "Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh",
    websiteUrl: "congdoan.tdmu.edu.vn",
    facebookUrl: "https://facebook.com/congdoantdmu",
    zaloUrl: "https://zalo.me/congdoantdmu"
  };
}

async function updateSiteSettingsInDb(newSettings, updatedBy = null) {
  const updaterId = updatedBy ? parseInt(updatedBy) : null;
  if (isMssqlConnected() && getMssqlPool()) {
    const transaction = new sql.Transaction(getMssqlPool());
    try {
      await transaction.begin();
      for (const [k, v] of Object.entries(newSettings)) {
        const req = new sql.Request(transaction);
        req.input('key', sql.NVarChar, k);
        req.input('val', sql.NVarChar, String(v));
        req.input('updatedBy', sql.Int, updaterId);
        await req.query(`
          IF EXISTS (SELECT 1 FROM dbo.SITE_SETTINGS WHERE SettingKey = @key)
            UPDATE dbo.SITE_SETTINGS
            SET SettingValue = @val,
                NgayCapNhat = SYSUTCDATETIME(),
                MaNguoiCapNhat = COALESCE(@updatedBy, MaNguoiCapNhat)
            WHERE SettingKey = @key
          ELSE
            INSERT INTO dbo.SITE_SETTINGS (SettingKey, SettingValue, MaNguoiCapNhat)
            VALUES (@key, @val, @updatedBy)
        `);
      }
      await transaction.commit();
    } catch (err) {
      try { await transaction.rollback(); } catch {}
      console.error("MSSQL updateSiteSettingsInDb error:", err.message);
    }
  }

  const db = loadDB();
  db.site_settings = { ...db.site_settings, ...newSettings };
  saveDB(db);
  return db.site_settings;
}

// =========================================================================
// 17. QUICK NOTICES & NOTIFICATIONS (dbo.QUICK_NOTICES)
// =========================================================================
async function getQuickNoticesFromDb(onlyActive = true) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      let query = "SELECT NoticeId AS id, TieuDe AS title, NoiDung AS content, IconClass AS icon, DuongDanLienKet AS linkUrl, ThuTu AS orderIndex, IsActive AS isActive, MaNguoiCapNhat AS updatedBy FROM dbo.QUICK_NOTICES";
      if (onlyActive) query += " WHERE IsActive = 1";
      query += " ORDER BY ThuTu ASC, NoticeId DESC";
      const res = await getMssqlPool().request().query(query);
      return res.recordset;
    } catch (err) {
      console.warn("MSSQL getQuickNoticesFromDb warning:", err.message);
    }
  }

  const db = loadDB();
  let list = db.quick_notices || [];
  if (onlyActive) list = list.filter(n => n.isActive !== false);
  return list.sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
}

async function insertQuickNoticeToDb(data) {
  const title = (data.title || '').trim();
  const content = (data.content || '').trim();
  const icon = data.icon || 'fa-circle-info text-primary';
  const linkUrl = data.linkUrl || '/tin-tuc';
  const orderIndex = parseInt(data.orderIndex) || 1;
  const isActive = data.isActive !== undefined ? Boolean(data.isActive) : true;
  const updatedBy = data.updatedBy || data.userId ? parseInt(data.updatedBy || data.userId) : null;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('title', sql.NVarChar, title);
      req.input('content', sql.NVarChar, content);
      req.input('icon', sql.NVarChar, icon);
      req.input('linkUrl', sql.NVarChar, linkUrl);
      req.input('orderIndex', sql.Int, orderIndex);
      req.input('isActive', sql.Bit, isActive ? 1 : 0);
      req.input('updatedBy', sql.Int, updatedBy);
      const res = await req.query(`
        INSERT INTO dbo.QUICK_NOTICES (TieuDe, NoiDung, IconClass, DuongDanLienKet, ThuTu, IsActive, NgayTao, MaNguoiCapNhat)
        OUTPUT INSERTED.NoticeId AS id
        VALUES (@title, @content, @icon, @linkUrl, @orderIndex, @isActive, GETDATE(), @updatedBy)
      `);
      return { id: res.recordset[0].id, title, content, icon, linkUrl, orderIndex, isActive, updatedBy };
    } catch (err) {
      console.error("MSSQL insertQuickNoticeToDb error:", err.message);
    }
  }

  const db = loadDB();
  db.quick_notices = db.quick_notices || [];
  const nextId = db.quick_notices.length > 0 ? Math.max(...db.quick_notices.map(n => n.id || 0)) + 1 : 1;
  const item = { id: nextId, title, content, icon, linkUrl, orderIndex, isActive, updatedBy, createdAt: new Date().toISOString() };
  db.quick_notices.push(item);
  saveDB(db);
  return item;
}

async function updateQuickNoticeInDb(id, data) {
  const noticeId = parseInt(id);
  const updatedBy = data.updatedBy || data.userId ? parseInt(data.updatedBy || data.userId) : null;
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, noticeId);
      req.input('title', sql.NVarChar, data.title ?? null);
      req.input('content', sql.NVarChar, data.content ?? null);
      req.input('icon', sql.NVarChar, data.icon ?? null);
      req.input('linkUrl', sql.NVarChar, data.linkUrl ?? null);
      req.input('orderIndex', sql.Int, data.orderIndex !== undefined ? parseInt(data.orderIndex) : null);
      req.input('isActive', sql.Bit, data.isActive !== undefined ? (data.isActive ? 1 : 0) : null);
      req.input('updatedBy', sql.Int, updatedBy);
      await req.query(`
        UPDATE dbo.QUICK_NOTICES
        SET TieuDe = COALESCE(@title, TieuDe),
            NoiDung = COALESCE(@content, NoiDung),
            IconClass = COALESCE(@icon, IconClass),
            DuongDanLienKet = COALESCE(@linkUrl, DuongDanLienKet),
            ThuTu = COALESCE(@orderIndex, ThuTu),
            IsActive = COALESCE(@isActive, IsActive),
            MaNguoiCapNhat = COALESCE(@updatedBy, MaNguoiCapNhat)
        WHERE NoticeId = @id
      `);
    } catch (err) {
      console.error("MSSQL updateQuickNoticeInDb error:", err.message);
    }
  }

  const db = loadDB();
  db.quick_notices = db.quick_notices || [];
  const idx = db.quick_notices.findIndex(n => n.id === noticeId);
  if (idx !== -1) {
    db.quick_notices[idx] = { ...db.quick_notices[idx], ...data, id: noticeId, updatedBy };
    saveDB(db);
    return db.quick_notices[idx];
  }
  return { id: noticeId, ...data, updatedBy };
}

async function deleteQuickNoticeFromDb(id) {
  const noticeId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, noticeId);
      await req.query("DELETE FROM dbo.QUICK_NOTICES WHERE NoticeId = @id");
    } catch (err) {
      console.error("MSSQL deleteQuickNoticeFromDb error:", err.message);
    }
  }

  const db = loadDB();
  db.quick_notices = (db.quick_notices || []).filter(n => n.id !== noticeId);
  saveDB(db);
  return true;
}

// =========================================================================
// 18. EXTERNAL LINKS (dbo.EXTERNAL_LINKS)
// =========================================================================
async function getExternalLinksFromDb(onlyActive = true) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      let query = "SELECT LinkId AS id, TenLienKet AS title, DuongDanUrl AS url, ThuTu AS orderIndex, IsActive AS isActive, MaNguoiCapNhat AS updatedBy FROM dbo.EXTERNAL_LINKS";
      if (onlyActive) query += " WHERE IsActive = 1";
      query += " ORDER BY ThuTu ASC, LinkId ASC";
      const res = await getMssqlPool().request().query(query);
      return res.recordset;
    } catch (err) {
      console.warn("MSSQL getExternalLinksFromDb warning:", err.message);
    }
  }

  const db = loadDB();
  let list = db.external_links || [];
  if (onlyActive) list = list.filter(l => l.isActive !== false);
  return list.sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
}

async function insertExternalLinkToDb(data) {
  const title = (data.title || '').trim();
  const url = (data.url || '#').trim();
  const orderIndex = parseInt(data.orderIndex) || 1;
  const isActive = data.isActive !== undefined ? Boolean(data.isActive) : true;
  const updatedBy = data.updatedBy || data.userId ? parseInt(data.updatedBy || data.userId) : null;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('title', sql.NVarChar, title);
      req.input('url', sql.NVarChar, url);
      req.input('orderIndex', sql.Int, orderIndex);
      req.input('isActive', sql.Bit, isActive ? 1 : 0);
      req.input('updatedBy', sql.Int, updatedBy);
      const res = await req.query(`
        INSERT INTO dbo.EXTERNAL_LINKS (TenLienKet, DuongDanUrl, ThuTu, IsActive, NgayTao, MaNguoiCapNhat)
        OUTPUT INSERTED.LinkId AS id
        VALUES (@title, @url, @orderIndex, @isActive, GETDATE(), @updatedBy)
      `);
      return { id: res.recordset[0].id, title, url, orderIndex, isActive, updatedBy };
    } catch (err) {
      console.error("MSSQL insertExternalLinkToDb error:", err.message);
    }
  }

  const db = loadDB();
  db.external_links = db.external_links || [];
  const nextId = db.external_links.length > 0 ? Math.max(...db.external_links.map(l => l.id || 0)) + 1 : 1;
  const item = { id: nextId, title, url, orderIndex, isActive, updatedBy };
  db.external_links.push(item);
  saveDB(db);
  return item;
}

async function updateExternalLinkInDb(id, data) {
  const linkId = parseInt(id);
  const updatedBy = data.updatedBy || data.userId ? parseInt(data.updatedBy || data.userId) : null;
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, linkId);
      req.input('title', sql.NVarChar, data.title ?? null);
      req.input('url', sql.NVarChar, data.url ?? null);
      req.input('orderIndex', sql.Int, data.orderIndex !== undefined ? parseInt(data.orderIndex) : null);
      req.input('isActive', sql.Bit, data.isActive !== undefined ? (data.isActive ? 1 : 0) : null);
      req.input('updatedBy', sql.Int, updatedBy);
      await req.query(`
        UPDATE dbo.EXTERNAL_LINKS
        SET TenLienKet = COALESCE(@title, TenLienKet),
            DuongDanUrl = COALESCE(@url, DuongDanUrl),
            ThuTu = COALESCE(@orderIndex, ThuTu),
            IsActive = COALESCE(@isActive, IsActive),
            MaNguoiCapNhat = COALESCE(@updatedBy, MaNguoiCapNhat)
        WHERE LinkId = @id
      `);
    } catch (err) {
      console.error("MSSQL updateExternalLinkInDb error:", err.message);
    }
  }

  const db = loadDB();
  db.external_links = db.external_links || [];
  const idx = db.external_links.findIndex(l => l.id === linkId);
  if (idx !== -1) {
    db.external_links[idx] = { ...db.external_links[idx], ...data, id: linkId, updatedBy };
    saveDB(db);
    return db.external_links[idx];
  }
  return { id: linkId, ...data, updatedBy };
}

async function deleteExternalLinkFromDb(id) {
  const linkId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, linkId);
      await req.query("DELETE FROM dbo.EXTERNAL_LINKS WHERE LinkId = @id");
    } catch (err) {
      console.error("MSSQL deleteExternalLinkFromDb error:", err.message);
    }
  }

  const db = loadDB();
  db.external_links = (db.external_links || []).filter(l => l.id !== linkId);
  saveDB(db);
  return true;
}

// 19. CATEGORIES MANAGEMENT (dbo.CATEGORIES)
async function insertCategoryToDb(data) {
  const name = (data.name || '').trim();
  const slug = (data.slug || name.toLowerCase().replace(/[^a-z0-9]/g, '-')).trim();
  const description = (data.description || '').trim();
  const orderIndex = parseInt(data.orderIndex || data.ThuTu) || 1;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const req = getMssqlPool().request();
      req.input('name', sql.NVarChar(100), name);
      req.input('slug', sql.VarChar(120), slug);
      req.input('desc', sql.NVarChar(sql.MAX), description);
      req.input('order', sql.Int, orderIndex);
      const res = await req.query(`
        INSERT INTO dbo.CATEGORIES (TenChuyenMuc, Slug, MoTa, ThuTu, TrangThai, NgayTao)
        OUTPUT INSERTED.CategoryId AS id
        VALUES (@name, @slug, @desc, @order, 1, SYSUTCDATETIME())
      `);
      const insertedId = res.recordset && res.recordset[0] ? res.recordset[0].id : null;
      return { id: insertedId, name, slug, description, orderIndex };
    } catch (err) {
      console.warn('MSSQL insertCategoryToDb warning (fallback JSON):', err.message);
    }
  }

  const db = loadDB();
  db.categories = db.categories || [];
  const nextId = db.categories.length > 0 ? Math.max(...db.categories.map(c => c.id || 0)) + 1 : 1;
  const item = { id: nextId, name, slug, description, orderIndex };
  db.categories.push(item);
  saveDB(db);
  return item;
}

async function updateCategoryInDb(id, data) {
  const catId = parseInt(id);
  const name = data.name !== undefined ? (data.name || '').trim() : null;
  const slug = data.slug !== undefined ? (data.slug || '').trim() : null;
  const description = data.description !== undefined ? (data.description || '').trim() : null;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const req = getMssqlPool().request();
      req.input('id', sql.Int, catId);
      req.input('name', sql.NVarChar(100), name);
      req.input('slug', sql.VarChar(120), slug);
      req.input('desc', sql.NVarChar(sql.MAX), description);
      await req.query(`
        UPDATE dbo.CATEGORIES
        SET TenChuyenMuc = COALESCE(@name, TenChuyenMuc),
            Slug = COALESCE(@slug, Slug),
            MoTa = COALESCE(@desc, MoTa)
        WHERE CategoryId = @id
      `);
    } catch (err) {
      console.warn('MSSQL updateCategoryInDb warning:', err.message);
    }
  }

  const db = loadDB();
  db.categories = db.categories || [];
  const idx = db.categories.findIndex(c => c.id === catId);
  if (idx !== -1) {
    db.categories[idx] = { ...db.categories[idx], ...data, id: catId };
    saveDB(db);
    return db.categories[idx];
  }
  return null;
}

async function deleteCategoryFromDb(id) {
  const catId = parseInt(id);

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const req = getMssqlPool().request();
      req.input('id', sql.Int, catId);
      await req.query('DELETE FROM dbo.CATEGORIES WHERE CategoryId = @id');
    } catch (err) {
      console.warn('MSSQL deleteCategoryFromDb warning:', err.message);
    }
  }

  const db = loadDB();
  db.categories = (db.categories || []).filter(c => c.id !== catId);
  saveDB(db);
  return true;
}


module.exports = {
  getCategoriesFromDb,
  insertCategoryToDb,
  updateCategoryInDb,
  deleteCategoryFromDb,
  getFeedbackFromDb,
  insertFeedbackToDb,
  updateFeedbackInDb,
  deleteFeedbackFromDb,
  getUserFeedbackThrottleInfo,
  getBannersFromDb,
  insertBannerToDb,
  updateBannerInDb,
  deleteBannerFromDb,
  getSiteSettingsFromDb,
  updateSiteSettingsInDb,
  getQuickNoticesFromDb,
  insertQuickNoticeToDb,
  updateQuickNoticeInDb,
  deleteQuickNoticeFromDb,
  getExternalLinksFromDb,
  insertExternalLinkToDb,
  updateExternalLinkInDb,
  deleteExternalLinkFromDb
};
