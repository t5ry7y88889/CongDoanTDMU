const { loadDB, saveDB } = require('../db');
const { isMssqlConnected, getMssqlPool } = require('./connection');

const OFFICIAL_UNION_EMAILS = new Set(['congdoan@tdmu.edu.vn', 'vpcongdoan@tdmu.edu.vn']);

function stripPhoneFromText(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/\s*[-–—:|/(]*\s*(?:\+?84|0)(?:[\s.-]*\d){8,10}\s*\)?/g, '')
    .replace(/[-–—:|/\s]+$/, '')
    .trim();
}

function sanitizePublicEmail(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) return '';
  return OFFICIAL_UNION_EMAILS.has(email) ? email : '';
}

function maskUnitForPublic(unit) {
  if (!unit || typeof unit !== 'object') return unit;
  const safeEmail = sanitizePublicEmail(unit.email || unit.EmailLienHe);
  const safeToPho = unit.ToPho ? stripPhoneFromText(unit.ToPho) : unit.ToPho;
  const safeDeputy = unit.deputy ? stripPhoneFromText(unit.deputy) : unit.deputy;
  const safeBch = Array.isArray(unit.BanChapHanhBoPhan)
    ? unit.BanChapHanhBoPhan.map((m) => {
        if (!m || typeof m !== 'object') return m;
        const {
          soDienThoai: _sdt,
          SoDienThoai: _Sdt,
          phone: _phone,
          email: _email,
          Email: _Email,
          ...rest
        } = m;
        return {
          ...rest,
          soDienThoai: ''
        };
      })
    : unit.BanChapHanhBoPhan;

  return {
    ...unit,
    email: safeEmail,
    EmailLienHe: safeEmail,
    phone: '',
    SoDienThoai: '',
    ToPho: safeToPho,
    ...(safeDeputy !== undefined ? { deputy: safeDeputy } : {}),
    BanChapHanhBoPhan: safeBch
  };
}

function maskCadreForPublic(cadre) {
  if (!cadre || typeof cadre !== 'object') return cadre;
  return {
    ...cadre,
    email: '',
    ...(cadre.Email !== undefined ? { Email: '' } : {}),
    phone: '',
    ...(cadre.SoDienThoai !== undefined ? { SoDienThoai: '' } : {})
  };
}

// 4. ORG STRUCTURE & MEMBERS (dbo.ORGANIZATIONS, dbo.UNION_BRANCHES, dbo.MEMBERS)
// =========================================================================
async function getOrgDataFromDb(options = {}) {
  const includePii = Boolean(options && options.includePii === true);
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
            ${includePii ? 'm.Email' : "''"} AS email,
            ${includePii ? 'm.SoDienThoai' : "''"} AS phone,
            COALESCE(m.HocHamHocVi, N'Cử nhân') AS degree,
            COALESCE(m.ChucVuCongDoan, N'Ủy viên') AS role,
            COALESCE(m.ChucVuChuyenMon, N'Cán bộ') AS unit,
            m.MaToCongDoan AS unit_id,
            tb.TenToCongDoan AS unit_name,
            m.MaToChuc AS board_id,
            o.TenToChuc AS board_name,
            COALESCE(m.AvatarUrl, '/images/default-avatar.svg') AS photo,
            COALESCE(m.NhiemVuPhanCong, N'Tham gia công tác phong trào và thực hiện các nhiệm vụ do Ban Thường vụ phân công.') AS duties
          FROM dbo.MEMBERS m
          LEFT JOIN dbo.UNION_BRANCHES tb ON m.MaToCongDoan = tb.MaToCongDoan
          LEFT JOIN dbo.ORGANIZATIONS o ON m.MaToChuc = o.MaToChuc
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
        const unitObj = {
          ...u,
          BanChapHanhBoPhan: parsedBch
        };
        return includePii ? unitObj : maskUnitForPublic(unitObj);
      });
      const memberBoards = memberBoardsRes.recordset;
      const boardsByMember = new Map();
      for (const mb of memberBoards) {
        if (!boardsByMember.has(mb.memberId)) boardsByMember.set(mb.memberId, []);
        boardsByMember.get(mb.memberId).push(mb);
      }
      const cadres = cadresRes.recordset.map((c) => {
        const cadreObj = {
          ...c,
          boards: boardsByMember.get(c.id) || []
        };
        return includePii ? cadreObj : maskCadreForPublic(cadreObj);
      });
      return { boards, units, cadres, memberBoards };
    } catch (err) {
      console.error("MSSQL Org Data Error:", err.message);
    }
  }
  const db = loadDB();
  const rawUnits = db.union_branches || db.to_cong_doan || [];
  const rawCadres = db.members || db.nhan_su || [];
  return { 
    boards: db.organizations || db.to_chuc || [], 
    units: includePii ? rawUnits : rawUnits.map(maskUnitForPublic),
    cadres: includePii ? rawCadres : rawCadres.map(maskCadreForPublic)
  };
}

