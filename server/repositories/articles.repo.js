const sql = require('mssql');
const { loadDB, saveDB } = require('../db');
const { isMssqlConnected, getMssqlPool } = require('./connection');

// 1. ARTICLES (dbo.ARTICLES)
// =========================================================================
async function getArticlesFromDb(category = 'all', status = 'all', search = '', options = {}) {
  const summaryOnly = Boolean(options && options.summaryOnly);
  const page = options && options.page ? Math.max(1, parseInt(options.page, 10) || 1) : null;
  const limit = options && options.limit ? Math.min(100, Math.max(1, parseInt(options.limit, 10) || 12)) : null;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const bodyColumns = summaryOnly
        ? ''
        : `
          a.NoiDung AS content,
          a.NoiDungFB AS noi_dung_fb,
          a.NoiDungFB AS fbCaption,
          a.NoiDungZalo AS noi_dung_zalo,
          a.NoiDungZalo AS zaloText,`;

      const isTrashQuery = String(status || '').toLowerCase() === 'trash';
      let whereSql = isTrashQuery ? ' WHERE a.DeletedAt IS NOT NULL' : ' WHERE a.DeletedAt IS NULL';
      const request = getMssqlPool().request();

      if (category && category !== 'all' && typeof category === 'string') {
        whereSql += " AND (c.TenChuyenMuc = @category OR c.Slug = @category OR a.CategoryId = TRY_CAST(@category AS INT))";
        request.input('category', sql.NVarChar, String(category));
      }
      if (!isTrashQuery && status && status !== 'all') {
        if (status === 'drafts_drawer' || status === 'drafts') {
          whereSql += " AND a.TrangThai IN ('draft', 'pending_review', 'requires_revision', 'approved')";
        } else {
          whereSql += " AND a.TrangThai = @status";
          request.input('status', sql.NVarChar, status);
        }
      }
      if (search) {
        whereSql += " AND (a.TieuDe LIKE @search OR a.TomTat LIKE @search)";
        request.input('search', sql.NVarChar, `%${search}%`);
      }

      const pagingSql = limit
        ? ' OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY'
        : '';
      if (limit) {
        const offset = ((page || 1) - 1) * limit;
        request.input('offset', sql.Int, offset);
        request.input('limit', sql.Int, limit);
      }

      const orderBySql = isTrashQuery
        ? 'ORDER BY a.DeletedAt DESC, a.ArticleId DESC'
        : (status === 'published'
          ? 'ORDER BY COALESCE(a.IsPinned, 0) DESC, a.NgayXuatBan DESC, a.ArticleId DESC'
          : 'ORDER BY COALESCE(a.NgayXuatBan, a.NgayTao) DESC, a.ArticleId DESC');

      const query = `
        SELECT 
          a.ArticleId AS id,
          a.TieuDe AS title,
          a.Slug AS slug,
          a.CategoryId AS categoryId,
          COALESCE(c.TenChuyenMuc, N'Chung') AS categoryName,
          a.MaTacGia AS authorId,
          COALESCE(ns.HoVaTen, N'Ban Thường Vụ') AS author,
          a.TomTat AS summary,${bodyColumns}
          COALESCE(a.HinhAnhDaiDien, '/uploads/thumbs/art_3_cover.jpg') AS image,
          a.TrangThai AS status,
          CASE 
            WHEN a.TrangThai = 'published' THEN N'Đã Xuất Bản'
            WHEN a.TrangThai = 'approved' THEN N'Đã Duyệt'
            WHEN a.TrangThai = 'pending_review' THEN N'Chờ Duyệt'
            WHEN a.TrangThai = 'requires_revision' THEN N'Yêu Cầu Sửa'
            WHEN a.TrangThai = 'draft' THEN N'Bản Nháp'
            ELSE a.TrangThai
          END AS statusName,
          a.IsAiGenerated AS isAiGenerated,
          COALESCE(a.IsPinned, 0) AS isPinned,
          a.FbPostId AS fbPostId,
          a.ZaloMsgId AS zaloMsgId,
          a.GhiChuKiemDuyet AS reviewNotes,
          a.GhiChuKiemDuyet AS ghi_chu_kiem_duyet,
          COALESCE(a.LuotXem, 0) AS viewsCount,
          COALESCE(a.LuotThich, 0) AS likesCount,
          COALESCE(a.LuotVoTay, 0) AS clapsCount,
          CONVERT(VARCHAR(19), a.NgayXuatBan, 120) AS publishedAt,
          CONVERT(VARCHAR(19), a.NgayTao, 120) AS createdAt,
          CONVERT(VARCHAR(19), COALESCE(a.NgayCapNhat, a.NgayTao), 120) AS updatedAt,
          CONVERT(VARCHAR(19), a.DeletedAt, 120) AS deletedAt
        FROM dbo.ARTICLES a
        LEFT JOIN dbo.CATEGORIES c ON a.CategoryId = c.CategoryId
        LEFT JOIN dbo.MEMBERS ns ON a.MaTacGia = ns.MaNhanSu
        ${whereSql}
        ${orderBySql}
        ${pagingSql}
      `;
      const result = await request.query(query);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL Get Error, using JSON fallback:", err.message);
    }
  }

  const db = loadDB();
  const statusLower = String(status || '').toLowerCase();
  const isTrashFallback = statusLower === 'trash';
  let list = (db.articles || db.tin_tuc || []).filter(a => (
    isTrashFallback ? Boolean(a.deletedAt || a.DeletedAt) : (!a.deletedAt && !a.DeletedAt)
  ));
  if (category && category !== 'all') list = list.filter(a => (a.categoryName === category || a.categoryId == category || a.ChuyenMuc === category));
  if (!isTrashFallback && status && status !== 'all') {
    if (statusLower === 'drafts_drawer' || statusLower === 'drafts') {
      list = list.filter(a => ['draft', 'pending_review', 'requires_revision', 'approved'].includes((a.status || a.TrangThai || '').toLowerCase()));
    } else {
      list = list.filter(a => {
        const artStatus = (a.status || a.TrangThai || '').toLowerCase();
        if (statusLower === 'pending' || statusLower === 'pending_review') return artStatus.includes('pending') || artStatus.includes('cho');
        if (statusLower === 'requires_revision') return artStatus.includes('revision') || artStatus.includes('sua');
        if (statusLower === 'published') return artStatus.includes('publish') || artStatus.includes('xuat');
        if (statusLower === 'draft') return artStatus.includes('draft') || artStatus.includes('nhap');
        if (statusLower === 'approved') return artStatus.includes('approved') || artStatus.includes('duyet');
        return artStatus === statusLower;
      });
    }
  }
  if (search) {
    const q = search.toLowerCase();
    list = list.filter(a => {
      const titleText = (a.title || a.TieuDe || '').toLowerCase();
      const summaryText = (a.summary || a.TomTat || '').toLowerCase();
      return titleText.includes(q) || summaryText.includes(q);
    });
  }
  if (isTrashFallback) {
    list.sort((a, b) => {
      const delA = new Date(a.deletedAt || a.DeletedAt || 0).getTime();
      const delB = new Date(b.deletedAt || b.DeletedAt || 0).getTime();
      if (delB !== delA) return delB - delA;
      return (parseInt(b.id, 10) || 0) - (parseInt(a.id, 10) || 0);
    });
  } else if (statusLower === 'published') {
    list.sort((a, b) => {
      const pinA = a.isPinned ? 1 : 0;
      const pinB = b.isPinned ? 1 : 0;
      if (pinB !== pinA) return pinB - pinA;
      const timeA = new Date(a.publishedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.publishedAt || b.createdAt || 0).getTime();
      if (timeB !== timeA) return timeB - timeA;
      return (parseInt(b.id, 10) || 0) - (parseInt(a.id, 10) || 0);
    });
  }
  if (page || limit) {
    const effPage = page || 1;
    const effLimit = limit || 20;
    const start = (effPage - 1) * effLimit;
    list = list.slice(start, start + effLimit);
  }
  if (summaryOnly) {
    list = list.map(({ content: _c, NoiDung: _nd, noi_dung_fb: _fb1, fbCaption: _fb2, noi_dung_zalo: _z1, zaloText: _z2, ...rest }) => rest);
  }
  return list;
}

