const { loadDB, saveDB } = require('../db');
const { isMssqlConnected, getMssqlPool } = require('./connection');

// 2. DOCUMENTS (dbo.DOCUMENTS)
// =========================================================================
async function getDocumentsFromDb(category = 'all', search = '', hieu_luc = 'all') {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      let query = `
        SELECT 
          DocumentId AS id,
          SoHieuVanBan AS so_hieu,
          TenVanBan AS tieu_de,
          LoaiVanBan AS loai_van_ban,
          CASE 
            WHEN LoaiVanBan = 'tuyentruyen' THEN N'Công văn tuyên truyền'
            WHEN LoaiVanBan = 'kehoach' THEN N'Kế hoạch hoạt động'
            WHEN LoaiVanBan = 'luat' THEN N'Văn bản luật'
            WHEN LoaiVanBan = 'quyetdinh' THEN N'Quyết định'
            ELSE LoaiVanBan
          END AS loai_van_ban_ten,
          CoQuanBanHanh AS co_quan_ban_hanh,
          CONVERT(VARCHAR(10), NgayBanHanh, 120) AS ngay_ban_hanh,
          NguoiKy AS nguoi_ky,
          TepDinhKem AS file_url,
          DungLuong AS dung_luong,
          LuotTai AS luot_tai,
          GhiChu AS ghi_chu,
          COALESCE(HieuLuc, 'con_hieu_luc') AS hieu_luc
        FROM dbo.DOCUMENTS
        WHERE 1=1
      `;
      const req = getMssqlPool().request();
      if (category && category !== 'all') {
        query += " AND LoaiVanBan = @category";
        req.input('category', sql.VarChar, category);
      }
      if (search) {
        query += " AND (SoHieuVanBan LIKE @search OR TenVanBan LIKE @search OR CoQuanBanHanh LIKE @search)";
        req.input('search', sql.NVarChar, `%${search}%`);
      }
      if (hieu_luc && hieu_luc !== 'all') {
        query += " AND HieuLuc = @hieu_luc";
        req.input('hieu_luc', sql.VarChar, hieu_luc);
      }
      query += " ORDER BY NgayBanHanh DESC, DocumentId DESC";
      const result = await req.query(query);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL Documents Error:", err.message);
    }
  }

  const db = loadDB();
  let list = [...(db.documents || [])];
  if (category && category !== 'all') {
    list = list.filter(d => (d.loai_van_ban || d.LoaiVanBan) === category);
  }
  if (search) {
    const q = search.toLowerCase();
    list = list.filter(d =>
      (d.so_hieu || d.SoHieuVanBan || '').toLowerCase().includes(q) ||
      (d.tieu_de || d.TenVanBan || '').toLowerCase().includes(q) ||
      (d.co_quan_ban_hanh || d.CoQuanBanHanh || '').toLowerCase().includes(q)
    );
  }
  if (hieu_luc && hieu_luc !== 'all') {
    list = list.filter(d => (d.hieu_luc || 'con_hieu_luc') === hieu_luc);
  }
  list.sort((a, b) => {
    const dateCmp = String(b.ngay_ban_hanh || b.NgayBanHanh || '').localeCompare(String(a.ngay_ban_hanh || a.NgayBanHanh || ''));
    if (dateCmp !== 0) return dateCmp;
    return (Number(b.id || b.MaVanBan) || 0) - (Number(a.id || a.MaVanBan) || 0);
  });
  return list;
}

