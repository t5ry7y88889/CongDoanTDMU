const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const {
  optionalAuth,
  normalizeRole,
  requireAdmin,
  requireStaff,
  hashPassword
} = require('../middleware/auth.middleware');
const { writeAuditLog } = require('../services/auditLog.service');
const {
  getOrgDataFromDb,
  getMonthlyReportsFromDb,
  getCategoriesFromDb,
  getUsersFromDb,
  insertCadreToDb,
  updateCadreInDb,
  deleteCadreFromDb,
  updateUnionBranchInDb,
  insertUnionBranchToDb,
  deleteUnionBranchFromDb,
  insertBoardToDb,
  updateBoardInDb,
  deleteBoardFromDb,
  getNavigationMenusFromDb,
  insertNavigationMenuToDb,
  updateNavigationMenuInDb,
  deleteNavigationMenuFromDb
} = require('../mssql_db');

// =========================================================================
// DYNAMIC NAVIGATION MENU API (ÁNH XẠ TRỰC TIẾP TỪ CSDL MSSQL LÊN MENU)
// =========================================================================
router.get(['/navigation-menu', '/menu-tree', '/nav-menu'], async (req, res) => {
  try {
    const org = await getOrgDataFromDb();
    const categories = await getCategoriesFromDb();
    
    // 1. Ánh xạ dbo.ORGANIZATIONS -> Dropdown "Cơ Cấu Tổ Chức"
    const orgChildren = (org.boards || []).map(b => {
      let slug = 'ban-thuong-vu';
      const name = b.name || '';
      if (name.includes('Thường vụ')) slug = 'ban-thuong-vu';
      else if (name.includes('Chấp hành')) slug = 'ban-chap-hanh';
      else if (name.includes('Kiểm tra')) slug = 'uy-ban-kiem-tra';
      else if (name.includes('Nữ công')) slug = 'ban-nu-cong';
      else if (name.includes('Tuyên giáo')) slug = 'ban-tuyen-giao';
      return {
        id: b.id,
        title: b.name,
        slug: slug,
        url: `co-cau-to-chuc.html?tab=${slug}`,
        badge: b.tenure || 'Nhiệm kỳ 2023 - 2028',
        sourceTable: 'dbo.ORGANIZATIONS'
      };
    });

    // Bổ sung mục 16 Tổ công đoàn cơ sở (từ dbo.UNION_BRANCHES)
    const totalUnits = (org.units || []).length || 16;
    orgChildren.push({
      id: 'units',
      title: `${totalUnits} Tổ công đoàn cơ sở`,
      slug: '16-to-cong-doan',
      url: 'co-cau-to-chuc.html?tab=16-to-cong-doan',
      badge: `${totalUnits} Tổ`,
      sourceTable: 'dbo.UNION_BRANCHES'
    });

    // 2. Ánh xạ dbo.CATEGORIES -> Dropdown "Tin Tức"
    const newsChildren = [
      { id: 0, title: 'Tất cả tin tức', url: 'tin-tuc.html', slug: 'all', sourceTable: 'dbo.ARTICLES' },
      ...(categories || []).map(c => ({
        id: c.id,
        title: c.name,
        slug: c.slug,
        url: `tin-tuc.html?category=${encodeURIComponent(c.slug || c.name)}`,
        sourceTable: 'dbo.CATEGORIES'
      }))
    ];

    // 3. Toàn bộ cây menu phân cấp động
    const menuTree = [
      { id: 'home', title: 'Trang Chủ', url: 'index.html', hasChildren: false },
      { id: 'gioi-thieu', title: 'Giới Thiệu', url: 'gioi-thieu.html', hasChildren: false },
      { 
        id: 'co-cau-to-chuc', 
        title: 'Cơ Cấu Tổ Chức', 
        url: 'co-cau-to-chuc.html', 
        hasChildren: true,
        sourceTable: 'dbo.ORGANIZATIONS & dbo.UNION_BRANCHES',
        children: orgChildren
      },
      { 
        id: 'tin-tuc', 
        title: 'Tin Tức', 
        url: 'tin-tuc.html', 
        hasChildren: true,
        sourceTable: 'dbo.CATEGORIES',
        children: newsChildren
      },
      { id: 'phuc-loi', title: 'Phúc Lợi Đoàn Viên', url: 'phuc-loi-doan-vien.html', hasChildren: false, sourceTable: 'dbo.WELFARE_PROGRAMS' },
      { 
        id: 'van-ban', 
        title: 'Văn Bản', 
        url: 'van-ban.html', 
        hasChildren: true,
        sourceTable: 'dbo.DOCUMENTS',
        children: [
          { title: 'Công văn tuyên truyền', url: 'van-ban.html#tuyen-truyen' },
          { title: 'Kế hoạch hoạt động', url: 'van-ban.html#ke-hoach' },
          { title: 'Văn bản luật', url: 'van-ban.html#luat' },
          { title: 'Quyết định', url: 'van-ban.html#quyet-dinh' }
        ]
      },
      { id: 'bieu-mau', title: 'Biểu Mẫu', url: 'bieu-mau.html', hasChildren: false, sourceTable: 'dbo.TEMPLATES' },
      { id: 'lien-he', title: 'Liên Hệ', url: 'lien-he.html', hasChildren: false, sourceTable: 'dbo.INBOX_FEEDBACK' }
    ];

    res.json({
      success: true,
      message: 'Nạp danh mục Menu động từ CSDL MSSQL thành công',
      database: 'TDMU_TradeUnion_DB',
      data: menuTree
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Lỗi nạp menu động: ' + err.message });
  }
});

function canViewOrgPii(req) {
  if (!req.user) return false;
  const role = normalizeRole(req.user.role);
  return role === 'admin' || role === 'editor';
}

function computeTotalMembersFromReports(reports, units) {
  if (Array.isArray(reports) && reports.length > 0) {
    const latestByUnit = new Map();
    for (const r of reports) {
      const unitId = r.unit_id ?? r.MaToCongDoan;
      if (unitId == null) continue;
      const year = parseInt(r.year ?? r.NamBaoCao, 10) || 0;
      const month = parseInt(r.month ?? r.ThangBaoCao, 10) || 0;
      const id = parseInt(r.id ?? r.ReportId, 10) || 0;
      const score = year * 1000000 + month * 10000 + id;
      const prev = latestByUnit.get(unitId);
      if (!prev || score > prev.score) {
        latestByUnit.set(unitId, {
          score,
          members: parseInt(r.total_members ?? r.TongSoDoanVien, 10) || 0
        });
      }
    }
    let sum = 0;
    for (const entry of latestByUnit.values()) {
      sum += entry.members;
    }
    if (sum > 0) return sum;
  }

  const unitSum = (units || []).reduce((acc, u) => acc + (parseInt(u.TongDoanVien || u.members, 10) || 0), 0);
  return unitSum > 0 ? unitSum : 700;
}

// =========================================================================
// ORGANIZATION, CADRES, CATEGORIES & USERS API (MSSQL 3NF + FALLBACK)
// =========================================================================
router.get('/org-full-tree', optionalAuth, async (req, res) => {
  try {
    const includePii = canViewOrgPii(req);
    const [orgData, monthlyReports] = await Promise.all([
      getOrgDataFromDb({ includePii }),
      getMonthlyReportsFromDb().catch(() => [])
    ]);
    const toChuc = orgData.boards || [];
    const toCongDoan = orgData.units || [];
    const nhanSu = orgData.cadres || [];

    const stats = {
      total_members: computeTotalMembersFromReports(monthlyReports, toCongDoan),
      total_units: toCongDoan.length,
      total_boards: toChuc.length,
      total_cadres: nhanSu.length
    };

    res.json({
      success: true,
      data: {
        boards: toChuc,
        units: toCongDoan,
        cadres: nhanSu,
        stats
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Lỗi nạp cây tổ chức: ' + err.message });
  }
});

router.get('/to-chuc', async (req, res) => {
  const org = await getOrgDataFromDb();
  res.json({ success: true, data: org.boards || [] });
});

router.get('/organizations', async (req, res) => {
  const org = await getOrgDataFromDb();
  res.json({ success: true, data: org.boards || [] });
});

router.get('/to-cong-doan', optionalAuth, async (req, res) => {
  const org = await getOrgDataFromDb({ includePii: canViewOrgPii(req) });
  res.json({ success: true, data: org.units || [] });
});

router.get('/union-branches', optionalAuth, async (req, res) => {
  const org = await getOrgDataFromDb({ includePii: canViewOrgPii(req) });
  res.json({ success: true, data: org.units || [] });
});

router.get('/nhan-su', optionalAuth, async (req, res) => {
  const org = await getOrgDataFromDb({ includePii: canViewOrgPii(req) });
  res.json({ success: true, data: org.cadres || [] });
});

router.get('/members', optionalAuth, async (req, res) => {
  const org = await getOrgDataFromDb({ includePii: canViewOrgPii(req) });
  res.json({ success: true, data: org.cadres || [] });
});

// CRUD CẬP NHẬT THÔNG TIN CƠ CẤU TỔ CHỨC & CÁN BỘ
router.post(['/members', '/cadres', '/nhan-su'], requireStaff, async (req, res) => {
  try {
    const saved = await insertCadreToDb(req.body);
    res.status(201).json({ success: true, message: 'Đã thêm nhân sự vào cơ cấu tổ chức thành công!', data: saved });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put(['/members/:id', '/cadres/:id', '/nhan-su/:id'], requireStaff, async (req, res) => {
  try {
    const updated = await updateCadreInDb(req.params.id, req.body);
    res.json({ success: true, message: 'Đã cập nhật thông tin cán bộ thành công!', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete(['/members/:id', '/cadres/:id', '/nhan-su/:id'], requireStaff, async (req, res) => {
  try {
    await deleteCadreFromDb(req.params.id);
    res.json({ success: true, message: 'Đã xóa cán bộ khỏi cơ cấu tổ chức thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put(['/to-cong-doan/:id', '/union-branches/:id'], requireStaff, async (req, res) => {
  try {
    const updated = await updateUnionBranchInDb(req.params.id, req.body);
    res.json({ success: true, message: 'Đã cập nhật thông tin Tổ Công đoàn thành công!', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/trade-unions', optionalAuth, async (req, res) => {
  const org = await getOrgDataFromDb({ includePii: canViewOrgPii(req) });
  res.json({ success: true, data: org.units || [] });
});

router.get('/users', requireAdmin, async (req, res) => {
  try {
    const list = await getUsersFromDb();
    const safeList = (list || []).map(({ password: _password, PasswordHash: _PasswordHash, ...rest }) => rest);
    res.json({ success: true, data: safeList });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const ALLOWED_USER_ROLES = new Set(['admin', 'editor', 'contributor', 'member']);

function isUserActiveRecord(u) {
  if (!u || typeof u !== 'object') return false;
  const raw = u.active !== undefined ? u.active : (u.is_active !== undefined ? u.is_active : u.TrangThai);
  if (raw === undefined || raw === null) return true;
  if (typeof raw === 'boolean') return raw;
  return Number(raw) !== 0;
}

function generateTemporaryPassword() {
  return `Tdmu@${crypto.randomBytes(6).toString('base64url')}`;
}

function formatRoleDisplay(role) {
  const clean = normalizeRole(role);
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

async function getUserGovernanceContext(targetId) {
  const users = (await getUsersFromDb()) || [];
  const numericId = Number(targetId);
  const target = users.find((u) => Number(u.id) === numericId) || null;
  const activeAdmins = users.filter(
    (u) => normalizeRole(u.role) === 'admin' && isUserActiveRecord(u)
  ).length;
  return { users, target, activeAdmins };
}

// CẬP NHẬT PHÂN QUYỀN VAI TRÒ CÁN BỘ (ADMIN / EDITOR / CONTRIBUTOR / MEMBER)
router.put('/users/:id/role', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID tài khoản không hợp lệ.' });
    }
    if (Number(id) === Number(req.user?.id)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.'
      });
    }

    const { role } = req.body || {};
    if (!role || typeof role !== 'string') {
      return res.status(400).json({ success: false, message: 'Vui lòng cung cấp vai trò cần cấp quyền!' });
    }

    const lowerRole = String(role).trim().toLowerCase();
    if (!ALLOWED_USER_ROLES.has(lowerRole)) {
      return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ.' });
    }
    const normalizedRole = formatRoleDisplay(lowerRole);

    const { target, activeAdmins } = await getUserGovernanceContext(id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản cần phân quyền.' });
    }

    if (
      normalizeRole(target.role) === 'admin' &&
      isUserActiveRecord(target) &&
      normalizeRole(normalizedRole) !== 'admin' &&
      activeAdmins <= 1
    ) {
      return res.status(400).json({
        success: false,
        message: 'Hệ thống phải có ít nhất 1 Quản trị viên đang hoạt động.'
      });
    }

    // 1. Cập nhật trực tiếp vào Microsoft SQL Server dbo.USERS
    const { getMssqlPool } = require('../mssql_db');
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      try {
        const sql = require('mssql');
        const reqSql = pool.request();
        reqSql.input('id', sql.Int, id);
        reqSql.input('role', sql.NVarChar, normalizedRole);
        await reqSql.query('UPDATE dbo.USERS SET VaiTro = @role WHERE UserId = @id');
      } catch (sqlErr) {
        console.error('Lỗi cập nhật vai trò MSSQL:', sqlErr.message);
      }
    }

    // 2. Cập nhật tệp JSON backup
    const { loadDB, saveDB } = require('../db');
    const db = loadDB();
    if (db.users) {
      const u = db.users.find((x) => Number(x.id) === id);
      if (u) {
        u.role = normalizedRole;
        saveDB(db);
      }
    }

    writeAuditLog({
      entityType: 'user',
      entityId: id,
      action: 'change_role',
      actorUser: req.user,
      ipAddress: req.ip,
      beforeData: { role: target.role, email: target.email, fullName: target.ho_ten || target.name },
      afterData: { role: normalizedRole, email: target.email, fullName: target.ho_ten || target.name }
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Cập nhật phân quyền thành công! Vai trò mới: ${normalizedRole}`,
      data: { id, role: normalizedRole }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// BẬT / TẮT (KÍCH HOẠT HOẶC KHÓA) TÀI KHOẢN CÁN BỘ (KHÔNG XÓA DỮ LIỆU)
router.put('/users/:id/status', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID tài khoản không hợp lệ.' });
    }
    if (Number(id) === Number(req.user?.id)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự khóa tài khoản đang đăng nhập.'
      });
    }

    const { active, is_active } = req.body || {};
    const rawFlag = active !== undefined ? active : (is_active !== undefined ? is_active : 1);
    const newStatus = (rawFlag === true || rawFlag === 1 || rawFlag === '1' || rawFlag === 'true') ? 1 : 0;

    const { target, activeAdmins } = await getUserGovernanceContext(id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }

    if (
      newStatus === 0 &&
      normalizeRole(target.role) === 'admin' &&
      isUserActiveRecord(target) &&
      activeAdmins <= 1
    ) {
      return res.status(400).json({
        success: false,
        message: 'Hệ thống phải có ít nhất 1 Quản trị viên đang hoạt động.'
      });
    }

    // 1. Cập nhật Microsoft SQL Server
    const { getMssqlPool } = require('../mssql_db');
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      try {
        const sql = require('mssql');
        const reqSql = pool.request();
        reqSql.input('id', sql.Int, id);
        reqSql.input('status', sql.Int, newStatus);
        await reqSql.query('UPDATE dbo.USERS SET TrangThai = @status WHERE UserId = @id');
      } catch (sqlErr) {
        console.error('Lỗi cập nhật trạng thái MSSQL:', sqlErr.message);
      }
    }

    // 2. Cập nhật tệp JSON backup
    const { loadDB, saveDB } = require('../db');
    const db = loadDB();
    if (db.users) {
      const u = db.users.find((x) => Number(x.id) === id);
      if (u) {
        u.active = newStatus;
        u.is_active = newStatus;
        u.TrangThai = newStatus;
        saveDB(db);
      }
    }

    writeAuditLog({
      entityType: 'user',
      entityId: id,
      action: newStatus === 1 ? 'unlock' : 'lock',
      actorUser: req.user,
      ipAddress: req.ip,
      beforeData: { active: isUserActiveRecord(target) ? 1 : 0, email: target.email, fullName: target.ho_ten || target.name },
      afterData: { active: newStatus, email: target.email, fullName: target.ho_ten || target.name }
    }).catch(() => {});

    return res.json({
      success: true,
      message: newStatus === 1 ? 'Đã kích hoạt mở lại tài khoản thành công!' : 'Đã tạm khóa vô hiệu hóa tài khoản thành công!',
      active: newStatus,
      is_active: newStatus
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// CẬP NHẬT HỒ SƠ TÀI KHOẢN CÁN BỘ (ADMIN)
router.put('/users/:id', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID tài khoản không hợp lệ.' });
    }

    const { target } = await getUserGovernanceContext(id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản cần cập nhật.' });
    }

    const body = req.body || {};
    const rawName = body.fullName !== undefined ? body.fullName : (body.ho_ten !== undefined ? body.ho_ten : body.name);
    const rawUnit = body.unit !== undefined ? body.unit : (body.department !== undefined ? body.department : body.don_vi);
    const rawPos = body.position !== undefined ? body.position : body.chuc_vu;
    const rawPhone = body.phone !== undefined ? body.phone : body.so_dien_thoai;
    const rawAvatar = body.avatarUrl !== undefined ? body.avatarUrl : body.avatar;

    const nextFullName = rawName !== undefined ? String(rawName).trim() : (target.ho_ten || target.name || '');
    if (!nextFullName) {
      return res.status(400).json({ success: false, message: 'Họ tên không được để trống.' });
    }
    const nextUnit = rawUnit !== undefined ? String(rawUnit).trim() : (target.unit || 'Đại học Thủ Dầu Một');
    const nextPosition = rawPos !== undefined ? String(rawPos).trim() : (target.position || 'Cán bộ Công đoàn');
    const nextPhone = rawPhone !== undefined ? (rawPhone === null ? '' : String(rawPhone).trim()) : (target.phone || '');
    const nextAvatar = rawAvatar !== undefined
      ? (rawAvatar && String(rawAvatar).trim() ? String(rawAvatar).trim() : null)
      : (target.avatar || null);

    // 1. Cập nhật MSSQL dbo.USERS
    const { getMssqlPool } = require('../mssql_db');
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      try {
        const sql = require('mssql');
        const reqSql = pool.request();
        reqSql.input('id', sql.Int, id);
        reqSql.input('fullName', sql.NVarChar, nextFullName);
        reqSql.input('unit', sql.NVarChar, nextUnit);
        reqSql.input('position', sql.NVarChar, nextPosition);
        reqSql.input('phone', sql.NVarChar, nextPhone || null);
        reqSql.input('avatarUrl', sql.NVarChar, nextAvatar);
        await reqSql.query(`
          UPDATE dbo.USERS
          SET HoTen = @fullName,
              DonVi = @unit,
              ChucVu = @position,
              SoDienThoai = @phone,
              AvatarUrl = @avatarUrl
          WHERE UserId = @id
        `);
      } catch (sqlErr) {
        console.error('Lỗi cập nhật hồ sơ tài khoản MSSQL:', sqlErr.message);
      }
    }

    // 2. Cập nhật JSON backup
    const { loadDB, saveDB } = require('../db');
    const db = loadDB();
    if (db.users) {
      const u = db.users.find((x) => Number(x.id) === id);
      if (u) {
        u.name = nextFullName;
        u.ho_ten = nextFullName;
        u.unit = nextUnit;
        u.position = nextPosition;
        u.phone = nextPhone;
        u.avatar = nextAvatar;
        saveDB(db);
      }
    }

    writeAuditLog({
      entityType: 'user',
      entityId: id,
      action: 'update',
      actorUser: req.user,
      ipAddress: req.ip,
      beforeData: {
        email: target.email,
        fullName: target.ho_ten || target.name || '',
        unit: target.unit || '',
        position: target.position || '',
        phone: target.phone || ''
      },
      afterData: {
        email: target.email,
        fullName: nextFullName,
        unit: nextUnit,
        position: nextPosition,
        phone: nextPhone
      }
    }).catch(() => {});

    return res.json({
      success: true,
      message: 'Đã cập nhật thông tin tài khoản thành công.',
      data: {
        id,
        email: target.email,
        name: nextFullName,
        ho_ten: nextFullName,
        fullName: nextFullName,
        unit: nextUnit,
        position: nextPosition,
        phone: nextPhone,
        avatar: nextAvatar,
        avatarUrl: nextAvatar,
        role: target.role,
        active: isUserActiveRecord(target) ? 1 : 0,
        is_active: isUserActiveRecord(target) ? 1 : 0
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ĐẶT LẠI MẬT KHẨU TÀI KHOẢN (ADMIN)
router.post('/users/:id/reset-password', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID tài khoản không hợp lệ.' });
    }

    const { target } = await getUserGovernanceContext(id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }

    const providedPassword = req.body?.password;
    let rawPassword;
    let temporaryPassword = null;

    if (providedPassword !== undefined && providedPassword !== null && String(providedPassword).trim() !== '') {
      rawPassword = String(providedPassword);
      if (rawPassword.length < 8) {
        return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' });
      }
    } else {
      temporaryPassword = generateTemporaryPassword();
      rawPassword = temporaryPassword;
    }

    const passwordHash = await hashPassword(rawPassword);

    // 1. Cập nhật MSSQL dbo.USERS (PasswordHash)
    const { getMssqlPool } = require('../mssql_db');
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      try {
        const sql = require('mssql');
        const reqSql = pool.request();
        reqSql.input('id', sql.Int, id);
        reqSql.input('pwdHash', sql.VarChar, passwordHash);
        await reqSql.query('UPDATE dbo.USERS SET PasswordHash = @pwdHash WHERE UserId = @id');
      } catch (sqlErr) {
        console.error('Lỗi đặt lại mật khẩu MSSQL:', sqlErr.message);
      }
    }

    // 2. Cập nhật JSON backup
    const { loadDB, saveDB } = require('../db');
    const db = loadDB();
    if (db.users) {
      const u = db.users.find((x) => Number(x.id) === id);
      if (u) {
        u.password = passwordHash;
        saveDB(db);
      }
    }

    writeAuditLog({
      entityType: 'user',
      entityId: id,
      action: 'reset_password',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: { email: target.email, fullName: target.ho_ten || target.name }
    }).catch(() => {});

    return res.json({
      success: true,
      temporaryPassword,
      message: 'Đã đặt lại mật khẩu thành công.'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// TẠO MỚI TÀI KHOẢN CÁN BỘ & GÁN VAI TRÒ VÀO CSDL
router.post('/users', requireAdmin, async (req, res) => {
  try {
    const {
      name,
      ho_ten,
      fullName: rawFullName,
      email,
      password,
      department,
      unit,
      role,
      roleId,
      phone,
      avatar,
      avatarUrl,
      position
    } = req.body || {};
    const fullName = String(rawFullName || ho_ten || name || '').trim();
    const normEmail = String(email || '').trim().toLowerCase();
    const userUnit = String(unit || department || 'Đại học Thủ Dầu Một').trim();
    const userPos = String(position || 'Cán bộ Công đoàn').trim();
    const userPhone = phone !== undefined && phone !== null ? String(phone).trim() : '';
    const rawAvatarVal = avatarUrl !== undefined ? avatarUrl : avatar;
    const userAvatar = (rawAvatarVal && String(rawAvatarVal).trim()) || null;
    const roleStr = role || (roleId === 1 ? 'Admin' : roleId === 2 ? 'Editor' : 'Contributor');
    const lowerRole = String(roleStr).trim().toLowerCase();
    if (!ALLOWED_USER_ROLES.has(lowerRole)) {
      return res.status(400).json({ success: false, message: 'Vai trò không hợp lệ.' });
    }
    const normalizedRole = formatRoleDisplay(lowerRole);

    if (!fullName || !normEmail || !normEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'Họ tên và email công vụ hợp lệ là bắt buộc!' });
    }

    const existingUsers = (await getUsersFromDb()) || [];
    if (existingUsers.some((u) => String(u.email || '').trim().toLowerCase() === normEmail)) {
      return res.status(409).json({ success: false, message: 'Email này đã tồn tại trong hệ thống.' });
    }

    let rawPassword;
    let temporaryPassword = null;
    if (password !== undefined && password !== null && String(password).trim() !== '') {
      rawPassword = String(password);
      if (rawPassword.length < 8) {
        return res.status(400).json({ success: false, message: 'Mật khẩu phải có ít nhất 8 ký tự.' });
      }
    } else {
      temporaryPassword = generateTemporaryPassword();
      rawPassword = temporaryPassword;
    }
    const passwordHash = await hashPassword(rawPassword);

    let newId = Date.now();

    // 1. Thêm vào MSSQL dbo.USERS
    const { getMssqlPool } = require('../mssql_db');
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      try {
        const sql = require('mssql');
        const reqSql = pool.request();
        reqSql.input('email', sql.VarChar, normEmail);
        reqSql.input('pwdHash', sql.VarChar, passwordHash);
        reqSql.input('name', sql.NVarChar, fullName);
        reqSql.input('role', sql.NVarChar, normalizedRole);
        reqSql.input('unit', sql.NVarChar, userUnit);
        reqSql.input('pos', sql.NVarChar, userPos);
        reqSql.input('phone', sql.VarChar, userPhone || null);
        reqSql.input('avatar', sql.NVarChar, userAvatar);

        const ins = await reqSql.query(`
          INSERT INTO dbo.USERS (Email, PasswordHash, HoTen, VaiTro, AvatarUrl, SoDienThoai, DonVi, ChucVu, TrangThai, NgayTao)
          OUTPUT INSERTED.UserId
          VALUES (@email, @pwdHash, @name, @role, @avatar, @phone, @unit, @pos, 1, SYSDATETIME())
        `);
        if (ins.recordset && ins.recordset[0]) {
          newId = ins.recordset[0].UserId;
        }
      } catch (sqlErr) {
        console.error('Lỗi thêm cán bộ vào MSSQL:', sqlErr.message);
      }
    }

    const newUser = {
      id: newId,
      name: fullName,
      ho_ten: fullName,
      email: normEmail,
      password: passwordHash,
      unit: userUnit,
      position: userPos,
      role: normalizedRole,
      avatar: userAvatar,
      phone: userPhone,
      active: 1,
      is_active: 1,
      created_at: new Date().toISOString()
    };

    // 2. Thêm vào JSON backup
    const { loadDB, saveDB } = require('../db');
    const db = loadDB();
    db.users = db.users || [];
    db.users.push(newUser);
    saveDB(db);

    writeAuditLog({
      entityType: 'user',
      entityId: newId,
      action: 'create',
      actorUser: req.user,
      ipAddress: req.ip,
      afterData: { email: normEmail, fullName, role: normalizedRole, unit: userUnit }
    }).catch(() => {});

    const { password: _hiddenHash, ...safeUser } = newUser;
    return res.json({
      success: true,
      message: 'Tạo tài khoản và phân quyền cán bộ thành công!',
      data: safeUser,
      temporaryPassword
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// XÓA TÀI KHOẢN (NGHIÊM CẤM HARD-DELETE -> CHUYỂN SANG KHÓA TÀI KHOẢN)
router.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID tài khoản không hợp lệ.' });
    }
    if (Number(id) === Number(req.user?.id)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự khóa tài khoản đang đăng nhập.'
      });
    }

    const { target, activeAdmins } = await getUserGovernanceContext(id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }
    if (
      normalizeRole(target.role) === 'admin' &&
      isUserActiveRecord(target) &&
      activeAdmins <= 1
    ) {
      return res.status(400).json({
        success: false,
        message: 'Hệ thống phải có ít nhất 1 Quản trị viên đang hoạt động.'
      });
    }

    // Thay vì xóa dữ liệu gốc làm mất tính toàn vẹn vết kiểm duyệt, ta khóa tài khoản (TrangThai = 0)
    const { getMssqlPool } = require('../mssql_db');
    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      try {
        const sql = require('mssql');
        const reqSql = pool.request();
        reqSql.input('id', sql.Int, id);
        await reqSql.query('UPDATE dbo.USERS SET TrangThai = 0 WHERE UserId = @id');
      } catch {}
    }
    const { loadDB, saveDB } = require('../db');
    const db = loadDB();
    if (db.users) {
      const u = db.users.find((x) => Number(x.id) === id);
      if (u) { u.active = 0; u.is_active = 0; u.TrangThai = 0; saveDB(db); }
    }

    writeAuditLog({
      entityType: 'user',
      entityId: id,
      action: 'lock',
      actorUser: req.user,
      ipAddress: req.ip,
      beforeData: { active: isUserActiveRecord(target) ? 1 : 0, email: target.email, fullName: target.ho_ten || target.name },
      afterData: { active: 0, email: target.email, fullName: target.ho_ten || target.name }
    }).catch(() => {});

    return res.json({ success: true, message: 'Đã khóa vô hiệu hóa tài khoản cán bộ thành công (bảo toàn vết kiểm duyệt lịch sử)!' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});


// =========================================================================
// CRUD TỔ CÔNG ĐOÀN (dbo.UNION_BRANCHES)
// =========================================================================
router.post(['/to-cong-doan', '/union-branches'], requireStaff, async (req, res) => {
  try {
    const item = await insertUnionBranchToDb(req.body);
    res.status(201).json({ success: true, message: 'Đã thêm Tổ công đoàn mới thành công!', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete(['/to-cong-doan/:id', '/union-branches/:id'], requireStaff, async (req, res) => {
  try {
    await deleteUnionBranchFromDb(req.params.id);
    res.json({ success: true, message: 'Đã xóa Tổ công đoàn thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// CRUD CÁC BAN / CƠ CẤU TỔ CHỨC (dbo.ORGANIZATIONS)
// =========================================================================
router.post(['/to-chuc', '/organizations', '/boards'], requireStaff, async (req, res) => {
  try {
    const item = await insertBoardToDb(req.body);
    res.status(201).json({ success: true, message: 'Đã thêm Ban / Bộ phận mới thành công!', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put(['/to-chuc/:id', '/organizations/:id', '/boards/:id'], requireStaff, async (req, res) => {
  try {
    const item = await updateBoardInDb(req.params.id, req.body);
    res.json({ success: true, message: 'Đã cập nhật Ban thành công!', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete(['/to-chuc/:id', '/organizations/:id', '/boards/:id'], requireStaff, async (req, res) => {
  try {
    await deleteBoardFromDb(req.params.id);
    res.json({ success: true, message: 'Đã xóa Ban khỏi cơ cấu tổ chức thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// CRUD MENU ĐIỀU HƯỚNG WEBSITE (dbo.NAVIGATION_MENUS)
// =========================================================================
router.get(['/navigation-menus', '/nav-menus', '/menu-items'], async (req, res) => {
  try {
    const isAll = req.query.all === 'true' || req.query.all === '1';
    const list = await getNavigationMenusFromDb(isAll);
    res.json({ success: true, count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post(['/navigation-menus', '/nav-menus'], requireStaff, async (req, res) => {
  try {
    const item = await insertNavigationMenuToDb(req.body);
    res.status(201).json({ success: true, message: 'Đã thêm mục Menu mới thành công!', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put(['/navigation-menus/:id', '/nav-menus/:id'], requireStaff, async (req, res) => {
  try {
    const item = await updateNavigationMenuInDb(req.params.id, req.body);
    res.json({ success: true, message: 'Đã cập nhật mục Menu thành công!', data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete(['/navigation-menus/:id', '/nav-menus/:id'], requireStaff, async (req, res) => {
  try {
    await deleteNavigationMenuFromDb(req.params.id);
    res.json({ success: true, message: 'Đã xóa mục Menu thành công!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