async function getArticleByIdFromDb(id) {
  const numericId = parseInt(id, 10);
  if (isMssqlConnected() && getMssqlPool()) {
    if (!numericId || Number.isNaN(numericId)) return null;
    try {
      const request = getMssqlPool().request();
      request.input('id', sql.Int, numericId);
      const query = `
        SELECT TOP 1
          a.ArticleId AS id,
          a.TieuDe AS title,
          a.Slug AS slug,
          a.CategoryId AS categoryId,
          COALESCE(c.TenChuyenMuc, N'Chung') AS categoryName,
          a.MaTacGia AS authorId,
          COALESCE(ns.HoVaTen, u.HoTen, N'Ban Thường Vụ') AS author,
          a.TomTat AS summary,
          a.NoiDung AS content,
          a.NoiDungFB AS noi_dung_fb,
          a.NoiDungFB AS fbCaption,
          a.NoiDungZalo AS noi_dung_zalo,
          a.NoiDungZalo AS zaloText,
          COALESCE(a.HinhAnhDaiDien, '/uploads/thumbs/art_3_cover.jpg') AS image,
          a.TrangThai AS status,
          CASE 
            WHEN a.TrangThai = 'published' THEN N'Đã Xuất Bản'
            WHEN a.TrangThai = 'approved' THEN N'Đã Duyệt'
            WHEN a.TrangThai = 'pending_review' THEN N'Chờ Duyệt'
            WHEN a.TrangThai = 'requires_revision' THEN N'Yêu Cầu Sửa'
            WHEN a.TrangThai = 'draft' THEN N'Bản Nháp'
            ELSE a.TrangThai
          END AS statusName,
          a.IsAiGenerated AS isAiGenerated,
          COALESCE(a.IsPinned, 0) AS isPinned,
          a.FbPostId AS fbPostId,
          a.ZaloMsgId AS zaloMsgId,
          a.GhiChuKiemDuyet AS reviewNotes,
          a.GhiChuKiemDuyet AS ghi_chu_kiem_duyet,
          COALESCE(a.LuotXem, 0) AS viewsCount,
          COALESCE(a.LuotThich, 0) AS likesCount,
          COALESCE(a.LuotVoTay, 0) AS clapsCount,
          CONVERT(VARCHAR(19), a.NgayXuatBan, 120) AS publishedAt,
          CONVERT(VARCHAR(19), a.NgayTao, 120) AS createdAt,
          CONVERT(VARCHAR(19), COALESCE(a.NgayCapNhat, a.NgayTao), 120) AS updatedAt
        FROM dbo.ARTICLES a
        LEFT JOIN dbo.CATEGORIES c ON a.CategoryId = c.CategoryId
        LEFT JOIN dbo.MEMBERS ns ON a.MaTacGia = ns.MaNhanSu
        OUTER APPLY (
          SELECT TOP 1 HoTen
          FROM dbo.USERS u
          WHERE u.MaNhanSu = ns.MaNhanSu
          ORDER BY u.UserId ASC
        ) u
        WHERE a.DeletedAt IS NULL AND a.ArticleId = @id
      `;
      const result = await request.query(query);
      return result.recordset[0] || null;
    } catch (err) {
      console.error('MSSQL GetById Error, using JSON fallback:', err.message);
    }
  }

  const db = loadDB();
  const list = db.articles || db.tin_tuc || [];
  const item = list.find((a) => !a.deletedAt && !a.DeletedAt && String(a.id) === String(id));
  return item || null;
}

