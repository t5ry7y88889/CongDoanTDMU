const { tool } = require('ai');
const { z } = require('zod');
const {
  parseHtmlToBlocks,
  applyBlockPatches,
  buildQuoteBoxHtml,
  buildPolicyBoxHtml,
  buildDataTableHtml,
  buildPhotoPairHtml
} = require('../../utils/documentBlocks.util');

function createEditorTools({
  article,
  eventPhotos,
  latestUserMessage,
  onToolStatus
}) {
  return {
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
    })
  };
}

module.exports = { createEditorTools };
