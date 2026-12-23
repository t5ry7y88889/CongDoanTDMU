const { loadDB, saveDB } = require('../db');
const { isMssqlConnected, getMssqlPool } = require('./connection');

// 4. ORG STRUCTURE & MEMBERS (dbo.ORGANIZATIONS, dbo.UNION_BRANCHES, dbo.MEMBERS)
// =========================================================================
async function getOrgDataFromDb() {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const pool = getMssqlPool();
      const [boardsRes, unitsRes, memberBoardsRes, cadresRes] = await Promise.all([
        pool.request().query(`
          SELECT MaToChuc AS id, TenToChuc AS name, NhiemKy AS tenure, MoTaChucNang AS description
          FROM dbo.ORGANIZATIONS
          ORDER BY ThuTuHienThi
        `),
        pool.request().query(`
          SELECT
            MaToCongDoan AS id,
            MaToCongDoan,
            MaDinhDanh AS code,
            MaDinhDanh,
            TenToCongDoan AS name,
            TenToCongDoan,
            ToTruong AS leader,
            ToTruong,
            EmailLienHe AS email,
            EmailLienHe,
            SoDienThoai AS phone,
            SoDienThoai,
            ZaloGroupId AS zaloGroupId,
            COALESCE(LoaiTo, N'TCD') AS LoaiTo,
            KhoiTrucThuoc,
            DonViThanhPhan,
            DonViThanhPhan AS units,
            ToPho,
            BanChapHanhBoPhan,
            HinhAnh
          FROM dbo.UNION_BRANCHES
          WHERE COALESCE(TrangThai, 1) = 1
          ORDER BY MaToCongDoan
        `),
        pool.request().query(`
          SELECT mb.MaNhanSu AS memberId, mb.MaToChuc AS boardId, o.TenToChuc AS boardName,
                 mb.ChucVuTrongBan AS boardRole, mb.NhiemKy AS tenure, mb.IsPrimary AS isPrimary
          FROM dbo.MEMBER_BOARDS mb
          JOIN dbo.ORGANIZATIONS o ON mb.MaToChuc = o.MaToChuc
          ORDER BY mb.ThuTu ASC
        `),
        pool.request().query(`
          SELECT
            m.MaNhanSu AS id,
            m.MaCanBo AS code,
            m.HoVaTen AS name,
            m.Email AS email,
            CASE WHEN COALESCE(m.HidePublicPhone, 1) = 1 THEN NULL ELSE m.SoDienThoai END AS phone,
            COALESCE(m.HocHamHocVi, N'Cử nhân') AS degree,
            COALESCE(m.ChucVuCongDoan, N'Ủy viên') AS role,
            COALESCE(m.ChucVuChuyenMon, N'Cán bộ') AS unit,
            m.MaToCongDoan AS unit_id,
            tb.TenToCongDoan AS unit_name,
            m.MaToChuc AS board_id,
            o.TenToChuc AS board_name,
            COALESCE(m.AvatarUrl, u.AvatarUrl, '/images/default-avatar.svg') AS photo,
            COALESCE(m.NhiemVuPhanCong, N'Tham gia công tác phong trào và thực hiện các nhiệm vụ do Ban Thường vụ phân công.') AS duties
          FROM dbo.MEMBERS m
          LEFT JOIN dbo.UNION_BRANCHES tb ON m.MaToCongDoan = tb.MaToCongDoan
          LEFT JOIN dbo.ORGANIZATIONS o ON m.MaToChuc = o.MaToChuc
          OUTER APPLY (
            SELECT TOP 1 AvatarUrl
            FROM dbo.USERS u
            WHERE u.MaNhanSu = m.MaNhanSu
            ORDER BY u.UserId ASC
          ) u
          WHERE COALESCE(m.TrangThai, 1) = 1
          ORDER BY m.MaNhanSu ASC
        `)
      ]);

      const boards = boardsRes.recordset;
      const units = unitsRes.recordset.map((u) => {
        let parsedBch = null;
        if (typeof u.BanChapHanhBoPhan === 'string' && u.BanChapHanhBoPhan.trim().startsWith('[')) {
          try {
            parsedBch = JSON.parse(u.BanChapHanhBoPhan);
          } catch {
            parsedBch = null;
          }
        }
        return {
          ...u,
          BanChapHanhBoPhan: parsedBch
        };
      });
      const memberBoards = memberBoardsRes.recordset;
      const boardsByMember = new Map();
      for (const mb of memberBoards) {
        if (!boardsByMember.has(mb.memberId)) boardsByMember.set(mb.memberId, []);
        boardsByMember.get(mb.memberId).push(mb);
      }
      const cadres = cadresRes.recordset.map((c) => ({
        ...c,
        boards: boardsByMember.get(c.id) || []
      }));
      return { boards, units, cadres, memberBoards };
    } catch (err) {
      console.error("MSSQL Org Data Error:", err.message);
    }
  }
  const db = loadDB();
  return { 
    boards: db.organizations || db.to_chuc || [], 
    units: db.union_branches || db.to_cong_doan || [], 
    cadres: db.members || db.nhan_su || [] 
  };
}