const DEFAULT_TENURE = '2023 - 2028';

function normalizeBoardIds(raw) {
  if (raw === undefined) return null;
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const result = [];
  for (const val of raw) {
    const n = parseInt(val, 10);
    if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
      seen.add(n);
      result.push(n);
    }
  }
  return result;
}

async function syncMemberBoardsInMssql(pool, memberId, boardIds, boardRole = null, primaryBoardId = null) {
  if (!pool || !memberId || !Array.isArray(boardIds)) return;
  const sql = require('mssql');

  if (boardIds.length === 0) {
    const delReq = pool.request();
    delReq.input('memberId', sql.Int, memberId);
    await delReq.query('DELETE FROM dbo.MEMBER_BOARDS WHERE MaNhanSu = @memberId');
    return;
  }

  const delReq = pool.request();
  delReq.input('memberId', sql.Int, memberId);
  const placeholders = boardIds.map((bId, i) => {
    delReq.input(`b${i}`, sql.Int, bId);
    return `@b${i}`;
  });
  await delReq.query(`
    DELETE FROM dbo.MEMBER_BOARDS
    WHERE MaNhanSu = @memberId AND MaToChuc NOT IN (${placeholders.join(', ')})
  `);

  for (let idx = 0; idx < boardIds.length; idx += 1) {
    const boardId = boardIds[idx];
    const isPrimary = (primaryBoardId ? boardId === primaryBoardId : idx === 0) ? 1 : 0;
    const thuTu = idx + 1;
    const insReq = pool.request();
    insReq.input('memberId', sql.Int, memberId);
    insReq.input('boardId', sql.Int, boardId);
    insReq.input('boardRole', sql.NVarChar(120), boardRole || null);
    insReq.input('tenure', sql.NVarChar(50), DEFAULT_TENURE);
    insReq.input('thuTu', sql.Int, thuTu);
    insReq.input('isPrimary', sql.Bit, isPrimary);
    await insReq.query(`
      IF NOT EXISTS (
        SELECT 1 FROM dbo.MEMBER_BOARDS
        WHERE MaNhanSu = @memberId AND MaToChuc = @boardId AND NhiemKy = @tenure
      )
      BEGIN
        INSERT INTO dbo.MEMBER_BOARDS (MaNhanSu, MaToChuc, ChucVuTrongBan, NhiemKy, ThuTu, IsPrimary)
        VALUES (@memberId, @boardId, @boardRole, @tenure, @thuTu, @isPrimary);
      END
      ELSE
      BEGIN
        UPDATE dbo.MEMBER_BOARDS
        SET ChucVuTrongBan = COALESCE(@boardRole, ChucVuTrongBan),
            ThuTu = @thuTu,
            IsPrimary = @isPrimary
        WHERE MaNhanSu = @memberId AND MaToChuc = @boardId AND NhiemKy = @tenure;
      END
    `);
  }
}

function normalizeLoaiTo(raw, fallback = null) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const val = String(raw).trim();
  if (val === 'CĐBP' || val.toUpperCase() === 'CDBP') return 'CĐBP';
  if (val.toUpperCase() === 'TCD') return 'TCD';
  return fallback || 'TCD';
}

function normalizeBanChapHanh(raw) {
  if (raw === undefined) return { provided: false, sqlValue: null, parsedValue: null };
  if (raw === null) return { provided: true, sqlValue: null, parsedValue: null };
  if (Array.isArray(raw)) {
    if (raw.length === 0) return { provided: true, sqlValue: null, parsedValue: null };
    return { provided: true, sqlValue: JSON.stringify(raw), parsedValue: raw };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { provided: true, sqlValue: null, parsedValue: null };
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed) && parsed.length === 0) {
        return { provided: true, sqlValue: null, parsedValue: null };
      }
      return { provided: true, sqlValue: JSON.stringify(parsed), parsedValue: parsed };
    } catch {
      return { provided: true, sqlValue: trimmed, parsedValue: null };
    }
  }
  return { provided: true, sqlValue: null, parsedValue: null };
}

