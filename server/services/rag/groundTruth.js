/**
 * Structured ground truth from MSSQL (site settings, leaders, boards, units, documents, welfare) and exact entity lookup.
 */

'use strict';

const { loadDB } = require('../../db');
const { listMediaAssets } = require('../mediaAssets.service');
const { getMssqlPool, isMssqlConnected, getArticlesFromDb, getDocumentsFromDb, getTemplatesFromDb, getWelfareFromDb, getOrgDataFromDb, getSiteSettingsFromDb } = require('../../mssql_db');
const { normalizeVietnamese, stripHtmlToPlain, tokenizeNormalized, formatBanChapHanhBoPhan } = require('./textUtils');

async function fetchAllMediaAssetsForKnowledge() {
  const pool = getMssqlPool();
  if (isMssqlConnected() && pool) {
    try {
      const res = await pool.request().query(`
        SELECT TOP 500
          AssetId, StorageProvider, FileName, ObjectKey, ThumbKey,
          MimeType, SizeBytes, Sha256Hash, AltText, AiCaption, UploadedBy, CreatedAt
        FROM dbo.MEDIA_ASSETS
        ORDER BY CreatedAt DESC, AssetId DESC
      `);
      return res.recordset || [];
    } catch {
      return await listMediaAssets(200, '').catch(() => []);
    }
  }
  return await listMediaAssets(200, '').catch(() => []);
}

/**
 * Lay Structured Ground Truth truc tiep tu MSSQL (fallback JSON neu mat ket noi)
 */
async function getOfficialGroundTruthSnapshot() {
  let siteSettings = null;
  let orgData = null;
  let documents = [];
  let templates = [];
  let welfare = [];
  let articles = [];
  let mediaAssets = [];

  try {
    const [s, o, d, t, w, a, m] = await Promise.all([
      getSiteSettingsFromDb().catch(() => null),
      getOrgDataFromDb().catch(() => null),
      getDocumentsFromDb().catch(() => []),
      getTemplatesFromDb().catch(() => []),
      getWelfareFromDb().catch(() => []),
      getArticlesFromDb('all', 'published').catch(() => []),
      fetchAllMediaAssetsForKnowledge().catch(() => [])
    ]);
    siteSettings = s;
    orgData = o;
    documents = Array.isArray(d) ? d : [];
    templates = Array.isArray(t) ? t : [];
    welfare = Array.isArray(w) ? w : [];
    articles = Array.isArray(a) ? a : [];
    mediaAssets = Array.isArray(m) ? m : [];
  } catch {}

  const fallback = loadDB();
  if (!siteSettings) {
    siteSettings = fallback.siteSettings || fallback.site_settings || {
      siteName: 'CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT',
      hotline: '(0274) 3.815.184',
      email: 'congdoan@tdmu.edu.vn',
      address: 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh'
    };
  }

  const leaders = [];
  const seenLeaderIds = new Set();
  const pushLeader = (item, groupLabel) => {
    if (!item) return;
    const id = String(item.id || item.MaCanBo || item.code || item.name || item.HoTen || '');
    if (!id || seenLeaderIds.has(id)) return;
    seenLeaderIds.add(id);
    leaders.push({
      id,
      code: item.code || item.MaCanBo || id,
      name: (item.name || item.HoTen || item.HoVaTen || '').trim(),
      degree: (item.degree || item.HocVi || item.HocHamHocVi || '').trim(),
      role: (item.role || item.position || item.ChucVuCongDoan || item.ChucVu || '').trim(),
      department: (item.department || item.unit || item.DonViChuyenMon || item.ChucVuChuyenMon || '').trim(),
      duties: (item.duties || item.NhiemVuPhanCong || '').trim(),
      email: (item.email || item.Email || '').trim(),
      boards: Array.isArray(item.boards) ? item.boards : [],
      group: groupLabel
    });
  };

  const boardAssignMap = new Map();
  for (const mb of (orgData?.memberBoards || [])) {
    const key = String(mb.memberId || '');
    if (!key) continue;
    const list = boardAssignMap.get(key) || [];
    list.push(`${mb.boardName}${mb.boardRole ? ` (${mb.boardRole})` : ''}`);
    boardAssignMap.set(key, list);
  }

  if (orgData) {
    (orgData.cadres || []).forEach((x) => {
      const extraBoards = boardAssignMap.get(String(x.id || '')) || [];
      pushLeader(
        { ...x, department: x.unit || x.department || '', extraBoards },
        extraBoards.length ? extraBoards.join('; ') : 'Ban Chấp hành Công đoàn'
      );
    });
    (orgData.standingCommittee || orgData.banThuongVu || []).forEach((x) => pushLeader(x, 'Ban Thường vụ'));
    (orgData.executiveCommittee || orgData.banChapHanh || []).forEach((x) => pushLeader(x, 'Ban Chấp hành'));
    (orgData.inspectionCommittee || orgData.uyBanKiemTra || []).forEach((x) => pushLeader(x, 'Ủy ban Kiểm tra'));
    (orgData.allLeaders || orgData.leaders || []).forEach((x) => pushLeader(x, 'Cán bộ Công đoàn'));
  }

  const boards = (orgData?.specializedBoards || orgData?.boards || []).map((b, idx) => ({
    id: String(b.id || b.MaBan || b.MaToChuc || idx + 1),
    name: (b.name || b.TenBan || b.TenToChuc || '').trim(),
    head: (b.head || b.TruongBan || '').trim(),
    tenure: (b.tenure || b.NhiemKy || '').trim(),
    description: (b.description || b.NhiemVu || b.MoTaChucNang || '').trim()
  }));

  const units = (orgData?.unionBranches || orgData?.units || orgData?.toCongDoan || fallback.union_branches || []).map((u, idx) => ({
    id: String(u.id || u.MaToCongDoan || idx + 1),
    code: (u.code || u.MaDinhDanh || '').trim(),
    name: (u.name || u.TenToCongDoan || '').trim(),
    loaiTo: (u.LoaiTo || u.loaiTo || 'TCD').trim(),
    khoiTrucThuoc: (u.KhoiTrucThuoc || u.khoiTrucThuoc || '').trim(),
    leader: (u.leader || u.ToTruong || '').trim(),
    deputy: (u.ToPho || u.deputy || u.toPho || '').trim(),
    banChapHanhBoPhan: u.BanChapHanhBoPhan || u.banChapHanhBoPhan || null,
    banChapHanhText: formatBanChapHanhBoPhan(u.BanChapHanhBoPhan || u.banChapHanhBoPhan),
    units: (u.units || u.DonViThanhPhan || u.KhoiTrucThuoc || '').trim(),
    email: (u.email || u.EmailLienHe || '').trim(),
    phone: (u.phone || u.SoDienThoai || '').trim()
  }));

  return {
    siteSettings,
    leaders,
    boards,
    units,
    documents,
    templates,
    welfare,
    articles,
    mediaAssets
  };
}