async function getDocumentByIdFromDb(id) {
  const numericId = parseInt(id, 10);
  if (!Number.isFinite(numericId)) return null;
  if (isMssqlConnected() && getMssqlPool()) {
    const sql = require('mssql');
    const result = await getMssqlPool().request()
      .input('id', sql.Int, numericId)
      .query(`
        SELECT TOP 1
          DocumentId AS id,
          SoHieuVanBan AS so_hieu,
          TenVanBan AS tieu_de,
          LoaiVanBan AS loai_van_ban,
          CASE 
            WHEN LoaiVanBan = 'tuyentruyen' THEN N'Công văn tuyên truyền'
            WHEN LoaiVanBan = 'kehoach' THEN N'Kế hoạch hoạt động'
            WHEN LoaiVanBan = 'luat' THEN N'Văn bản luật'
            WHEN LoaiVanBan = 'quyetdinh' THEN N'Quyết định'
            ELSE LoaiVanBan
          END AS loai_van_ban_ten,
          CoQuanBanHanh AS co_quan_ban_hanh,
          CONVERT(VARCHAR(10), NgayBanHanh, 120) AS ngay_ban_hanh,
          NguoiKy AS nguoi_ky,
          TepDinhKem AS file_url,
          DungLuong AS dung_luong,
          LuotTai AS luot_tai,
          GhiChu AS ghi_chu,
          COALESCE(HieuLuc, 'con_hieu_luc') AS hieu_luc
        FROM dbo.DOCUMENTS
        WHERE DocumentId = @id
      `);
    return result.recordset[0] || null;
  }
  const db = loadDB();
  return (db.documents || []).find(d => d.id === numericId || d.MaVanBan === numericId) || null;
}

async function insertDocumentToDb(data) {
  if (!(isMssqlConnected() && getMssqlPool())) return null;
  const sql = require('mssql');
  const req = getMssqlPool().request();
  req.input('maNguoiDang', sql.Int, data.authorId || null);
  req.input('soHieu', sql.NVarChar(100), data.so_hieu);
  req.input('tenVanBan', sql.NVarChar(500), data.tieu_de);
  req.input('loaiVanBan', sql.VarChar(50), data.loai_van_ban || 'tuyentruyen');
  req.input('coQuan', sql.NVarChar(255), data.co_quan_ban_hanh || 'Công đoàn Trường ĐH Thủ Dầu Một');
  req.input('ngayBanHanh', sql.Date, data.ngay_ban_hanh || new Date().toISOString().split('T')[0]);
  req.input('nguoiKy', sql.NVarChar(200), data.nguoi_ky || null);
  req.input('tepDinhKem', sql.NVarChar(500), data.file_url || '');
  req.input('dungLuong', sql.VarChar(50), data.dung_luong || '1.5 MB');
  req.input('hieuLuc', sql.VarChar(50), data.hieu_luc || 'con_hieu_luc');

  const res = await req.query(`
    INSERT INTO dbo.DOCUMENTS (
      MaNguoiDang, SoHieuVanBan, TenVanBan, LoaiVanBan, CoQuanBanHanh,
      NgayBanHanh, NguoiKy, TepDinhKem, DungLuong, LuotTai, NgayDang, HieuLuc
    )
    OUTPUT INSERTED.DocumentId AS id
    VALUES (
      @maNguoiDang, @soHieu, @tenVanBan, @loaiVanBan, @coQuan,
      @ngayBanHanh, @nguoiKy, @tepDinhKem, @dungLuong, 0, SYSDATETIME(), @hieuLuc
    )
  `);
  const insertedId = res.recordset[0]?.id;
  return insertedId ? await getDocumentByIdFromDb(insertedId) : null;
}