async function insertCadreToDb(data) {
  const boardIds = normalizeBoardIds(data.board_ids);
  const hasExplicitBoardId = data.board_id !== undefined && data.board_id !== null && data.board_id !== '';
  const effectiveBoardId = hasExplicitBoardId
    ? (parseInt(data.board_id, 10) || 1)
    : ((boardIds && boardIds.length > 0) ? boardIds[0] : 1);
  const avatar = data.photo || data.AvatarUrl || data.HinhAnh || null;
  const duties = data.duties || data.NhiemVuPhanCong || null;
  const roleLabel = data.role || data.chuc_vu || 'Ủy viên';

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const pool = getMssqlPool();
      const req = pool.request();
      const code = data.code || ('CB_' + Date.now().toString().slice(-4));
      req.input('code', sql.VarChar, code);
      req.input('name', sql.NVarChar, data.name || data.ho_ten || 'Cán bộ mới');
      req.input('email', sql.VarChar, data.email || '');
      req.input('phone', sql.VarChar, data.phone || data.so_dien_thoai || '');
      req.input('degree', sql.NVarChar, data.degree || data.hoc_vi || 'Cử nhân');
      req.input('role', sql.NVarChar, roleLabel);
      req.input('unit', sql.NVarChar, data.unit || data.don_vi || 'Công đoàn TDMU');
      req.input('unitId', sql.Int, parseInt(data.unit_id, 10) || 1);
      req.input('boardId', sql.Int, effectiveBoardId);
      req.input('avatar', sql.NVarChar(500), avatar);
      req.input('duties', sql.NVarChar(1000), duties);

      const query = `
        INSERT INTO dbo.MEMBERS (MaCanBo, HoVaTen, Email, SoDienThoai, HocHamHocVi, ChucVuCongDoan, ChucVuChuyenMon, MaToCongDoan, MaToChuc, AvatarUrl, NhiemVuPhanCong, TrangThai, NgayTao)
        OUTPUT INSERTED.MaNhanSu AS id
        VALUES (@code, @name, @email, @phone, @degree, @role, @unit, @unitId, @boardId, @avatar, @duties, 1, SYSDATETIME())
      `;
      const res = await req.query(query);
      const newId = res.recordset[0].id;
      if (boardIds !== null) {
        await syncMemberBoardsInMssql(pool, newId, boardIds, roleLabel, effectiveBoardId);
      } else if (effectiveBoardId) {
        await syncMemberBoardsInMssql(pool, newId, [effectiveBoardId], roleLabel, effectiveBoardId);
      }
      data.id = newId;
      data.code = code;
      data.board_id = effectiveBoardId;
      if (avatar) data.photo = avatar;
      if (duties) data.duties = duties;
      if (boardIds !== null) data.board_ids = boardIds;
      return data;
    } catch (err) {
      console.error("MSSQL Insert Cadre Error:", err.message);
    }
  }
  const db = loadDB();
  db.members = db.members || [];
  data.id = data.id || (db.members.length ? Math.max(...db.members.map(m => m.id || 0)) + 1 : 1);
  data.code = data.code || ('CB_' + String(data.id).padStart(3, '0'));
  data.board_id = effectiveBoardId;
  if (avatar) {
    data.photo = avatar;
    data.AvatarUrl = avatar;
  }
  if (duties) {
    data.duties = duties;
    data.NhiemVuPhanCong = duties;
  }
  if (boardIds !== null) data.board_ids = boardIds;
  db.members.push(data);
  saveDB(db);
  return data;
}