async function insertArticleToDb(data) {
  if (isMssqlConnected() && getMssqlPool()) {
    const sql = require('mssql');
    const transaction = new sql.Transaction(getMssqlPool());
    try {
      await transaction.begin();
      const req = new sql.Request(transaction);
      const cleanTitle = (data.title || 'Tin tức Công đoàn').trim().slice(0, 250);
      const slugPrefix = (data.slug || cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 200);
      const slug = slugPrefix + '-' + Date.now();
      let catId = parseInt(data.categoryId) || 1;
      if (![1, 2, 3].includes(catId)) catId = 1;
      let authId = parseInt(data.authorId, 10) || 1;
      if (!Number.isFinite(authId) || authId < 1) authId = 1;
      const isPublished = data.status === 'published';
      const insertArticleQuery = `
        INSERT INTO dbo.ARTICLES (TieuDe, Slug, CategoryId, MaTacGia, TomTat, NoiDung, HinhAnhDaiDien, TrangThai, IsAiGenerated, AiPrompt, NoiDungFB, NoiDungZalo, GhiChuKiemDuyet, NgayXuatBan, NgayTao, NgayCapNhat)
        OUTPUT INSERTED.ArticleId AS id
        VALUES (@title, @slug, @categoryId, @authorId, @summary, @content, @image, @status, @isAiGenerated, @aiPrompt, @noiDungFb, @noiDungZalo, @reviewNotes, @publishedAt, SYSDATETIME(), SYSDATETIME())
      `;
      req.input('title', sql.NVarChar, cleanTitle);
      req.input('slug', sql.VarChar, slug);
      req.input('categoryId', sql.Int, catId);
      req.input('authorId', sql.Int, authId);
      req.input('summary', sql.NVarChar, (data.summary || cleanTitle).trim());
      req.input('content', sql.NVarChar, data.content || cleanTitle);
      let safeImage = data.image || '/uploads/thumbs/art_3_cover.jpg';
      if (typeof safeImage === 'string' && safeImage.startsWith('data:image/')) {
        const { persistBase64Photo } = require('../utils/noiDungBaoChi.util');
        const persisted = persistBase64Photo({ url: safeImage });
        safeImage = (persisted?.url && !persisted.url.startsWith('data:')) ? persisted.url : '/uploads/thumbs/art_3_cover.jpg';
      } else if (typeof safeImage === 'string' && safeImage.length > 490) {
        safeImage = safeImage.slice(0, 490);
      }
      req.input('image', sql.VarChar, safeImage);
      req.input('status', sql.VarChar, data.status || 'draft');
      req.input('isAiGenerated', sql.Bit, data.isAiGenerated ? 1 : 0);
      req.input('aiPrompt', sql.NVarChar, data.aiPrompt || null);
      req.input('noiDungFb', sql.NVarChar, data.noi_dung_fb || data.noiDungFb || data.fbCaption || null);
      req.input('noiDungZalo', sql.NVarChar, data.noi_dung_zalo || data.noiDungZalo || data.zaloText || null);
      req.input('reviewNotes', sql.NVarChar, data.reviewNotes || data.ghi_chu_kiem_duyet || null);
      req.input('publishedAt', sql.DateTime2, isPublished ? new Date() : null);

      const artRes = await req.query(insertArticleQuery);
      const newId = artRes.recordset[0].id;

      let auditHanhDong = 'created';
      if (data.status === 'pending_review') auditHanhDong = 'submitted_for_review';
      else if (data.status === 'published') auditHanhDong = 'published';

      const reqA = new sql.Request(transaction);
      reqA.input('entityId', sql.VarChar(64), String(newId));
      reqA.input('userId', sql.Int, authId);
      reqA.input('hanhDong', sql.VarChar(60), auditHanhDong);
      reqA.input('afterJson', sql.NVarChar(sql.MAX), JSON.stringify({ note: `Tạo bài viết: ${cleanTitle}`, title: cleanTitle }));
      await reqA.query(`
        INSERT INTO dbo.AUDIT_LOGS (EntityType, EntityId, Action, ActorUserId, AfterJson, CreatedAt)
        VALUES ('article', @entityId, @hanhDong, @userId, @afterJson, SYSUTCDATETIME())
      `);
      await transaction.commit();
      data.id = newId;
      data.image = safeImage;
      data.categoryId = catId;
      data.authorId = authId;
      if (isPublished) data.publishedAt = new Date().toISOString();
      return data;
    } catch (err) {
      await transaction.rollback();
      console.error('MSSQL Insert Error:', err.message);
    }
  }

  const db = loadDB();
  const maxId = (db.articles || []).reduce((max, a) => Math.max(max, parseInt(a.id) || 0), 100);
  data.id = maxId + 1;
  data.createdAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
  db.articles.unshift(data);
  saveDB(db);
  return data;
}