async function updateDocumentInDb(id, data) {
  if (!(isMssqlConnected() && getMssqlPool())) return null;
  const numericId = parseInt(id, 10);
  const existing = await getDocumentByIdFromDb(numericId);
  if (!existing) return null;

  const sql = require('mssql');
  const req = getMssqlPool().request();
  req.input('id', sql.Int, numericId);
  req.input('soHieu', sql.NVarChar(100), data.so_hieu || existing.so_hieu);
  req.input('tenVanBan', sql.NVarChar(500), data.tieu_de || existing.tieu_de);
  req.input('loaiVanBan', sql.VarChar(50), data.loai_van_ban || existing.loai_van_ban);
  req.input('coQuan', sql.NVarChar(255), data.co_quan_ban_hanh || existing.co_quan_ban_hanh);
  req.input('ngayBanHanh', sql.Date, data.ngay_ban_hanh || existing.ngay_ban_hanh);
  req.input('nguoiKy', sql.NVarChar(200), data.nguoi_ky || existing.nguoi_ky);
  req.input('tepDinhKem', sql.NVarChar(500), data.file_url !== undefined ? data.file_url : existing.file_url);
  req.input('dungLuong', sql.VarChar(50), data.dung_luong || existing.dung_luong);
  req.input('hieuLuc', sql.VarChar(50), data.hieu_luc || existing.hieu_luc);

  await req.query(`
    UPDATE dbo.DOCUMENTS
    SET
      SoHieuVanBan = @soHieu,
      TenVanBan = @tenVanBan,
      LoaiVanBan = @loaiVanBan,
      CoQuanBanHanh = @coQuan,
      NgayBanHanh = @ngayBanHanh,
      NguoiKy = @nguoiKy,
      TepDinhKem = @tepDinhKem,
      DungLuong = @dungLuong,
      HieuLuc = @hieuLuc
    WHERE DocumentId = @id
  `);
  return await getDocumentByIdFromDb(numericId);
}

async function deleteDocumentFromDb(id) {
  if (!(isMssqlConnected() && getMssqlPool())) return false;
  const numericId = parseInt(id, 10);
  const sql = require('mssql');
  const res = await getMssqlPool().request()
    .input('id', sql.Int, numericId)
    .query('DELETE FROM dbo.DOCUMENTS WHERE DocumentId = @id');
  return (res.rowsAffected?.[0] || 0) > 0;
}

async function incrementDocumentDownloadInDb(id) {
  if (!(isMssqlConnected() && getMssqlPool())) return false;
  const numericId = parseInt(id, 10);
  const sql = require('mssql');
  const res = await getMssqlPool().request()
    .input('id', sql.Int, numericId)
    .query('UPDATE dbo.DOCUMENTS SET LuotTai = COALESCE(LuotTai, 0) + 1 WHERE DocumentId = @id');
  return (res.rowsAffected?.[0] || 0) > 0;
}

// =========================================================================

// 6. WELFARE (dbo.WELFARE_PROGRAMS) - QUẢN LÝ BÀI ĐĂNG THÔNG BÁO & VĂN BẢN PDF
// =========================================================================
const WELFARE_CATEGORY_LABELS = {
  thong_bao: 'Thông Báo Phúc Lợi',
  uu_dai: 'Ưu Đãi & Hợp Tác',
  le_tet: 'Chăm Lo Lễ Tết',
  nu_cong: 'Chính Sách Nữ Công',
  tro_cap: 'Trợ Cấp Khó Khăn',
  vay_von: 'Vay Vốn CEP',
  y_te: 'Khám Sức Khỏe & Y Tế'
};

