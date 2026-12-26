const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { loadDB, saveDB } = require('../db');
const { isMssqlConnected, getMssqlPool } = require('./connection');

// 7. USERS & AUTHENTICATION & BOOKMARKS (dbo.USERS, dbo.BOOKMARKS)
// =========================================================================
async function getUsersFromDb() {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const result = await getMssqlPool().request().query(`
        SELECT UserId AS id, HoTen AS name, HoTen AS ho_ten, Email AS email, 
               VaiTro AS role, AvatarUrl AS avatar, SoDienThoai AS phone,
               DonVi AS unit, ChucVu AS position, Bio AS bio, GoogleId AS google_id,
               TrangThai AS active, TrangThai AS is_active,
               LastLoginAt AS last_login, NgayTao AS created_at
        FROM dbo.USERS
        ORDER BY UserId ASC
      `);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL Users Error:", err.message);
    }
  }
  return loadDB().users || [];
}

async function getUserByEmailFromDb(email) {
  const normEmail = (email || '').trim().toLowerCase();
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('email', sql.VarChar, normEmail);
      const result = await req.query(`
        SELECT UserId AS id, MaNhanSu AS cadreId, Email AS email, PasswordHash AS password,
               HoTen AS ho_ten, VaiTro AS role, AvatarUrl AS avatar, SoDienThoai AS phone,
               DonVi AS unit, ChucVu AS position, Bio AS bio, GoogleId AS google_id,
               LastLoginAt AS last_login, NgayTao AS created_at
        FROM dbo.USERS
        WHERE LOWER(Email) = LOWER(@email) AND TrangThai = 1
      `);
      if (result.recordset && result.recordset.length > 0) {
        return result.recordset[0];
      }
    } catch (err) {
      console.error("MSSQL getUserByEmail Error:", err.message);
    }
  }
  const db = loadDB();
  return (db.users || []).find(u => (u.email || '').toLowerCase() === normEmail) || null;
}

async function getUserByIdFromDb(userId) {
  const idNum = parseInt(userId);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('userId', sql.Int, idNum);
      const result = await req.query(`
        SELECT UserId AS id, MaNhanSu AS cadreId, Email AS email, PasswordHash AS password,
               HoTen AS ho_ten, VaiTro AS role, AvatarUrl AS avatar, SoDienThoai AS phone,
               DonVi AS unit, ChucVu AS position, Bio AS bio, GoogleId AS google_id,
               LastLoginAt AS last_login, NgayTao AS created_at
        FROM dbo.USERS
        WHERE UserId = @userId AND TrangThai = 1
      `);
      if (result.recordset && result.recordset.length > 0) {
        return result.recordset[0];
      }
    } catch (err) {
      console.error("MSSQL getUserById Error:", err.message);
    }
  }
  const db = loadDB();
  return (db.users || []).find(u => u.id === idNum) || null;
}

async function createUserInDb(data) {
  const normEmail = (data.email || '').trim().toLowerCase();
  const passwordHash = data.password || bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
  let newId = Date.now();
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('email', sql.VarChar, normEmail);
      req.input('pwd', sql.VarChar, passwordHash);
      req.input('hoten', sql.NVarChar, data.ho_ten || data.name || 'Đoàn viên TDMU');
      req.input('role', sql.VarChar, data.role || 'Member');
      req.input('avatar', sql.VarChar, data.avatar || '/images/default-avatar.svg');
      req.input('phone', sql.NVarChar, data.phone || data.so_dien_thoai || null);
      req.input('unit', sql.NVarChar, data.unit || data.don_vi || 'Đại học Thủ Dầu Một');
      req.input('pos', sql.NVarChar, data.position || data.chuc_vu || 'Đoàn viên công đoàn');
      req.input('bio', sql.NVarChar, data.bio || null);
      req.input('gid', sql.VarChar, data.google_id || null);

      const res = await req.query(`
        INSERT INTO dbo.USERS (Email, PasswordHash, HoTen, VaiTro, AvatarUrl, SoDienThoai, DonVi, ChucVu, Bio, GoogleId, TrangThai, NgayTao)
        OUTPUT INSERTED.UserId
        VALUES (@email, @pwd, @hoten, @role, @avatar, @phone, @unit, @pos, @bio, @gid, 1, SYSDATETIME())
      `);
      if (res.recordset && res.recordset.length > 0) {
        newId = res.recordset[0].UserId;
      }
    } catch (err) {
      console.error("MSSQL createUser Error:", err.message);
    }
  }

  // Sync to JSON db
  const db = loadDB();
  db.users = db.users || [];
  const existingIdx = db.users.findIndex(u => (u.email || '').toLowerCase() === normEmail);
  const userObj = {
    id: newId,
    ho_ten: data.ho_ten || data.name || 'Đoàn viên TDMU',
    email: normEmail,
    role: data.role || 'Member',
    unit: data.unit || data.don_vi || 'Đại học Thủ Dầu Một',
    phone: data.phone || data.so_dien_thoai || '',
    avatar: data.avatar || '/images/default-avatar.svg',
    position: data.position || 'Đoàn viên công đoàn',
    bio: data.bio || '',
    google_id: data.google_id || null,
    password: passwordHash,
    created_at: new Date().toISOString()
  };
  if (existingIdx >= 0) {
    db.users[existingIdx] = { ...db.users[existingIdx], ...userObj };
  } else {
    db.users.push(userObj);
  }
  saveDB(db);
  return userObj;
}