async function updateArticleInDb(id, data) {
  if (isMssqlConnected() && getMssqlPool()) {
    const sql = require('mssql');
    const transaction = new sql.Transaction(getMssqlPool());
    try {
      await transaction.begin();
      const numericId = parseInt(id);
      if (!numericId || isNaN(numericId)) {
        await transaction.rollback();
        return false;
      }

      let safeUpdateImage = data.image || null;
      if (typeof safeUpdateImage === 'string' && (safeUpdateImage.startsWith('data:image/') || safeUpdateImage.length > 490)) {
        if (typeof safeUpdateImage === 'string' && safeUpdateImage.startsWith('data:image/')) {
          const { persistBase64Photo } = require('../utils/noiDungBaoChi.util');
          const persisted = persistBase64Photo({ url: safeUpdateImage });
          safeUpdateImage = (persisted?.url && !persisted.url.startsWith('data:')) ? persisted.url : '/uploads/thumbs/art_3_cover.jpg';
        } else {
          safeUpdateImage = safeUpdateImage.slice(0, 490);
        }
      }

      const req = new sql.Request(transaction);
      req.input('id', sql.Int, numericId);
      req.input('title', sql.NVarChar, data.title || null);
      req.input('summary', sql.NVarChar, data.summary || null);
      req.input('content', sql.NVarChar, data.content || null);
      req.input('image', sql.VarChar, safeUpdateImage);
      req.input('status', sql.VarChar, data.status || null);
      req.input('fbPostId', sql.VarChar, data.fbPostId || null);
      req.input('zaloMsgId', sql.VarChar, data.zaloMsgId || null);
      req.input('noiDungFb', sql.NVarChar, data.noi_dung_fb || data.noiDungFb || data.fbCaption || null);
      req.input('noiDungZalo', sql.NVarChar, data.noi_dung_zalo || data.noiDungZalo || data.zaloText || null);
      req.input('reviewNotes', sql.NVarChar, data.reviewNotes !== undefined ? data.reviewNotes : (data.ghi_chu_kiem_duyet !== undefined ? data.ghi_chu_kiem_duyet : null));
      req.input('isPinned', sql.Bit, data.isPinned !== undefined ? (data.isPinned ? 1 : 0) : null);

      const updateRes = await req.query(`
        UPDATE dbo.ARTICLES
        SET TieuDe = COALESCE(@title, TieuDe),
            TomTat = COALESCE(@summary, TomTat),
            NoiDung = COALESCE(@content, NoiDung),
            HinhAnhDaiDien = COALESCE(@image, HinhAnhDaiDien),
            TrangThai = COALESCE(@status, TrangThai),
            IsPinned = COALESCE(@isPinned, IsPinned),
            FbPostId = COALESCE(@fbPostId, FbPostId),
            ZaloMsgId = COALESCE(@zaloMsgId, ZaloMsgId),
            NoiDungFB = COALESCE(@noiDungFb, NoiDungFB),
            NoiDungZalo = COALESCE(@noiDungZalo, NoiDungZalo),
            GhiChuKiemDuyet = CASE WHEN @reviewNotes IS NOT NULL THEN @reviewNotes ELSE GhiChuKiemDuyet END,
            NgayXuatBan = CASE WHEN @status = 'published' AND NgayXuatBan IS NULL THEN SYSDATETIME() ELSE NgayXuatBan END,
            NgayCapNhat = SYSDATETIME()
        WHERE ArticleId = @id
      `);

      // Nếu bài viết chưa có trong MSSQL (do tạo từ JSON DB trước đó), tự động UPSERT vào dbo.ARTICLES
      if (updateRes.rowsAffected[0] === 0) {
        const insertReq = new sql.Request(transaction);
        const slug = ((data.title || 'bai-viet').toLowerCase().replace(/[^a-z0-9]+/g, '-')) + '-' + numericId;
        insertReq.input('id', sql.Int, numericId);
        insertReq.input('title', sql.NVarChar, data.title || ('Bản thảo #' + numericId));
        insertReq.input('slug', sql.VarChar, slug.slice(0, 100));
        insertReq.input('categoryId', sql.Int, data.categoryId || 1);
        insertReq.input('authorId', sql.Int, data.authorId || 1);
        insertReq.input('summary', sql.NVarChar, data.summary || data.title || '');
        insertReq.input('content', sql.NVarChar, data.content || '');
        insertReq.input('image', sql.VarChar, safeUpdateImage || '/uploads/thumbs/art_3_cover.jpg');
        insertReq.input('status', sql.VarChar, data.status || 'draft');
        insertReq.input('isAiGenerated', sql.Bit, data.isAiGenerated ? 1 : 0);
        insertReq.input('aiPrompt', sql.NVarChar, data.aiPrompt || null);

        await insertReq.query(`
          SET IDENTITY_INSERT dbo.ARTICLES ON;
          INSERT INTO dbo.ARTICLES (ArticleId, TieuDe, Slug, CategoryId, MaTacGia, TomTat, NoiDung, HinhAnhDaiDien, TrangThai, IsAiGenerated, AiPrompt, NgayTao, NgayCapNhat)
          VALUES (@id, @title, @slug, @categoryId, @authorId, @summary, @content, @image, @status, @isAiGenerated, @aiPrompt, SYSDATETIME(), SYSDATETIME());
          SET IDENTITY_INSERT dbo.ARTICLES OFF;
        `);
      }

      let hanhDong = 'updated';
      let ghiChuAudit = `Cập nhật bài viết ID #${numericId}`;
      if (data.status === 'published') {
        hanhDong = 'published';
        ghiChuAudit = `Xuất bản bài viết ID #${numericId}`;
      } else if (data.status === 'approved') {
        hanhDong = 'approved';
        ghiChuAudit = `Duyệt bài viết ID #${numericId}${data.reviewNotes ? ': ' + data.reviewNotes : ''}`;
      } else if (data.status === 'requires_revision') {
        hanhDong = 'revision_requested';
        ghiChuAudit = `Trả bài & yêu cầu sửa ID #${numericId}${data.reviewNotes ? ': ' + data.reviewNotes : ''}`;
      } else if (data.status === 'pending_review') {
        hanhDong = 'submitted_for_review';
        ghiChuAudit = `Gửi bài chờ duyệt ID #${numericId}`;
      }

      // Đảm bảo ArticleId đã tồn tại an toàn trong dbo.ARTICLES, tránh lỗi FK_Audits_Articles
      const reqA = new sql.Request(transaction);
      reqA.input('entityId', sql.VarChar(64), String(numericId));
      reqA.input('userId', sql.Int, data.reviewerId || data.actorUserId || data.authorId || 1);
      reqA.input('hanhDong', sql.VarChar(60), hanhDong);
      reqA.input('afterJson', sql.NVarChar(sql.MAX), JSON.stringify({ note: ghiChuAudit.slice(0, 450) }));

      await reqA.query(`
        INSERT INTO dbo.AUDIT_LOGS (EntityType, EntityId, Action, ActorUserId, AfterJson, CreatedAt)
        VALUES ('article', @entityId, @hanhDong, @userId, @afterJson, SYSUTCDATETIME())
      `);

      await transaction.commit();
      return true;
    } catch (err) {
      await transaction.rollback();
      console.error("MSSQL Update Error:", err.message);
    }
  }

  const db = loadDB();
  const idx = db.articles.findIndex(a => a.id == id);
  if (idx !== -1) {
    Object.assign(db.articles[idx], data);
    saveDB(db);
  }
  return true;
}