async function getWelfareFromDb(category = 'all', search = '') {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      let query = `
        SELECT 
          PhucLoiId AS id, 
          MaPhucLoi AS code, 
          TieuDe AS title, 
          ChuyenMuc AS category,
          CASE 
            WHEN ChuyenMuc = 'le_tet' THEN N'Chăm Lo Lễ Tết'
            WHEN ChuyenMuc = 'nu_cong' THEN N'Chính Sách Nữ Công'
            WHEN ChuyenMuc = 'tro_cap' THEN N'Trợ Cấp Khó Khăn'
            WHEN ChuyenMuc = 'vay_von' THEN N'Vay Vốn CEP'
            WHEN ChuyenMuc = 'y_te' THEN N'Khám Sức Khỏe & Y Tế'
            WHEN ChuyenMuc = 'uu_dai' THEN N'Ưu Đãi & Hợp Tác'
            WHEN ChuyenMuc = 'thong_bao' THEN N'Thông Báo Phúc Lợi'
            ELSE N'Chính Sách Chăm Lo'
          END AS category_name,
          DoiTuongHuong AS target,
          DoiTuongHuong AS target_audience,
          DoiTuongHuong AS DoiTuongHuong,
          MucHoTro AS budget_range,
          MucHoTro AS amount,
          MucHoTro AS MucHoTro,
          MoTa AS description,
          COALESCE(NoiDung, MoTa) AS content,
          COALESCE(FilePdfUrl, '') AS file_url,
          COALESCE(DungLuongPdf, '') AS file_size,
          COALESCE(HinhAnh, '/images/banner.jpg') AS image,
          COALESCE(DonViBanHanh, N'Công đoàn Trường ĐH Thủ Dầu Một') AS issuer,
          COALESCE(NgayBanHanh, CONVERT(VARCHAR(10), NgayTao, 120)) AS date,
          COALESCE(LuotTai, 0) AS downloads_count,
          COALESCE(LuotXem, 0) AS views_count,
          Icon AS icon,
          CASE 
            WHEN ChuyenMuc = 'le_tet' THEN 'warning'
            WHEN ChuyenMuc = 'nu_cong' THEN 'danger'
            WHEN ChuyenMuc = 'tro_cap' THEN 'info'
            WHEN ChuyenMuc = 'vay_von' THEN 'success'
            WHEN ChuyenMuc = 'y_te' THEN 'primary'
            ELSE 'primary'
          END AS color,
          COALESCE(TrangThai, 'published') AS status,
          CONVERT(VARCHAR(19), NgayTao, 120) AS created_at
        FROM dbo.WELFARE_PROGRAMS
        WHERE 1=1
      `;
      const req = getMssqlPool().request();
      if (category && category !== 'all') {
        query += " AND ChuyenMuc = @cat";
        req.input('cat', sql.VarChar, category);
      }
      if (search && search.trim()) {
        query += " AND (TieuDe LIKE @q OR MaPhucLoi LIKE @q OR MoTa LIKE @q OR DonViBanHanh LIKE @q)";
        req.input('q', sql.NVarChar, `%${search.trim()}%`);
      }
      query += " ORDER BY NgayBanHanh DESC, PhucLoiId DESC";
      const result = await req.query(query);
      return result.recordset;
    } catch (err) {
      console.error("MSSQL Welfare Error:", err.message);
    }
  }
  const db = loadDB();
  let list = (db.welfare_programs || db.phuc_loi || []).map((w) => ({
    ...w,
    category_name: w.category_name || WELFARE_CATEGORY_LABELS[w.category] || 'Chính Sách Chăm Lo',
    target_audience: w.target_audience || w.target || w.DoiTuongHuong || '',
    issuer: w.issuer || w.DonViBanHanh || 'Công đoàn Trường ĐH Thủ Dầu Một'
  }));
  if (category && category !== 'all') {
    list = list.filter(w => w.category === category);
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter(w =>
      (w.title || '').toLowerCase().includes(q) ||
      (w.code || '').toLowerCase().includes(q) ||
      (w.description || '').toLowerCase().includes(q) ||
      (w.issuer || '').toLowerCase().includes(q) ||
      (w.target_audience || '').toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => {
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
  return list;
}

async function insertWelfarePostToDb(data) {
  let newId = Date.now();
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('code', sql.VarChar, data.code || `PL-${Date.now().toString().slice(-4)}`);
      req.input('title', sql.NVarChar, data.title || 'Thông báo phúc lợi mới');
      req.input('cat', sql.VarChar, data.category || 'tro_cap');
      req.input('target', sql.NVarChar, data.target || data.target_audience || 'Toàn thể cán bộ, giảng viên, đoàn viên');
      req.input('budget', sql.NVarChar, data.budget_range || data.amount || '');
      req.input('desc', sql.NVarChar, data.description || '');
      req.input('content', sql.NVarChar, data.content || data.description || '');
      req.input('fileUrl', sql.VarChar, data.file_url || '');
      req.input('fileSize', sql.VarChar, data.file_size || '');
      req.input('image', sql.VarChar, data.image || '/images/banner.jpg');
      req.input('issuer', sql.NVarChar, data.issuer || 'Công đoàn Trường ĐH Thủ Dầu Một');
      req.input('date', sql.VarChar, data.date || new Date().toISOString().substring(0, 10));
      req.input('icon', sql.VarChar, data.icon || 'fa-file-pdf');
      req.input('status', sql.VarChar, data.status || 'published');

      const res = await req.query(`
        INSERT INTO dbo.WELFARE_PROGRAMS (
          MaPhucLoi, TieuDe, ChuyenMuc, DoiTuongHuong, MucHoTro, MoTa, NoiDung,
          FilePdfUrl, DungLuongPdf, HinhAnh, DonViBanHanh, NgayBanHanh, Icon, TrangThai, NgayTao, LuotTai, LuotXem
        )
        OUTPUT INSERTED.PhucLoiId
        VALUES (
          @code, @title, @cat, @target, @budget, @desc, @content,
          @fileUrl, @fileSize, @image, @issuer, @date, @icon, @status, SYSDATETIME(), 0, 0
        )
      `);
      if (res.recordset && res.recordset.length > 0) {
        newId = res.recordset[0].PhucLoiId;
      }
    } catch (err) {
      console.error("MSSQL insertWelfarePost Error:", err.message);
    }
  }

  // Sync to JSON db
  const db = loadDB();
  db.welfare_programs = db.welfare_programs || [];
  const newItem = {
    id: newId,
    code: data.code || `PL-${Date.now().toString().slice(-4)}`,
    title: data.title,
    category: data.category || 'tro_cap',
    target: data.target || 'Toàn thể cán bộ, giảng viên, đoàn viên',
    description: data.description || '',
    content: data.content || '',
    file_url: data.file_url || '',
    file_size: data.file_size || '',
    image: data.image || '/images/banner.jpg',
    issuer: data.issuer || 'Công đoàn Trường ĐH Thủ Dầu Một',
    date: data.date || new Date().toISOString().substring(0, 10),
    downloads_count: 0,
    views_count: 0,
    status: data.status || 'published',
    created_at: new Date().toISOString()
  };
  db.welfare_programs.unshift(newItem);
  saveDB(db);
  return newItem;
}

