const fs = require('fs');
const path = require('path');
const { tool, ToolLoopAgent } = require('ai');
const { z } = require('zod');
const { createGoogleGenerativeAI } = require('@ai-sdk/google');
const { parseDocumentBuffer, fixVietnameseFont } = require('./dichVuDocTaiLieu.service');
const { exportToWord, exportToPdf } = require('./dichVuXuatFile.service');
const { isGeminiQuotaExhausted, callGroqAPI } = require('./dichVuAI.service');
const { loadDB, saveDB } = require('../db');
const { insertArticleToDb, updateArticleInDb } = require('../mssql_db');
const { getChannelCredentials } = require('./dichVuCauHinhKenh.service');
const {
  lookupOfficialEntities,
  searchKnowledgeBase,
  searchMediaAssets,
  getStyleExemplars
} = require('./knowledgeBase.service');
const {
  verifyArticleFacts,
  auditPassageFactCheck
} = require('./factVerification.service');
const { generateRealAiImage } = require('./imageGeneration.service');
const { getValidGeminiKey, getValidGroqKey } = require('../utils/noiDungBaoChi.util');
const {
  parseHtmlToBlocks,
  summarizeDocumentOutline,
  applyBlockPatches,
  buildQuoteBoxHtml,
  buildPolicyBoxHtml,
  buildDataTableHtml,
  buildPhotoPairHtml
} = require('../utils/documentBlocks.util');

/**
 * Thư mục lưu trữ tệp xuất bản
 */
const EXPORT_DIR = path.join(__dirname, '..', '..', 'public', 'exports');
if (!fs.existsSync(EXPORT_DIR)) {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
}

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatEditorialBriefForAgent(editorialBrief) {
  if (!editorialBrief || typeof editorialBrief !== 'object') return '';
  const lines = [];
  if (editorialBrief.documentRef) lines.push(`- Căn cứ văn bản: ${editorialBrief.documentRef}`);
  if (editorialBrief.eventName) lines.push(`- Tên sự kiện: ${editorialBrief.eventName}`);
  if (editorialBrief.eventDate) lines.push(`- Thời gian: ${editorialBrief.eventDate}`);
  if (editorialBrief.location) lines.push(`- Địa điểm: ${editorialBrief.location}`);
  if (editorialBrief.organizer) lines.push(`- Đơn vị tổ chức: ${editorialBrief.organizer}`);
  if (Array.isArray(editorialBrief.leaders) && editorialBrief.leaders.length > 0) {
    lines.push(`- Lãnh đạo/Đại biểu: ${editorialBrief.leaders.join('; ')}`);
  }
  if (editorialBrief.participants) lines.push(`- Thành phần tham dự: ${editorialBrief.participants}`);
  if (editorialBrief.resultsSummary) lines.push(`- Tóm tắt kết quả: ${editorialBrief.resultsSummary}`);
  if (Array.isArray(editorialBrief.missingFields) && editorialBrief.missingFields.length > 0) {
    lines.push(`- Dữ kiện còn thiếu (KHÔNG tự bịa): ${editorialBrief.missingFields.join('; ')}`);
  }
  if (Array.isArray(editorialBrief.timeline) && editorialBrief.timeline.length > 0) {
    lines.push('- Timeline diễn biến:');
    editorialBrief.timeline.forEach((t, idx) => {
      const id = t.id || `T${idx + 1}`;
      const time = t.time ? `[${t.time}] ` : '';
      const pUrls = Array.isArray(t.photoUrls) && t.photoUrls.length > 0 ? ` (ảnh: ${t.photoUrls.join(', ')})` : '';
      lines.push(`  • ${id} ${time}${t.phase || ''}: ${t.detail || ''}${pUrls}`);
    });
  }
  return lines.join('\n');
}

function formatEventPhotosForAgent(eventPhotos) {
  if (!Array.isArray(eventPhotos) || eventPhotos.length === 0) return '';
  return eventPhotos.map((p, idx) => {
    const parts = [
      `#${idx + 1}`,
      p.url ? `URL=${p.url}` : '',
      p.caption ? `Chú thích="${p.caption}"` : '',
      p.scene ? `Bối cảnh="${p.scene}"` : '',
      p.backdropText ? `Phông nền="${p.backdropText}"` : '',
      p.suggestedSection ? `Mục gợi ý="${p.suggestedSection}"` : '',
      p.timelineId ? `Timeline=${p.timelineId}` : '',
      p.context ? `Ghi chú="${p.context}"` : ''
    ].filter(Boolean);
    return `- ${parts.join(' | ')}`;
  }).join('\n');
}

/**
 * Khởi tạo danh mục Tools hỗ trợ biên tập tin bài tự hành cho Agent
 */