async function insertCadreToDb(data) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      const code = data.code || ('CB_' + Date.now().toString().slice(-4));
      req.input('code', sql.VarChar, code);
      req.input('name', sql.NVarChar, data.name || data.ho_ten || 'Cán bộ mới');
      req.input('email', sql.VarChar, data.email || '');
      req.input('phone', sql.VarChar, data.phone || data.so_dien_thoai || '');
      req.input('degree', sql.NVarChar, data.degree || data.hoc_vi || 'Cử nhân');
      req.input('role', sql.NVarChar, data.role || data.chuc_vu || 'Ủy viên');
      req.input('unit', sql.NVarChar, data.unit || data.don_vi || 'Công đoàn TDMU');
      req.input('unitId', sql.Int, parseInt(data.unit_id) || 1);
      req.input('boardId', sql.Int, parseInt(data.board_id) || 1);

      const query = `
        INSERT INTO dbo.MEMBERS (MaCanBo, HoVaTen, Email, SoDienThoai, HocHamHocVi, ChucVuCongDoan, ChucVuChuyenMon, MaToCongDoan, MaToChuc, TrangThai, NgayTao)
        OUTPUT INSERTED.MaNhanSu AS id
        VALUES (@code, @name, @email, @phone, @degree, @role, @unit, @unitId, @boardId, 1, SYSDATETIME())
      `;
      const res = await req.query(query);
      data.id = res.recordset[0].id;
      data.code = code;
      return data;
    } catch (err) {
      console.error("MSSQL Insert Cadre Error:", err.message);
    }
  }
  const db = loadDB();
  db.members = db.members || [];
  data.id = data.id || (db.members.length ? Math.max(...db.members.map(m => m.id || 0)) + 1 : 1);
  data.code = data.code || ('CB_' + String(data.id).padStart(3, '0'));
  db.members.push(data);
  saveDB(db);
  return data;
}