async function deleteArticleFromDb(id) {
  if (isMssqlConnected() && getMssqlPool()) {
    const sql = require('mssql');
    const transaction = new sql.Transaction(getMssqlPool());
    try {
      await transaction.begin();
      const numericId = parseInt(id, 10);
      // Xóa mềm (Soft Delete) + ghi vết kiểm toán chuẩn Doanh nghiệp (không làm mất lịch sử)
      const reqD = new sql.Request(transaction);
      reqD.input('id', sql.Int, numericId);
      await reqD.query(`
        UPDATE dbo.ARTICLES
        SET DeletedAt = SYSUTCDATETIME(), TrangThai = 'archived', NgayCapNhat = SYSUTCDATETIME()
        WHERE ArticleId = @id
      `);

      const reqLog = new sql.Request(transaction);
      reqLog.input('entityId', sql.VarChar(64), String(numericId));
      reqLog.input('afterJson', sql.NVarChar(sql.MAX), JSON.stringify({ note: `Xóa mềm bài viết ID #${numericId}` }));
      await reqLog.query(`
        INSERT INTO dbo.AUDIT_LOGS (EntityType, EntityId, Action, AfterJson, CreatedAt)
        VALUES ('article', @entityId, 'deleted', @afterJson, SYSUTCDATETIME())
      `);

      await transaction.commit();
      return true;
    } catch (err) {
      await transaction.rollback();
      console.error("MSSQL Delete Failed:", err.message);
    }
  }

  const db = loadDB();
  const target = (db.articles || []).find(a => a.id == id);
  if (target) {
    target.deletedAt = new Date().toISOString();
    target.status = 'archived';
    saveDB(db);
  }
  return true;
}

