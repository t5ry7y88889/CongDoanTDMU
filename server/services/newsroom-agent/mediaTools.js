const { tool } = require('ai');
const { z } = require('zod');
const { fixVietnameseFont } = require('../dichVuDocTaiLieu.service');
const { searchMediaAssets } = require('../knowledgeBase.service');
const { generateRealAiImage } = require('../imageGeneration.service');
const { applyBlockPatches } = require('../../utils/documentBlocks.util');
const {
  escapeAttr,
  escapeText
} = require('./systemPrompts');

function createMediaTools({
  article,
  resolvedGeminiKey,
  resolvedGroqKey,
  resolvedCfAccountId,
  resolvedCfApiToken,
  resolvedFalKey,
  resolvedUploadedBy,
  onToolStatus
}) {
  return {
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
    })
  };
}

module.exports = { createMediaTools };
