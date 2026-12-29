const fs = require('fs');
const { parseDocumentBuffer } = require('../../services/dichVuDocTaiLieu.service');
const {
  GoogleGenAI,
  extractJsonFromText
} = require('../../services/dichVuAI.service');
const { getValidGeminiKey } = require('../../utils/noiDungBaoChi.util');
const { MAX_MULTIPART_UPLOAD_BYTES } = require('./multipart');

async function uploadAndParseDocument(req, res) {
  const uploadedFile = req.uploadedFile || null;
  const body = req.body || {};
  const extractFactSheet = body.extractFactSheet === true || body.extractFactSheet === 'true' || body.extractFactSheet === '1';
  const apiKey = body.apiKey || '';

  let buffer = null;
  let safeName = 'tailieu.txt';

  try {
    if (uploadedFile && uploadedFile.tempPath) {
      buffer = fs.readFileSync(uploadedFile.tempPath);
      safeName = body.fileName || uploadedFile.originalName || 'tailieu.txt';
    } else if (body.fileBase64 && typeof body.fileBase64 === 'string') {
      const cleanBase64 = body.fileBase64.replace(/^data:.*?;base64,/, '').trim();
      buffer = Buffer.from(cleanBase64, 'base64');
      safeName = body.fileName || 'tailieu.txt';
    } else {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng gửi tệp qua multipart/form-data (trường "file") hoặc dữ liệu fileBase64.'
      });
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'Tệp tải lên rỗng hoặc không giải mã được!' });
    }
    if (buffer.length > MAX_MULTIPART_UPLOAD_BYTES) {
      return res.status(413).json({ success: false, error: 'Dung lượng tệp vượt quá giới hạn tối đa 60 MB.' });
    }

    const parsed = await parseDocumentBuffer(buffer, safeName);
    const textOut = typeof parsed.text === 'string'
      ? parsed.text
      : (parsed.markdown || parsed.rawText || '');
    let factSheet = null;

    const activeKey = getValidGeminiKey(apiKey);
    if (extractFactSheet && activeKey && textOut.trim().length > 0) {
      try {
        const ai = new GoogleGenAI({ apiKey: activeKey });
        const factPrompt = `BẠN LÀ CHUYÊN VIÊN TRÍCH XUẤT DỮ LIỆU CỦA CÔNG ĐOÀN ĐẠI HỌC THỦ DẦU MỘT.
Dựa vào tài liệu được trích xuất sau đây:
"""
${textOut.slice(0, 5000)}
"""

Hãy bóc tách các sự thật cốt lõi thành đối tượng JSON chuẩn:
{
  "eventName": "Tên hoạt động hoặc tiêu đề tài liệu chính xác",
  "eventDate": "Ngày diễn ra hoặc ngày ban hành (dd/mm/yyyy)",
  "eventTime": "Khung giờ (nếu có)",
  "location": "Địa điểm tổ chức cụ thể",
  "organizer": "Đơn vị chủ trì hoặc ban hành",
  "attendees": "Thành phần tham gia",
  "budget": "Kinh phí hoặc phần thưởng (nếu có)",
  "keyHighlights": ["Điểm nhấn 1...", "Điểm nhấn 2..."],
  "significance": "Ý nghĩa hoặc mục tiêu chính của hoạt động"
}`;
        const factRes = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: factPrompt,
          config: { responseMimeType: 'application/json' }
        });
        factSheet = extractJsonFromText(factRes.text);
      } catch (fe) {
        console.warn('Fact sheet extraction warning:', fe.message);
      }
    }

    return res.json({
      success: true,
      fileName: parsed.fileName || safeName,
      fileExt: parsed.fileExt,
      fileType: parsed.fileType,
      fileSizeKB: parsed.fileSizeKB || Math.round(buffer.length / 1024),
      charCount: parsed.charCount ?? textOut.length,
      pagesCount: parsed.pagesCount,
      sheetsCount: parsed.sheetsCount,
      slidesCount: parsed.slidesCount,
      isScannedDoc: !!parsed.isScannedDoc,
      markdown: parsed.markdown || textOut,
      text: textOut,
      metadata: parsed.metadata || {},
      meta: parsed.meta || {
        format: parsed.fileType,
        pageCount: parsed.pagesCount || parsed.slidesCount || parsed.sheetsCount || null,
        imageCount: (parsed.images || []).length,
        ocrUsed: false,
        warnings: []
      },
      images: parsed.images || [],
      scannedPages: parsed.scannedPages || [],
      factSheet
    });
  } catch (err) {
    console.error('Error in /api/ai/upload-and-parse:', err);
    return res.status(500).json({ success: false, error: 'Lỗi bóc tách tài liệu: ' + err.message });
  } finally {
    if (uploadedFile && uploadedFile.tempPath) {
      try {
        if (fs.existsSync(uploadedFile.tempPath)) fs.unlinkSync(uploadedFile.tempPath);
      } catch {}
    }
  }
}

module.exports = {
  uploadAndParseDocument
};