async function restoreArticleInDb(id, targetStatus = 'draft') {
  const numericId = parseInt(id, 10);
  const allowedStatuses = new Set(['draft', 'pending_review', 'requires_revision', 'approved', 'published']);
  const safeStatus = allowedStatuses.has(String(targetStatus || '').toLowerCase())
    ? String(targetStatus).toLowerCase()
    : 'draft';

  if (isMssqlConnected() && getMssqlPool()) {
    if (!numericId || Number.isNaN(numericId)) return false;
    const transaction = new sql.Transaction(getMssqlPool());
    try {
      await transaction.begin();
      const reqR = new sql.Request(transaction);
      reqR.input('id', sql.Int, numericId);
      reqR.input('status', sql.VarChar(30), safeStatus);
      const restoreRes = await reqR.query(`
        UPDATE dbo.ARTICLES
        SET DeletedAt = NULL, TrangThai = @status, NgayCapNhat = SYSDATETIME()
        WHERE ArticleId = @id AND DeletedAt IS NOT NULL
      `);

      if (!restoreRes.rowsAffected || restoreRes.rowsAffected[0] === 0) {
        await transaction.rollback();
        return false;
      }

      const reqLog = new sql.Request(transaction);
      reqLog.input('entityId', sql.VarChar(64), String(numericId));
      reqLog.input('afterJson', sql.NVarChar(sql.MAX), JSON.stringify({
        note: `Khôi phục bài viết ID #${numericId} về trạng thái ${safeStatus}`,
        status: safeStatus
      }));
      await reqLog.query(`
        INSERT INTO dbo.AUDIT_LOGS (EntityType, EntityId, Action, AfterJson, CreatedAt)
        VALUES ('article', @entityId, 'restored', @afterJson, SYSUTCDATETIME())
      `);

      await transaction.commit();
      return true;
    } catch (err) {
      try { await transaction.rollback(); } catch {}
      console.error('MSSQL Restore Article Failed:', err.message);
      return false;
    }
  }

  const db = loadDB();
  const item = (db.articles || []).find(a => a.id == id && (a.deletedAt || a.DeletedAt));
  if (!item) return false;
  delete item.deletedAt;
  delete item.DeletedAt;
  item.status = safeStatus;
  item.updatedAt = new Date().toISOString();
  saveDB(db);
  return true;
}