/**
 * Tra cuu chinh xac Structured Truth theo tu khoa (dung cho Tool & Fact-Check)
 */
async function lookupOfficialEntities(query, entityType = 'all') {
  const snap = await getOfficialGroundTruthSnapshot();
  const qNorm = normalizeVietnamese(query || '');
  const tokens = tokenizeNormalized(qNorm);

  const matchScore = (text) => {
    if (!qNorm) return 1;
    const norm = normalizeVietnamese(text);
    if (norm.includes(qNorm)) return 10;
    let hits = 0;
    for (const tk of tokens) {
      if (norm.includes(tk)) hits++;
    }
    return tokens.length ? (hits / tokens.length) * 6 : 0;
  };

  const out = {};

  if (entityType === 'all' || entityType === 'site') {
    out.siteSettings = snap.siteSettings;
  }

  if (entityType === 'all' || entityType === 'leaders') {
    out.leaders = snap.leaders
      .map((l) => ({
        ...l,
        _score: matchScore(`${l.name} ${l.degree} ${l.role} ${l.department} ${l.duties} ${l.group} ${l.code}`)
      }))
      .filter((l) => !qNorm || l._score >= 2.2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 12)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'units') {
    out.units = snap.units
      .map((u) => ({
        ...u,
        _score: matchScore(`${u.code} ${u.name} ${u.loaiTo} ${u.khoiTrucThuoc} ${u.leader} ${u.deputy} ${u.banChapHanhText} ${u.units} ${u.email} ${u.phone}`)
      }))
      .filter((u) => !qNorm || u._score >= 2.2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 16)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'boards') {
    out.boards = snap.boards
      .map((b) => ({ ...b, _score: matchScore(`${b.name} ${b.head} ${b.description}`) }))
      .filter((b) => !qNorm || b._score >= 2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 10)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'documents') {
    out.documents = snap.documents
      .map((d) => ({
        id: d.id,
        code: d.code || d.so_hieu || d.SoHieu || d.SoHieuVanBan || '',
        title: d.title || d.tieu_de || d.TieuDe || d.TenVanBan || '',
        type: d.type || d.loai_van_ban || d.LoaiVanBan || '',
        issuer: d.issuer || d.co_quan_ban_hanh || d.CoQuanBanHanh || '',
        issueDate: d.issueDate || d.ngay_ban_hanh || d.NgayBanHanh || '',
        status: d.status || (d.hieu_luc === 'het_hieu_luc' ? 'expired' : 'active'),
        fileUrl: d.fileUrl || d.file_url || d.DuongDanFile || d.TepDinhKem || '',
        _score: matchScore(`${d.code || d.so_hieu || d.SoHieu || ''} ${d.title || d.tieu_de || d.TieuDe || ''} ${d.summary || d.ghi_chu || d.TrichYeu || ''} ${d.issuer || d.co_quan_ban_hanh || ''}`)
      }))
      .filter((d) => !qNorm || d._score >= 2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 10)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  if (entityType === 'all' || entityType === 'welfare') {
    out.welfare = snap.welfare
      .map((w) => {
        const targetAudience = w.DoiTuongHuong || w.target_audience || w.target || w.targetGroup || w.DoiTuong || '';
        const amount = w.MucHoTro || w.amount || w.budget_range || '';
        const contentText = stripHtmlToPlain(w.NoiDung || w.content || w.description || w.MoTa || '');
        const fileUrl = w.file_url || w.FilePdfUrl || w.fileUrl || '';
        return {
          id: w.id,
          code: w.code || w.MaPhucLoi || w.SoHieu || '',
          title: w.title || w.TieuDe || '',
          category: w.category_name || w.category || '',
          targetAudience,
          amount,
          issuer: w.issuer || w.DonViBanHanh || '',
          date: w.date || w.NgayBanHanh || '',
          deadline: w.deadline || w.HanDangKy || '',
          fileUrl,
          content: contentText.slice(0, 600),
          _score: matchScore(`${w.code || ''} ${w.title || ''} ${targetAudience} ${amount} ${contentText}`)
        };
      })
      .filter((w) => !qNorm || w._score >= 2)
      .sort((a, b) => b._score - a._score)
      .slice(0, 9)
      .map((item) => {
        const copy = { ...item };
        delete copy._score;
        return copy;
      });
  }

  return out;
}

module.exports = {
  getOfficialGroundTruthSnapshot,
  lookupOfficialEntities,
  fetchAllMediaAssetsForKnowledge
};