async function updateCadreInDb(id, data) {
  const numericId = parseInt(id, 10);
  const boardIds = normalizeBoardIds(data.board_ids);
  const hasExplicitBoardId = data.board_id !== undefined && data.board_id !== null && data.board_id !== '';
  const effectiveBoardId = hasExplicitBoardId
    ? (parseInt(data.board_id, 10) || null)
    : ((boardIds && boardIds.length > 0) ? boardIds[0] : null);
  const avatar = data.photo || data.AvatarUrl || data.HinhAnh || null;
  const duties = data.duties || data.NhiemVuPhanCong || null;
  const roleLabel = data.role || data.chuc_vu || null;

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const pool = getMssqlPool();
      const req = pool.request();
      req.input('id', sql.Int, numericId);
      req.input('name', sql.NVarChar, data.name || data.ho_ten || null);
      req.input('email', sql.VarChar, data.email || null);
      req.input('phone', sql.VarChar, data.phone || data.so_dien_thoai || null);
      req.input('degree', sql.NVarChar, data.degree || data.hoc_vi || null);
      req.input('role', sql.NVarChar, roleLabel);
      req.input('unit', sql.NVarChar, data.unit || data.don_vi || null);
      req.input('unitId', sql.Int, data.unit_id ? parseInt(data.unit_id, 10) : null);
      req.input('boardId', sql.Int, effectiveBoardId);
      req.input('avatar', sql.NVarChar(500), avatar);
      req.input('duties', sql.NVarChar(1000), duties);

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

      if (boardIds !== null) {
        await syncMemberBoardsInMssql(pool, numericId, boardIds, roleLabel, effectiveBoardId);
      }
    } catch (err) {
      console.error("MSSQL Update Cadre Error:", err.message);
    }
  }
  const db = loadDB();
  db.members = db.members || [];
  const patch = {
    ...data,
    ...(effectiveBoardId ? { board_id: effectiveBoardId } : {}),
    ...(avatar ? { photo: avatar, AvatarUrl: avatar } : {}),
    ...(duties ? { duties, NhiemVuPhanCong: duties } : {}),
    ...(boardIds !== null ? { board_ids: boardIds } : {})
  };
  const idx = db.members.findIndex(m => m.id == numericId || m.MaNhanSu == numericId);
  if (idx !== -1) {
    db.members[idx] = { ...db.members[idx], ...patch, id: numericId };
    saveDB(db);
    return db.members[idx];
  }
  return { id: numericId, ...patch };
}