async function updateCadreInDb(id, data) {
  const numericId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      req.input('name', sql.NVarChar, data.name || data.ho_ten || null);
      req.input('email', sql.VarChar, data.email || null);
      req.input('phone', sql.VarChar, data.phone || data.so_dien_thoai || null);
      req.input('degree', sql.NVarChar, data.degree || data.hoc_vi || null);
      req.input('role', sql.NVarChar, data.role || data.chuc_vu || null);
      req.input('unit', sql.NVarChar, data.unit || data.don_vi || null);
      req.input('unitId', sql.Int, data.unit_id ? parseInt(data.unit_id) : null);
      req.input('boardId', sql.Int, data.board_id ? parseInt(data.board_id) : null);
      req.input('avatar', sql.NVarChar(500), data.photo || data.AvatarUrl || data.HinhAnh || null);
      req.input('duties', sql.NVarChar(1000), data.duties || data.NhiemVuPhanCong || null);

      await req.query(`
        UPDATE dbo.MEMBERS
        SET HoVaTen = COALESCE(@name, HoVaTen),
            Email = COALESCE(@email, Email),
            SoDienThoai = COALESCE(@phone, SoDienThoai),
            HocHamHocVi = COALESCE(@degree, HocHamHocVi),
            ChucVuCongDoan = COALESCE(@role, ChucVuCongDoan),
            ChucVuChuyenMon = COALESCE(@unit, ChucVuChuyenMon),
            MaToCongDoan = COALESCE(@unitId, MaToCongDoan),
            MaToChuc = COALESCE(@boardId, MaToChuc),
            AvatarUrl = COALESCE(@avatar, AvatarUrl),
            NhiemVuPhanCong = COALESCE(@duties, NhiemVuPhanCong)
        WHERE MaNhanSu = @id
      `);
    } catch (err) {
      console.error("MSSQL Update Cadre Error:", err.message);
    }
  }
  const db = loadDB();
  db.members = db.members || [];
  const idx = db.members.findIndex(m => m.id == numericId || m.MaNhanSu == numericId);
  if (idx !== -1) {
    db.members[idx] = { ...db.members[idx], ...data, id: numericId };
    saveDB(db);
    return db.members[idx];
  }
  return { id: numericId, ...data };
}