async function updateWelfarePostInDb(id, data) {
  const idNum = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, idNum);
      req.input('code', sql.VarChar, data.code || null);
      req.input('title', sql.NVarChar, data.title || null);
      req.input('cat', sql.VarChar, data.category || null);
      req.input('target', sql.NVarChar, data.target || null);
      req.input('budget', sql.NVarChar, data.budget_range || null);
      req.input('desc', sql.NVarChar, data.description || null);
      req.input('content', sql.NVarChar, data.content || null);
      req.input('fileUrl', sql.VarChar, data.file_url || null);
      req.input('fileSize', sql.VarChar, data.file_size || null);
      req.input('image', sql.VarChar, data.image || null);
      req.input('issuer', sql.NVarChar, data.issuer || null);
      req.input('date', sql.VarChar, data.date || null);
      req.input('status', sql.VarChar, data.status || null);

      await req.query(`
        UPDATE dbo.WELFARE_PROGRAMS
        SET MaPhucLoi = COALESCE(@code, MaPhucLoi),
            TieuDe = COALESCE(@title, TieuDe),
            ChuyenMuc = COALESCE(@cat, ChuyenMuc),
            DoiTuongHuong = COALESCE(@target, DoiTuongHuong),
            MucHoTro = COALESCE(@budget, MucHoTro),
            MoTa = COALESCE(@desc, MoTa),
            NoiDung = COALESCE(@content, NoiDung),
            FilePdfUrl = COALESCE(@fileUrl, FilePdfUrl),
            DungLuongPdf = COALESCE(@fileSize, DungLuongPdf),
            HinhAnh = COALESCE(@image, HinhAnh),
            DonViBanHanh = COALESCE(@issuer, DonViBanHanh),
            NgayBanHanh = COALESCE(@date, NgayBanHanh),
            TrangThai = COALESCE(@status, TrangThai)
        WHERE PhucLoiId = @id
      `);
      return true;
    } catch (err) {
      console.error("MSSQL updateWelfarePost Error:", err.message);
    }
  }

  // Update in JSON db
  const db = loadDB();
  const list = db.welfare_programs || db.phuc_loi || [];
  const item = list.find(w => w.id === idNum);
  if (item) {
    Object.assign(item, data);
    saveDB(db);
    return true;
  }
  return false;
}