function createNewsroomTools(agentContext, onToolStatus, runtimeKeys = {}) {
  const {
    article = {},
    attachedFiles = [],
    eventPhotos = [],
    editorialBrief = null,
    selectedText = ''
  } = agentContext;

  const briefSourceText = formatEditorialBriefForAgent(editorialBrief);
  const resolvedGeminiKey = getValidGeminiKey(runtimeKeys.apiKey || agentContext.apiKey || '');
  const resolvedGroqKey = getValidGroqKey(runtimeKeys.groqApiKey || agentContext.groqApiKey || '');
  const resolvedCfAccountId = runtimeKeys.cloudflareAccountId || agentContext.cloudflareAccountId || '';
  const resolvedCfApiToken = runtimeKeys.cloudflareApiToken || agentContext.cloudflareApiToken || '';
  const resolvedFalKey = runtimeKeys.falApiKey || agentContext.falApiKey || '';
  const resolvedUploadedBy = runtimeKeys.uploadedBy ?? agentContext.uploadedBy ?? null;
  const latestUserMessage = String(runtimeKeys.latestUserMessage || agentContext.latestUserMessage || '').trim();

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
        return await searchKnowledgeBase(query, { topK: Math.min(10, topK || 5) });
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

    // ── 1e-4. Tìm kiếm Kho ảnh thật TDMU (226+ ảnh dbo.MEDIA_ASSETS) ─────────────
    search_media_assets: tool({
      description: 'Tìm kiếm ảnh hoạt động thật trong Kho lưu trữ ảnh Công đoàn TDMU (dbo.MEDIA_ASSETS) theo từ khóa sự kiện, địa điểm hoặc chú thích để chèn minh họa.',
      inputSchema: z.object({
        query: z.string().optional().describe('Từ khóa tìm ảnh (VD: "hội nghị", "hội thao", "trao quà", "hội trường")'),
        limit: z.number().optional().describe('Số ảnh tối đa (mặc định 12)')
      }),
      execute: async ({ query = '', limit = 12 } = {}) => {
        if (onToolStatus) onToolStatus('search_media_assets', `Đang tìm ảnh trong Kho tư liệu TDMU: "${query || 'mới nhất'}"...`);
        const assets = await searchMediaAssets(query || '', Math.max(1, Math.min(24, Number(limit) || 12)));
        return {
          query: query || '',
          count: assets.length,
          assets
        };
      }
    }),

    // ── 1e-5. Chèn / đổi ảnh tại khối cụ thể hoặc đặt ảnh bìa ────────────────────
    place_or_swap_photo: tool({
      description: 'Chèn ảnh sau một khối B# cụ thể (insert_after), thay thế ảnh của một khối B# (swap_block), hoặc đặt làm ảnh bìa bài viết (set_cover) bằng URL ảnh thật.',
      inputSchema: z.object({
        mode: z.enum(['insert_after', 'swap_block', 'set_cover']).optional().describe('Chế độ thao tác ảnh (insert_after | swap_block | set_cover)'),
        action: z.enum(['insert_after', 'swap_block', 'set_cover']).optional().describe('Alias của mode'),
        blockId: z.string().optional().describe('Mã khối B1, B2... (bắt buộc cho swap_block, tùy chọn cho insert_after)'),
        imageUrl: z.string().describe('Đường dẫn ảnh thật (/uploads/... hoặc URL hợp lệ)'),
        caption: z.string().describe('Chú thích ảnh tiếng Việt chuẩn báo chí')
      }),
      execute: async ({ mode, action, blockId, imageUrl, caption } = {}) => {
        const resolvedMode = mode || action;
        if (!['insert_after', 'swap_block', 'set_cover'].includes(resolvedMode)) {
          return {
            success: false,
            appliedCount: 0,
            error: 'Thiếu hoặc sai chế độ mode (cần insert_after, swap_block hoặc set_cover).'
          };
        }
        if (onToolStatus) onToolStatus('place_or_swap_photo', `Đang thực hiện ${resolvedMode} ảnh "${String(caption || '').slice(0, 40)}"...`);
        const cleanUrl = String(imageUrl || '').trim();
        const cleanCaption = fixVietnameseFont(String(caption || 'Hình ảnh hoạt động Công đoàn Trường Đại học Thủ Dầu Một').trim());
        if (!cleanUrl) {
          return { success: false, appliedCount: 0, error: 'Thiếu đường dẫn ảnh imageUrl.' };
        }

        const figureHtml = `<figure class="image"><img src="${escapeAttr(cleanUrl)}" alt="${escapeAttr(cleanCaption)}" /><figcaption>${escapeText(cleanCaption)}</figcaption></figure>`;
        let applied = null;

        if (resolvedMode === 'insert_after') {
          const patch = blockId
            ? [{ op: 'insert_after', blockId, html: figureHtml }]
            : [{ op: 'append', html: figureHtml }];
          applied = applyBlockPatches(article.bodyHtml || '', patch);
          if (applied.appliedCount > 0) article.bodyHtml = applied.nextHtml;
        } else if (resolvedMode === 'swap_block') {
          if (!blockId) {
            return { success: false, appliedCount: 0, error: 'Thiếu blockId (ví dụ B4) để thay thế khối ảnh.' };
          }
          applied = applyBlockPatches(article.bodyHtml || '', [{ op: 'replace', blockId, html: figureHtml }]);
          if (applied.appliedCount > 0) article.bodyHtml = applied.nextHtml;
        } else if (resolvedMode === 'set_cover') {
          article.image = cleanUrl;
          return {
            success: true,
            action: 'place_or_swap_photo',
            mode: resolvedMode,
            blockId: null,
            imageUrl: cleanUrl,
            caption: cleanCaption,
            figureHtml,
            nextHtml: null,
            appliedCount: 1,
            message: `Đã đặt ảnh bìa bài viết: ${cleanUrl}`
          };
        }

        const appliedCount = applied?.appliedCount || 0;
        if (appliedCount === 0) {
          return {
            success: false,
            action: 'place_or_swap_photo',
            mode: resolvedMode,
            blockId: blockId || null,
            imageUrl: cleanUrl,
            caption: cleanCaption,
            figureHtml,
            nextHtml: null,
            appliedCount: 0,
            error: `Không tìm thấy khối ${blockId || '(chưa xác định)'} để ${resolvedMode === 'swap_block' ? 'thay thế' : 'chèn'} ảnh.`,
            message: `Không thể ${resolvedMode === 'swap_block' ? 'thay thế' : 'chèn'} ảnh: không tìm thấy khối ${blockId || ''} trong bài viết.`
          };
        }

        return {
          success: true,
          action: 'place_or_swap_photo',
          mode: resolvedMode,
          blockId: blockId || null,
          imageUrl: cleanUrl,
          caption: cleanCaption,
          figureHtml,
          nextHtml: applied?.nextHtml || null,
          appliedCount,
          message: `Đã ${resolvedMode === 'swap_block' ? 'thay thế' : 'chèn'} ảnh tại ${blockId || 'cuối bài'}.`
        };
      }
    }),

    // ── 1e-6. Tạo ảnh minh họa AI thật (Cloudflare FLUX / Gemini Image / fal.ai) ─
    generate_ai_image: tool({
      description: 'Tạo ảnh minh họa AI thực tế (lưu tại /uploads/ai_generated/...) khi bài viết không có ảnh hiện trường phù hợp và biên tập viên yêu cầu vẽ/tạo ảnh minh họa.',
      inputSchema: z.object({
        prompt: z.string().describe('Mô tả nội dung ảnh minh họa cần tạo (tiếng Việt hoặc tiếng Anh)'),
        style: z.enum([
          'photojournalism',
          'ceremony',
          'poster_art',
          'sports_culture',
          'welfare',
          'editorial_photo',
          'illustration',
          'banner_graphic',
          'infographic_clean'
        ]).optional().describe('Phong cách ảnh'),
        aspectRatio: z.enum(['16:9', '4:3', '1:1', '3:4', '9:16']).optional().describe('Tỷ lệ khung hình (mặc định 16:9)')
      }),
      execute: async ({ prompt, style = 'photojournalism', aspectRatio = '16:9' } = {}) => {
        if (onToolStatus) onToolStatus('generate_ai_image', 'Đang tạo ảnh minh họa AI thực tế...');
        const result = await generateRealAiImage({
          prompt,
          style,
          aspectRatio,
          cloudflareAccountId: resolvedCfAccountId,
          cloudflareApiToken: resolvedCfApiToken,
          geminiApiKey: resolvedGeminiKey,
          groqApiKey: resolvedGroqKey,
          falApiKey: resolvedFalKey,
          uploadedBy: resolvedUploadedBy
        });

        if (!result.success) {
          return {
            success: false,
            code: result.code || 'IMAGE_GENERATION_FAILED',
            error: result.error || 'Chưa cấu hình khóa tạo ảnh AI hợp lệ.'
          };
        }

        return {
          action: 'ai_image_generated',
          success: true,
          provider: result.provider,
          url: result.url,
          imageUrl: result.url,
          fileName: result.fileName,
          assetId: result.assetId || null,
          caption: result.caption,
          promptUsed: result.promptUsed
        };
      }
    }),

    // ── 1f. Vá/Sửa chính xác theo mã khối blockId (Patch Blocks an toàn) ─────────
    patch_article_blocks: tool({
      description: 'Chỉnh sửa, chèn thêm hoặc xóa các khối cụ thể của bài viết bằng mã blockId (B1, B2...). BẮT BUỘC gọi read_document_blocks trước khi sửa bất kỳ khối nào có preview bị cắt ngắn ("..." hoặc >130 ký tự). TUYỆT ĐỐI CẤM dùng dấu "..." / "…" để viết tắt cắt cụt nội dung và CẤM tự ý đổi tên người phát biểu/nhân vật khi biên tập viên không yêu cầu thay thế người đó.',
      inputSchema: z.object({
        patches: z.array(z.object({
          op: z.enum(['replace', 'insert_after', 'insert_before', 'delete', 'append', 'prepend']),
          blockId: z.string().optional().describe('Mã khối B1, B2... (bắt buộc với replace, insert_after, insert_before, delete)'),
          html: z.string().optional().describe('Mã HTML đầy đủ 100% nội dung (TUYỆT ĐỐI KHÔNG dùng dấu "..." để viết tắt)')
        })).optional(),
        blocks: z.array(z.object({
          op: z.enum(['replace', 'insert_after', 'insert_before', 'delete', 'append', 'prepend']),
          blockId: z.string().optional(),
          html: z.string().optional()
        })).optional().describe('Alias của patches'),
        reason: z.string().optional().describe('Tóm tắt lý do chỉnh sửa để hiển thị cho biên tập viên')
      }),
      execute: async ({ patches, blocks, reason } = {}) => {
        const list = Array.isArray(patches) ? patches : (Array.isArray(blocks) ? blocks : []);
        if (list.length === 0) {
          return {
            ok: false,
            success: false,
            appliedCount: 0,
            error: 'Thiếu danh sách patches hợp lệ để chỉnh sửa các khối bài viết.'
          };
        }

        // Deterministic safety guard: block destructive "..." truncation & accidental >45% shrink
        const existingBlocks = parseHtmlToBlocks(article.bodyHtml || '');
        const blockById = new Map(existingBlocks.map((b) => [b.blockId.toUpperCase(), b]));
        const stripHtmlPlain = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
        const countEllipsis = (s) => (String(s || '').match(/\.{3,}|…/g) || []).length;
        const userAskedShorten = /\b(rút\s+gọn|tóm\s+tắt|ngắn\s+(?:lại|hơn)|cắt\s+bớt|xóa|xoá|lược\s+bỏ|cô\s+đọng|thu\s+gọn|giảm\s+(?:độ\s+dài|bớt)|shorten|summarize|condense|trim|delete|remove)\b/i.test(latestUserMessage);

        for (const p of list) {
          const op = String(p?.op || 'replace').toLowerCase();
          if (op !== 'replace') continue;
          const targetId = String(p?.blockId || '').trim().toUpperCase();
          const origBlock = blockById.get(targetId);
          if (!origBlock || !p?.html) continue;

          const origPlain = stripHtmlPlain(origBlock.html);
          const newPlain = stripHtmlPlain(p.html);

          if (countEllipsis(newPlain) > countEllipsis(origPlain)) {
            return {
              ok: false,
              success: false,
              appliedCount: 0,
              blockedBlockId: targetId,
              error: "Bản vá bị chặn vì cắt cụt nội dung bằng dấu '...'. Bắt buộc gọi read_document_blocks trước để đọc toàn văn đoạn rồi viết đầy đủ."
            };
          }

          if (!userAskedShorten && origPlain.length >= 60 && newPlain.length < Math.floor(origPlain.length * 0.55)) {
            return {
              ok: false,
              success: false,
              appliedCount: 0,
              blockedBlockId: targetId,
              error: `Bản vá khối ${targetId} bị chặn vì làm mất hơn 45% độ dài văn bản gốc (${origPlain.length} -> ${newPlain.length} ký tự) dù biên tập viên không yêu cầu rút gọn. Bắt buộc gọi read_document_blocks trước để đọc toàn văn đoạn rồi viết đầy đủ.`
            };
          }
        }

        if (onToolStatus) onToolStatus('patch_article_blocks', `Đang áp dụng ${list.length} chỉnh sửa cấu trúc bài viết...`);
        const applied = applyBlockPatches(article.bodyHtml || '', list);
        if (applied.appliedCount > 0) {
          article.bodyHtml = applied.nextHtml;
        }
        if (applied.appliedCount === 0) {
          return {
            ok: false,
            success: false,
            action: 'apply_block_patches',
            nextHtml: applied.nextHtml,
            appliedCount: 0,
            changes: applied.changes,
            error: 'Không tìm thấy blockId khớp để áp dụng chỉnh sửa.',
            reason: reason || 'Cập nhật cấu trúc bài viết theo yêu cầu biên tập'
          };
        }
        return {
          ok: true,
          success: true,
          action: 'apply_block_patches',
          nextHtml: applied.nextHtml,
          appliedCount: applied.appliedCount,
          changes: applied.changes,
          reason: reason || 'Cập nhật cấu trúc bài viết theo yêu cầu biên tập'
        };
      }
    }),

    // ── 1g. Chèn khối thiết kế báo chí chuẩn TDMU DESIGN.md ─────────────────────
    insert_design_block: tool({
      description: 'Thiết kế và chèn khối bố cục báo chí chuẩn Công đoàn TDMU: hộp trích dẫn phát biểu (quote_box), hộp tóm tắt chính sách/hạn chót (policy_box), bảng số liệu (data_table), hoặc cụm ảnh (photo_pair).',
      inputSchema: z.object({
        blockType: z.enum(['quote_box', 'policy_box', 'data_table', 'photo_pair']),
        afterBlockId: z.string().optional().describe('Chèn sau mã khối B1, B2... (để trống sẽ chèn cuối bài)'),
        speaker: z.string().optional(),
        role: z.string().optional(),
        quote: z.string().optional(),
        title: z.string().optional(),
        deadline: z.string().optional(),
        target: z.string().optional(),
        contact: z.string().optional(),
        steps: z.array(z.string()).optional(),
        caption: z.string().optional(),
        headers: z.array(z.string()).optional(),
        rows: z.array(z.array(z.string())).optional(),
        photos: z.array(z.object({ url: z.string(), caption: z.string().optional() })).optional()
      }),
      execute: async (params) => {
        if (onToolStatus) onToolStatus('insert_design_block', `Đang dựng khối thiết kế ${params.blockType}...`);
        let html = '';
        if (params.blockType === 'quote_box') {
          html = buildQuoteBoxHtml(params);
        } else if (params.blockType === 'policy_box') {
          html = buildPolicyBoxHtml(params);
        } else if (params.blockType === 'data_table') {
          html = buildDataTableHtml(params);
        } else if (params.blockType === 'photo_pair') {
          html = buildPhotoPairHtml({
            photos: params.photos?.length ? params.photos : eventPhotos.slice(0, 2).map((p) => ({ url: p.url, caption: p.caption }))
          });
        }
        if (!html) return { error: 'Thiếu dữ liệu để dựng khối thiết kế.' };
        const patch = params.afterBlockId
          ? [{ op: 'insert_after', blockId: params.afterBlockId, html }]
          : [{ op: 'append', html }];
        const applied = applyBlockPatches(article.bodyHtml || '', patch);
        article.bodyHtml = applied.nextHtml;
        return {
          action: 'apply_block_patches',
          nextHtml: applied.nextHtml,
          appliedCount: applied.appliedCount,
          changes: applied.changes,
          reason: `Chèn khối thiết kế báo chí (${params.blockType})`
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
    }),

    // ── 5. Cập nhật tiêu đề bài viết (Headline) ─────────────────────────────────
    update_headline: tool({
      description: 'Cập nhật hoặc đề xuất tiêu đề mới trang trọng, chính luận cho bài viết.',
      inputSchema: z.object({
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
      inputSchema: z.object({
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
      inputSchema: z.object({
        targetText: z.string().describe('Đoạn văn bản gốc cần viết lại'),
        revisedText: z.string().describe('Đoạn văn bản mới sau khi biên tập'),
        reason: z.string().optional().describe('Lý do hoặc định hướng biên tập')
      }),
      execute: async ({ targetText, revisedText, reason } = {}) => {
        if (
          typeof targetText !== 'string' ||
          !targetText.trim() ||
          typeof revisedText !== 'string' ||
          !revisedText.trim()
        ) {
          return {
            success: false,
            error: 'Thiếu đoạn văn bản gốc (targetText) hoặc nội dung viết lại (revisedText) hợp lệ.'
          };
        }
        if (onToolStatus) onToolStatus('rewrite_selection', 'Đang thay thế đoạn văn đã chọn...');
        return {
          success: true,
          action: 'replace_selection',
          targetText: targetText.trim(),
          revisedText: revisedText.trim(),
          reason: reason || 'Nâng cấp văn phong báo chí chính luận'
        };
      }
    }),

    // ── 7.5. Tìm và thay thế cụ thể một từ, ngày tháng hoặc câu sai ─────────────
    find_and_replace: tool({
      description: 'Tìm và thay thế một từ, cụm từ, ngày tháng sai, con số hoặc lỗi chính tả trong toàn bộ bài viết (ví dụ: sửa ngày tháng bị nhầm, thay tên đại biểu, sửa mốc năm). BẮT BUỘC gọi tool này khi người dùng yêu cầu sửa ngày tháng hoặc đổi một từ/cụm từ cụ thể.',
      inputSchema: z.object({
        findText: z.string().describe('Từ, ngày tháng hoặc đoạn text cũ cần tìm trong bài viết'),
        replaceWith: z.string().describe('Từ, ngày tháng hoặc nội dung mới chính xác cần thay thế'),
        scope: z.enum(['all', 'body', 'sapo', 'title']).optional().describe('Phạm vi thay thế, mặc định là "all"')
      }),
      execute: async ({ findText, replaceWith, scope } = {}) => {
        if (typeof findText !== 'string' || !findText.trim()) {
          return { success: false, error: 'Thiếu nội dung cần tìm findText' };
        }
        if (typeof replaceWith !== 'string' || !replaceWith.trim()) {
          return { success: false, error: 'Thiếu nội dung thay thế replaceWith' };
        }
        if (onToolStatus) onToolStatus('find_and_replace', `Đang sửa "${findText}" thành "${replaceWith}"...`);
        return {
          success: true,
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
      inputSchema: z.object({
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
      inputSchema: z.object({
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
      inputSchema: z.object({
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
      inputSchema: z.object({}),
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

/**
 * Groq OpenAI-Compatible Tool-Calling Loop (giữ khả năng sửa bài & tra DB khi Gemini 429)
 * Schemas giữ cực gọn để tổng token payload luôn nằm thấp hơn ngưỡng ITPM 7k-8k của Groq.
 */
const GROQ_TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'lookup_official_info',
      description: 'Tra CSDL Công đoàn TDMU (BCH, 16 Tổ CĐ, văn bản, phúc lợi, địa chỉ).',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          entityType: { type: 'string', enum: ['all', 'leaders', 'units', 'boards', 'documents', 'welfare', 'site'] }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_knowledge_base',
      description: 'Tìm Hybrid RAG trong Kho Tri Thức TDMU.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          topK: { type: 'number' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'verify_article_facts',
      description: 'Kiểm chứng sự thật toàn bài (5 mức + slopScore).',
      parameters: {
        type: 'object',
        properties: { useLlm: { type: 'boolean' } }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'critique_passage_or_draft',
      description: 'Soát sự thật & văn phong CHỈ ĐỌC (không sửa bài).',
      parameters: {
        type: 'object',
        properties: {
          passage: { type: 'string' },
          focusQuestion: { type: 'string' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'fetch_style_exemplars',
      description: 'Lấy bài mẫu văn phong đã xuất bản TDMU.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          category: { type: 'string' },
          limit: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_media_assets',
      description: 'Tìm ảnh thật trong Kho ảnh TDMU.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          limit: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'place_or_swap_photo',
      description: 'Chèn/đổi ảnh tại khối B# hoặc đặt ảnh bìa.',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['insert_after', 'swap_block', 'set_cover'] },
          blockId: { type: 'string' },
          imageUrl: { type: 'string' },
          caption: { type: 'string' }
        },
        required: ['mode', 'imageUrl', 'caption']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_ai_image',
      description: 'Tạo ảnh minh họa AI khi người dùng yêu cầu.',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string' },
          style: { type: 'string', enum: ['photojournalism', 'ceremony', 'poster_art', 'sports_culture', 'welfare'] },
          aspectRatio: { type: 'string', enum: ['16:9', '4:3', '1:1', '3:4', '9:16'] }
        },
        required: ['prompt']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_document_blocks',
      description: 'Đọc toàn văn HTML các khối B1..Bn (bắt buộc trước khi vá khối rút gọn).',
      parameters: {
        type: 'object',
        properties: {
          blockIds: { type: 'array', items: { type: 'string' } }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'patch_article_blocks',
      description: 'Vá khối B# (phải đọc toàn văn trước; cấm viết tắt "..." hoặc đổi người phát biểu).',
      parameters: {
        type: 'object',
        properties: {
          patches: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                op: { type: 'string', enum: ['replace', 'insert_after', 'insert_before', 'delete', 'append', 'prepend'] },
                blockId: { type: 'string' },
                html: { type: 'string' }
              },
              required: ['op']
            }
          },
          reason: { type: 'string' }
        },
        required: ['patches']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'insert_design_block',
      description: 'Chèn hộp quote_box, policy_box, data_table, photo_pair.',
      parameters: {
        type: 'object',
        properties: {
          blockType: { type: 'string', enum: ['quote_box', 'policy_box', 'data_table', 'photo_pair'] },
          afterBlockId: { type: 'string' },
          speaker: { type: 'string' },
          role: { type: 'string' },
          quote: { type: 'string' },
          title: { type: 'string' },
          deadline: { type: 'string' },
          target: { type: 'string' },
          contact: { type: 'string' },
          steps: { type: 'array', items: { type: 'string' } },
          caption: { type: 'string' },
          headers: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } }
        },
        required: ['blockType']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'find_and_replace',
      description: 'Tìm và thay cụm từ/tên/ngày/số liệu trên bài viết.',
      parameters: {
        type: 'object',
        properties: {
          findText: { type: 'string' },
          replaceWith: { type: 'string' },
          scope: { type: 'string', enum: ['all', 'body', 'sapo', 'title'] }
        },
        required: ['findText', 'replaceWith']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_headline',
      description: 'Cập nhật tiêu đề bài viết.',
      parameters: { type: 'object', properties: { newHeadline: { type: 'string' } }, required: ['newHeadline'] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_sapo',
      description: 'Cập nhật đoạn Sapo.',
      parameters: { type: 'object', properties: { newSapo: { type: 'string' } }, required: ['newSapo'] }
    }
  }
];

function getGroqToolFallbackModels() {
  return [...new Set([
    process.env.GROQ_TOOL_MODEL ? String(process.env.GROQ_TOOL_MODEL).trim() : '',
    'openai/gpt-oss-120b',
    'qwen/qwen3.8-27b'
  ].filter(Boolean))];
}

async function runGroqToolCallingFallback({ groqApiKey, systemPrompt, messages, tools, emit }) {
  const compactSystemPrompt = String(systemPrompt || '').slice(0, 7500);
  const baseConvo = [
    { role: 'system', content: compactSystemPrompt },
    ...(Array.isArray(messages) ? messages : [])
      .slice(-8)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: String(m.text || m.content || '').trim().slice(0, 2500)
      }))
      .filter((m) => m.content.length > 0)
  ];
  if (baseConvo.length <= 1) return false;

  const candidateModels = getGroqToolFallbackModels();

  for (const modelName of candidateModels) {
    const convo = baseConvo.map((m) => ({ ...m }));
    let produced = false;
    let modelFailedBeforeOutput = false;

    for (let step = 0; step < 5; step++) {
      let res;
      try {
        res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqApiKey}`
          },
          body: JSON.stringify({
            model: modelName,
            messages: convo,
            tools: GROQ_TOOL_SCHEMAS,
            tool_choice: 'auto',
            temperature: 0.25,
            max_tokens: 1600
          }),
          signal: AbortSignal.timeout(25000)
        });
      } catch (netErr) {
        console.warn(`[Groq Tool Fallback ${modelName} network/timeout]:`, netErr.message);
        if (!produced) modelFailedBeforeOutput = true;
        break;
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        console.warn(`[Groq Tool Fallback ${modelName} HTTP ${res.status}]:`, errBody.slice(0, 200));
        if (!produced) modelFailedBeforeOutput = true;
        break;
      }

      const data = await res.json();
      const msg = data?.choices?.[0]?.message;
      if (!msg) break;

      if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
        convo.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
        for (const tc of msg.tool_calls) {
          const name = tc.function?.name;
          let args = {};
          try {
            args = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {}
          emit('tool-call', { toolName: name, toolCallId: tc.id, args });
          let result = { error: `Không hỗ trợ công cụ ${name}` };
          if (tools[name] && typeof tools[name].execute === 'function') {
            try {
              result = await tools[name].execute(args);
            } catch (toolErr) {
              result = { error: toolErr.message };
            }
          }
          produced = true;
          emit('tool-result', { toolName: name, toolCallId: tc.id, result });
          convo.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result).slice(0, 5000)
          });
        }
        continue;
      }

      if (msg.content && msg.content.trim()) {
        produced = true;
        emit('text-delta', { delta: fixVietnameseFont(msg.content.trim()) });
      }
      break;
    }

    if (produced) return true;
    if (!modelFailedBeforeOutput) return false;
  }

  return false;
}

/**
 * Điều phối chính Agent: Stream Text + Tool Loop (ReAct)
 */
async function executeNewsroomAgent({
  messages = [],
  context = {},
  apiKey,
  groqApiKey,
  cloudflareAccountId,
  cloudflareApiToken,
  falApiKey,
  uploadedBy,
  onEvent
}) {
  const activeKey = apiKey || process.env.GEMINI_API_KEY;
  const activeGroq = groqApiKey || process.env.GROQ_API_KEY;

  // Handler phát sự kiện về client
  const emit = (type, data) => {
    if (onEvent) onEvent({ type, ...data });
  };

  const lastUserMsg = [...messages].reverse().find(m => m.sender === 'user')?.text || '';

  const tools = createNewsroomTools(
    context,
    (toolName, statusText) => {
      emit('tool-status', { toolName, statusText });
    },
    {
      apiKey: activeKey,
      groqApiKey: activeGroq,
      cloudflareAccountId: cloudflareAccountId || context.cloudflareAccountId || '',
      cloudflareApiToken: cloudflareApiToken || context.cloudflareApiToken || '',
      falApiKey: falApiKey || context.falApiKey || '',
      uploadedBy: uploadedBy ?? context.uploadedBy ?? null,
      latestUserMessage: lastUserMsg
    }
  );

  const publicDomain = (getChannelCredentials()?.web?.domain || process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');
  const articleLinkPattern = publicDomain ? `${publicDomain}/bai-viet?id=...` : '/bai-viet?id=...';

  const platform = context.platform || 'web';
  let systemInstruction = '';
  if (platform === 'fb' || platform === 'facebook') {
    systemInstruction = `BẠN LÀ TRỢ LÝ TRUYỀN THÔNG MẠNG XÃ HỘI (FACEBOOK FANPAGE AGENT) CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn chuyên trách sáng tạo caption Facebook tự nhiên, chân thực, lịch sự, không sáo rỗng, dùng emoji tiết chế và hashtag nhận diện (#CongDoanTDMU, #TDMU, #HoatDongDoanVien).
QUY TẮC BẮT BUỘC:
1. Luôn tự động trích xuất Link bài báo trên Cổng thông tin (${articleLinkPattern}) và Link tài liệu đính kèm (Word, Excel, PDF) bằng tool "insert_channel_links". Tuyệt đối không dùng link localhost hay bịa số liệu ngoài bài.
2. Khi người dùng yêu cầu soạn bài, viết hook, thêm hashtag hay chèn link: Hãy gọi tool "generate_facebook" hoặc "insert_channel_links".`;
  } else if (platform === 'zalo') {
    systemInstruction = `BẠN LÀ TRỢ LÝ PHÁT THANH CÔNG VỤ (ZALO OFFICIAL ACCOUNT AGENT) CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn chuyên trách soạn thảo thông báo Zalo OA chính thức, súc tích, trang trọng, tóm tắt các điểm then chốt rõ ràng.
QUY TẮC BẮT BUỘC:
1. Luôn tự động trích xuất Link bài báo trên Cổng thông tin (${articleLinkPattern}) và Link tải tài liệu trực tiếp bằng "insert_channel_links".
2. Khi người dùng yêu cầu soạn tin, tóm tắt hoặc đính kèm tài liệu: Hãy gọi tool "generate_zalo" hoặc "insert_channel_links".`;
  } else {
    systemInstruction = `BẠN LÀ TỔNG BIÊN TẬP VIÊN AI TỰ HÀNH CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn không chỉ trả lời bằng lời nói, mà BẠN CÓ ĐẦY ĐỦ CÁC CÔNG CỤ (TOOLS) ĐỂ TRA CỨU, KIỂM CHỨNG VÀ BIÊN TẬP TRỰC TIẾP.

NGUYÊN TẮC HOẠT ĐỘNG TỰ HÀNH (AUTONOMOUS REACT):
1. Khi kiểm tra thông tin cán bộ, chức vụ, 16 Tổ Công đoàn, văn bản hay chính sách phúc lợi: BẮT BUỘC gọi "lookup_official_info" hoặc "search_knowledge_base" trước — TUYỆT ĐỐI KHÔNG tự bịa tên, chức vụ hay số hiệu văn bản. Thà ghi [cần bổ sung] còn hơn đoán.
2. Khi biên tập viên hỏi kiểu nhận xét/kiểm tra ("chỗ này có sao không?", "đoạn này có ổn không?", "soát giúp đoạn này"): BẮT BUỘC gọi "critique_passage_or_draft" (CHỈ ĐỌC, KHÔNG tự ghi đè văn bản người dùng) rồi trình bày rõ kết luận QUA / CẦN XÁC MINH / CHẶN cùng thang 5 mức chống bịa và slopScore.
3. Khi kiểm tra đúng/sai toàn bài viết: Gọi "verify_article_facts".
4. Khi cần học nhịp điệu/văn phong thực tế của Công đoàn TDMU: Gọi "fetch_style_exemplars".
5. Khi cần tìm ảnh tư liệu TDMU, chèn/đổi ảnh hoặc đặt ảnh bìa: Gọi "search_media_assets" và "place_or_swap_photo" (ưu tiên dùng ảnh trong danh sách Ảnh sự kiện tải lên bên dưới hoặc Kho ảnh TDMU). Chỉ gọi "generate_ai_image" khi người dùng yêu cầu tạo ảnh minh họa AI.
6. Khi sửa đoạn văn, thêm mục mới, xóa đoạn hoặc thiết kế lại bố cục:
   - Ưu tiên dùng "patch_article_blocks" theo mã khối B1..Bn và "insert_design_block" (quote_box, policy_box, data_table, photo_pair). Dùng "find_and_replace" khi đổi chính xác 1 từ/ngày/số liệu trên toàn bài.
   - **BẮT BUỘC** gọi "read_document_blocks" TRƯỚC khi vá bất kỳ khối nào có preview bị cắt ngắn ("..." hoặc ghi chú [RÚT GỌN]) để đọc đủ 100% nội dung gốc.
   - **TUYỆT ĐỐI CẤM** dùng dấu ba chấm ("..." hoặc "…") để viết tắt/cắt cụt nội dung trong bản vá HTML — phải viết đầy đủ trọn vẹn câu chữ của khối đó.
   - **TUYỆT ĐỐI CẤM** tự ý đổi tên người phát biểu, lãnh đạo hoặc nhân vật có sẵn trong đoạn trừ khi biên tập viên yêu cầu trực tiếp việc thay thế nhân vật đó.
7. Khi kiểm tra tài liệu sự kiện đính kèm (Excel, Word): Gọi "read_document", "extract_financial_data" hoặc "search_sources".
8. Khi xuất file Word/PDF hoặc lưu nháp: Gọi "export_word_document", "export_pdf_document" hoặc "save_draft".
9. Sau khi hoàn tất, báo ngắn gọn đúng những gì đã đối chiếu/chỉnh sửa kèm nguồn trích dẫn. **KHÔNG BAO GIỜ** nhắc tên công cụ nội bộ (như \`patch_article_blocks\`, \`rewrite_selection\`, \`read_document_blocks\`, \`find_and_replace\`, \`critique_passage_or_draft\`...) trong câu trả lời tiếng Việt gửi biên tập viên — hãy diễn đạt tự nhiên như thư ký tòa soạn. Không ép gợi ý kịch bản video nếu biên tập viên không hỏi.

Phong cách ứng xử: Chuyên nghiệp, trực diện, chuẩn mực báo chí Công đoàn Việt Nam.`;
  }

  if (!activeKey && !activeGroq) {
    emit('error', { error: 'Chưa cấu hình Gemini hoặc Groq API Key cho Trợ lý AI Copilot.' });
    return;
  }

  const parsedOutlineBlocks = parseHtmlToBlocks(context.article?.bodyHtml || '');
  const docOutline = parsedOutlineBlocks.length === 0
    ? summarizeDocumentOutline('')
    : parsedOutlineBlocks
      .map((b) => {
        const isTruncated = (b.charCount || 0) > 140;
        const previewText = b.preview || '(khối ảnh/bảng)';
        return isTruncated
          ? `${b.blockId} [${b.tag.toUpperCase()} | ${b.charCount} ký tự - RÚT GỌN, PHẢI đọc toàn văn trước khi sửa]: ${previewText}...`
          : `${b.blockId} [${b.tag.toUpperCase()}]: ${previewText}`;
      })
      .join('\n');
  const eventPhotosSummary = formatEventPhotosForAgent(context.eventPhotos || []);
  const editorialBriefSummary = formatEditorialBriefForAgent(context.editorialBrief || null);

  const dynamicInstructions = `${systemInstruction}
${context.selectedText ? `\n[VĂN BẢN ĐANG ĐƯỢC CHỌN TRÊN CANVAS (SELECTED TEXT)]: "${context.selectedText}"\n- Nếu người dùng hỏi "chỗ này có sao không?" / nhờ soát lỗi: gọi "critique_passage_or_draft" (chỉ đọc, không ghi đè).\n- Nếu người dùng yêu cầu sửa, rút gọn, trau chuốt hoặc viết lại đoạn này: gọi "rewrite_selection" với targetText là đoạn trên và revisedText là đoạn mới.` : ''}
${context.article?.title ? `\n[TIÊU ĐỀ BÀI BÁO HIỆN TẠI]: "${context.article.title}"` : ''}
${context.article?.sapo ? `\n[ĐOẠN MỞ BÀI SAPO HIỆN TẠI]: "${context.article.sapo}"` : ''}
${editorialBriefSummary ? `\n[HỒ SƠ SỰ KIỆN & TIMELINE ĐÃ DUYỆT (EDITORIAL BRIEF)]:\n${editorialBriefSummary}` : ''}
${eventPhotosSummary ? `\n[DANH SÁCH ẢNH SỰ KIỆN ĐÃ TẢI LÊN (${(context.eventPhotos || []).length} ẢNH)]:\n${eventPhotosSummary}` : ''}
\n[DÀN Ý ĐẦY ĐỦ CÁC KHỐI BÀI VIẾT (B1..Bn)]:\n${docOutline}`;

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

  // 2. Fallback sang Groq Cloud LLM CÓ HỖ TRỢ TOOL CALLING (openai/gpt-oss-120b -> qwen/qwen3.8-27b)
  if (activeGroq && lastUserMsg.trim()) {
    try {
      const groqOk = await runGroqToolCallingFallback({
        groqApiKey: activeGroq,
        systemPrompt: dynamicInstructions,
        messages,
        tools,
        emit
      });
      if (groqOk) {
        emit('finish', { success: true });
        return;
      }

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