async function purgeArticleFromDb(id) {
  const numericId = parseInt(id, 10);

  if (isMssqlConnected() && getMssqlPool()) {
    if (!numericId || Number.isNaN(numericId)) return false;
    const transaction = new sql.Transaction(getMssqlPool());
    try {
      await transaction.begin();

      const reqCheck = new sql.Request(transaction);
      reqCheck.input('id', sql.Int, numericId);
      const existing = await reqCheck.query(`
        SELECT ArticleId FROM dbo.ARTICLES WHERE ArticleId = @id AND DeletedAt IS NOT NULL
      `);
      if (!existing.recordset || existing.recordset.length === 0) {
        await transaction.rollback();
        return false;
      }

      const reqDeps = new sql.Request(transaction);
      reqDeps.input('id', sql.Int, numericId);
      await reqDeps.query(`
        DELETE FROM dbo.COMMENTS WHERE ArticleId = @id;
        DELETE FROM dbo.BOOKMARKS WHERE ArticleId = @id;
      `);

      const reqDel = new sql.Request(transaction);
      reqDel.input('id', sql.Int, numericId);
      const delRes = await reqDel.query(`
        DELETE FROM dbo.ARTICLES WHERE ArticleId = @id AND DeletedAt IS NOT NULL
      `);

      if (!delRes.rowsAffected || delRes.rowsAffected[0] === 0) {
        await transaction.rollback();
        return false;
      }

      const reqLog = new sql.Request(transaction);
      reqLog.input('entityId', sql.VarChar(64), String(numericId));
      reqLog.input('afterJson', sql.NVarChar(sql.MAX), JSON.stringify({
        note: `Xóa vĩnh viễn bài viết ID #${numericId}`
      }));
      await reqLog.query(`
        INSERT INTO dbo.AUDIT_LOGS (EntityType, EntityId, Action, AfterJson, CreatedAt)
        VALUES ('article', @entityId, 'purged', @afterJson, SYSUTCDATETIME())
      `);

      await transaction.commit();
      return true;
    } catch (err) {
      try { await transaction.rollback(); } catch {}
      console.error('MSSQL Purge Article Failed:', err.message);
      return false;
    }
  }

  const db = loadDB();
  const list = db.articles || [];
  const target = list.find(a => a.id == id && (a.deletedAt || a.DeletedAt));
  if (!target) return false;
  db.articles = list.filter(a => a.id != id);
  saveDB(db);
  return true;
}

// =========================================================================

// 11. ARTICLE REACTIONS (dbo.ARTICLES LuotThich, LuotVoTay)
// =========================================================================
async function incrementArticleReactionInDb(id, type) {
  let updatedMssql = false;
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, id);
      if (type === 'clap') {
        await req.query("UPDATE dbo.ARTICLES SET LuotVoTay = COALESCE(LuotVoTay, 0) + 1 WHERE ArticleId = @id");
      } else if (type === 'like') {
        await req.query("UPDATE dbo.ARTICLES SET LuotThich = COALESCE(LuotThich, 0) + 1 WHERE ArticleId = @id");
      } else if (type === 'view') {
        await req.query("UPDATE dbo.ARTICLES SET LuotXem = COALESCE(LuotXem, 0) + 1 WHERE ArticleId = @id");
      }
      updatedMssql = true;
    } catch (err) {
      console.error("MSSQL Increment Reaction Error:", err.message);
    }
  }

  // Luôn cập nhật đồng bộ vào database.json để đảm bảo thời gian thực cả khi offline/fallback
  try {
    const db = loadDB();
    const art = (db.articles || []).find(a => String(a.id) === String(id));
    if (art) {
      if (type === 'view') {
        art.viewsCount = (art.viewsCount || art.LuotXem || 0) + 1;
        art.LuotXem = art.viewsCount;
      } else if (type === 'like') {
        art.likesCount = (art.likesCount || art.LuotThich || 0) + 1;
        art.LuotThich = art.likesCount;
      } else if (type === 'clap') {
        art.clapsCount = (art.clapsCount || art.LuotVoTay || 0) + 1;
        art.LuotVoTay = art.clapsCount;
      }
      saveDB(db);
      return true;
    }
  } catch (err) {
    console.error("JSON DB Increment Reaction Error:", err.message);
  }

  return updatedMssql;
}

// =========================================================================
// 12. COMMENTS (dbo.COMMENTS)
// =========================================================================
async function getCommentsFromDb(articleId) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      let query = `
        SELECT 
          CommentId as id, 
          ArticleId as articleId, 
          ArticleId as article_id, 
          UserId as userId, 
          HoTen as author, 
          HoTen as author_name, 
          Email as email, 
          ChucVu as unit, 
          NoiDung as content, 
          TrangThai as status, 
          NgayTao as createdAt 
        FROM dbo.COMMENTS
      `;
      if (articleId) {
        query += " WHERE ArticleId = @articleId";
        req.input('articleId', sql.Int, parseInt(articleId));
      }
      query += " ORDER BY NgayTao DESC";
      const result = await req.query(query);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL Get Comments Error:", err.message);
    }
  }
  const db = loadDB();
  let comments = db.comments || [];
  if (articleId) {
    comments = comments.filter(c => String(c.articleId || c.article_id) === String(articleId));
  }
  return comments;
}