async function deleteWelfarePostFromDb(id) {
  const idNum = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, idNum);
      await req.query(`DELETE FROM dbo.WELFARE_PROGRAMS WHERE PhucLoiId = @id`);
      return true;
    } catch (err) {
      console.error("MSSQL deleteWelfarePost Error:", err.message);
    }
  }
  const db = loadDB();
  if (db.welfare_programs) {
    db.welfare_programs = db.welfare_programs.filter(w => w.id !== idNum);
    saveDB(db);
  }
  return true;
}

async function incrementWelfarePdfDownloadInDb(id) {
  const idNum = parseInt(id);
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, idNum);
      await req.query(`UPDATE dbo.WELFARE_PROGRAMS SET LuotTai = COALESCE(LuotTai, 0) + 1 WHERE PhucLoiId = @id`);
    } catch {}
  }
}

// =========================================================================

// =========================================================================
// 8. TEMPLATES (dbo.TEMPLATES)
// =========================================================================
async function getTemplatesFromDb(category = 'all', search = '') {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      let query = `
        SELECT 
          TemplateId AS id,
          MaHieu AS code,
          TenBieuMau AS title,
          ChuyenMuc AS category,
          COALESCE(TenChuyenMuc, N'Biểu Mẫu Nghiệp Vụ') AS categoryName,
          MoTa AS description,
          DinhDang AS file_type,
          DungLuong AS file_size,
          DuongDanFile AS file_url,
          LuotTai AS downloads_count,
          CONVERT(VARCHAR(19), NgayTao, 120) AS created_at
        FROM dbo.TEMPLATES
        WHERE TrangThai = 1
      `;
      const req = getMssqlPool().request();
      if (category && category !== 'all') {
        query += " AND ChuyenMuc = @category";
        req.input('category', sql.VarChar, category);
      }
      if (search) {
        query += " AND (MaHieu LIKE @search OR TenBieuMau LIKE @search OR MoTa LIKE @search)";
        req.input('search', sql.NVarChar, `%${search}%`);
      }
      query += " ORDER BY TemplateId ASC";
      const res = await req.query(query);
      return res.recordset;
    } catch (err) {
      console.error("MSSQL Templates Error:", err.message);
    }
  }
  const db = loadDB();
  let list = db.templates || [];
  if (category && category !== 'all') list = list.filter(t => t.category === category);
  if (search) {
    const q = search.toLowerCase();
    list = list.filter(t => (t.title || '').toLowerCase().includes(q) || (t.code || '').toLowerCase().includes(q));
  }
  return list;
}

async function getTemplateByIdFromDb(id) {
  const numericId = parseInt(id, 10);
  if (!Number.isFinite(numericId)) return null;
  if (isMssqlConnected() && getMssqlPool()) {
    const sql = require('mssql');
    const res = await getMssqlPool().request()
      .input('id', sql.Int, numericId)
      .query(`
        SELECT TOP 1
          TemplateId AS id,
          MaHieu AS code,
          TenBieuMau AS title,
          ChuyenMuc AS category,
          COALESCE(TenChuyenMuc, N'Biểu Mẫu Nghiệp Vụ') AS categoryName,
          MoTa AS description,
          DinhDang AS file_type,
          DungLuong AS file_size,
          DuongDanFile AS file_url,
          LuotTai AS downloads_count,
          CONVERT(VARCHAR(19), NgayTao, 120) AS created_at
        FROM dbo.TEMPLATES
        WHERE TemplateId = @id AND TrangThai = 1
      `);
    return res.recordset[0] || null;
  }
  const db = loadDB();
  return (db.templates || []).find(t => t.id === numericId) || null;
}

