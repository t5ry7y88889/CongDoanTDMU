const fs = require('fs');
const path = require('path');
const { tool } = require('ai');
const { z } = require('zod');
const { parseDocumentBuffer } = require('../dichVuDocTaiLieu.service');
const {
  lookupOfficialEntities,
  searchKnowledgeBase,
  getStyleExemplars
} = require('../knowledgeBase.service');
const {
  verifyArticleFacts,
  auditPassageFactCheck
} = require('../factVerification.service');
const { parseHtmlToBlocks } = require('../../utils/documentBlocks.util');

function createResearchTools({
  article,
  attachedFiles,
  eventPhotos,
  selectedText,
  briefSourceText,
  resolvedGeminiKey,
  resolvedGroqKey,
  onToolStatus
}) {
  return {
    // ── 1. Đọc dàn ý & chỉ số toàn bài viết (không cắt cụt 3.000 ký tự) ──────────
    read_current_article: tool({
      description: 'Đọc tiêu đề, sapo, dàn ý toàn bộ các khối B1..Bn và thống kê ảnh hiện có trên trình soạn thảo.',
      inputSchema: z.object({}),
      execute: async () => {
        if (onToolStatus) onToolStatus('read_current_article', 'Đang đọc dàn ý toàn bộ bài viết...');
        const blocks = parseHtmlToBlocks(article.bodyHtml || '');
        return {
          title: article.title || '',
          sapo: article.sapo || '',
          totalBlocks: blocks.length,
          outline: blocks.map((b) => ({ blockId: b.blockId, tag: b.tag, preview: b.preview })),
          wordCount: (article.bodyHtml || '').replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length,
          photosCount: eventPhotos.length
        };
      }
    }),

    // ── 1b. Đọc chi tiết toàn văn các khối cụ thể B1..Bn ─────────────────────────
    read_document_blocks: tool({
      description: 'Đọc nguyên văn HTML của một hoặc nhiều khối theo mã blockId (ví dụ: ["B3", "B4"]) hoặc toàn bài khi cần biên tập sâu.',
      inputSchema: z.object({
        blockIds: z.array(z.string()).optional().describe('Danh sách mã block cần đọc (để trống nếu muốn đọc toàn bộ danh sách block)')
      }),
      execute: async ({ blockIds } = {}) => {
        if (onToolStatus) onToolStatus('read_document_blocks', 'Đang đọc chi tiết các khối bài viết...');
        const blocks = parseHtmlToBlocks(article.bodyHtml || '');
        const wanted = Array.isArray(blockIds) && blockIds.length > 0
          ? new Set(blockIds.map((id) => String(id).toUpperCase()))
          : null;
        const selected = wanted
          ? blocks.filter((b) => wanted.has(b.blockId.toUpperCase()))
          : blocks.slice(0, 40);
        return {
          totalBlocks: blocks.length,
          blocks: selected.map((b) => ({ blockId: b.blockId, tag: b.tag, html: b.html }))
        };
      }
    }),

    // ── 1c. Tra cứu chính xác CSDL chính thức TDMU (Structured Truth) ────────────
    lookup_official_info: tool({
      description: 'Tra cứu chính xác từ CSDL chính thức Công đoàn TDMU: tên & chức vụ Ban Chấp hành, 16 Tổ Công đoàn, 6 Ban chuyên môn, Kho văn bản, Phúc lợi và địa chỉ/hotline chính thức.',
      inputSchema: z.object({
        query: z.string().describe('Từ khóa tra cứu (tên cán bộ, tên Tổ CĐ, số hiệu văn bản, hoặc "địa chỉ")'),
        entityType: z.enum(['all', 'leaders', 'units', 'boards', 'documents', 'welfare', 'site']).optional().describe('Loại thực thể cần tra cứu')
      }),
      execute: async ({ query, entityType = 'all' }) => {
        if (onToolStatus) onToolStatus('lookup_official_info', `Đang tra CSDL TDMU cho "${query}"...`);
        return await lookupOfficialEntities(query, entityType);
      }
    }),

    // ── 1d. Truy xuất Kho Tri Thức Hybrid RAG (BM25 + Vector + Hiệu lực) ─────────
    search_knowledge_base: tool({
      description: 'Tìm kiếm ngữ nghĩa + từ khóa trong Kho Tri Thức Công đoàn TDMU (Văn bản, Nghị quyết, Chính sách phúc lợi, Tin bài đã xuất bản) kèm trích dẫn nguồn và trạng thái hiệu lực.',
      inputSchema: z.object({
        query: z.string().describe('Câu hỏi hoặc nội dung cần tra cứu trong kho tri thức TDMU'),
        topK: z.number().optional().describe('Số kết quả tối đa (mặc định 5)')
      }),
      execute: async ({ query, topK = 5 }) => {
        if (onToolStatus) onToolStatus('search_knowledge_base', `Đang tìm trong Kho Tri Thức TDMU: "${query.slice(0, 40)}"...`);
        return await searchKnowledgeBase(query, { topK: Math.min(10, topK || 5), apiKey: resolvedGeminiKey });
      }
    }),

    // ── 1e. Kiểm chứng Đúng/Sai 3 chiều (CSDL TDMU + Văn bản + Hồ sơ nguồn + 5 mức chống bịa) ──
    verify_article_facts: tool({
      description: 'Kiểm chứng sự thật toàn bộ bài viết hiện tại đối chiếu với CSDL Công đoàn TDMU (chức vụ lãnh đạo, địa chỉ, hotline, số hiệu văn bản), hồ sơ nguồn và chấm 5 mức chống bịa + điểm văn phong slopScore.',
      inputSchema: z.object({
        useLlm: z.boolean().optional().describe('Bật phân tích ngữ nghĩa sâu bằng LLM + Hybrid RAG (mặc định false)')
      }),
      execute: async ({ useLlm = false } = {}) => {
        if (onToolStatus) onToolStatus('verify_article_facts', 'Đang đối chiếu Đúng/Sai 3 chiều với CSDL TDMU và tài liệu gốc...');
        const report = await verifyArticleFacts({
          title: article.title || '',
          sapo: article.sapo || '',
          bodyHtml: article.bodyHtml || '',
          attachedFiles,
          sourceText: briefSourceText,
          apiKey: resolvedGeminiKey,
          groqApiKey: resolvedGroqKey,
          useLlm: Boolean(useLlm)
        });
        return {
          action: 'fact_check_report',
          verdictCode: report.verdictCode,
          trustScore: report.trustScore,
          slopScore: report.slopScore,
          rubricCounts: report.rubricCounts,
          report
        };
      }
    }),

    // ── 1e-2. Soát lỗi & nhận xét 1 đoạn văn (READ-ONLY cho câu hỏi "chỗ này có sao không?") ──
    critique_passage_or_draft: tool({
      description: 'Soát sự thật & văn phong CHỈ ĐỌC (KHÔNG ghi đè bài viết) cho một đoạn văn hoặc bản thảo khi biên tập viên hỏi "chỗ này có sao không?", "đoạn này có ổn không?". Trả về thang 5 mức (Khớp nguồn / Tự suy / Gán nguyên nhân / Không có trong nguồn / Trái nguồn), slopScore và kết luận QUA / CẦN XÁC MINH / CHẶN.',
      inputSchema: z.object({
        passage: z.string().optional().describe('Đoạn văn cần kiểm tra (nếu bỏ trống sẽ lấy đoạn đang bôi đen hoặc toàn bài)'),
        draftText: z.string().optional().describe('Alias của passage: đoạn bản thảo cần kiểm tra'),
        text: z.string().optional().describe('Alias của passage: nội dung văn bản cần kiểm tra'),
        focusQuestion: z.string().optional().describe('Câu hỏi hoặc trọng tâm biên tập viên muốn kiểm tra')
      }),
      execute: async ({ passage, draftText, text, focusQuestion = '' } = {}) => {
        if (onToolStatus) onToolStatus('critique_passage_or_draft', 'Đang soát sự thật 5 mức & văn phong (chế độ chỉ đọc)...');
        const explicitPassage = [passage, draftText, text]
          .find((val) => typeof val === 'string' && val.trim().length > 0);
        const hasExplicitPassage = Boolean(explicitPassage);
        const targetPassage = hasExplicitPassage
          ? explicitPassage.trim()
          : String(selectedText || article.bodyHtml || article.sapo || '').trim();
        const fullArticle = hasExplicitPassage
          ? targetPassage
          : [article.title || '', article.sapo || '', article.bodyHtml || ''].filter(Boolean).join('\n');
        const sourceText = [
          briefSourceText,
          focusQuestion ? `Câu hỏi cần chú ý của biên tập viên: ${focusQuestion}` : ''
        ].filter(Boolean).join('\n\n');

        const audit = await auditPassageFactCheck({
          passage: targetPassage,
          fullArticle,
          sourceText,
          attachedFiles,
          useLlm: true,
          apiKey: resolvedGeminiKey,
          groqApiKey: resolvedGroqKey
        });

        return {
          action: 'passage_critique',
          readOnly: true,
          auditedScope: hasExplicitPassage ? 'passage' : (selectedText ? 'selection' : 'article'),
          focusQuestion: focusQuestion || '',
          ...audit
        };
      }
    }),

    // ── 1e-3. Lấy bài mẫu văn phong thật của Công đoàn TDMU ──────────────────────
    fetch_style_exemplars: tool({
      description: 'Đọc 1-5 bài báo đã xuất bản thật của Công đoàn Trường ĐH Thủ Dầu Một để tham khảo nhịp điệu, cách đặt tít, sapo và văn phong chuẩn tòa soạn.',
      inputSchema: z.object({
        query: z.string().optional().describe('Từ khóa chủ đề bài viết (VD: "hội thao", "tết sum vầy", "đại hội")'),
        category: z.string().optional().describe('Chuyên mục hoặc thể loại bài viết'),
        limit: z.number().optional().describe('Số bài mẫu cần lấy (1-6, mặc định 3)')
      }),
      execute: async ({ query = '', category = '', limit = 3 } = {}) => {
        if (onToolStatus) onToolStatus('fetch_style_exemplars', 'Đang tra cứu bài mẫu văn phong Công đoàn TDMU...');
        const exemplars = await getStyleExemplars({
          query: query || article.title || '',
          category,
          limit: Math.max(1, Math.min(6, Number(limit) || 3))
        });
        return {
          count: exemplars.length,
          exemplars
        };
      }
    }),

    // ── 2. Tìm kiếm trong tài liệu nguồn ───────────────────────────────────────
    search_sources: tool({
      description: 'Tìm kiếm từ khóa xuyên suốt các tệp tài liệu nguồn đính kèm trong sự kiện.',
      inputSchema: z.object({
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
          const demoDir = path.join(__dirname, '..', '..', '..', 'public', 'Ho_So_Mau_Tu_Lieu');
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
      inputSchema: z.object({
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
        const demoRoot = path.join(__dirname, '..', '..', '..', 'public', 'Ho_So_Mau_Tu_Lieu');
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
      inputSchema: z.object({}),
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
    })
  };
}

module.exports = { createResearchTools };
