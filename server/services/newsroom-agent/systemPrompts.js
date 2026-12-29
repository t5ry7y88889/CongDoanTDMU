const { parseHtmlToBlocks, summarizeDocumentOutline } = require('../../utils/documentBlocks.util');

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

function buildDocumentOutlineText(bodyHtml) {
  const parsedOutlineBlocks = parseHtmlToBlocks(bodyHtml || '');
  if (parsedOutlineBlocks.length === 0) {
    return summarizeDocumentOutline('');
  }
  return parsedOutlineBlocks
    .map((b) => {
      const isTruncated = (b.charCount || 0) > 140;
      const previewText = b.preview || '(khối ảnh/bảng)';
      return isTruncated
        ? `${b.blockId} [${b.tag.toUpperCase()} | ${b.charCount} ký tự - RÚT GỌN, PHẢI đọc toàn văn trước khi sửa]: ${previewText}...`
        : `${b.blockId} [${b.tag.toUpperCase()}]: ${previewText}`;
    })
    .join('\n');
}

function buildBaseSystemInstruction(platform, articleLinkPattern) {
  if (platform === 'fb' || platform === 'facebook') {
    return `BẠN LÀ TRỢ LÝ TRUYỀN THÔNG MẠNG XÃ HỘI (FACEBOOK FANPAGE AGENT) CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn chuyên trách sáng tạo caption Facebook tự nhiên, chân thực, lịch sự, không sáo rỗng, dùng emoji tiết chế và hashtag nhận diện (#CongDoanTDMU, #TDMU, #HoatDongDoanVien).
QUY TẮC BẮT BUỘC:
1. Luôn tự động trích xuất Link bài báo trên Cổng thông tin (${articleLinkPattern}) và Link tài liệu đính kèm (Word, Excel, PDF) bằng tool "insert_channel_links". Tuyệt đối không dùng link localhost hay bịa số liệu ngoài bài.
2. Khi người dùng yêu cầu soạn bài, viết hook, thêm hashtag hay chèn link: Hãy gọi tool "generate_facebook" hoặc "insert_channel_links".`;
  }
  if (platform === 'zalo') {
    return `BẠN LÀ TRỢ LÝ PHÁT THANH CÔNG VỤ (ZALO OFFICIAL ACCOUNT AGENT) CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Bạn chuyên trách soạn thảo thông báo Zalo OA chính thức, súc tích, trang trọng, tóm tắt các điểm then chốt rõ ràng.
QUY TẮC BẮT BUỘC:
1. Luôn tự động trích xuất Link bài báo trên Cổng thông tin (${articleLinkPattern}) và Link tải tài liệu trực tiếp bằng "insert_channel_links".
2. Khi người dùng yêu cầu soạn tin, tóm tắt hoặc đính kèm tài liệu: Hãy gọi tool "generate_zalo" hoặc "insert_channel_links".`;
  }
  return `BẠN LÀ TỔNG BIÊN TẬP VIÊN AI TỰ HÀNH CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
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

function buildNewsroomSystemPrompt({ context = {}, articleLinkPattern = '/bai-viet?id=...' }) {
  const platform = context.platform || 'web';
  const systemInstruction = buildBaseSystemInstruction(platform, articleLinkPattern);
  const docOutline = buildDocumentOutlineText(context.article?.bodyHtml || '');
  const eventPhotosSummary = formatEventPhotosForAgent(context.eventPhotos || []);
  const editorialBriefSummary = formatEditorialBriefForAgent(context.editorialBrief || null);

  return `${systemInstruction}
${context.selectedText ? `\n[VĂN BẢN ĐANG ĐƯỢC CHỌN TRÊN CANVAS (SELECTED TEXT)]: "${context.selectedText}"\n- Nếu người dùng hỏi "chỗ này có sao không?" / nhờ soát lỗi: gọi "critique_passage_or_draft" (chỉ đọc, không ghi đè).\n- Nếu người dùng yêu cầu sửa, rút gọn, trau chuốt hoặc viết lại đoạn này: gọi "rewrite_selection" với targetText là đoạn trên và revisedText là đoạn mới.` : ''}
${context.article?.title ? `\n[TIÊU ĐỀ BÀI BÁO HIỆN TẠI]: "${context.article.title}"` : ''}
${context.article?.sapo ? `\n[ĐOẠN MỞ BÀI SAPO HIỆN TẠI]: "${context.article.sapo}"` : ''}
${editorialBriefSummary ? `\n[HỒ SƠ SỰ KIỆN & TIMELINE ĐÃ DUYỆT (EDITORIAL BRIEF)]:\n${editorialBriefSummary}` : ''}
${eventPhotosSummary ? `\n[DANH SÁCH ẢNH SỰ KIỆN ĐÃ TẢI LÊN (${(context.eventPhotos || []).length} ẢNH)]:\n${eventPhotosSummary}` : ''}
\n[DÀN Ý ĐẦY ĐỦ CÁC KHỐI BÀI VIẾT (B1..Bn)]:\n${docOutline}`;
}

module.exports = {
  escapeAttr,
  escapeText,
  formatEditorialBriefForAgent,
  formatEventPhotosForAgent,
  buildDocumentOutlineText,
  buildNewsroomSystemPrompt
};