async function updateUserProfileInDb(userId, data) {
  const idNum = parseInt(userId);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('userId', sql.Int, idNum);
      req.input('hoten', sql.NVarChar, data.ho_ten || null);
      req.input('phone', sql.NVarChar, data.phone || null);
      req.input('unit', sql.NVarChar, data.unit || null);
      req.input('pos', sql.NVarChar, data.position || null);
      req.input('bio', sql.NVarChar, data.bio || null);
      req.input('avatar', sql.VarChar, data.avatar || null);

      await req.query(`
        UPDATE dbo.USERS
        SET HoTen = COALESCE(@hoten, HoTen),
            SoDienThoai = COALESCE(@phone, SoDienThoai),
            DonVi = COALESCE(@unit, DonVi),
            ChucVu = COALESCE(@pos, ChucVu),
            Bio = COALESCE(@bio, Bio),
            AvatarUrl = COALESCE(@avatar, AvatarUrl)
        WHERE UserId = @userId
      `);
    } catch (err) {
      console.error("MSSQL updateUserProfile Error:", err.message);
    }
  }

  // Update in JSON db
  const db = loadDB();
  const u = (db.users || []).find(x => x.id === idNum || (data.email && (x.email || '').toLowerCase() === data.email.toLowerCase()));
  if (u) {
    if (data.ho_ten) u.ho_ten = data.ho_ten;
    if (data.phone) u.phone = data.phone;
    if (data.unit) u.unit = data.unit;
    if (data.position) u.position = data.position;
    if (data.bio) u.bio = data.bio;
    if (data.avatar) u.avatar = data.avatar;
    saveDB(db);
  }
}

async function updateUserPasswordInDb(userId, newPassword) {
  const idNum = parseInt(userId);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('userId', sql.Int, idNum);
      req.input('pwd', sql.VarChar, newPassword);
      await req.query(`
        UPDATE dbo.USERS SET PasswordHash = @pwd WHERE UserId = @userId
      `);
    } catch (err) {
      console.error("MSSQL updateUserPassword Error:", err.message);
    }
  }

  const db = loadDB();
  const u = (db.users || []).find(x => x.id === idNum);
  if (u) {
    u.password = newPassword;
    saveDB(db);
  }
}

async function updateUserLastLoginInDb(userId) {
  const idNum = parseInt(userId);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('userId', sql.Int, idNum);
      await req.query(`UPDATE dbo.USERS SET LastLoginAt = SYSDATETIME() WHERE UserId = @userId`);
    } catch {
      // non-critical
    }
  }
}

async function getBookmarksFromDb(userId, email) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('userId', sql.Int, parseInt(userId) || 0);
      req.input('email', sql.VarChar, (email || '').toLowerCase());
      const result = await req.query(`
        SELECT b.BookmarkId AS bookmark_id, b.ArticleId AS article_id, b.ArticleId AS id,
               COALESCE(a.TieuDe, b.TieuDe, N'Bài viết đã lưu') AS title,
               COALESCE(a.HinhAnhDaiDien, b.Thumbnail, '/uploads/thumbs/art_3_cover.jpg') AS thumbnail,
               COALESCE(a.TomTat, b.GhiChu, N'') AS excerpt,
               CONVERT(VARCHAR(19), b.NgayLuu, 120) AS saved_at
        FROM dbo.BOOKMARKS b
        LEFT JOIN dbo.ARTICLES a ON a.ArticleId = b.ArticleId AND a.DeletedAt IS NULL
        WHERE (b.UserId = @userId OR LOWER(b.Email) = LOWER(@email))
        ORDER BY b.NgayLuu DESC
      `);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL getBookmarks Error:", err.message);
    }
  }
  return [];
}

