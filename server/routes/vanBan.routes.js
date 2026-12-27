const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { loadDB, saveDB } = require('../db');
const {
  isMssqlConnected,
  getDocumentsFromDb,
  getDocumentByIdFromDb,
  insertDocumentToDb,
  updateDocumentInDb,
  deleteDocumentFromDb,
  incrementDocumentDownloadInDb
} = require('../mssql_db');
const { requireAuth, requireRole, requireStaff } = require('../middleware/auth.middleware');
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

const {
  parseDocumentBuffer,
  detectImageTypeFromBuffer,
  saveExtractedImage
} = require('../services/dichVuDocTaiLieu.service');


// Route 1-Click Demo Tinbaiviet: Admin-only lightweight metadata listing (never reads raw files into base64 JSON)
router.get('/demo-tinbaiviet', requireAuth, requireRole('admin'), (_req, res) => {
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
      if (!stat.isFile()) continue;
      const ext = path.extname(name).toLowerCase();
      const type = mimeMap[ext] || 'application/octet-stream';
      const sizeKB = Math.round((stat.size / 1024) * 10) / 10;
      const sizeStr = sizeKB > 1024 ? (sizeKB / 1024).toFixed(1) + ' MB' : sizeKB + ' KB';

      files.push({
        name,
        size: sizeStr,
        sizeBytes: stat.size,
        relativePath: `Ho_So_Bai_Viet_Tieu_Chuan/${name}`,
        type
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

router.get('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ success: false, error: 'ID văn bản không hợp lệ!' });
  }
  try {
    const doc = await getDocumentByIdFromDb(id);
    if (!doc) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản!' });
    }
    return res.json({ success: true, data: doc });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', requireStaff, async (req, res) => {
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
  const nextId = db.documents.length > 0 ? Math.max(...db.documents.map(d => parseInt(d.id, 10) || 0)) + 1 : 1;

  let savedFileUrl = `uploads/documents/van_ban_${nextId}.pdf`;
  let calculatedSize = dung_luong || '1.5 MB';

  if (fileBase64 && fileName) {
    const result = validateAndDecodeDocumentBase64(fileBase64, fileName);
    if (!result.ok) {
      return res.status(result.status).json({ success: false, error: result.error });
    }
    const safeName = `VB_${Date.now()}_${result.safeBaseName}${result.ext}`;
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

  const payload = {
    authorId: req.user?.id || null,
    so_hieu: so_hieu.trim(),
    tieu_de: tieu_de.trim(),
    loai_van_ban: loai_van_ban || 'tuyentruyen',
    loai_van_ban_ten: categoryNames[loai_van_ban] || 'Công văn tuyên truyền',
    co_quan_ban_hanh: (co_quan_ban_hanh || 'Ban Thường Vụ Công Đoàn TDMU').trim(),
    ngay_ban_hanh: ngay_ban_hanh || new Date().toISOString().split('T')[0],
    nguoi_ky: (nguoi_ky || 'Đại Diện Ban Chấp Hành Công Đoàn').trim(),
    hieu_luc: hieu_luc || 'con_hieu_luc',
    file_url: savedFileUrl,
    dung_luong: calculatedSize
  };

  if (isMssqlConnected()) {
    try {
      const inserted = await insertDocumentToDb(payload);
      if (!inserted) {
        return res.status(500).json({ success: false, error: 'Không thể lưu văn bản vào SQL Server.' });
      }
      return res.status(201).json({ success: true, message: 'Đã đăng tải văn bản chỉ đạo thành công!', data: inserted });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  const newDoc = {
    id: nextId,
    MaVanBan: nextId,
    ...payload,
    SoHieuVanBan: payload.so_hieu,
    TenVanBan: payload.tieu_de,
    LoaiVanBan: payload.loai_van_ban,
    CoQuanBanHanh: payload.co_quan_ban_hanh,
    NgayBanHanh: payload.ngay_ban_hanh,
    NguoiKy: payload.nguoi_ky,
    FileUrl: payload.file_url,
    DungLuong: payload.dung_luong,
    luot_tai: 0,
    LuotTai: 0,
    created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
  };

  db.documents.unshift(newDoc);
  saveDB(db);
  return res.status(201).json({ success: true, message: 'Đã đăng tải văn bản chỉ đạo thành công!', data: newDoc });
});

router.put('/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ success: false, error: 'ID văn bản không hợp lệ!' });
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

  const updates = {};
  if (fileBase64 && fileName) {
    const result = validateAndDecodeDocumentBase64(fileBase64, fileName);
    if (!result.ok) {
      return res.status(result.status).json({ success: false, error: result.error });
    }
    const safeName = `VB_${id}_${Date.now()}_${result.safeBaseName}${result.ext}`;
    const uploadDir1 = path.join(__dirname, '../../public/uploads/documents');
    if (!fs.existsSync(uploadDir1)) fs.mkdirSync(uploadDir1, { recursive: true });
    fs.writeFileSync(path.join(uploadDir1, safeName), result.buffer);

    updates.file_url = `uploads/documents/${safeName}`;
    updates.dung_luong = (result.buffer.length / 1024 > 1024)
      ? (result.buffer.length / (1024 * 1024)).toFixed(1) + ' MB'
      : (result.buffer.length / 1024).toFixed(1) + ' KB';
  } else if (file_url) {
    if (!isValidManualDocUrl(file_url)) {
      return res.status(400).json({
        success: false,
        error: 'Đường dẫn file_url không hợp lệ. Chỉ chấp nhận tệp nội bộ dưới /uploads/documents/.'
      });
    }
    updates.file_url = file_url.trim().replace(/^\/+/, '');
  }

  if (so_hieu) updates.so_hieu = so_hieu.trim();
  if (tieu_de) updates.tieu_de = tieu_de.trim();
  if (loai_van_ban) updates.loai_van_ban = loai_van_ban;
  if (co_quan_ban_hanh) updates.co_quan_ban_hanh = co_quan_ban_hanh.trim();
  if (ngay_ban_hanh) updates.ngay_ban_hanh = ngay_ban_hanh;
  if (nguoi_ky) updates.nguoi_ky = nguoi_ky.trim();
  if (hieu_luc) updates.hieu_luc = hieu_luc;
  if (dung_luong && !(fileBase64 && fileName)) updates.dung_luong = dung_luong;

  if (isMssqlConnected()) {
    try {
      const updated = await updateDocumentInDb(id, updates);
      if (!updated) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản cần chỉnh sửa!' });
      }
      return res.json({ success: true, message: 'Đã cập nhật văn bản thành công!', data: updated });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  const db = loadDB();
  db.documents = db.documents || [];
  const idx = db.documents.findIndex(d => d.id === id || d.MaVanBan === id);
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản cần chỉnh sửa!' });
  }
  const target = db.documents[idx];
  if (updates.file_url !== undefined) { target.file_url = updates.file_url; target.FileUrl = updates.file_url; }
  if (updates.dung_luong !== undefined) { target.dung_luong = updates.dung_luong; target.DungLuong = updates.dung_luong; }
  if (updates.so_hieu) { target.so_hieu = updates.so_hieu; target.SoHieuVanBan = updates.so_hieu; }
  if (updates.tieu_de) { target.tieu_de = updates.tieu_de; target.TenVanBan = updates.tieu_de; }
  if (updates.loai_van_ban) {
    target.loai_van_ban = updates.loai_van_ban;
    target.LoaiVanBan = updates.loai_van_ban;
    target.loai_van_ban_ten = categoryNames[updates.loai_van_ban] || updates.loai_van_ban;
  }
  if (updates.co_quan_ban_hanh) { target.co_quan_ban_hanh = updates.co_quan_ban_hanh; target.CoQuanBanHanh = updates.co_quan_ban_hanh; }
  if (updates.ngay_ban_hanh) { target.ngay_ban_hanh = updates.ngay_ban_hanh; target.NgayBanHanh = updates.ngay_ban_hanh; }
  if (updates.nguoi_ky) { target.nguoi_ky = updates.nguoi_ky; target.NguoiKy = updates.nguoi_ky; }
  if (updates.hieu_luc) target.hieu_luc = updates.hieu_luc;

  saveDB(db);
  return res.json({ success: true, message: 'Đã cập nhật văn bản thành công!', data: target });
});

router.delete('/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ success: false, error: 'ID văn bản không hợp lệ!' });
  }

  if (isMssqlConnected()) {
    try {
      const deleted = await deleteDocumentFromDb(id);
      if (!deleted) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản!' });
      }
      return res.json({ success: true, message: 'Đã xóa văn bản thành công!' });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  const db = loadDB();
  db.documents = db.documents || [];
  const idx = db.documents.findIndex(d => d.id === id || d.MaVanBan === id);
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản!' });
  }

  const deleted = db.documents.splice(idx, 1)[0];
  saveDB(db);
  return res.json({ success: true, message: 'Đã xóa văn bản thành công!', data: deleted });
});

// Download endpoint with download counter increment
router.get('/download/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    return res.status(400).send('ID văn bản không hợp lệ.');
  }

  let doc = null;
  try {
    doc = await getDocumentByIdFromDb(id);
  } catch (err) {
    return res.status(500).send(err.message);
  }

  if (!doc) {
    return res.status(404).send('Không tìm thấy văn bản.');
  }

  const rawFile = doc.file_url || doc.FileUrl || '';
  const filePath = resolveSafePublicFile(rawFile, 'uploads');

  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).send('Tệp văn bản gốc chưa được tải lên hoặc không tồn tại trên hệ thống lưu trữ.');
  }

  let fileStat;
  try {
    fileStat = fs.statSync(filePath);
    if (!fileStat.isFile()) {
      return res.status(404).send('Tệp văn bản gốc không hợp lệ.');
    }
  } catch {
    return res.status(404).send('Không thể đọc thông tin tệp văn bản gốc.');
  }

  const isInline = String(req.query.inline || '') === '1';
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
  const dispositionType = isInline && ext === '.pdf' ? 'inline' : 'attachment';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${dispositionType}; filename="${encodeURIComponent(downloadName)}"`);
  res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
  res.setHeader('Content-Length', String(fileStat.size));

  if (req.method === 'HEAD') {
    return res.status(200).end();
  }

  if (!isInline) {
    if (isMssqlConnected()) {
      try {
        await incrementDocumentDownloadInDb(id);
      } catch (err) {
        console.error('MSSQL Increment Document Download Error:', err.message);
      }
    } else {
      const db = loadDB();
      const localDoc = (db.documents || []).find(d => d.id === id || d.MaVanBan === id);
      if (localDoc) {
        localDoc.luot_tai = (localDoc.luot_tai || 0) + 1;
        localDoc.LuotTai = localDoc.luot_tai;
        saveDB(db);
      }
    }
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', (err) => {
    console.error('Document stream error:', err.message);
    if (!res.headersSent) {
      res.status(500).send('Lỗi đọc tệp văn bản.');
    } else {
      res.end();
    }
  });
  stream.pipe(res);
});


// =========================================================================
// UNIVERSAL MULTI-FORMAT DOCUMENT PARSER ENGINE (PDF, DOCX, XLSX, PPTX, ZIP, CSV, TXT)
// =========================================================================

router.post('/parse-document', requireStaff, async (req, res) => {
  const { fileBase64, fileName } = req.body || {};
  if (!fileBase64 || typeof fileBase64 !== 'string') {
    return res.status(400).json({ success: false, error: 'Dữ liệu fileBase64 là bắt buộc!' });
  }

  try {
    const cleanBase64 = fileBase64.replace(/^data:.*?;base64,/, '').trim();
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'Tệp tải lên rỗng hoặc không giải mã được base64!' });
    }
    const safeName = fileName || 'document.txt';

    const parsed = await parseDocumentBuffer(buffer, safeName);
    const textOut = typeof parsed.text === 'string'
      ? parsed.text
      : (parsed.markdown || parsed.rawText || '');

    return res.json({
      success: true,
      fileName: parsed.fileName,
      fileExt: parsed.fileExt,
      fileType: parsed.fileType,
      fileSizeKB: parsed.fileSizeKB,
      charCount: parsed.charCount,
      pagesCount: parsed.pagesCount,
      sheetsCount: parsed.sheetsCount,
      slidesCount: parsed.slidesCount,
      isScannedDoc: !!parsed.isScannedDoc,
      text: textOut,
      markdown: parsed.markdown || textOut,
      metadata: parsed.metadata || {},
      meta: parsed.meta || {
        format: parsed.fileType,
        pageCount: parsed.pagesCount || parsed.slidesCount || parsed.sheetsCount || null,
        imageCount: (parsed.images || []).length,
        ocrUsed: false,
        warnings: []
      },
      images: parsed.images || [],
      scannedPages: parsed.scannedPages || []
    });
  } catch (err) {
    console.error('Error parsing document:', err);
    return res.status(500).json({ success: false, error: 'Lỗi bóc tách tài liệu: ' + err.message });
  }
});

// Persist standalone uploaded photo to public/uploads/ai_extracted/ + dbo.MEDIA_ASSETS
router.post('/upload-photo', requireStaff, async (req, res) => {
  const { base64Data, fileBase64, dataUrl, fileName, mimeType, context } = req.body || {};
  const rawInput = base64Data || fileBase64 || dataUrl;
  if (!rawInput || typeof rawInput !== 'string') {
    return res.status(400).json({ success: false, error: 'Thiếu dữ liệu ảnh base64Data!' });
  }

  try {
    let cleanBase64 = rawInput.trim();
    const dataUrlMatch = cleanBase64.match(/^data:([^;]+);base64,(.*)$/is);
    const declaredMime = (dataUrlMatch ? dataUrlMatch[1] : (mimeType || '')).toLowerCase();
    if (/svg|html|javascript|xml/i.test(declaredMime)) {
      return res.status(400).json({
        success: false,
        error: 'Định dạng ảnh không an toàn (không chấp nhận SVG/HTML/XML).'
      });
    }
    if (dataUrlMatch) {
      cleanBase64 = dataUrlMatch[2];
    } else {
      cleanBase64 = cleanBase64.replace(/^data:.*?;base64,/, '');
    }

    const buffer = Buffer.from(cleanBase64, 'base64');
    if (!buffer || buffer.length < 16) {
      return res.status(400).json({ success: false, error: 'Dữ liệu ảnh rỗng hoặc không hợp lệ.' });
    }
    const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
    if (buffer.length > MAX_PHOTO_BYTES) {
      return res.status(413).json({ success: false, error: 'Dung lượng ảnh vượt quá giới hạn tối đa 15 MB.' });
    }

    const detected = detectImageTypeFromBuffer(buffer);
    if (!detected) {
      return res.status(400).json({
        success: false,
        error: 'Chữ ký tệp ảnh không hợp lệ. Chỉ chấp nhận ảnh JPEG, PNG, WEBP hoặc GIF.'
      });
    }

    const saved = saveExtractedImage(buffer, detected.ext, 'photo', {
      subDir: 'ai_extracted',
      context: context || (fileName ? `Ảnh tải lên: ${path.basename(String(fileName))}` : ''),
      uploadedBy: req.user?.id || null
    });

    if (!saved) {
      return res.status(500).json({ success: false, error: 'Không thể lưu tệp ảnh lên máy chủ.' });
    }

    return res.json({
      success: true,
      url: saved.url,
      fileName: saved.fileName,
      width: saved.width,
      height: saved.height,
      sha256: saved.sha256,
      mimeType: saved.mimeType || detected.mimeType,
      sizeBytes: saved.sizeBytes
    });
  } catch (err) {
    console.error('Error in /upload-photo:', err);
    return res.status(500).json({ success: false, error: 'Lỗi tải ảnh lên máy chủ: ' + err.message });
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

// Extract an official document from disk for Editorial Studio (text + embedded images + meta)
router.post('/:id/extract-for-studio', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ success: false, error: 'ID văn bản không hợp lệ!' });
  }

  try {
    let doc = null;
    try {
      doc = await getDocumentByIdFromDb(id);
    } catch {
      doc = null;
    }

    if (!doc) {
      try {
        const list = await getDocumentsFromDb();
        doc = (list || []).find((d) => Number(d.id ?? d.MaVanBan) === id) || null;
      } catch {
        doc = null;
      }
    }

    if (!doc) {
      const db = loadDB();
      doc = (db.documents || []).find((d) => Number(d.id ?? d.MaVanBan) === id) || null;
    }

    if (!doc) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy văn bản!' });
    }

    const rawFileUrl = doc.file_url || doc.FileUrl || doc.fileUrl || doc.DuongDanFile || '';
    const filePath = resolveSafePublicFile(rawFileUrl, 'uploads');
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return res.status(404).json({
        success: false,
        error: 'Tệp văn bản gốc chưa có trên hệ thống lưu trữ hoặc đường dẫn không hợp lệ.'
      });
    }

    const buffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);
    const parsed = await parseDocumentBuffer(buffer, fileName);
    const textOut = typeof parsed.text === 'string'
      ? parsed.text
      : (parsed.markdown || parsed.rawText || '');

    const images = (parsed.images || []).map((img) => ({
      url: img.url,
      width: img.width ?? null,
      height: img.height ?? null,
      context: img.context || '',
      sourceType: img.sourceType || '',
      pageOrSlide: img.pageOrSlide ?? null,
      sourceFile: img.sourceFile || fileName
    }));

    const meta = parsed.meta || {
      format: parsed.fileType || path.extname(fileName).replace(/^\./, '').toLowerCase(),
      pageCount: parsed.pagesCount || parsed.slidesCount || parsed.sheetsCount || null,
      imageCount: images.length,
      ocrUsed: false,
      warnings: []
    };

    return res.json({
      success: true,
      document: {
        id: doc.id ?? doc.MaVanBan ?? id,
        code: doc.so_hieu || doc.SoHieuVanBan || doc.SoHieu || doc.code || '',
        title: doc.tieu_de || doc.TenVanBan || doc.TieuDe || doc.title || '',
        category: doc.loai_van_ban || doc.LoaiVanBan || doc.category || '',
        issuer: doc.co_quan_ban_hanh || doc.CoQuanBanHanh || doc.issuer || '',
        issueDate: doc.ngay_ban_hanh || doc.NgayBanHanh || doc.issueDate || '',
        fileUrl: rawFileUrl
      },
      text: textOut,
      images,
      meta
    });
  } catch (err) {
    console.error('Error in POST /api/documents/:id/extract-for-studio:', err);
    return res.status(500).json({
      success: false,
      error: 'Lỗi bóc tách văn bản cho Studio: ' + err.message
    });
  }
});

module.exports = router;


