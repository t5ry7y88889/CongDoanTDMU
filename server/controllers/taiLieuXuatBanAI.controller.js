const { parseDocumentBuffer } = require('../services/dichVuDocTaiLieu.service');
const { GoogleGenAI, extractJsonFromText } = require('../services/dichVuAI.service');
const { exportToWord, exportToPdf } = require('../services/dichVuXuatFile.service');
const { getValidGeminiKey } = require('../utils/noiDungBaoChi.util');

async function uploadAndParseDocument(req, res) {
  const { fileBase64, fileName, extractFactSheet, apiKey } = req.body || {};
  if (!fileBase64 || typeof fileBase64 !== 'string') {
    return res.status(400).json({ success: false, error: 'Dữ liệu fileBase64 là bắt buộc!' });
  }

  try {
    const cleanBase64 = fileBase64.replace(/^data:.*?;base64,/, '').trim();
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'Tệp tải lên rỗng hoặc không giải mã được base64!' });
    }
    const safeName = fileName || 'tailieu.txt';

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
  "keyHighlights": [
    "Điểm nhấn 1...",
    "Điểm nhấn 2..."
  ],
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
      fileName: parsed.fileName,
      fileExt: parsed.fileExt,
      fileType: parsed.fileType,
      fileSizeKB: parsed.fileSizeKB,
      charCount: parsed.charCount,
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
    console.error('Error in /upload-and-parse:', err);
    return res.status(500).json({ success: false, error: 'Lỗi bóc tách tài liệu: ' + err.message });
  }
}

async function exportArticleToWord(req, res) {
  try {
    const { title, sapo, bodyHtml, author } = req.body;
    const docxBuffer = await exportToWord({
      title: title || 'Ban_Thao_Tin_Bai_TDMU',
      sapo: sapo || '',
      bodyHtml: bodyHtml || '<p>Chưa có nội dung bài viết.</p>',
      author
    });

    const safeTitle = (title || 'BaiBao_TDMU')
      .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1EA0-\u1EF9]/g, '_')
      .slice(0, 50);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_${Date.now()}.docx"`);
    return res.send(docxBuffer);
  } catch (err) {
    console.error('Lỗi xuất Word:', err);
    return res.status(500).json({ success: false, error: 'Không thể xuất tệp Word: ' + err.message });
  }
}

async function exportArticleToPdf(req, res) {
  try {
    const { title, sapo, bodyHtml, author } = req.body;
    const pdfBuffer = await exportToPdf({
      title: title || 'Ban_Thao_Tin_Bai_TDMU',
      sapo: sapo || '',
      bodyHtml: bodyHtml || '<p>Chưa có nội dung bài viết.</p>',
      author
    });

    const safeTitle = (title || 'BaiBao_TDMU')
      .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1EA0-\u1EF9]/g, '_')
      .slice(0, 50);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_${Date.now()}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Lỗi xuất PDF:', err);
    return res.status(500).json({ success: false, error: 'Không thể xuất tệp PDF: ' + err.message });
  }
}

module.exports = {
  uploadAndParseDocument,
  exportArticleToWord,
  exportArticleToPdf
};