async function insertUnionBranchToDb(data) {
  const code = (data.code || data.MaDinhDanh || `TCD_${Date.now()}`).trim();
  const name = (data.name || data.TenToCongDoan || '').trim();
  const leader = (data.leader || data.ToTruong || '').trim();
  const email = (data.email || data.EmailLienHe || '').trim();
  const phone = (data.phone || data.SoDienThoai || '').trim();
  const office = (data.office || data.DiaChiVanPhong || '').trim();
  const loaiTo = normalizeLoaiTo(data.LoaiTo || data.loaiTo || data.type, 'TCD');
  const khoiTrucThuoc = String(data.KhoiTrucThuoc ?? data.khoiTrucThuoc ?? '').trim() || null;
  const donViThanhPhan = String(data.DonViThanhPhan ?? data.units ?? data.donViThanhPhan ?? '').trim() || null;
  const toPho = String(data.ToPho ?? data.deputy ?? data.toPho ?? '').trim() || null;
  const bch = normalizeBanChapHanh(data.BanChapHanhBoPhan !== undefined ? data.BanChapHanhBoPhan : data.banChapHanhBoPhan);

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
      req.input('loaiTo', sql.NVarChar(20), loaiTo);
      req.input('khoiTrucThuoc', sql.NVarChar(200), khoiTrucThuoc);
      req.input('donViThanhPhan', sql.NVarChar(500), donViThanhPhan);
      req.input('toPho', sql.NVarChar(200), toPho);
      req.input('banChapHanhBoPhan', sql.NVarChar(sql.MAX), bch.sqlValue);

      const res = await req.query(`
        INSERT INTO dbo.UNION_BRANCHES (
          MaDinhDanh, TenToCongDoan, ToTruong, EmailLienHe, SoDienThoai, DiaChiVanPhong,
          LoaiTo, KhoiTrucThuoc, DonViThanhPhan, ToPho, BanChapHanhBoPhan, TrangThai, NgayTao
        )
        OUTPUT INSERTED.MaToCongDoan
        VALUES (
          @code, @name, @leader, @email, @phone, @office,
          @loaiTo, @khoiTrucThuoc, @donViThanhPhan, @toPho, @banChapHanhBoPhan, 1, SYSDATETIME()
        )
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
    LoaiTo: loaiTo,
    KhoiTrucThuoc: khoiTrucThuoc,
    DonViThanhPhan: donViThanhPhan,
    units: donViThanhPhan,
    ToPho: toPho,
    deputy: toPho,
    BanChapHanhBoPhan: bch.parsedValue,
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
  const numericId = parseInt(id, 10);
  const loaiTo = normalizeLoaiTo(data.LoaiTo !== undefined ? data.LoaiTo : (data.loaiTo !== undefined ? data.loaiTo : data.type), null);
  const hasKhoi = data.KhoiTrucThuoc !== undefined || data.khoiTrucThuoc !== undefined;
  const khoiTrucThuoc = hasKhoi ? (String(data.KhoiTrucThuoc ?? data.khoiTrucThuoc ?? '').trim() || null) : null;
  const hasDonVi = data.DonViThanhPhan !== undefined || data.units !== undefined || data.donViThanhPhan !== undefined;
  const donViThanhPhan = hasDonVi ? (String(data.DonViThanhPhan ?? data.units ?? data.donViThanhPhan ?? '').trim() || null) : null;
  const hasToPho = data.ToPho !== undefined || data.deputy !== undefined || data.toPho !== undefined;
  const toPho = hasToPho ? (String(data.ToPho ?? data.deputy ?? data.toPho ?? '').trim() || null) : null;
  const bchRaw = data.BanChapHanhBoPhan !== undefined ? data.BanChapHanhBoPhan : data.banChapHanhBoPhan;
  const bch = normalizeBanChapHanh(bchRaw);

  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, numericId);
      req.input('name', sql.NVarChar, data.name || data.TenToCongDoan || null);
      req.input('leader', sql.NVarChar, data.leader || data.ToTruong || null);
      req.input('email', sql.VarChar, data.email || data.EmailLienHe || null);
      req.input('phone', sql.VarChar, data.phone || data.SoDienThoai || null);
      req.input('loaiTo', sql.NVarChar(20), loaiTo);
      req.input('hasKhoi', sql.Bit, hasKhoi ? 1 : 0);
      req.input('khoiTrucThuoc', sql.NVarChar(200), khoiTrucThuoc);
      req.input('hasDonVi', sql.Bit, hasDonVi ? 1 : 0);
      req.input('donVi', sql.NVarChar(500), donViThanhPhan);
      req.input('hasToPho', sql.Bit, hasToPho ? 1 : 0);
      req.input('toPho', sql.NVarChar(200), toPho);
      req.input('hasBch', sql.Bit, bch.provided ? 1 : 0);
      req.input('banChapHanhBoPhan', sql.NVarChar(sql.MAX), bch.sqlValue);

      await req.query(`
        UPDATE dbo.UNION_BRANCHES
        SET TenToCongDoan = COALESCE(@name, TenToCongDoan),
            ToTruong = COALESCE(@leader, ToTruong),
            EmailLienHe = COALESCE(@email, EmailLienHe),
            SoDienThoai = COALESCE(@phone, SoDienThoai),
            LoaiTo = COALESCE(@loaiTo, LoaiTo),
            KhoiTrucThuoc = CASE WHEN @hasKhoi = 1 THEN @khoiTrucThuoc ELSE KhoiTrucThuoc END,
            DonViThanhPhan = CASE WHEN @hasDonVi = 1 THEN @donVi ELSE DonViThanhPhan END,
            ToPho = CASE WHEN @hasToPho = 1 THEN @toPho ELSE ToPho END,
            BanChapHanhBoPhan = CASE WHEN @hasBch = 1 THEN @banChapHanhBoPhan ELSE BanChapHanhBoPhan END
        WHERE MaToCongDoan = @id
      `);
    } catch (err) {
      console.error("MSSQL Update Union Branch Error:", err.message);
    }
  }

  const patch = {
    ...data,
    ...(loaiTo ? { LoaiTo: loaiTo } : {}),
    ...(hasKhoi ? { KhoiTrucThuoc: khoiTrucThuoc } : {}),
    ...(hasDonVi ? { DonViThanhPhan: donViThanhPhan, units: donViThanhPhan } : {}),
    ...(hasToPho ? { ToPho: toPho, deputy: toPho } : {}),
    ...(bch.provided ? { BanChapHanhBoPhan: bch.parsedValue } : {})
  };

  const db = loadDB();
  db.union_branches = db.union_branches || [];
  const idx = db.union_branches.findIndex(u => u.id == numericId || u.MaToCongDoan == numericId);
  if (idx !== -1) {
    db.union_branches[idx] = { ...db.union_branches[idx], ...patch, id: numericId };
    if (db.to_cong_doan) {
      const legacyIdx = db.to_cong_doan.findIndex(u => u.id == numericId || u.MaToCongDoan == numericId);
      if (legacyIdx !== -1) {
        db.to_cong_doan[legacyIdx] = { ...db.to_cong_doan[legacyIdx], ...patch, id: numericId };
      }
    }
    saveDB(db);
    return db.union_branches[idx];
  }
  return { id: numericId, ...patch };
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
