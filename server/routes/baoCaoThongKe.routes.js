/**
 * ============================================================================
 * BÁO CÁO THÁNG 16 TỔ CÔNG ĐOÀN (dbo.MONTHLY_REPORTS - Single Source of Truth)
 * Đọc/ghi trực tiếp qua SQL Server, chấm dứt tình trạng lệch dữ liệu JSON.
 * ============================================================================
 */

const express = require('express');
const sql = require('mssql');
const router = express.Router();
const { loadDB, saveDB } = require('../db');
const { getMonthlyReportsFromDb, getMssqlPool, getOrgDataFromDb } = require('../mssql_db');
const { requireStaff } = require('../middleware/auth.middleware');

router.use(requireStaff);

router.get('/', async (req, res) => {
  try {
    let reports = await getMonthlyReportsFromDb();
    const { month, year, union_id } = req.query;

    if (month) {
      reports = reports.filter((r) => String(r.month) === String(month));
    }
    if (year) {
      reports = reports.filter((r) => String(r.year) === String(year));
    }
    if (union_id) {
      reports = reports.filter((r) => String(r.union_id) === String(union_id) || String(r.unit_id) === String(union_id));
    }

    res.json({ success: true, count: reports.length, data: reports });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const now = new Date();
    const month = parseInt(req.body.month, 10) || (now.getMonth() + 1);
    const year = parseInt(req.body.year, 10) || now.getFullYear();
    const branchIdInput = req.body.unit_id || req.body.union_id;

    const pool = getMssqlPool ? getMssqlPool() : null;
    if (pool && pool.connected) {
      // Tra cứu MaToCongDoan thật từ dbo.UNION_BRANCHES
      let maToCongDoan = parseInt(branchIdInput, 10) || null;
      if (!maToCongDoan && branchIdInput) {
        const br = await pool.request()
          .input('code', sql.VarChar(50), String(branchIdInput))
          .query('SELECT TOP 1 MaToCongDoan FROM dbo.UNION_BRANCHES WHERE MaDinhDanh = @code');
        maToCongDoan = br.recordset?.[0]?.MaToCongDoan || 1;
      }
      if (!maToCongDoan) maToCongDoan = 1;

      const reqSql = pool.request();
      reqSql.input('maToCongDoan', sql.Int, maToCongDoan);
      reqSql.input('maNguoiBaoCao', sql.Int, req.user?.id || 1);
      reqSql.input('thang', sql.Int, month);
      reqSql.input('nam', sql.Int, year);
      reqSql.input('tongCBNV', sql.Int, parseInt(req.body.total_staff, 10) || 0);
      reqSql.input('tongDV', sql.Int, parseInt(req.body.total_union_members, 10) || 0);
      reqSql.input('tongNuDV', sql.Int, parseInt(req.body.female_union_members, 10) || 0);
      reqSql.input('ketNap', sql.Int, parseInt(req.body.new_members_month, 10) || 0);
      reqSql.input('sangDang', sql.Int, parseInt(req.body.party_introduced_members, 10) || 0);
      reqSql.input('duocChamLo', sql.Int, parseInt(req.body.cared_members_count, 10) || 0);
      reqSql.input('tienChamLo', sql.Decimal(18, 2), parseFloat(req.body.total_care_fund) || 0);
      reqSql.input('omDau', sql.Int, parseInt(req.body.severe_illness_count, 10) || 0);
      reqSql.input('taiNan', sql.Int, parseInt(req.body.work_accidents_count, 10) || 0);
      reqSql.input('kiemTra', sql.Int, parseInt(req.body.inspection_sessions_count, 10) || 0);
      reqSql.input('buoiTuyenTruyen', sql.Int, parseInt(req.body.propaganda_sessions_count, 10) || 0);
      reqSql.input('noiDungTT', sql.NVarChar(sql.MAX), req.body.propaganda_content || '');
      reqSql.input('hoatDongKhac', sql.NVarChar(sql.MAX), req.body.other_activities || '');
      reqSql.input('keHoach', sql.NVarChar(sql.MAX), req.body.next_month_plan || '');
      reqSql.input('kienNghi', sql.NVarChar(sql.MAX), req.body.recommendations || '');
      reqSql.input('linkMinhChung', sql.VarChar(500), req.body.proof_url || '');

      const inserted = await reqSql.query(`
        INSERT INTO dbo.MONTHLY_REPORTS (
          MaToCongDoan, MaNguoiBaoCao, ThangBaoCao, NamBaoCao,
          TongSoCBNV, TongSoDoanVien, TongSoNuDoanVien, SoDoanVienKetNap,
          SoDoanVienUuTuSangDang, SoNguoiDuocChamLo, TongTienChamLo,
          SoDoanVienOmDau, SoVuTaiNanLaoDong, SoCuocKiemTra, SoBuoiTuyenTruyen,
          NoiDungTuyenTruyen, HoatDongKhac, KeHoachThangToi, KienNghiNhaTruong,
          LinkMinhChung, TrangThai, NgayNop
        )
        OUTPUT INSERTED.ReportId
        VALUES (
          @maToCongDoan, @maNguoiBaoCao, @thang, @nam,
          @tongCBNV, @tongDV, @tongNuDV, @ketNap,
          @sangDang, @duocChamLo, @tienChamLo,
          @omDau, @taiNan, @kiemTra, @buoiTuyenTruyen,
          @noiDungTT, @hoatDongKhac, @keHoach, @kienNghi,
          @linkMinhChung, 'submitted', SYSUTCDATETIME()
        )
      `);

      return res.status(201).json({
        success: true,
        message: 'Nộp báo cáo tháng thành công vào SQL Server!',
        data: { id: inserted.recordset?.[0]?.ReportId, month, year, unit_id: maToCongDoan, status: 'submitted' }
      });
    }

    // Fallback dev offline nếu không có SQL Server
    const db = loadDB();
    if (!db.monthly_reports) db.monthly_reports = [];
    const newReport = {
      id: db.monthly_reports.length > 0 ? Math.max(...db.monthly_reports.map((r) => r.id)) + 1 : 1,
      union_id: req.body.union_id || 'TCD_01',
      union_name: req.body.union_name || 'Công đoàn cơ sở',
      month,
      year,
      reporter_name: req.body.reporter_name || req.user?.ho_ten || '',
      reporter_email: req.body.reporter_email || req.user?.email || '',
      timestamp: now.toISOString(),
      total_staff: parseInt(req.body.total_staff, 10) || 0,
      total_union_members: parseInt(req.body.total_union_members, 10) || 0,
      female_union_members: parseInt(req.body.female_union_members, 10) || 0,
      total_care_fund: parseFloat(req.body.total_care_fund) || 0,
      status: 'submitted'
    };
    db.monthly_reports.push(newReport);
    saveDB(db);
    return res.status(201).json({ success: true, message: 'Nộp báo cáo tháng thành công!', data: newReport });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/summary', async (req, res) => {
  try {
    const now = new Date();
    const targetMonth = parseInt(req.query.month, 10) || (now.getMonth() + 1);
    const targetYear = parseInt(req.query.year, 10) || now.getFullYear();

    const [org, reports] = await Promise.all([
      getOrgDataFromDb(),
      getMonthlyReportsFromDb()
    ]);

    const tradeUnions = org.units || org.union_branches || [];
    const monthReports = (reports || []).filter(
      (r) => Number(r.month) === targetMonth && Number(r.year) === targetYear
    );

    const summary = tradeUnions.map((tu, idx) => {
      const report = monthReports.find(
        (r) => String(r.union_id) === String(tu.id) || String(r.union_id) === String(tu.code) || String(r.unit_id) === String(tu.id)
      );
      return {
        stt: idx + 1,
        union_id: tu.code || tu.id,
        union_name: tu.name || tu.ten_to_cong_doan,
        category: tu.category || 'Tổ Công đoàn',
        has_submitted: Boolean(report),
        reporter_name: report ? (report.reporter_name || 'Đã nộp') : 'Chưa nộp',
        timestamp: report ? (report.timestamp || report.submitted_at || '') : '',
        total_members: report ? (Number(report.total_union_members) || 0) : 0,
        female_members: report ? (Number(report.female_union_members) || 0) : 0,
        care_fund: report ? (Number(report.total_care_fund) || 0) : 0,
        propaganda_sessions: report ? (Number(report.propaganda_sessions_count) || 0) : 0,
        party_introduced: report ? (Number(report.party_introduced_members) || 0) : 0,
        proof_url: report ? (report.proof_url || '') : ''
      };
    });

    const totalSubmitted = summary.filter((s) => s.has_submitted).length;
    const totalCareFund = summary.reduce((sum, s) => sum + s.care_fund, 0);
    const totalMembers = summary.reduce((sum, s) => sum + s.total_members, 0);

    res.json({
      success: true,
      month: targetMonth,
      year: targetYear,
      stats: {
        total_unions: tradeUnions.length,
        submitted_count: totalSubmitted,
        pending_count: Math.max(0, tradeUnions.length - totalSubmitted),
        submission_rate: Math.round((totalSubmitted / (tradeUnions.length || 1)) * 100),
        total_care_fund: totalCareFund,
        total_members: totalMembers
      },
      data: summary
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
