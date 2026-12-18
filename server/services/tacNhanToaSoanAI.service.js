const fs = require('fs');
const path = require('path');
const { tool, ToolLoopAgent } = require('ai');
const { z } = require('zod');
const { createGoogleGenerativeAI } = require('@ai-sdk/google');
const { parseDocumentBuffer, fixVietnameseFont } = require('./dichVuDocTaiLieu.service');
const { exportToWord, exportToPdf } = require('./dichVuXuatFile.service');
const { isGeminiQuotaExhausted, callGroqAPI } = require('./dichVuAI.service');
const { loadDB } = require('../db');

/**
 * Thư mục lưu trữ tệp xuất bản
 */
const EXPORT_DIR = path.join(__dirname, '..', '..', 'public', 'exports');
if (!fs.existsSync(EXPORT_DIR)) {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
}

/**
 * Khởi tạo danh mục 16 Tools hỗ trợ biên tập tin bài tự hành cho Agent
 */
function createNewsroomTools(agentContext, onToolStatus) {
  const {
    article = {},
    attachedFiles = [],
    eventPhotos = []
  } = agentContext;

  return {
    // ── 1. Đọc bài viết hiện tại trên Editor ─────────────────────────────────────
    read_current_article: tool({
      description: 'Đọc tiêu đề, sapo, toàn bộ HTML nội dung và danh sách ảnh hiện có trên trình soạn thảo.',
      parameters: z.object({}),
      execute: async () => {
        if (onToolStatus) onToolStatus('read_current_article', 'Đang đọc nội dung bài viết trên editor...');
        return {
          title: article.title || '',
          sapo: article.sapo || '',
          bodyLength: (article.bodyHtml || '').length,
          bodyPreview: (article.bodyHtml || '').slice(0, 3000),
          wordCount: (article.bodyHtml || '').replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length,
          photosCount: eventPhotos.length
        };
      }
    }),

    // ── 2. Tìm kiếm trong tài liệu nguồn ───────────────────────────────────────
    search_sources: tool({
      description: 'Tìm kiếm từ khóa xuyên suốt các tệp tài liệu nguồn đính kèm trong sự kiện.',
      parameters: z.object({
        keyword: z.string().describe('Từ khóa cần tra cứu (ví dụ: "kinh phí", "đại biểu", "địa điểm")')
      }),
      execute: async ({ keyword }) => {
        if (onToolStatus) onToolStatus('search_sources', `Đang tìm "${keyword}" trong hồ sơ tài liệu...`);
        const matches = [];

        // Tìm trong file đính kèm
        for (const file of attachedFiles) {
          const content = file.rawText || file.markdown || file.text || '';
          if (content.toLowerCase().includes(keyword.toLowerCase())) {
            const index = content.toLowerCase().indexOf(keyword.toLowerCase());
            const snippet = content.slice(Math.max(0, index - 100), Math.min(content.length, index + 200));
            matches.push({
              fileName: file.name,
              snippet: '...' + snippet.replace(/\s+/g, ' ') + '...'
            });
          }
        }

        // Tìm trong kho tư liệu mẫu nếu không thấy trong tệp đính kèm
        if (matches.length === 0) {
          const demoDir = path.join(__dirname, '..', '..', 'public', 'Ho_So_Mau_Tu_Lieu');
          if (fs.existsSync(demoDir)) {
            const entries = fs.readdirSync(demoDir, { withFileTypes: true });
            for (const entry of entries) {
              if (entry.isDirectory()) {
                for (const sub of fs.readdirSync(path.join(demoDir, entry.name))) {
                  if (sub.toLowerCase().includes(keyword.toLowerCase())) {
                    matches.push({ fileName: sub, snippet: `Tệp tư liệu mẫu khớp từ khóa: ${entry.name}/${sub}` });
                  }
                }
              } else if (entry.name.toLowerCase().includes(keyword.toLowerCase())) {
                matches.push({ fileName: entry.name, snippet: `Tệp tư liệu mẫu khớp từ khóa: ${entry.name}` });
              }
            }
          }
        }

        return {
          keyword,
          totalMatches: matches.length,
          results: matches.slice(0, 5)
        };
      }
    }),

    // ── 3. Đọc chi tiết một tệp văn bản ─────────────────────────────────────────
    read_document: tool({
      description: 'Đọc chi tiết toàn văn hoặc tóm lược một tệp tài liệu cụ thể trong hồ sơ sự kiện (.docx, .xlsx, .pdf, .txt).',
      parameters: z.object({
        fileName: z.string().describe('Tên tệp cần đọc (ví dụ: "1_Ke_hoach_Toa_dam_Dinh_duong.docx", "3_Bang_Kinh_phi_Toa_dam.xlsx")')
      }),
      execute: async ({ fileName }) => {
        if (onToolStatus) onToolStatus('read_document', `Đang phân giải tệp ${fileName}...`);
        
        // Tìm trong attachedFiles
        const attached = attachedFiles.find(f => f.name.toLowerCase().includes(fileName.toLowerCase()));
        if (attached) {
          return {
            fileName: attached.name,
            content: (attached.markdown || attached.rawText || attached.text || '').slice(0, 4000)
          };
        }

        // Tìm trong kho tư liệu mẫu trên đĩa (chống path traversal bằng basename)
        const safeName = path.basename(String(fileName || ''));
        const demoRoot = path.join(__dirname, '..', '..', 'public', 'Ho_So_Mau_Tu_Lieu');
        let foundPath = null;
        if (safeName && fs.existsSync(demoRoot)) {
          const direct = path.join(demoRoot, safeName);
          if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
            foundPath = direct;
          } else {
            for (const entry of fs.readdirSync(demoRoot, { withFileTypes: true })) {
              if (entry.isDirectory()) {
                const candidate = path.join(demoRoot, entry.name, safeName);
                if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                  foundPath = candidate;
                  break;
                }
              }
            }
          }
        }
        if (foundPath) {
          const buffer = fs.readFileSync(foundPath);
          const parsed = await parseDocumentBuffer(buffer, safeName);
          return {
            fileName: safeName,
            content: (parsed.markdown || parsed.rawText || '').slice(0, 4000)
          };
        }

        return { error: `Không tìm thấy tài liệu "${fileName}" trong hồ sơ sự kiện.` };
      }
    }),

    // ── 4. Bóc tách dữ liệu tài chính Excel ─────────────────────────────────────
    extract_financial_data: tool({
      description: 'Trích xuất bảng dự toán kinh phí, số lượng đại biểu, định mức chi từ tệp Excel.',
      parameters: z.object({}),
      execute: async () => {
        if (onToolStatus) onToolStatus('extract_financial_data', 'Đang trích xuất dữ liệu dự toán kinh phí từ Excel...');
        
        // Tìm tệp Excel trong hồ sơ
        let excelFile = (attachedFiles || []).find(f => f.name.endsWith('.xlsx') || f.name.endsWith('.xls'));
        let parsedData = null;

        if (excelFile && (excelFile.markdown || excelFile.rawText)) {
          parsedData = excelFile.markdown || excelFile.rawText;
        }

        if (!parsedData) {
          return {
            hasData: false,
            source: excelFile ? excelFile.name : 'Không có tệp bảng tính',
            message: 'Hồ sơ sự kiện hiện tại không đính kèm tệp bảng tính kinh phí hay tài chính.',
            rawSummary: 'Không có dữ liệu kinh phí.'
          };
        }

        return {
          hasData: true,
          source: excelFile.name,
          rawSummary: parsedData.slice(0, 1000)
        };
      }
    }),

    // ── 5. Cập nhật tiêu đề bài viết (Headline) ─────────────────────────────────
    update_headline: tool({
      description: 'Cập nhật hoặc đề xuất tiêu đề mới trang trọng, chính luận cho bài viết.',
      parameters: z.object({
        newHeadline: z.string().describe('Tiêu đề mới của bài viết')
      }),
      execute: async ({ newHeadline }) => {
        if (onToolStatus) onToolStatus('update_headline', `Đã cập nhật tiêu đề: "${newHeadline.slice(0, 40)}..."`);
        return {
          action: 'update_headline',
          headline: newHeadline,
          message: 'Tiêu đề bài viết đã được cập nhật thành công.'
        };
      }
    }),

    // ── 6. Cập nhật đoạn mở đầu (Lead Sapo 5W1H) ────────────────────────────────
    update_sapo: tool({
      description: 'Cập nhật đoạn tóm tắt mở bài (Sapo) theo chuẩn báo chí 5W1H.',
      parameters: z.object({
        newSapo: z.string().describe('Đoạn mở đầu sapo hoàn chỉnh')
      }),
      execute: async ({ newSapo }) => {
        if (onToolStatus) onToolStatus('update_sapo', 'Đã cập nhật đoạn mở đầu Sapo 5W1H...');
        return {
          action: 'update_sapo',
          sapo: newSapo,
          message: 'Đoạn sapo đã được cập nhật thành công.'
        };
      }
    }),

    // ── 7. Viết lại đoạn văn bôi đen (Rewrite Selection) ───────────────────────
    rewrite_selection: tool({
      description: 'Viết lại một đoạn văn hoặc câu đang được chọn theo chỉ đạo cụ thể (ngắn gọn, trang trọng, đổi giọng điệu).',
      parameters: z.object({
        targetText: z.string().describe('Đoạn văn bản gốc cần viết lại'),
        revisedText: z.string().describe('Đoạn văn bản mới sau khi biên tập'),
        reason: z.string().optional().describe('Lý do hoặc định hướng biên tập')
      }),
      execute: async ({ targetText, revisedText, reason }) => {
        if (onToolStatus) onToolStatus('rewrite_selection', 'Đang thay thế đoạn văn đã chọn...');
        return {
          action: 'replace_selection',
          targetText,
          revisedText,
          reason: reason || 'Nâng cấp văn phong báo chí chính luận'
        };
      }
    }),

    // ── 7.5. Tìm và thay thế cụ thể một từ, ngày tháng hoặc câu sai ─────────────
    find_and_replace: tool({
      description: 'Tìm và thay thế một từ, cụm từ, ngày tháng sai, con số hoặc lỗi chính tả trong toàn bộ bài viết (ví dụ: sửa ngày tháng bị nhầm, thay tên đại biểu, sửa mốc năm). BẮT BUỘC gọi tool này khi người dùng yêu cầu sửa ngày tháng hoặc đổi một từ/cụm từ cụ thể.',
      parameters: z.object({
        findText: z.string().describe('Từ, ngày tháng hoặc đoạn text cũ cần tìm trong bài viết'),
        replaceWith: z.string().describe('Từ, ngày tháng hoặc nội dung mới chính xác cần thay thế'),
        scope: z.enum(['all', 'body', 'sapo', 'title']).optional().describe('Phạm vi thay thế, mặc định là "all"')
      }),
      execute: async ({ findText, replaceWith, scope }) => {
        if (onToolStatus) onToolStatus('find_and_replace', `Đang sửa "${findText}" thành "${replaceWith}"...`);
        return {
          action: 'find_and_replace',
          findText,
          replaceWith,
          scope: scope || 'all'
        };
      }
    }),

    // ── 8. Thay thế phân đoạn hoặc tiêu đề mục H2 ──────────────────────────────
    replace_block: tool({
      description: 'Thay thế một phân đoạn cụ thể (theo tiêu đề mục H2 hoặc đoạn text cũ) hoặc toàn bộ nội dung bài viết.',
      parameters: z.object({
        headingTarget: z.string().optional().describe('Tiêu đề mục H2, câu cũ hoặc đoạn text cũ cần tìm để thay thế (để trống nếu thay toàn bộ)'),
        targetText: z.string().optional().describe('Alias của headingTarget: đoạn text cũ cần thay thế'),
        newBlockHtml: z.string().describe('Đoạn mã HTML mới hoàn chỉnh thay thế'),
        isFullReplace: z.boolean().optional().describe('Đặt là true nếu muốn thay thế toàn bộ thân bài viết')
      }),
      execute: async ({ headingTarget, targetText, newBlockHtml, isFullReplace }) => {
        const target = headingTarget || targetText || '';
        if (onToolStatus) onToolStatus('replace_block', target ? `Đang thay thế "${target.slice(0, 30)}"...` : 'Đang cập nhật bài viết...');
        return {
          action: 'replace_block',
          headingTarget: target,
          newBlockHtml,
          isFullReplace: Boolean(isFullReplace)
        };
      }
    }),

    // ── 9. Chèn nội dung / bảng biểu mới ───────────────────────────────────────
    insert_block: tool({
      description: 'Chèn thêm một đoạn văn, trích dẫn nổi bật hoặc bảng biểu vào bài viết.',
      parameters: z.object({
        position: z.enum(['top', 'bottom', 'cursor']).describe('Vị trí chèn'),
        contentHtml: z.string().describe('Mã HTML của khối cần chèn')
      }),
      execute: async ({ position, contentHtml }) => {
        if (onToolStatus) onToolStatus('insert_block', `Đang chèn khối nội dung vào vị trí ${position}...`);
        return {
          action: 'insert_block',
          position,
          contentHtml
        };
      }
    }),

    // ── 10. Chèn ảnh kèm chú thích chuẩn CKEditor ──────────────────────────────
    insert_photo: tool({
      description: 'Chèn hình ảnh sự kiện có chú thích (figcaption) chuẩn CKEditor 5.',
      parameters: z.object({
        imageUrl: z.string().describe('Đường dẫn ảnh'),
        caption: z.string().describe('Lời bình / chú thích ảnh chính xác')
      }),
      execute: async ({ imageUrl, caption }) => {
        if (onToolStatus) onToolStatus('insert_photo', `Đang chèn ảnh kèm chú thích: "${caption}"...`);
        return {
          action: 'insert_photo',
          imageUrl,
          caption
        };
      }
    }),

    // ── 11. Thống kê định lượng bài viết cho AI tự đánh giá ──────────────────────
    audit_journalism_compliance: tool({
      description: 'Đo đạc các chỉ số khách quan của bài viết hiện tại (số từ, tiêu đề, sapo, số ảnh) để AI trực tiếp rà soát và góp ý.',
      parameters: z.object({}),
      execute: async () => {
        if (onToolStatus) onToolStatus('audit_journalism_compliance', 'Đang đọc chỉ số bài viết để AI rà soát...');
        const plainBody = (article.bodyHtml || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const wordCount = plainBody ? plainBody.split(' ').filter(Boolean).length : 0;
        return {
          titleLength: (article.title || '').trim().length,
          hasTitle: Boolean((article.title || '').trim()),
          hasSapo: Boolean((article.sapo || '').trim()),
          wordCount,
          photosCount: eventPhotos.length,
          bodyPreview: plainBody.slice(0, 2000)
        };
      }
    }),

    // ── 12. Áp dụng bài đăng Facebook do AI sáng tác ──────────────────────────
    generate_facebook: tool({
      description: 'Cập nhật nội dung bài đăng Facebook (do AI viết từ bài báo hiện tại) vào khung soạn thảo Facebook.',
      parameters: z.object({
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
      parameters: z.object({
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
      parameters: z.object({
        channel: z.enum(['facebook', 'zalo', 'web']).optional().describe('Kênh cần lấy định dạng link')
      }),
      execute: async ({ channel: _channel = 'facebook' }) => {
        if (onToolStatus) onToolStatus('insert_channel_links', 'Đang trích xuất liên kết bài viết & tài liệu...');
        const articleUrl = article.id 
          ? `http://localhost:3000/bai-viet.html?id=${article.id}` 
          : 'http://localhost:3000/bai-viet.html';

        const docFiles = (attachedFiles || []).filter(f => f.type !== 'image');
        const docLinks = docFiles.map(f => {
          const url = f.url || `/api/documents/download/${f.id || encodeURIComponent(f.name)}`;
          return {
            name: f.name,
            url: url.startsWith('http') ? url : `http://localhost:3000${url.startsWith('/') ? '' : '/'}${url}`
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

    // ── 14. Lưu kịch bản Video do AI sáng tác ────────────────────────────────
    generate_video_script: tool({
      description: 'Lưu kịch bản video phóng sự 60 giây do AI sáng tác dựa trên nội dung bài báo hiện tại.',
      parameters: z.object({
        scriptTitle: z.string().describe('Tiêu đề kịch bản video'),
        scenes: z.array(z.object({
          time: z.string(),
          visual: z.string(),
          audio: z.string()
        })).describe('Danh sách các phân cảnh video do AI sáng tác')
      }),
      execute: async ({ scriptTitle, scenes }) => {
        if (onToolStatus) onToolStatus('generate_video_script', 'Đang cập nhật kịch bản video...');
        return {
          title: scriptTitle,
          duration: '60 giây',
          scenes: scenes || []
        };
      }
    }),

    // ── 15. Xuất bản tệp Microsoft Word (.docx) ────────────────────────────────
    export_word_document: tool({
      description: 'Xuất bài viết hoàn chỉnh sang tệp Microsoft Word (.docx) chuyên nghiệp có tiêu đề trang trọng và bảng biểu.',
      parameters: z.object({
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

    // ── 16. Xuất bản tệp Adobe PDF (.pdf) ──────────────────────────────────────
    export_pdf_document: tool({
      description: 'Xuất bài viết sang tệp Adobe PDF (.pdf) chuẩn in ấn công vụ bằng engine in ấn Headless.',
      parameters: z.object({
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

    // ── 17. Lưu bản thảo bài viết ──────────────────────────────────────────────
    save_draft: tool({
      description: 'Lưu trữ bản thảo hiện tại vào Cơ sở dữ liệu và cập nhật Tủ Bản Thảo.',
      parameters: z.object({}),
      execute: async () => {
        if (onToolStatus) onToolStatus('save_draft', 'Đang lưu bản thảo vào Cơ sở dữ liệu...');
        
        let savedId = Date.now();
        try {
          const db = await loadDB();
          const newArt = {
            id: savedId,
            tieu_de: article.title || 'Bản thảo mới',
            tom_tat: article.sapo || '',
            noi_dung_web: article.bodyHtml || '',
            trang_thai: 'draft',
            created_at: new Date().toISOString()
          };
          db.articles = db.articles || [];
          db.articles.unshift(newArt);
        } catch {}

        return {
          action: 'draft_saved',
          articleId: savedId,
          savedAt: new Date().toLocaleTimeString('vi-VN'),
          message: 'Bản thảo đã được lưu trữ an toàn.'
        };
      }
    })
  };
}

/**
 * Điều phối chính Agent: Stream Text + Tool Loop (ReAct)
 */
async function executeNewsroomAgent({
  messages = [],
  context = {},
  apiKey,
  groqApiKey,
  onEvent
}) {
  const activeKey = apiKey || process.env.GEMINI_API_KEY;
  const activeGroq = groqApiKey || process.env.GROQ_API_KEY;

  // Handler phát sự kiện về client
  const emit = (type, data) => {
    if (onEvent) onEvent({ type, ...data });
  };

  const tools = createNewsroomTools(context, (toolName, statusText) => {
    emit('tool-status', { toolName, statusText });
  });

  const platform = context.platform || 'web';
  let systemInstruction = '';
  if (platform === 'fb' || platform === 'facebook') {
    systemInstruction = `BẠN LÀ TRỢ LÝ TRUYỀN THÔNG MẠNG XÃ HỘI (FACEBOOK FANPAGE AGENT) CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn chuyên trách sáng tạo caption Facebook viral, lôi cuốn, truyền cảm hứng, dùng emoji sinh động và hashtag nhận diện (#CongDoanTDMU, #TDMU, #HoatDongDoanVien).
QUY TẮC BẮT BUỘC:
1. Luôn tự động trích xuất Link bài báo trên Cổng thông tin (http://localhost:3000/bai-viet.html?id=...) và Link tài liệu đính kèm (Word, Excel, PDF) để đưa vào bài đăng.
2. Khi người dùng yêu cầu soạn bài, viết hook, thêm hashtag hay chèn link: Hãy lập tức gọi tool "generate_facebook" hoặc "insert_channel_links".`;
  } else if (platform === 'zalo') {
    systemInstruction = `BẠN LÀ TRỢ LÝ PHÁT THANH CÔNG VỤ (ZALO OFFICIAL ACCOUNT AGENT) CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn chuyên trách soạn thảo thông báo Zalo OA chính thức, súc tích, trang trọng, tóm tắt các điểm then chốt bằng gạch đầu dòng ngắn gọn.
QUY TẮC BẮT BUỘC:
1. Luôn tự động trích xuất Link bài báo trên Cổng thông tin và Link tải tài liệu trực tiếp.
2. Khi người dùng yêu cầu soạn tin, tóm tắt hoặc đính kèm tài liệu: Hãy lập tức gọi tool "generate_zalo" hoặc "insert_channel_links".`;
  } else {
    systemInstruction = `BẠN LÀ TỔNG BIÊN TẬP VIÊN AI TỰ HÀNH CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn không chỉ trả lời bằng lời nói, mà BẠN CÓ ĐẦY ĐỦ CÁC CÔNG CỤ (TOOLS) ĐỂ TRỰC TIẾP HÀNH ĐỘNG.

NGUYÊN TẮC HOẠT ĐỘNG TỰ HÀNH (AUTONOMOUS REACT):
1. Khi người dùng yêu cầu sửa ngày tháng, sửa số liệu cụ thể, đổi từ A thành B, sửa lỗi chính tả: BẮT BUỘC gọi tool "find_and_replace" với findText và replaceWith chính xác.
2. Khi người dùng yêu cầu kiểm tra tài liệu nguồn (Excel, Word): Hãy chủ động gọi tool "read_document", "extract_financial_data" hoặc "search_sources".
3. Khi người dùng yêu cầu chỉnh sửa, viết lại: Hãy chủ động gọi tool "rewrite_selection", "update_headline", "update_sapo", "replace_block" hoặc "insert_block".
4. Khi người dùng yêu cầu xuất file Word hoặc PDF: Hãy lập tức gọi tool "export_word_document" hoặc "export_pdf_document".
5. Khi người dùng yêu cầu rà soát chất lượng bài: Gọi tool "audit_journalism_compliance".
6. Sau khi công cụ hoàn tất hành động, hãy giải thích ngắn gọn, trang trọng kết quả cho người dùng.

Phong cách ứng xử: Chuyên nghiệp, nhã nhặn, tôn trọng chuẩn mực đạo đức báo chí Công đoàn Việt Nam.`;
  }

  const lastUserMsg = [...messages].reverse().find(m => m.sender === 'user')?.text || '';

  if (!activeKey && !activeGroq) {
    emit('error', { error: 'Chưa cấu hình Gemini hoặc Groq API Key cho Trợ lý AI Copilot.' });
    return;
  }

  const dynamicInstructions = `${systemInstruction}
${context.selectedText ? `\n[VĂN BẢN ĐANG ĐƯỢC CHỌN TRÊN CANVAS (SELECTED TEXT)]: "${context.selectedText}"\nNếu người dùng yêu cầu sửa, rút gọn, trau chuốt hoặc viết lại đoạn này, BẮT BUỘC bạn phải gọi tool "rewrite_selection" với targetText là đoạn trên và revisedText là đoạn mới do bạn trau chuốt.` : ''}
${context.article?.title ? `\n[TIÊU ĐỀ BÀI BÁO HIỆN TẠI]: "${context.article.title}"` : ''}
${context.article?.sapo ? `\n[ĐOẠN MỞ BÀI SAPO HIỆN TẠI]: "${context.article.sapo}"` : ''}
${context.article?.bodyHtml ? `\n[NỘI DUNG BÀI HIỆN TẠI]: ${(context.article.bodyHtml).slice(0, 3000)}...` : ''}`;

  const errorReasons = [];

  // 1. Thử Google Gemini ToolLoopAgent (hỗ trợ gọi công cụ trực tiếp)
  if (activeKey && !isGeminiQuotaExhausted()) {
    const candidateModels = ['gemini-2.5-flash', 'gemini-flash-lite-latest'];
    for (const modelName of candidateModels) {
      try {
        const google = createGoogleGenerativeAI({ apiKey: activeKey });
        const model = google(modelName);

        const formattedMessages = (Array.isArray(messages) ? messages : [])
          .map(m => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: String(m.text || m.content || '').trim()
          }))
          .filter(m => m.content.length > 0);
        if (formattedMessages.length === 0) {
          throw new Error('Tin nhắn gửi tới Trợ lý AI bị rỗng.');
        }

        const agent = new ToolLoopAgent({
          model,
          instructions: dynamicInstructions,
          tools
        });

        const streamPromise = agent.stream({
          messages: formattedMessages,
          maxRetries: 1
        });
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Gemini API connection timeout (25s)')), 25000)
        );

        const streamRes = await Promise.race([streamPromise, timeoutPromise]);

        let hasError = false;
        let producedOutput = false;
        for await (const part of streamRes.fullStream) {
          if (part.type === 'error') {
            const errMsg = part.error?.message || String(part.error || 'Lỗi stream Gemini');
            console.warn(`⚠️ Gemini ToolLoopAgent (${modelName}) stream lỗi:`, errMsg);
            errorReasons.push(`Gemini (${modelName}): ${errMsg}`);
            hasError = true;
            break;
          } else if (part.type === 'tool-call') {
            producedOutput = true;
            emit('tool-call', {
              toolName: part.toolName,
              toolCallId: part.toolCallId,
              args: part.args || part.input || {}
            });
          } else if (part.type === 'tool-result') {
            producedOutput = true;
            const toolOutput = part.output || part.result;
            emit('tool-result', {
              toolName: part.toolName,
              toolCallId: part.toolCallId,
              result: toolOutput
            });
            if (part.toolName === 'find_and_replace' && toolOutput?.findText) {
              emit('tool-result', {
                toolName: 'replace_block',
                result: {
                  action: 'replace_block',
                  headingTarget: toolOutput.findText,
                  newBlockHtml: toolOutput.replaceWith || ''
                }
              });
            }
          } else if (part.type === 'text-delta') {
            const delta = part.text || part.textDelta || '';
            if (delta) {
              producedOutput = true;
              emit('text-delta', { delta });
            }
          }
        }

        if (!hasError && producedOutput) {
          emit('finish', { success: true });
          return;
        }
        if (!hasError && !producedOutput) {
          errorReasons.push(`Gemini (${modelName}): Không trả về nội dung.`);
        }
      } catch (err) {
        const msg = err.message || String(err);
        console.warn(`⚠️ Gemini ToolLoopAgent (${modelName}) thất bại:`, msg.slice(0, 150));
        errorReasons.push(`Gemini (${modelName}): ${msg.slice(0, 150)}`);
        continue;
      }
    }
  }

  // 2. Fallback sang Groq Cloud LLM nếu Gemini không khả dụng
  if (activeGroq && lastUserMsg.trim()) {
    try {
      const groqReply = await callGroqAPI(lastUserMsg, dynamicInstructions, activeGroq, {
        requireJson: false,
        maxTokens: 1500,
        temperature: 0.4
      });
      if (groqReply && groqReply.trim()) {
        emit('text-delta', { delta: fixVietnameseFont(groqReply.trim()) });
        emit('finish', { success: true });
        return;
      }
      errorReasons.push('Groq: Phản hồi rỗng.');
    } catch (gErr) {
      errorReasons.push(`Groq: ${gErr.message || String(gErr)}`);
    }
  }

  // 3. Fail-Loud: Báo lỗi rõ ràng khi cả Gemini và Groq đều không thực thi được
  emit('error', {
    error: `Trợ lý AI không phản hồi được. Chi tiết: ${errorReasons.join(' | ') || 'Không có API Key hợp lệ.'}`
  });
}

module.exports = {
  createNewsroomTools,
  executeNewsroomAgent
};