async function insertCommentToDb(data) {
  const artId = parseInt(data.articleId || data.article_id || data.ArticleId);
  const hoTen = data.author || data.author_name || data.hoTen || data.HoTen || 'Đoàn viên Công đoàn';
  const unit = data.unit || data.chucVu || data.ChucVu || 'Trường ĐH Thủ Dầu Một';
  const content = data.content || data.noiDung || data.NoiDung;
  const email = data.email || null;
  const userId = data.userId || null;
  const status = data.status || 'approved';

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('articleId', sql.Int, artId);
      req.input('userId', sql.Int, userId);
      req.input('hoTen', sql.NVarChar, hoTen);
      req.input('email', sql.VarChar, email);
      req.input('chucVu', sql.NVarChar, unit);
      req.input('noiDung', sql.NVarChar, content);
      req.input('trangThai', sql.VarChar, status);
      const result = await req.query(`
        INSERT INTO dbo.COMMENTS (ArticleId, UserId, HoTen, Email, ChucVu, NoiDung, TrangThai, NgayTao)
        OUTPUT 
          INSERTED.CommentId as id, 
          INSERTED.ArticleId as articleId, 
          INSERTED.ArticleId as article_id, 
          INSERTED.HoTen as author, 
          INSERTED.HoTen as author_name, 
          INSERTED.ChucVu as unit, 
          INSERTED.NoiDung as content, 
          INSERTED.TrangThai as status, 
          INSERTED.NgayTao as createdAt
        VALUES (@articleId, @userId, @hoTen, @email, @chucVu, @noiDung, @trangThai, SYSDATETIME())
      `);
      return result.recordset[0];
    } catch (err) {
      console.error("MSSQL Insert Comment Error:", err.message);
    }
  }
  const db = loadDB();
  if (!db.comments) db.comments = [];
  const newComment = {
    id: Date.now(),
    articleId: artId,
    article_id: artId,
    author: hoTen,
    author_name: hoTen,
    unit: unit,
    content: content,
    status: status,
    createdAt: new Date().toISOString()
  };
  db.comments.unshift(newComment);
  saveDB(db);
  return newComment;
}

async function deleteCommentFromDb(id) {
  const idNum = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, idNum);
      await req.query("DELETE FROM dbo.COMMENTS WHERE CommentId = @id");
      return true;
    } catch (err) {
      console.error("MSSQL Delete Comment Error:", err.message);
    }
  }
  const db = loadDB();
  db.comments = (db.comments || []).filter(c => (c.id || c.CommentId) !== idNum);
  saveDB(db);
  return true;
}

async function getArticleStatsFromDb() {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const res = await getMssqlPool().request().query(`
        SELECT 
          COUNT(*) AS totalArticles,
          COALESCE(SUM(CAST(COALESCE(LuotXem, 0) AS BIGINT)), 0) AS totalViews,
          COALESCE(SUM(CAST(COALESCE(LuotThich, 0) AS BIGINT)), 0) AS totalLikes,
          COALESCE(SUM(CAST(COALESCE(LuotVoTay, 0) AS BIGINT)), 0) AS totalClaps,
          COUNT(CASE WHEN TrangThai = 'published' THEN 1 END) AS publishedCount,
          COUNT(CASE WHEN TrangThai = 'draft' THEN 1 END) AS draftCount,
          COUNT(CASE WHEN TrangThai IN ('pending_review', 'pending') THEN 1 END) AS pendingCount,
          COUNT(CASE WHEN TrangThai = 'approved' THEN 1 END) AS approvedCount,
          COUNT(CASE WHEN TrangThai = 'requires_revision' THEN 1 END) AS revisionCount
        FROM dbo.ARTICLES
        WHERE DeletedAt IS NULL
      `);
      return res.recordset[0];
    } catch (err) {
      console.error('MSSQL Stats Query Error:', err.message);
    }
  }
  return null;
}


// =========================================================================

module.exports = {
  getArticlesFromDb,
  getArticleByIdFromDb,
  insertArticleToDb,
  updateArticleInDb,
  deleteArticleFromDb,
  restoreArticleInDb,
  purgeArticleFromDb,
  incrementArticleReactionInDb,
  getCommentsFromDb,
  insertCommentToDb,
  deleteCommentFromDb,
  getArticleStatsFromDb
};
