const fs = require('fs');
const path = require('path');
const { tool } = require('ai');
const { z } = require('zod');
const {
  exportToWord,
  exportToPdf
} = require('../dichVuXuatFile.service');
const {
  loadDB,
  saveDB
} = require('../../db');
const {
  insertArticleToDb,
  updateArticleInDb
} = require('../../mssql_db');
const { getChannelCredentials } = require('../dichVuCauHinhKenh.service');

const EXPORT_DIR = path.join(__dirname, '..', '..', '..', 'public', 'exports');
if (!fs.existsSync(EXPORT_DIR)) {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
}

function createPublishingTools({
  article,
  attachedFiles,
  onToolStatus
}) {
  return {
    // ── 12. Áp dụng bài đăng Facebook do AI sáng tác ──────────────────────────
    generate_facebook: tool({
      description: 'Cập nhật nội dung bài đăng Facebook (do AI viết từ bài báo hiện tại) vào khung soạn thảo Facebook.',
      inputSchema: z.object({
        caption: z.string().describe('Nội dung bài đăng Facebook đầy đủ do AI trực tiếp viết dựa trên bài báo hiện tại')
      }),
      execute: async ({ caption }) => {
        if (onToolStatus) onToolStatus('generate_facebook', 'Đang cập nhật nội dung truyền thông Facebook...');
        const fbContent = (caption || '').trim();
        return {
          action: 'update_facebook',
          content: fbContent,
          characterCount: fbContent.length
        };
      }
    }),

    // ── 13. Áp dụng thông báo Zalo OA do AI sáng tác ───────────────────────────
    generate_zalo: tool({
      description: 'Cập nhật thông báo Zalo OA (do AI tóm lược từ bài báo hiện tại) vào khung soạn thảo Zalo OA.',
      inputSchema: z.object({
        message: z.string().describe('Nội dung thông báo Zalo OA trang trọng, súc tích do AI trực tiếp soạn')
      }),
      execute: async ({ message }) => {
        if (onToolStatus) onToolStatus('generate_zalo', 'Đang cập nhật thông báo Zalo OA...');
        const zaloContent = (message || '').trim();
        return {
          action: 'update_zalo',
          content: zaloContent
        };
      }
    }),

    // ── 13b. Trích xuất liên kết đa kênh ────────────────────────────────────────
    insert_channel_links: tool({
      description: 'Trích xuất và định dạng liên kết bài báo và tất cả tệp tài liệu đính kèm để chèn nhanh vào kênh truyền thông Facebook hoặc Zalo OA.',
      inputSchema: z.object({
        channel: z.enum(['facebook', 'zalo', 'web']).optional().describe('Kênh cần lấy định dạng link')
      }),
      execute: async ({ channel: _channel = 'facebook' }) => {
        if (onToolStatus) onToolStatus('insert_channel_links', 'Đang trích xuất liên kết bài viết & tài liệu...');
        const publicDomain = (getChannelCredentials()?.web?.domain || process.env.PUBLIC_BASE_URL || 'https://congdoan.tdmu.edu.vn').replace(/\/+$/, '');
        const articleUrl = article.id
          ? `${publicDomain}/bai-viet?id=${article.id}`
          : `${publicDomain}/tin-tuc`;

        const docFiles = (attachedFiles || []).filter(f => f.type !== 'image');
        const docLinks = docFiles.map(f => {
          const url = f.url || `/api/documents/download/${f.id || encodeURIComponent(f.name)}`;
          return {
            name: f.name,
            url: url.startsWith('http') ? url : `${publicDomain}${url.startsWith('/') ? '' : '/'}${url}`
          };
        });

        const fbSnippet = `👉 Đọc toàn văn bài viết tại: ${articleUrl}` + 
          (docLinks.length > 0 ? `\n📎 Tài liệu đính kèm:\n` + docLinks.map(d => `• ${d.name}: ${d.url}`).join('\n') : '');

        const zaloSnippet = `🔗 Xem bài đầy đủ: ${articleUrl}` + 
          (docLinks.length > 0 ? `\n📥 Tải văn bản/tài liệu:\n` + docLinks.map(d => `• ${d.name}: ${d.url}`).join('\n') : '');

        return {
          action: 'insert_channel_links',
          articleUrl,
          docLinks,
          docCount: docLinks.length,
          facebookSnippet: fbSnippet,
          zaloSnippet: zaloSnippet
        };
      }
    }),

    // ── 14. Xuất bản tệp Microsoft Word (.docx) ────────────────────────────────
    export_word_document: tool({
      description: 'Xuất bài viết hoàn chỉnh sang tệp Microsoft Word (.docx) chuyên nghiệp có tiêu đề trang trọng và bảng biểu.',
      inputSchema: z.object({
        customTitle: z.string().optional().describe('Tiêu đề tùy chỉnh cho tài liệu Word')
      }),
      execute: async ({ customTitle }) => {
        if (onToolStatus) onToolStatus('export_word_document', 'Đang kết xuất tệp Microsoft Word (.docx)...');
        
        const docTitle = customTitle || article.title || 'Ban_Thao_Tin_Bai_TDMU';
        const docxBuffer = await exportToWord({
          title: docTitle,
          sapo: article.sapo || '',
          bodyHtml: article.bodyHtml || '<p>Chưa có nội dung</p>'
        });

        const safeFileName = `BaiBao_TDMU_${Date.now()}.docx`;
        const filePath = path.join(EXPORT_DIR, safeFileName);
        fs.writeFileSync(filePath, docxBuffer);

        return {
          action: 'export_ready',
          format: 'docx',
          fileName: safeFileName,
          downloadUrl: `/exports/${safeFileName}`,
          fileSize: `${(docxBuffer.length / 1024).toFixed(1)} KB`,
          message: `Đã xuất tệp Word thành công: ${safeFileName}`
        };
      }
    }),

    // ── 15. Xuất bản tệp Adobe PDF (.pdf) ──────────────────────────────────────
    export_pdf_document: tool({
      description: 'Xuất bài viết sang tệp Adobe PDF (.pdf) chuẩn in ấn công vụ bằng engine in ấn Headless.',
      inputSchema: z.object({
        customTitle: z.string().optional().describe('Tiêu đề tùy chỉnh cho tài liệu PDF')
      }),
      execute: async ({ customTitle }) => {
        if (onToolStatus) onToolStatus('export_pdf_document', 'Đang kết xuất tệp Adobe PDF (.pdf) chất lượng cao...');
        
        const docTitle = customTitle || article.title || 'Ban_Thao_Tin_Bai_TDMU';
        const pdfBuffer = await exportToPdf({
          title: docTitle,
          sapo: article.sapo || '',
          bodyHtml: article.bodyHtml || '<p>Chưa có nội dung</p>'
        });

        const safeFileName = `BaiBao_TDMU_${Date.now()}.pdf`;
        const filePath = path.join(EXPORT_DIR, safeFileName);
        fs.writeFileSync(filePath, pdfBuffer);

        return {
          action: 'export_ready',
          format: 'pdf',
          fileName: safeFileName,
          downloadUrl: `/exports/${safeFileName}`,
          fileSize: `${(pdfBuffer.length / 1024).toFixed(1)} KB`,
          message: `Đã xuất tệp PDF thành công: ${safeFileName}`
        };
      }
    }),

    // ── 16. Lưu bản thảo bài viết THẬT vào MSSQL & JSON ─────────────────────────
    save_draft: tool({
      description: 'Lưu bản thảo hiện tại vào Cơ sở dữ liệu MSSQL thật và cập nhật Tủ bản thảo.',
      inputSchema: z.object({}),
      execute: async () => {
        if (onToolStatus) onToolStatus('save_draft', 'Đang lưu bản thảo vào Cơ sở dữ liệu MSSQL...');
        const payload = {
          title: article.title || 'Bản thảo mới',
          summary: article.sapo || '',
          content: article.bodyHtml || '',
          ...(article.image ? { image: article.image } : {}),
          status: article.status || 'draft'
        };
        let savedId = article.id || null;
        let persistedToMssql = false;
        try {
          if (savedId) {
            const updated = await updateArticleInDb(savedId, payload);
            if (updated) persistedToMssql = true;
          } else {
            const created = await insertArticleToDb(payload);
            if (created?.id) {
              savedId = created.id;
              article.id = savedId;
              persistedToMssql = true;
            }
          }
        } catch (err) {
          console.warn('[Agent save_draft MSSQL warning]:', err.message);
        }

        if (!persistedToMssql) {
          try {
            const db = loadDB();
            db.articles = db.articles || [];
            if (!savedId) savedId = Date.now();
            const existingIdx = db.articles.findIndex((a) => String(a.id) === String(savedId));
            const record = {
              id: savedId,
              title: payload.title,
              summary: payload.summary,
              content: payload.content,
              status: payload.status,
              updatedAt: new Date().toISOString()
            };
            if (existingIdx >= 0) db.articles[existingIdx] = { ...db.articles[existingIdx], ...record };
            else db.articles.unshift({ ...record, createdAt: record.updatedAt });
            saveDB(db);
          } catch {}
        }

        return {
          action: 'draft_saved',
          articleId: savedId,
          persistedToMssql,
          savedAt: new Date().toLocaleTimeString('vi-VN'),
          message: persistedToMssql
            ? `Đã lưu bản thảo #${savedId} vào cơ sở dữ liệu MSSQL.`
            : `Đã lưu bản thảo #${savedId} vào bộ nhớ cục bộ.`
        };
      }
    })
  };
}

module.exports = { createPublishingTools };