async function insertUnionBranchToDb(data) {
  const code = (data.code || data.MaDinhDanh || `TCD_${Date.now()}`).trim();
  const name = (data.name || data.TenToCongDoan || '').trim();
  const leader = (data.leader || data.ToTruong || '').trim();
  const email = (data.email || data.EmailLienHe || '').trim();
  const phone = (data.phone || data.SoDienThoai || '').trim();
  const office = (data.office || data.DiaChiVanPhong || '').trim();

  let insertedId = null;
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('code', sql.VarChar(50), code);
      req.input('name', sql.NVarChar(150), name);
      req.input('leader', sql.NVarChar(100), leader || null);
      req.input('email', sql.VarChar(100), email || null);
      req.input('phone', sql.VarChar(20), phone || null);
      req.input('office', sql.NVarChar(150), office || null);

      const res = await req.query(`
        INSERT INTO dbo.UNION_BRANCHES (MaDinhDanh, TenToCongDoan, ToTruong, EmailLienHe, SoDienThoai, DiaChiVanPhong, TrangThai, NgayTao)
        OUTPUT INSERTED.MaToCongDoan
        VALUES (@code, @name, @leader, @email, @phone, @office, 1, SYSDATETIME())
      `);
      if (res.recordset && res.recordset.length > 0) {
        insertedId = res.recordset[0].MaToCongDoan;
      }
    } catch (err) {
      console.error("MSSQL insertUnionBranchToDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.union_branches = db.union_branches || [];
  if (!insertedId) {
    insertedId = db.union_branches.length > 0 ? Math.max(...db.union_branches.map(u => u.id || u.MaToCongDoan || 0)) + 1 : 1;
  }
  const newItem = {
    id: insertedId,
    MaToCongDoan: insertedId,
    code,
    MaDinhDanh: code,
    name,
    TenToCongDoan: name,
    leader,
    ToTruong: leader,
    email,
    EmailLienHe: email,
    phone,
    SoDienThoai: phone,
    office,
    DiaChiVanPhong: office,
    TrangThai: true
  };
  db.union_branches.push(newItem);
  if (db.to_cong_doan) db.to_cong_doan.push(newItem);
  saveDB(db);
  return newItem;
}

async function deleteUnionBranchFromDb(id) {
  const numericId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      await req.query(`
        UPDATE dbo.MEMBERS SET MaToCongDoan = NULL WHERE MaToCongDoan = @id;
        DELETE FROM dbo.UNION_BRANCHES WHERE MaToCongDoan = @id;
      `);
    } catch (err) {
      console.error("MSSQL deleteUnionBranchFromDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.union_branches = (db.union_branches || []).filter(u => u.id !== numericId && u.MaToCongDoan !== numericId);
  if (db.to_cong_doan) {
    db.to_cong_doan = (db.to_cong_doan || []).filter(u => u.id !== numericId && u.MaToCongDoan !== numericId);
  }
  if (db.members) {
    db.members.forEach(m => {
      if (m.unit_id === numericId || m.MaToCongDoan === numericId) {
        m.unit_id = null;
        m.MaToCongDoan = null;
      }
    });
  }
  saveDB(db);
  return true;
}

async function insertBoardToDb(data) {
  const name = (data.name || data.TenToChuc || '').trim();
  const tenure = (data.tenure || data.NhiemKy || 'Nhiệm kỳ 2023 - 2028').trim();
  const description = (data.description || data.MoTaChucNang || '').trim();
  const orderIndex = parseInt(data.orderIndex !== undefined ? data.orderIndex : (data.ThuTuHienThi || 0)) || 0;

  let insertedId = null;
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('name', sql.NVarChar(150), name);
      req.input('tenure', sql.NVarChar(50), tenure);
      req.input('description', sql.NVarChar(sql.MAX), description || null);
      req.input('orderIndex', sql.Int, orderIndex);

      const res = await req.query(`
        INSERT INTO dbo.ORGANIZATIONS (TenToChuc, NhiemKy, MoTaChucNang, ThuTuHienThi, TrangThai, NgayTao)
        OUTPUT INSERTED.MaToChuc
        VALUES (@name, @tenure, @description, @orderIndex, 1, SYSDATETIME())
      `);
      if (res.recordset && res.recordset.length > 0) {
        insertedId = res.recordset[0].MaToChuc;
      }
    } catch (err) {
      console.error("MSSQL insertBoardToDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.organizations = db.organizations || [];
  if (!insertedId) {
    insertedId = db.organizations.length > 0 ? Math.max(...db.organizations.map(b => b.id || b.MaToChuc || 0)) + 1 : 1;
  }
  const newItem = {
    id: insertedId,
    MaToChuc: insertedId,
    name,
    TenToChuc: name,
    tenure,
    NhiemKy: tenure,
    description,
    MoTaChucNang: description,
    orderIndex,
    ThuTuHienThi: orderIndex,
    TrangThai: true
  };
  db.organizations.push(newItem);
  if (db.to_chuc) db.to_chuc.push(newItem);
  saveDB(db);
  return newItem;
}

async function updateBoardInDb(id, data) {
  const numericId = parseInt(id);
  const name = data.name || data.TenToChuc || null;
  const tenure = data.tenure || data.NhiemKy || null;
  const description = data.description || data.MoTaChucNang || null;
  const orderIndex = data.orderIndex !== undefined ? parseInt(data.orderIndex) : (data.ThuTuHienThi !== undefined ? parseInt(data.ThuTuHienThi) : null);
  const isActive = data.isActive !== undefined ? (data.isActive ? 1 : 0) : (data.TrangThai !== undefined ? (data.TrangThai ? 1 : 0) : null);

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      req.input('name', sql.NVarChar(150), name);
      req.input('tenure', sql.NVarChar(50), tenure);
      req.input('description', sql.NVarChar(sql.MAX), description);
      req.input('orderIndex', sql.Int, orderIndex);
      req.input('isActive', sql.Bit, isActive);

      await req.query(`
        UPDATE dbo.ORGANIZATIONS
        SET TenToChuc = COALESCE(@name, TenToChuc),
            NhiemKy = COALESCE(@tenure, NhiemKy),
            MoTaChucNang = COALESCE(@description, MoTaChucNang),
            ThuTuHienThi = COALESCE(@orderIndex, ThuTuHienThi),
            TrangThai = COALESCE(@isActive, TrangThai)
        WHERE MaToChuc = @id
      `);
    } catch (err) {
      console.error("MSSQL updateBoardInDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.organizations = db.organizations || [];
  const idx = db.organizations.findIndex(b => b.id === numericId || b.MaToChuc === numericId);
  if (idx !== -1) {
    db.organizations[idx] = { ...db.organizations[idx], ...data, id: numericId };
    if (db.to_chuc) {
      const toChucIdx = db.to_chuc.findIndex(b => b.id === numericId || b.MaToChuc === numericId);
      if (toChucIdx !== -1) db.to_chuc[toChucIdx] = { ...db.to_chuc[toChucIdx], ...data, id: numericId };
    }
    saveDB(db);
    return db.organizations[idx];
  }
  return { id: numericId, ...data };
}

async function deleteBoardFromDb(id) {
  const numericId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      await req.query(`
        UPDATE dbo.MEMBERS SET MaToChuc = NULL WHERE MaToChuc = @id;
        DELETE FROM dbo.ORGANIZATIONS WHERE MaToChuc = @id;
      `);
    } catch (err) {
      console.error("MSSQL deleteBoardFromDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.organizations = (db.organizations || []).filter(b => b.id !== numericId && b.MaToChuc !== numericId);
  if (db.to_chuc) {
    db.to_chuc = (db.to_chuc || []).filter(b => b.id !== numericId && b.MaToChuc !== numericId);
  }
  if (db.members) {
    db.members.forEach(m => {
      if (m.board_id === numericId || m.MaToChuc === numericId) {
        m.board_id = null;
        m.MaToChuc = null;
      }
    });
  }
  saveDB(db);
  return true;
}

async function deleteCadreFromDb(id) {
  const numericId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      await req.query("DELETE FROM dbo.MEMBERS WHERE MaNhanSu = @id");
    } catch (err) {
      console.error("MSSQL Delete Cadre Error:", err.message);
    }
  }
  const db = loadDB();
  db.members = db.members || [];
  const idx = db.members.findIndex(m => m.id == numericId || m.MaNhanSu == numericId);
  if (idx !== -1) {
    const removed = db.members.splice(idx, 1)[0];
    saveDB(db);
    return removed;
  }
  return true;
}

async function updateUnionBranchInDb(id, data) {
  const numericId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      req.input('name', sql.NVarChar, data.name || data.TenToCongDoan || null);
      req.input('leader', sql.NVarChar, data.leader || data.ToTruong || null);
      req.input('email', sql.VarChar, data.email || data.EmailLienHe || null);
      req.input('phone', sql.VarChar, data.phone || data.SoDienThoai || null);
      req.input('loaiTo', sql.NVarChar(20), data.LoaiTo || null);
      req.input('donVi', sql.NVarChar(500), data.units || data.DonViThanhPhan || null);
      req.input('toPho', sql.NVarChar(200), data.ToPho !== undefined ? (data.ToPho || null) : null);

      await req.query(`
        UPDATE dbo.UNION_BRANCHES
        SET TenToCongDoan = COALESCE(@name, TenToCongDoan),
            ToTruong = COALESCE(@leader, ToTruong),
            EmailLienHe = COALESCE(@email, EmailLienHe),
            SoDienThoai = COALESCE(@phone, SoDienThoai),
            LoaiTo = COALESCE(@loaiTo, LoaiTo),
            DonViThanhPhan = COALESCE(@donVi, DonViThanhPhan),
            ToPho = COALESCE(@toPho, ToPho)
        WHERE MaToCongDoan = @id
      `);
    } catch (err) {
      console.error("MSSQL Update Union Branch Error:", err.message);
    }
  }
  const db = loadDB();
  db.union_branches = db.union_branches || [];
  const idx = db.union_branches.findIndex(u => u.id == numericId || u.MaToCongDoan == numericId);
  if (idx !== -1) {
    db.union_branches[idx] = { ...db.union_branches[idx], ...data, id: numericId };
    saveDB(db);
    return db.union_branches[idx];
  }
  return { id: numericId, ...data };
}

// =========================================================================
// 5. MONTHLY REPORTS (dbo.MONTHLY_REPORTS)
// =========================================================================
async function getMonthlyReportsFromDb() {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const result = await getMssqlPool().request().query(`
        SELECT 
          r.ReportId AS id,
          r.MaToCongDoan AS unit_id,
          tc.TenToCongDoan AS unit_name,
          r.ThangBaoCao AS month,
          r.NamBaoCao AS year,
          r.TongSoCBNV AS total_staff,
          r.TongSoDoanVien AS total_members,
          r.TongSoNuDoanVien AS female_members,
          COALESCE(r.SoDoanVienOmDau, 0) AS severe_illness_count,
          COALESCE(r.SoVuTaiNanLaoDong, 0) AS work_accidents_count,
          COALESCE(r.SoCuocKiemTra, 0) AS inspection_sessions_count,
          COALESCE(r.SoBuoiTuyenTruyen, 0) AS propaganda_sessions_count,
          r.TuDanhGia AS self_rank,
          r.BtvXepLoai AS btv_rank,
          r.TrangThai AS status,
          r.LinkMinhChung AS proof_link,
          CONVERT(VARCHAR(19), r.NgayNop, 120) AS submitted_at
        FROM dbo.MONTHLY_REPORTS r
        LEFT JOIN dbo.UNION_BRANCHES tc ON r.MaToCongDoan = tc.MaToCongDoan
        ORDER BY r.ReportId DESC
      `);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL Reports Error:", err.message);
    }
  }
  return loadDB().monthly_reports || [];
}

