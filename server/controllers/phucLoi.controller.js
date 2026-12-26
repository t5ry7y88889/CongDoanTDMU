/**
 * ============================================================================
 * ĐỒ ÁN CHUYÊN NGÀNH: CÔNG ĐOÀN ĐH THỦ DẦU MỘT
 * File: server/controllers/phucLoi.controller.js
 * Chức năng: Quản lý Bài Đăng Thông Báo & Chính Sách Phúc Lợi (Kèm Tệp PDF)
 *            Tinh giản hoàn toàn tiền nong, tập trung vào công bố quy chế & văn bản PDF.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const {
  getWelfareFromDb,
  insertWelfarePostToDb,
  updateWelfarePostInDb,
  deleteWelfarePostFromDb,
  incrementWelfarePdfDownloadInDb
} = require('../mssql_db');
const {
  validateAndDecodeDocumentBase64,
  resolveSafePublicFile
} = require('../utils/fileUpload.util');

/**
 * 1. LẤY DANH SÁCH BÀI ĐĂNG THÔNG BÁO PHÚC LỢI (KÈM PDF)
 */
async function getAllWelfarePrograms(req, res) {
  try {
    const { category, search } = req.query;
    const list = await getWelfareFromDb(category, search);
    res.json({
      success: true,
      count: list.length,
      data: list
    });
  } catch (err) {
    console.error('Lỗi getAllWelfarePrograms:', err);
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * 2. LẤY CHI TIẾT BÀI ĐĂNG PHÚC LỢI THEO ID
 */
async function getWelfarePostById(req, res) {
  try {
    const id = parseInt(req.params.id);
    const list = await getWelfareFromDb('all', '');
    const item = list.find(w => w.id === id);
    if (!item) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy thông báo phúc lợi!' });
    }
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * 3. ĐĂNG BÀI THÔNG BÁO CHÍNH SÁCH PHÚC LỢI MỚI (KÈM PDF/VĂN BẢN)
 */
async function createWelfarePost(req, res) {
  try {
    const {
      title,
      code,
      category,
      target,
      budget_range,
      description,
      content,
      file_url,
      file_size,
      fileName,
      fileBase64,
      image,
      issuer,
      date,
      status
    } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, error: 'Tiêu đề thông báo phúc lợi là bắt buộc!' });
    }

    let savedFileUrl = file_url ? file_url.trim() : '';
    let calculatedSize = file_size ? file_size.trim() : '';

    if (fileBase64 && fileName) {
      const result = validateAndDecodeDocumentBase64(fileBase64, fileName);
      if (!result.ok) {
        return res.status(result.status).json({ success: false, error: result.error });
      }
      const safeName = `PL_${Date.now()}_${result.safeBaseName}${result.ext}`;
      const uploadDir1 = path.join(__dirname, '../../public/uploads/welfare');
      if (!fs.existsSync(uploadDir1)) fs.mkdirSync(uploadDir1, { recursive: true });
      fs.writeFileSync(path.join(uploadDir1, safeName), result.buffer);

      savedFileUrl = `/uploads/welfare/${safeName}`;
      calculatedSize = (result.buffer.length / 1024 > 1024)
        ? (result.buffer.length / (1024 * 1024)).toFixed(1) + ' MB'
        : (result.buffer.length / 1024).toFixed(1) + ' KB';
    }

    const newPost = await insertWelfarePostToDb({
      title: title.trim(),
      code: code ? code.trim() : `TB-PL-${Date.now().toString().slice(-4)}`,
      category: category || 'tro_cap',
      target: target ? target.trim() : 'Toàn thể cán bộ, giảng viên, đoàn viên',
      budget_range: budget_range ? budget_range.trim() : '',
      description: description ? description.trim() : '',
      content: content ? content.trim() : description || '',
      file_url: savedFileUrl,
      file_size: calculatedSize,
      image: image || null,
      issuer: issuer ? issuer.trim() : 'Ban Thường Vụ Công Đoàn TDMU',
      date: date || new Date().toISOString().substring(0, 10),
      status: status || 'published'
    });

    res.json({
      success: true,
      message: 'Đăng tải thông báo chính sách phúc lợi kèm tệp đính kèm thành công!',
      data: newPost
    });
  } catch (err) {
    console.error('Lỗi createWelfarePost:', err);
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * 4. CHỈNH SỬA BÀI ĐĂNG PHÚC LỢI
 */
async function updateWelfarePost(req, res) {
  try {
    const id = parseInt(req.params.id);
    const data = { ...req.body };

    // Xử lý nếu có tải lên tệp đính kèm mới
    if (data.fileBase64 && data.fileName) {
      const result = validateAndDecodeDocumentBase64(data.fileBase64, data.fileName);
      if (!result.ok) {
        return res.status(result.status).json({ success: false, error: result.error });
      }
      const safeName = `PL_${Date.now()}_${result.safeBaseName}${result.ext}`;
      const uploadDir1 = path.join(__dirname, '../../public/uploads/welfare');
      if (!fs.existsSync(uploadDir1)) fs.mkdirSync(uploadDir1, { recursive: true });
      fs.writeFileSync(path.join(uploadDir1, safeName), result.buffer);

      data.file_url = `/uploads/welfare/${safeName}`;
      data.file_size = (result.buffer.length / 1024 > 1024)
        ? (result.buffer.length / (1024 * 1024)).toFixed(1) + ' MB'
        : (result.buffer.length / 1024).toFixed(1) + ' KB';
    }

    delete data.fileBase64;
    delete data.fileName;

    await updateWelfarePostInDb(id, data);

    res.json({
      success: true,
      message: 'Cập nhật bài viết thông báo phúc lợi thành công!'
    });
  } catch (err) {
    console.error('Lỗi updateWelfarePost:', err);
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * 5. XÓA BÀI ĐĂNG PHÚC LỢI
 */
async function deleteWelfarePost(req, res) {
  try {
    const id = parseInt(req.params.id);
    await deleteWelfarePostFromDb(id);

    res.json({
      success: true,
      message: 'Đã xóa bài viết thông báo phúc lợi thành công!'
    });
  } catch (err) {
    console.error('Lỗi deleteWelfarePost:', err);
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * 6. TĂNG LƯỢT TẢI TỆP PDF
 */
async function downloadWelfarePdf(req, res) {
  try {
    const id = parseInt(req.params.id);
    await incrementWelfarePdfDownloadInDb(id);
    res.json({ success: true, message: 'Đã cập nhật lượt tải tệp PDF' });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
}

/**
 * 6.1 TẢI VÀ XUẤT TỆP VĂN BẢN/PDF CHÍNH SÁCH PHÚC LỢI (TƯƠNG TỰ MODULE VĂN BẢN)
 */
async function downloadWelfareFile(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const list = await getWelfareFromDb();
    const item = list.find(w => w.id === id);

    const rawFile = item && item.file_url ? String(item.file_url).trim() : '';
    const filePath = rawFile ? resolveSafePublicFile(rawFile, 'uploads') : null;

    if (filePath && fs.existsSync(filePath)) {
      const isInline = String(req.query.inline || '') === '1';
      if (!isInline) {
        await incrementWelfarePdfDownloadInDb(id).catch(() => {});
      }
      const downloadName = path.basename(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mimeMap = {
        '.pdf': 'application/pdf',
        '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        '.doc': 'application/msword',
        '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        '.xls': 'application/vnd.ms-excel'
      };
      const dispositionType = isInline && ext === '.pdf' ? 'inline' : 'attachment';
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `${dispositionType}; filename="${encodeURIComponent(downloadName)}"`);
      res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
      const stream = fs.createReadStream(filePath);
      return stream.pipe(res);
    }
    return res.status(404).send('Tệp văn bản chính sách phúc lợi không tồn tại trên máy chủ.');
  } catch (err) {
    console.error('Lỗi downloadWelfareFile:', err);
    res.status(500).send('Lỗi máy chủ khi tải tệp.');
  }
}

module.exports = {
  getAllWelfarePrograms,
  getWelfarePostById,
  createWelfarePost,
  updateWelfarePost,
  deleteWelfarePost,
  downloadWelfarePdf,
  downloadWelfareFile
};
