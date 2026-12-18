const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { loadDB, saveDB } = require('../db');
const { getDocumentsFromDb } = require('../mssql_db');
const { requireStaff } = require('../middleware/auth.middleware');
const {
  validateAndDecodeDocumentBase64,
  resolveSafePublicFile
} = require('../utils/fileUpload.util');

function isValidManualDocUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim().replace(/\\/g, '/');
  if (trimmed.includes('..')) return false;
  return trimmed.startsWith('uploads/documents/') || trimmed.startsWith('/uploads/documents/');
}

function stripVietnamese(str) {
  if (!str) return '';
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

const categoryNames = {
  'tuyentruyen': 'Công văn tuyên truyền',
  'kehoach': 'Kế hoạch hoạt động',
  'luat': 'Văn bản luật',
  'quyetdinh': 'Quyết định',
  'huongdan': 'Hướng dẫn nghiệp vụ',
  'thongbao': 'Thông báo kết luận'
};

router.get('/', async (req, res) => {
  try {
    const { category, search, hieu_luc } = req.query;
    let list = [];
    
    // First try MSSQL
    try {
      list = await getDocumentsFromDb(category, search, hieu_luc);
    } catch {
      list = [];
    }

    // Fallback or merge with JSON database
    if (!list || list.length === 0) {
      const db = loadDB();
      list = db.documents || [];

      if (category && category !== 'all') {
        list = list.filter(d => (d.loai_van_ban === category || d.LoaiVanBan === category));
      }

      if (search) {
        const q = stripVietnamese(search.trim());
        list = list.filter(d =>
          stripVietnamese(d.so_hieu || d.SoHieuVanBan).includes(q) ||
          stripVietnamese(d.tieu_de || d.TenVanBan).includes(q) ||
          stripVietnamese(d.co_quan_ban_hanh || d.CoQuanBanHanh).includes(q) ||
          stripVietnamese(d.nguoi_ky || d.NguoiKy).includes(q)
        );
      }
    }

    if (hieu_luc && hieu_luc !== 'all') {
      list = list.filter(d => (d.hieu_luc || 'con_hieu_luc') === hieu_luc);
    }

    res.json({ success: true, count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const { parseDocumentBuffer } = require('../services/dichVuDocTaiLieu.service');


// Route 1-Click Demo Tinbaiviet: Reads files from Ho_So_Bai_Viet_Tieu_Chuan
router.get('/demo-tinbaiviet', (req, res) => {
  try {
    const dir = path.join(__dirname, '../Ho_So_Bai_Viet_Tieu_Chuan');
    const altDir = path.join(__dirname, '../../Ho_So_Bai_Viet_Tieu_Chuan');
    const finalDir = fs.existsSync(dir) ? dir : altDir;

    if (!fs.existsSync(finalDir)) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy thư mục Ho_So_Bai_Viet_Tieu_Chuan' });
    }

    const fileNames = fs.readdirSync(finalDir).filter(f => !f.endsWith('.txt'));
    const files = [];

    const mimeMap = {
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.pdf': 'application/pdf',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png'
    };

    for (const name of fileNames) {
      const fullPath = path.join(finalDir, name);
      const stat = fs.statSync(fullPath);
      const ext = path.extname(name).toLowerCase();
      const type = mimeMap[ext] || 'application/octet-stream';
      const buffer = fs.readFileSync(fullPath);
      const base64 = buffer.toString('base64');
      const sizeKB = Math.round(stat.size / 1024 * 10) / 10;
      const sizeStr = sizeKB > 1024 ? (sizeKB / 1024).toFixed(1) + ' MB' : sizeKB + ' KB';

      files.push({
        name,
        type,
        size: sizeStr,
        base64,
        dataUrl: type.startsWith('image/') ? 'data:' + type + ';base64,' + base64 : null
      });
    }

    res.json({
      success: true,
      count: files.length,
      files
    });
  } catch (err) {
    console.error('Lỗi nạp demo-tinbaiviet:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id', (req, res) => {
  const db = loadDB();
  const id = parseInt(req.params.id);
  const doc = (db.documents || []).find(d => d.id === id || d.MaVanBan === id);
  if (!doc) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản!' });
  }
  res.json({ success: true, data: doc });
});

router.post('/', requireStaff, (req, res) => {
  const {
    so_hieu,
    tieu_de,
    loai_van_ban,
    co_quan_ban_hanh,
    ngay_ban_hanh,
    nguoi_ky,
    hieu_luc,
    dung_luong,
    file_url,
    fileBase64,
    fileName
  } = req.body;

  if (!so_hieu || !tieu_de) {
    return res.status(400).json({ success: false, error: 'Số hiệu và Trích yếu văn bản là bắt buộc!' });
  }

  const db = loadDB();
  db.documents = db.documents || [];
  const nextId = db.documents.length > 0 ? Math.max(...db.documents.map(d => parseInt(d.id) || 0)) + 1 : 1;

  let savedFileUrl = `uploads/documents/van_ban_${nextId}.pdf`;
  let calculatedSize = dung_luong || '1.5 MB';

  if (fileBase64 && fileName) {
    const result = validateAndDecodeDocumentBase64(fileBase64, fileName);
    if (!result.ok) {
      return res.status(result.status).json({ success: false, error: result.error });
    }
    const safeName = `VB_${nextId}_${result.safeBaseName}${result.ext}`;
    const uploadDir1 = path.join(__dirname, '../../public/uploads/documents');
    if (!fs.existsSync(uploadDir1)) fs.mkdirSync(uploadDir1, { recursive: true });
    fs.writeFileSync(path.join(uploadDir1, safeName), result.buffer);

    savedFileUrl = `uploads/documents/${safeName}`;
    calculatedSize = (result.buffer.length / 1024 > 1024)
      ? (result.buffer.length / (1024 * 1024)).toFixed(1) + ' MB'
      : (result.buffer.length / 1024).toFixed(1) + ' KB';
  } else if (file_url) {
    if (!isValidManualDocUrl(file_url)) {
      return res.status(400).json({
        success: false,
        error: 'Đường dẫn file_url không hợp lệ. Chỉ chấp nhận tệp nội bộ dưới /uploads/documents/.'
      });
    }
    savedFileUrl = file_url.trim().replace(/^\/+/, '');
  }

  const newDoc = {
    id: nextId,
    MaVanBan: nextId,
    so_hieu: so_hieu.trim(),
    SoHieuVanBan: so_hieu.trim(),
    tieu_de: tieu_de.trim(),
    TenVanBan: tieu_de.trim(),
    loai_van_ban: loai_van_ban || 'tuyentruyen',
    LoaiVanBan: loai_van_ban || 'tuyentruyen',
    loai_van_ban_ten: categoryNames[loai_van_ban] || 'Công văn tuyên truyền',
    co_quan_ban_hanh: (co_quan_ban_hanh || 'Ban Thường Vụ Công Đoàn TDMU').trim(),
    CoQuanBanHanh: (co_quan_ban_hanh || 'Ban Thường Vụ Công Đoàn TDMU').trim(),
    ngay_ban_hanh: ngay_ban_hanh || new Date().toISOString().split('T')[0],
    NgayBanHanh: ngay_ban_hanh || new Date().toISOString().split('T')[0],
    nguoi_ky: (nguoi_ky || 'Đại Diện Ban Chấp Hành Công Đoàn').trim(),
    NguoiKy: (nguoi_ky || 'Đại Diện Ban Chấp Hành Công Đoàn').trim(),
    hieu_luc: hieu_luc || 'con_hieu_luc', // con_hieu_luc | het_hieu_luc
    file_url: savedFileUrl,
    FileUrl: savedFileUrl,
    dung_luong: calculatedSize,
    DungLuong: calculatedSize,
    luot_tai: 0,
    LuotTai: 0,
    created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
  };

  db.documents.unshift(newDoc);
  saveDB(db);

  res.json({ success: true, message: 'Đã đăng tải văn bản chỉ đạo thành công!', data: newDoc });
});

router.put('/:id', requireStaff, (req, res) => {
  const db = loadDB();
  db.documents = db.documents || [];
  const id = parseInt(req.params.id);
  const idx = db.documents.findIndex(d => d.id === id || d.MaVanBan === id);

  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản cần chỉnh sửa!' });
  }

  const {
    so_hieu,
    tieu_de,
    loai_van_ban,
    co_quan_ban_hanh,
    ngay_ban_hanh,
    nguoi_ky,
    hieu_luc,
    dung_luong,
    file_url,
    fileBase64,
    fileName
  } = req.body;

  if (fileBase64 && fileName) {
    const result = validateAndDecodeDocumentBase64(fileBase64, fileName);
    if (!result.ok) {
      return res.status(result.status).json({ success: false, error: result.error });
    }
    const safeName = `VB_${id}_${result.safeBaseName}${result.ext}`;
    const uploadDir1 = path.join(__dirname, '../../public/uploads/documents');
    if (!fs.existsSync(uploadDir1)) fs.mkdirSync(uploadDir1, { recursive: true });
    fs.writeFileSync(path.join(uploadDir1, safeName), result.buffer);

    const relUrl = `uploads/documents/${safeName}`;
    db.documents[idx].file_url = relUrl;
    db.documents[idx].FileUrl = relUrl;
    const calcSize = (result.buffer.length / 1024 > 1024)
      ? (result.buffer.length / (1024 * 1024)).toFixed(1) + ' MB'
      : (result.buffer.length / 1024).toFixed(1) + ' KB';
    db.documents[idx].dung_luong = calcSize;
    db.documents[idx].DungLuong = calcSize;
  } else if (file_url) {
    if (!isValidManualDocUrl(file_url)) {
      return res.status(400).json({
        success: false,
        error: 'Đường dẫn file_url không hợp lệ. Chỉ chấp nhận tệp nội bộ dưới /uploads/documents/.'
      });
    }
    const cleanUrl = file_url.trim().replace(/^\/+/, '');
    db.documents[idx].file_url = cleanUrl;
    db.documents[idx].FileUrl = cleanUrl;
  }

  if (so_hieu) {
    db.documents[idx].so_hieu = so_hieu.trim();
    db.documents[idx].SoHieuVanBan = so_hieu.trim();
  }
  if (tieu_de) {
    db.documents[idx].tieu_de = tieu_de.trim();
    db.documents[idx].TenVanBan = tieu_de.trim();
  }
  if (loai_van_ban) {
    db.documents[idx].loai_van_ban = loai_van_ban;
    db.documents[idx].LoaiVanBan = loai_van_ban;
    db.documents[idx].loai_van_ban_ten = categoryNames[loai_van_ban] || loai_van_ban;
  }
  if (co_quan_ban_hanh) {
    db.documents[idx].co_quan_ban_hanh = co_quan_ban_hanh.trim();
    db.documents[idx].CoQuanBanHanh = co_quan_ban_hanh.trim();
  }
  if (ngay_ban_hanh) {
    db.documents[idx].ngay_ban_hanh = ngay_ban_hanh;
    db.documents[idx].NgayBanHanh = ngay_ban_hanh;
  }
  if (nguoi_ky) {
    db.documents[idx].nguoi_ky = nguoi_ky.trim();
    db.documents[idx].NguoiKy = nguoi_ky.trim();
  }
  if (hieu_luc) {
    db.documents[idx].hieu_luc = hieu_luc;
  }
  if (dung_luong && !(fileBase64 && fileName)) {
    db.documents[idx].dung_luong = dung_luong;
    db.documents[idx].DungLuong = dung_luong;
  }

  saveDB(db);
  res.json({ success: true, message: 'Đã cập nhật văn bản thành công!', data: db.documents[idx] });
});

router.delete('/:id', requireStaff, (req, res) => {
  const db = loadDB();
  db.documents = db.documents || [];
  const id = parseInt(req.params.id);
  const idx = db.documents.findIndex(d => d.id === id || d.MaVanBan === id);
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản!' });
  }

  const deleted = db.documents.splice(idx, 1)[0];
  saveDB(db);
  res.json({ success: true, message: 'Đã xóa văn bản thành công!', data: deleted });
});

// Download endpoint with download counter increment
router.get('/download/:id', (req, res) => {
  const db = loadDB();
  db.documents = db.documents || [];
  const id = parseInt(req.params.id);
  const doc = db.documents.find(d => d.id === id || d.MaVanBan === id);

  if (!doc) {
    return res.status(404).send('Không tìm thấy văn bản.');
  }

  const rawFile = doc.file_url || doc.FileUrl || '';
  const filePath = resolveSafePublicFile(rawFile, 'uploads');

  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).send('Tệp văn bản gốc chưa được tải lên hoặc không tồn tại trên hệ thống lưu trữ.');
  }

  // Increment download counter only after verifying file exists
  doc.luot_tai = (doc.luot_tai || 0) + 1;
  doc.LuotTai = doc.luot_tai;
  saveDB(db);

  const downloadName = path.basename(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap = {
    '.pdf': 'application/pdf',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xls': 'application/vnd.ms-excel',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.txt': 'text/plain; charset=utf-8'
  };
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(downloadName)}"`);
  res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
});


// =========================================================================
// UNIVERSAL MULTI-FORMAT DOCUMENT PARSER ENGINE (PDF, DOCX, XLSX, PPTX, CSV, TXT)
// =========================================================================

router.post('/parse-document', requireStaff, async (req, res) => {
  const { fileBase64, fileName } = req.body;
  if (!fileBase64) {
    return res.status(400).json({ success: false, error: 'Dữ liệu fileBase64 là bắt buộc!' });
  }

  try {
    const cleanBase64 = fileBase64.replace(/^data:.*?;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    const safeName = fileName || 'document.txt';

    const parsed = await parseDocumentBuffer(buffer, safeName);

    res.json({
      success: true,
      fileName: parsed.fileName,
      fileType: parsed.fileType,
      fileSizeKB: parsed.fileSizeKB,
      charCount: parsed.charCount,
      pagesCount: parsed.pagesCount,
      sheetsCount: parsed.sheetsCount,
      slidesCount: parsed.slidesCount,
      isScannedDoc: !!parsed.isScannedDoc,
      text: parsed.markdown || parsed.rawText || '',
      markdown: parsed.markdown || '',
      metadata: parsed.metadata || {},
      images: parsed.images || [],
      scannedPages: parsed.scannedPages || []
    });
  } catch (err) {
    console.error('Error parsing document:', err);
    res.status(500).json({ success: false, error: 'Lỗi bóc tách tài liệu: ' + err.message });
  }
});

// Backward compatible docx endpoint
router.post('/parse-docx', requireStaff, async (req, res) => {
  const { fileBase64, fileName } = req.body;
  if (!fileBase64) {
    return res.status(400).json({ success: false, error: 'Dữ liệu fileBase64 là bắt buộc!' });
  }

  try {
    const cleanBase64 = fileBase64.replace(/^data:.*?;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    const safeName = fileName || 'document.docx';

    const parsed = await parseDocumentBuffer(buffer, safeName);
    res.json({
      success: true,
      fileName: parsed.fileName,
      html: parsed.markdown,
      text: parsed.markdown,
      images: []
    });
  } catch (err) {
    console.error('Error parsing docx:', err);
    res.status(500).json({ success: false, error: 'Lỗi bóc tách tài liệu Word: ' + err.message });
  }
});

module.exports = router;