// =========================================================================

async function getNavigationMenusFromDb(all = false) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      let query = `
        SELECT 
          MenuId AS id,
          TieuDe AS title,
          DuongDanUrl AS url,
          MenuChaId AS parentId,
          ThuTu AS [order],
          IsActive AS isActive,
          MoCuaSoMoi AS targetBlank,
          Icon AS icon
        FROM dbo.NAVIGATION_MENUS
      `;
      if (!all) {
        query += ` WHERE IsActive = 1`;
      }
      query += ` ORDER BY ThuTu ASC, MenuId ASC`;
      const res = await getMssqlPool().request().query(query);
      return res.recordset.map(r => ({
        ...r,
        isActive: Boolean(r.isActive),
        targetBlank: Boolean(r.targetBlank)
      }));
    } catch (err) {
      console.error("MSSQL getNavigationMenusFromDb Error:", err.message);
    }
  }

  const db = loadDB();
  let list = db.navigation_menus || [];
  if (!all) {
    list = list.filter(m => m.isActive !== false);
  }
  return list.sort((a, b) => (a.order || 0) - (b.order || 0));
}

async function insertNavigationMenuToDb(data) {
  const title = (data.title || data.TieuDe || '').trim();
  const url = (data.url || data.DuongDanUrl || '').trim();
  const parentId = data.parentId !== undefined && data.parentId !== '' ? parseInt(data.parentId) : null;
  const order = parseInt(data.order !== undefined ? data.order : (data.ThuTu || 0)) || 0;
  const isActive = data.isActive !== undefined ? (data.isActive ? 1 : 0) : 1;
  const targetBlank = data.targetBlank !== undefined ? (data.targetBlank ? 1 : 0) : 0;
  const icon = (data.icon || data.Icon || '').trim();

  let insertedId = null;
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('title', sql.NVarChar(100), title);
      req.input('url', sql.NVarChar(255), url);
      req.input('parentId', sql.Int, parentId);
      req.input('order', sql.Int, order);
      req.input('isActive', sql.Bit, isActive);
      req.input('targetBlank', sql.Bit, targetBlank);
      req.input('icon', sql.NVarChar(50), icon || null);

      const res = await req.query(`
        INSERT INTO dbo.NAVIGATION_MENUS (TieuDe, DuongDanUrl, MenuChaId, ThuTu, IsActive, MoCuaSoMoi, Icon, NgayTao)
        OUTPUT INSERTED.MenuId
        VALUES (@title, @url, @parentId, @order, @isActive, @targetBlank, @icon, SYSDATETIME())
      `);
      if (res.recordset && res.recordset.length > 0) {
        insertedId = res.recordset[0].MenuId;
      }
    } catch (err) {
      console.error("MSSQL insertNavigationMenuToDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.navigation_menus = db.navigation_menus || [];
  if (!insertedId) {
    insertedId = db.navigation_menus.length > 0 ? Math.max(...db.navigation_menus.map(m => m.id || 0)) + 1 : 1;
  }
  const newItem = {
    id: insertedId,
    title,
    url,
    parentId,
    order,
    isActive: Boolean(isActive),
    targetBlank: Boolean(targetBlank),
    icon
  };
  db.navigation_menus.push(newItem);
  saveDB(db);
  return newItem;
}

async function updateNavigationMenuInDb(id, data) {
  const numericId = parseInt(id);
  const title = data.title !== undefined ? (data.title || '').trim() : null;
  const url = data.url !== undefined ? (data.url || '').trim() : null;
  const parentId = data.parentId !== undefined ? (data.parentId !== '' ? parseInt(data.parentId) : null) : null;
  const order = data.order !== undefined ? parseInt(data.order) : null;
  const isActive = data.isActive !== undefined ? (data.isActive ? 1 : 0) : null;
  const targetBlank = data.targetBlank !== undefined ? (data.targetBlank ? 1 : 0) : null;
  const icon = data.icon !== undefined ? (data.icon || '').trim() : null;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      req.input('title', sql.NVarChar(100), title);
      req.input('url', sql.NVarChar(255), url);
      req.input('parentId', sql.Int, parentId);
      req.input('order', sql.Int, order);
      req.input('isActive', sql.Bit, isActive);
      req.input('targetBlank', sql.Bit, targetBlank);
      req.input('icon', sql.NVarChar(50), icon);

      await req.query(`
        UPDATE dbo.NAVIGATION_MENUS
        SET TieuDe = COALESCE(@title, TieuDe),
            DuongDanUrl = COALESCE(@url, DuongDanUrl),
            MenuChaId = CASE WHEN @parentId IS NOT NULL THEN @parentId ELSE MenuChaId END,
            ThuTu = COALESCE(@order, ThuTu),
            IsActive = COALESCE(@isActive, IsActive),
            MoCuaSoMoi = COALESCE(@targetBlank, MoCuaSoMoi),
            Icon = COALESCE(@icon, Icon)
        WHERE MenuId = @id
      `);
    } catch (err) {
      console.error("MSSQL updateNavigationMenuInDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.navigation_menus = db.navigation_menus || [];
  const idx = db.navigation_menus.findIndex(m => m.id === numericId);
  if (idx !== -1) {
    db.navigation_menus[idx] = { ...db.navigation_menus[idx], ...data, id: numericId };
    saveDB(db);
    return db.navigation_menus[idx];
  }
  return { id: numericId, ...data };
}

async function deleteNavigationMenuFromDb(id) {
  const numericId = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      await req.query('DELETE FROM dbo.NAVIGATION_MENUS WHERE MenuId = @id');
    } catch (err) {
      console.error("MSSQL deleteNavigationMenuFromDb Error:", err.message);
    }
  }

  const db = loadDB();
  db.navigation_menus = (db.navigation_menus || []).filter(m => m.id !== numericId);
  saveDB(db);
  return true;
}


module.exports = {
  getOrgDataFromDb,
  insertCadreToDb,
  updateCadreInDb,
  deleteCadreFromDb,
  insertUnionBranchToDb,
  updateUnionBranchInDb,
  deleteUnionBranchFromDb,
  insertBoardToDb,
  updateBoardInDb,
  deleteBoardFromDb,
  getMonthlyReportsFromDb,
  getNavigationMenusFromDb,
  insertNavigationMenuToDb,
  updateNavigationMenuInDb,
  deleteNavigationMenuFromDb
};