async function insertBookmarkToDb({ userId, email, articleId, tieuDe, thumbnail, ghiChu }) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('userId', sql.Int, parseInt(userId) || null);
      req.input('email', sql.VarChar, (email || '').toLowerCase());
      req.input('artId', sql.Int, parseInt(articleId));
      req.input('title', sql.NVarChar, tieuDe || 'Bài viết');
      req.input('thumb', sql.VarChar, thumbnail || null);
      req.input('note', sql.NVarChar, ghiChu || null);

      await req.query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.BOOKMARKS WHERE (UserId = @userId OR LOWER(Email) = LOWER(@email)) AND ArticleId = @artId)
        BEGIN
          INSERT INTO dbo.BOOKMARKS (UserId, Email, ArticleId, TieuDe, Thumbnail, GhiChu, NgayLuu)
          VALUES (@userId, @email, @artId, @title, @thumb, @note, SYSDATETIME())
        END
      `);
      return true;
    } catch (err) {
      console.error("MSSQL insertBookmark Error:", err.message);
    }
  }
  return false;
}

async function deleteBookmarkFromDb(userId, email, articleId) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('userId', sql.Int, parseInt(userId) || 0);
      req.input('email', sql.VarChar, (email || '').toLowerCase());
      req.input('artId', sql.Int, parseInt(articleId));

      await req.query(`
        DELETE FROM dbo.BOOKMARKS
        WHERE (UserId = @userId OR LOWER(Email) = LOWER(@email)) AND ArticleId = @artId
      `);
      return true;
    } catch (err) {
      console.error("MSSQL deleteBookmark Error:", err.message);
    }
  }
  return false;
}

async function getUserActivityFromDb(email, userId) {
  const normEmail = (email || '').trim().toLowerCase();
  const idNum = parseInt(userId) || 0;
  const result = {
    bookmarks: [],
    feedback: [],
    articles: []
  };

  if (isMssqlConnected() && getMssqlPool()) {
    const sql = require('mssql');
    const pool = getMssqlPool();

    const bmPromise = (async () => {
      try {
        const bmReq = pool.request();
        bmReq.input('userId', sql.Int, idNum);
        bmReq.input('email', sql.VarChar, normEmail);
        const bmRes = await bmReq.query(`
          SELECT b.BookmarkId AS bookmark_id, b.ArticleId AS article_id, b.ArticleId AS id,
                 COALESCE(a.TieuDe, b.TieuDe, N'Bài viết đã lưu') AS title,
                 COALESCE(a.HinhAnhDaiDien, b.Thumbnail, '/images/logo_cong_doan.png') AS thumbnail,
                 COALESCE(a.TomTat, b.GhiChu, N'') AS excerpt,
                 CONVERT(VARCHAR(19), b.NgayLuu, 120) AS saved_at
          FROM dbo.BOOKMARKS b
          LEFT JOIN dbo.ARTICLES a ON a.ArticleId = b.ArticleId AND a.DeletedAt IS NULL
          WHERE (b.UserId = @userId OR LOWER(b.Email) = LOWER(@email))
          ORDER BY b.NgayLuu DESC
        `);
        result.bookmarks = bmRes.recordset || [];
      } catch (bmErr) {
        console.warn("MSSQL getUserActivity bookmarks warning:", bmErr.message);
      }
    })();

    const fbPromise = (async () => {
      try {
        const fbReq = pool.request();
        fbReq.input('userId', sql.Int, idNum);
        fbReq.input('email', sql.VarChar, normEmail);
        const fbRes = await fbReq.query(`
          SELECT FeedbackId AS id, ChuDe AS topic, TieuDe AS title, NoiDung AS content,
                 CASE WHEN TrangThai = 'resolved' OR TraLoi IS NOT NULL THEN N'Đã phản hồi' ELSE N'Chờ tiếp nhận' END AS status,
                 CAST(COALESCE(IsAnonymous, 0) AS BIT) AS is_anonymous,
                 TraLoi AS reply, TraLoi AS response, CONVERT(VARCHAR(19), NgayGui, 120) AS created_at
          FROM dbo.INBOX_FEEDBACK
          WHERE (SubmittedByUserId = @userId OR LOWER(Email) = LOWER(@email))
          ORDER BY FeedbackId DESC
        `);
        result.feedback = fbRes.recordset || [];
      } catch (fbErr) {
        console.warn("MSSQL getUserActivity feedback warning:", fbErr.message);
      }
    })();

    const artPromise = (async () => {
      try {
        const artReq = pool.request();
        artReq.input('userId', sql.Int, idNum);
        const artRes = await artReq.query(`
          SELECT ArticleId AS id, TieuDe AS title, HinhAnhDaiDien AS thumbnail,
                 TrangThai AS status, LuotXem AS views, CONVERT(VARCHAR(19), NgayTao, 120) AS created_at
          FROM dbo.ARTICLES
          WHERE MaTacGia = @userId AND DeletedAt IS NULL
          ORDER BY NgayTao DESC
        `);
        result.articles = artRes.recordset || [];
      } catch (artErr) {
        console.warn("MSSQL getUserActivity articles warning:", artErr.message);
      }
    })();

    await Promise.all([bmPromise, fbPromise, artPromise]);
  }

  return result;
}


module.exports = {
  getUsersFromDb,
  getUserByEmailFromDb,
  getUserByIdFromDb,
  createUserInDb,
  updateUserProfileInDb,
  updateUserPasswordInDb,
  updateUserLastLoginInDb,
  getBookmarksFromDb,
  insertBookmarkToDb,
  deleteBookmarkFromDb,
  getUserActivityFromDb
};