async function insertTemplateToDb(data) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('code', sql.VarChar, data.code);
      req.input('title', sql.NVarChar, data.title);
      req.input('category', sql.VarChar, data.category || 'doan_vien');
      req.input('categoryName', sql.NVarChar, data.categoryName || 'Đoàn Viên & Gia Nhập');
      req.input('description', sql.NVarChar, data.description || '');
      req.input('file_type', sql.VarChar, data.file_type || 'docx');
      req.input('file_size', sql.VarChar, data.file_size || '4.0 KB');
      req.input('file_url', sql.VarChar, data.file_url);

      const query = `
        INSERT INTO dbo.TEMPLATES (MaHieu, TenBieuMau, ChuyenMuc, TenChuyenMuc, MoTa, DinhDang, DungLuong, DuongDanFile, LuotTai, TrangThai, NgayTao)
        OUTPUT INSERTED.TemplateId AS id
        VALUES (@code, @title, @category, @categoryName, @description, @file_type, @file_size, @file_url, 0, 1, SYSDATETIME())
      `;
      const res = await req.query(query);
      data.id = res.recordset[0].id;
      return data;
    } catch (err) {
      console.error("MSSQL Insert Template Error:", err.message);
    }
  }
  return null;
}

async function updateTemplateInDb(id, data) {
  if (!(isMssqlConnected() && getMssqlPool())) return null;
  const numericId = parseInt(id, 10);
  const existing = await getTemplateByIdFromDb(numericId);
  if (!existing) return null;

  const sql = require('mssql');
  const req = getMssqlPool().request();
  req.input('id', sql.Int, numericId);
  req.input('code', sql.VarChar, data.code !== undefined ? data.code : existing.code);
  req.input('title', sql.NVarChar, data.title !== undefined ? data.title : existing.title);
  req.input('category', sql.VarChar, data.category !== undefined ? data.category : existing.category);
  req.input('categoryName', sql.NVarChar, data.categoryName !== undefined ? data.categoryName : existing.categoryName);
  req.input('description', sql.NVarChar, data.description !== undefined ? data.description : (existing.description || ''));
  req.input('file_type', sql.VarChar, data.file_type !== undefined ? data.file_type : existing.file_type);
  req.input('file_size', sql.VarChar, data.file_size !== undefined ? data.file_size : existing.file_size);
  req.input('file_url', sql.VarChar, data.file_url !== undefined ? data.file_url : existing.file_url);

  await req.query(`
    UPDATE dbo.TEMPLATES
    SET
      MaHieu = @code,
      TenBieuMau = @title,
      ChuyenMuc = @category,
      TenChuyenMuc = @categoryName,
      MoTa = @description,
      DinhDang = @file_type,
      DungLuong = @file_size,
      DuongDanFile = @file_url
    WHERE TemplateId = @id AND TrangThai = 1
  `);
  return await getTemplateByIdFromDb(numericId);
}

async function deleteTemplateFromDb(id) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, id);
      await req.query("DELETE FROM dbo.TEMPLATES WHERE TemplateId = @id");
      return true;
    } catch (err) {
      console.error("MSSQL Delete Template Error:", err.message);
    }
  }
  return false;
}

async function incrementTemplateDownloadInDb(id) {
  if (isMssqlConnected() && getMssqlPool()) {
    try {
      const sql = require('mssql');
      const req = getMssqlPool().request();
      req.input('id', sql.Int, id);
      await req.query("UPDATE dbo.TEMPLATES SET LuotTai = LuotTai + 1 WHERE TemplateId = @id");
      return true;
    } catch (err) {
      console.error("MSSQL Increment Download Error:", err.message);
    }
  }
  return false;
}


module.exports = {
  getDocumentsFromDb,
  getDocumentByIdFromDb,
  insertDocumentToDb,
  updateDocumentInDb,
  deleteDocumentFromDb,
  incrementDocumentDownloadInDb,
  getWelfareFromDb,
  insertWelfarePostToDb,
  updateWelfarePostInDb,
  deleteWelfarePostFromDb,
  incrementWelfarePdfDownloadInDb,
  getTemplatesFromDb,
  getTemplateByIdFromDb,
  insertTemplateToDb,
  updateTemplateInDb,
  deleteTemplateFromDb,
  incrementTemplateDownloadInDb
};
