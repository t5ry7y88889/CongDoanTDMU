/**
 * ============================================================================
 * VIETNAMESE EDITORIAL RULESET, JOURNALISM DISCIPLINE & ANTI-AI-SLOP ENGINE
 * Chuan hoa van phong bao chi Cong doan TDMU + Nghi dinh 30/2020/ND-CP
 * + Chinh xac du kien (chong bia 5 muc) + Quet van AI sao rong tieng Viet
 * ============================================================================
 */

const FACT_RUBRIC_LEVELS = {
  KHOP_NGUON: {
    code: 'KHOP_NGUON',
    label: 'Khớp nguồn',
    severity: 'pass',
    legacyStatus: 'VERIFIED',
    rank: 5,
    description: 'Thông tin, số liệu, tên riêng hoặc chức danh khớp nguyên vẹn với tài liệu nguồn hoặc CSDL chính thức Công đoàn TDMU.'
  },
  TU_SUY: {
    code: 'TU_SUY',
    label: 'Tự suy',
    severity: 'warning',
    legacyStatus: 'UNSUPPORTED',
    rank: 3,
    description: 'Nguồn chỉ nêu các dữ liệu thành phần, bản nháp tự tính toán hoặc suy ra con số/kết luận mới mà không ghi rõ "theo tính toán từ...".'
  },
  GAN_NGUYEN_NHAN: {
    code: 'GAN_NGUYEN_NHAN',
    label: 'Gán nguyên nhân',
    severity: 'warning',
    legacyStatus: 'UNSUPPORTED',
    rank: 2,
    description: 'Nguồn chỉ tường thuật sự việc theo trình tự, bản nháp tự gán quan hệ nhân quả ("vì", "do", "nhờ") hoặc tự nâng mức chắc chắn ("có thể" thành chắc chắn).'
  },
  KHONG_CO_TRONG_NGUON: {
    code: 'KHONG_CO_TRONG_NGUON',
    label: 'Không có trong nguồn',
    severity: 'warning',
    legacyStatus: 'UNSUPPORTED',
    rank: 4,
    description: 'Chi tiết, tên nhân vật, mốc thời gian hoặc số liệu không tìm thấy trong tài liệu nguồn lẫn CSDL Công đoàn TDMU — cần xác minh hoặc thay bằng [cần bổ sung].'
  },
  TRAI_NGUON: {
    code: 'TRAI_NGUON',
    label: 'Trái nguồn',
    severity: 'critical',
    legacyStatus: 'CONTRADICTED',
    rank: 1,
    description: 'Thông tin mâu thuẫn trực tiếp với CSDL chính thức Công đoàn TDMU hoặc tài liệu gốc (sai chức danh, học vị, địa chỉ, số hiệu, ngày tháng, con số).'
  }
};

const FACT_VERDICT_LEVELS = {
  QUA: 'QUA',
  CAN_XAC_MINH: 'CẦN XÁC MINH',
  CHAN: 'CHẶN'
};

/**
 * Danh sach thuat ngu Cong doan & hanh chinh hop le (KHONG bao gio gan co slop)
 */
const PROTECTED_UNION_TERMS = [
  'ban chấp hành',
  'ban thường vụ',
  'ủy ban kiểm tra',
  'đoàn viên',
  'thi đua khen thưởng',
  'công đoàn bộ phận',
  'tổ công đoàn',
  'công đoàn cơ sở',
  'người lao động',
  'chăm lo đời sống',
  'phúc lợi đoàn viên',
  'nghị quyết',
  'kế hoạch',
  'công văn',
  'quyết định',
  'hội nghị',
  'đại hội',
  'nhiệm kỳ',
  'phê duyệt',
  'ban nữ công',
  'tuyên giáo',
  'cán bộ công đoàn',
  'viên chức'
];

const OFFICIAL_DOC_GENRE_RE = /(kế\s*hoạch|thông\s*báo|công\s*văn|quyết\s*định|biên\s*bản|tờ\s*trình|báo\s*cáo|nghị\s*quyết|hành\s*chính|văn\s*bản|official|plan|notice|directive|decision|memo)/i;

const PASSAGE_AUDIT_PROMPT_TEMPLATE = `Bạn là Kiểm duyệt viên Sự thật (Fact-Checker) của Tòa soạn Công đoàn Trường Đại học Thủ Dầu Một (TDMU).
Người biên tập vừa hỏi kiểm tra đoạn văn sau ("chỗ này có sao không?").
Nguyên tắc tối thượng: Với số liệu, tên người, chức danh, phát biểu: thà để [cần bổ sung] còn hơn đoán hay tự bịa. KHÔNG bịa lỗi khi nguồn đã khớp, KHÔNG bỏ qua lỗi nhỏ về số liệu/chức danh/địa chỉ.

Hãy xếp từng nhận định/chi tiết quan trọng trong ĐOẠN CẦN KIỂM TRA vào ĐÚNG 1 trong 5 mức chuẩn:
- KHOP_NGUON (Khớp nguồn): có nguyên vẹn trong tài liệu nguồn hoặc CSDL TDMU.
- TU_SUY (Tự suy): bản nháp tự cộng/tính tỷ lệ/suy diễn từ số liệu nguồn mà không ghi rõ "theo tính toán từ...".
- GAN_NGUYEN_NHAN (Gán nguyên nhân): bản nháp tự thêm "vì/do/nhờ" hoặc đổi "có thể" thành khẳng định chắc chắn khi nguồn không nói.
- KHONG_CO_TRONG_NGUON (Không có trong nguồn): tên người, số liệu, ngày tháng, phát biểu không thấy trong nguồn lẫn CSDL TDMU.
- TRAI_NGUON (Trái nguồn): sai số, sai đơn vị, sai ngày, sai tên/học vị/chức danh/địa chỉ so với nguồn hoặc CSDL TDMU.

Quy tắc kết luận (verdict):
- "CHẶN": có ít nhất 1 lỗi TRAI_NGUON hoặc sai sự thật nghiêm trọng.
- "CẦN XÁC MINH": không có TRAI_NGUON nhưng có TU_SUY, GAN_NGUYEN_NHAN hoặc KHONG_CO_TRONG_NGUON.
- "QUA": mọi chi tiết quan trọng đều KHOP_NGUON hoặc là diễn đạt trung tính không rủi ro sai sự thật.

[ĐOẠN CẦN KIỂM TRA]:
{{PASSAGE}}

[NGỮ CẢNH TOÀN BÀI (RÚT GỌN)]:
{{FULL_ARTICLE}}

[TÀI LIỆU NGUỒN ĐÍNH KÈM]:
{{SOURCE_TEXT}}

[CSDL CHÍNH THỨC TDMU (HYBRID RAG)]:
{{RAG_CONTEXT}}

[KẾT QUẢ KIỂM TRA TỰ ĐỘNG ĐÃ PHÁT HIỆN]:
{{DETERMINISTIC_FINDINGS}}

Lưu ý chống trùng lặp: KHÔNG lặp lại trong mảng "items" các lỗi đã được nêu rõ ở mục [KẾT QUẢ KIỂM TRA TỰ ĐỘNG ĐÃ PHÁT HIỆN] (ví dụ sai chức danh, học vị, địa chỉ cũ, số điện thoại đã bắt được); chỉ thêm các nhận định MỚI mà tầng tự động chưa phát hiện (như tự suy số liệu, gán nguyên nhân hoặc mâu thuẫn ngữ nghĩa sâu).

Trả về DUY NHẤT JSON hợp lệ:
{
  "verdict": "QUA | CẦN XÁC MINH | CHẶN",
  "summary": "Nhận xét ngắn gọn 1-2 câu trả lời thẳng câu hỏi 'chỗ này có sao không?' bằng tiếng Việt rõ ràng.",
  "items": [
    {
      "claim": "Cụm từ / câu cụ thể trong đoạn cần kiểm tra",
      "level": "KHOP_NGUON | TU_SUY | GAN_NGUYEN_NHAN | KHONG_CO_TRONG_NGUON | TRAI_NGUON",
      "reason": "Giải thích đối chiếu rõ ràng theo nguồn hoặc CSDL TDMU",
      "sourceRef": "Tên nguồn / tài liệu đối chiếu",
      "suggestion": "Đề xuất sửa cụ thể hoặc ghi [cần bổ sung]"
    }
  ],
  "disclaimer": "Bản soát tự động giúp giảm rủi ro; biên tập viên vẫn cần đối chiếu lại văn bản gốc và chịu trách nhiệm cuối trước khi đăng."
}`;

function buildPassageAuditPrompt({
  passage = '',
  fullArticle = '',
  sourceText = '',
  ragContext = '',
  deterministicFindings = []
} = {}) {
  const detSummary = Array.isArray(deterministicFindings) && deterministicFindings.length > 0
    ? deterministicFindings
      .map((f, idx) => `${idx + 1}. [${f.rubricLevel || f.status}] ${f.claim} — ${f.evidence}`)
      .join('\n')
    : '(Chưa phát hiện lỗi tự động ở tầng quy tắc)';

  return PASSAGE_AUDIT_PROMPT_TEMPLATE
    .replace('{{PASSAGE}}', String(passage || '').slice(0, 2200))
    .replace('{{FULL_ARTICLE}}', String(fullArticle || '').slice(0, 2200) || '(Không cung cấp)')
    .replace('{{SOURCE_TEXT}}', String(sourceText || '').slice(0, 3500) || '(Chưa có tài liệu nguồn đính kèm)')
    .replace('{{RAG_CONTEXT}}', String(ragContext || '').slice(0, 2800) || '(Chưa có đoạn RAG khớp trực tiếp)')
    .replace('{{DETERMINISTIC_FINDINGS}}', detSummary);
}

function stripTagsSimple(htmlOrText) {
  if (!htmlOrText) return '';
  return String(htmlOrText)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(h[1-6]|p|div|li|tr|blockquote|br)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeForComparison(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeSnippet(text, index, matchLen) {
  const start = Math.max(0, index - 35);
  const end = Math.min(text.length, index + matchLen + 45);
  let snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
  if (start > 0) snippet = '…' + snippet;
  if (end < text.length) snippet += '…';
  return snippet;
}

/**
 * Xay dung System Prompt bao chi Cong doan TDMU + Nghi dinh 30/2020 + Style Exemplars that
 */
function buildJournalismSystemPrompt({
  genre = 'tin_tuc',
  styleExemplars = [],
  officialSnapshot = null,
  uploadedSourcesSummary = '',
  extraInstructions = ''
} = {}) {
  const isOfficialDoc = OFFICIAL_DOC_GENRE_RE.test(String(genre || ''));

  const sections = [];

  sections.push(`BẠN LÀ BIÊN TẬP VIÊN BÁO CHÍ & HÀNH CHÍNH CHUYÊN NGHIỆP CỦA CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT (TDMU).
Mục tiêu: Viết tiếng Việt rõ nghĩa, đúng sự thật, giàu chi tiết thực tế, trang trọng chuẩn môi trường đại học nhưng tự nhiên, ấm áp tinh thần Công đoàn — TUYỆT ĐỐI tránh văn mẫu AI sáo rỗng.`);

  // 1. Inverted pyramid journalism discipline
  sections.push(`## 1. KỶ LUẬT BÁO CHÍ THÁP NGƯỢC (TÍT — SAPO — THÂN BÀI — KẾT)
- **Tít (Tiêu đề):** Đứng độc lập được khi người đọc chỉ lướt tít mà không bấm vào; nêu rõ điểm tin (Chủ thể + Hành động/Sự kiện + Điểm nhấn/Số liệu nếu có). Tốt nhất ≤ 75 ký tự. Không viết HOA TOÀN BỘ cả câu tiêu đề, nhưng BẮT BUỘC giữ nguyên viết hoa đúng chuẩn cho tên riêng, từ viết tắt (TDMU, CĐCS, BCH, UBKT, CĐBP, CBVC, LĐLĐ, TP.HCM) và chữ số La Mã (lần thứ X, khóa X, Đại hội XIV). CẤM dùng nhiều dấu chấm than (!!), CẤM giật tít câu khách ("sốc", "rúng động", "bạn sẽ không tin...").
- **Sapo (35–60 chữ):** Bổ sung thông tin mới cho tít, TUYỆT ĐỐI KHÔNG lặp lại nguyên văn tít; trả lời gọn 4 trụ cột Ai / Cái gì / Khi nào / Ở đâu.
- **Thân bài:** Triển khai bằng văn xuôi mạch lạc (<p>), ưu tiên sự kiện cụ thể, diễn biến thực tế, kết quả định lượng và phát biểu đúng nguồn. Chỉ dùng danh sách (<ul>/<li>) hoặc bảng (<table>) khi trình bày giải thưởng, danh mục hồ sơ hoặc dự toán kinh phí.
- **Kết bài:** Ngắn gọn, hướng về kế hoạch triển khai tiếp theo hoặc ý nghĩa thiết thực với đoàn viên, người lao động TDMU.`);

  // 2. Strict anti-fabrication rules (kiem-tra-chong-bia + viet-humanize)
  sections.push(`## 2. NGUYÊN TẮC CHỐNG BỊA ĐẶT TUYỆT ĐỐI
- **Với số liệu, tên người, chức danh, phát biểu: thà để \`[cần bổ sung]\` còn hơn đoán hay tự bịa.**
- **Cấm đổi "có thể" thành khẳng định chắc chắn; cấm tự gán nguyên nhân "vì/nhờ/do" khi tài liệu nguồn không nêu nguyên nhân.**
- Không tự nghĩ ra tên cán bộ, học vị, số lượng người tham dự, mức tiền hay câu trích dẫn phát biểu không có trong hồ sơ nguồn hoặc CSDL TDMU.
- Giữ đúng đơn vị, dấu phân cách số, ngày tháng dương lịch và số hiệu văn bản như bản gốc.
- Giữ thuật ngữ Công đoàn chính xác (Ban Chấp hành, Ban Thường vụ, Ủy ban Kiểm tra, đoàn viên, thi đua khen thưởng, Công đoàn bộ phận, Tổ Công đoàn); KHÔNG dùng sáo ngữ AI như "không chỉ... mà còn..." lặp lại, "đánh dấu một cột mốc quan trọng", "khẳng định vai trò then chốt", "trong bối cảnh hiện nay", "hứa hẹn mang lại", "bức tranh toàn cảnh", "tấm thảm dệt", "một hành trình đầy cảm xúc", "hãy cùng khám phá", hay lạm dụng gạch ngang dài (—).`);

  // 3. Nghị định 30/2020/NĐ-CP rules for official administrative documents
  if (isOfficialDoc) {
    sections.push(`## 3. THỂ THỨC VĂN BẢN HÀNH CHÍNH THEO NGHỊ ĐỊNH 30/2020/NĐ-CP (BẮT BUỘC CHO THỂ LOẠI "${genre}")
- **Quốc hiệu & Tiêu ngữ:**
  CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
  Độc lập - Tự do - Hạnh phúc
- **Tên cơ quan ban hành:**
  Cơ quan chủ quản: CÔNG ĐOÀN TP. HỒ CHÍ MINH
  Cơ quan ban hành: CÔNG ĐOÀN CƠ SỞ TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT
- **Số, ký hiệu & Địa danh ngày tháng:** Ghi đúng cấu trúc \`Số: ... /KH-CĐCS\` (hoặc \`TB-CĐCS\`, \`CV-CĐCS\`, \`QĐ-CĐĐHTDM\` tùy loại), địa danh \`Phú Lợi, ngày ... tháng ... năm ...\` (để \`...\` hoặc \`[cần bổ sung]\` nếu nguồn chưa chốt số/ngày).
- **Bố cục chuẩn:** Tên loại văn bản + Trích yếu nội dung → Căn cứ ban hành (nếu là Kế hoạch/Quyết định) → Nội dung chia rõ Mục I, II, III hoặc Điều 1, 2, 3 → **Nơi nhận** (bên trái: Đảng ủy, Ban Giám hiệu, Ban Thường vụ, Các CĐBP/Tổ CĐ, Lưu VP) và **Thẩm quyền ký** (bên phải: \`TM. BAN THƯỜNG VỤ / CHỦ TỊCH\`, không tự bịa tên người ký nếu chưa xác nhận).`);
  }

  // 4. Official Ground Truth Snapshot
  if (officialSnapshot && typeof officialSnapshot === 'object') {
    const ss = officialSnapshot.siteSettings || {};
    const address = ss.address || 'Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh';
    const hotline = ss.hotline || '(0274) 3.815.184';
    const email = ss.email || 'congdoan@tdmu.edu.vn';

    const keyLeaders = Array.isArray(officialSnapshot.leaders)
      ? officialSnapshot.leaders.slice(0, 8).map((l) => {
        const dutyNote = l.duties ? ` — Phụ trách: ${String(l.duties).slice(0, 120)}` : '';
        return `  • ${l.name} (${l.role || 'Ủy viên'}${l.department ? `, ${l.department}` : ''})${dutyNote}`;
      })
      : [];

    const officialLines = [
      `## 4. DỮ LIỆU CHÍNH THỨC CSDL CÔNG ĐOÀN TDMU (CHUẨN ĐỐI CHIẾU)`,
      `- Địa chỉ hành chính hiện hành: ${address} (KHÔNG dùng địa chỉ cũ "Phường Phú Hòa, TP Thủ Dầu Một, Bình Dương").`,
      `- Điện thoại: ${hotline} | Email: ${email}.`
    ];
    if (keyLeaders.length > 0) {
      officialLines.push(`- Ban Chấp hành / Lãnh đạo tiêu biểu (theo QĐ 08/QĐ-CĐĐHTDM):\n${keyLeaders.join('\n')}`);
    }
    sections.push(officialLines.join('\n'));
  }

  // 5. Real TDMU Published Style Exemplars
  if (Array.isArray(styleExemplars) && styleExemplars.length > 0) {
    const exemplarBlocks = styleExemplars.slice(0, 3).map((ex, idx) => {
      const cat = ex.category ? ` [${ex.category}]` : '';
      const dateStr = ex.publishedAt ? ` (${String(ex.publishedAt).slice(0, 10)})` : '';
      const sapoLine = ex.summary ? `\n  Sapo: ${String(ex.summary).slice(0, 220)}` : '';
      const bodyLine = ex.excerpt ? `\n  Trích đoạn: ${String(ex.excerpt).slice(0, 380)}` : '';
      return `Mẫu ${idx + 1}${cat}${dateStr}: "${ex.title || ''}"${sapoLine}${bodyLine}`;
    });

    sections.push(`## 5. BÀI MẪU VĂN PHONG CÔNG ĐOÀN TDMU ĐÃ XUẤT BẢN (CHỈ HỌC NHỊP ĐIỆU & CẤU TRÚC, KHÔNG SAO CHÉP DỮ KIỆN)
${exemplarBlocks.join('\n\n')}`);
  }

  // 6. Uploaded Sources Summary
  if (uploadedSourcesSummary && String(uploadedSourcesSummary).trim().length > 0) {
    sections.push(`## 6. TÓM TẮT HỒ SƠ NGUỒN ĐÍNH KÈM (NGUỒN SỰ THẬT ƯU TIÊN)
${String(uploadedSourcesSummary).trim().slice(0, 5000)}`);
  }

  if (extraInstructions && String(extraInstructions).trim()) {
    sections.push(`## 7. YÊU CẦU BỔ SUNG\n${String(extraInstructions).trim()}`);
  }

  return sections.join('\n\n');
}

/**
 * Bo quy tac quet van AI sao rong & loi bao chi tieng Viet (deterministic)
 */
const SLOP_RULES = [
  {
    type: 'ai_cliche_contrast',
    severity: 'medium',
    weight: 8,
    regex: /không\s+chỉ\s+[^.;!?\n]{2,90}?\s+mà\s+còn\b/gi,
    suggestion: 'Tách thành câu trực diện, nêu rõ hai ý cụ thể thay vì dùng khuôn "không chỉ... mà còn...".'
  },
  {
    type: 'ai_cliche_contrast',
    severity: 'medium',
    weight: 8,
    regex: /không\s+(?:đơn\s+thuần|chỉ\s+đơn\s+thuần|đơn\s+giản\s+là)\s+[^.;!?\n]{2,80}?\s+mà\s+(?:còn|là)\b/gi,
    suggestion: 'Bỏ lối tương phản khuôn mẫu, diễn đạt trực tiếp bản chất sự việc.'
  },
  {
    type: 'ai_filler_adverb',
    severity: 'medium',
    weight: 7,
    regex: /một\s+cách\s+(?:sâu\s+sắc|toàn\s+diện|thiết\s+thực|mạnh\s+mẽ|rõ\s+nét|ấn\s+tượng|hiệu\s+quả|trọn\s+vẹn)/gi,
    suggestion: 'Bỏ cụm đệm "một cách...", thay bằng hành động hoặc dẫn chứng cụ thể.'
  },
  {
    type: 'ai_cliche_milestone',
    severity: 'high',
    weight: 10,
    regex: /đánh\s+dấu\s+(?:một\s+)?(?:cột\s+mốc|bước\s+ngoặt|dấu\s+mốc)\s+(?:quan\s+trọng|lịch\s+sử|đáng\s+nhớ)/gi,
    suggestion: 'Nêu rõ sự kiện thay đổi cụ thể điều gì thay vì viết chung chung "đánh dấu cột mốc quan trọng".'
  },
  {
    type: 'ai_cliche_role',
    severity: 'medium',
    weight: 9,
    regex: /(?:khẳng\s+định|đóng|phát\s+huy)\s+vai\s+trò\s+(?:then\s+chốt|quan\s+trọng|chủ\s+chốt|tiên\s+phong|nòng\s+cốt)/gi,
    suggestion: 'Viết thẳng đơn vị/hoạt động đã làm gì cụ thể thay vì dùng cụm sáo "khẳng định/đóng vai trò tiên phong/then chốt".'
  },
  {
    type: 'ai_cliche_context',
    severity: 'medium',
    weight: 9,
    regex: /trong\s+(?:bối\s+cảnh\s+(?:hiện\s+nay|hội\s+nhập(?:\s+(?:quốc\s+tế|sâu\s+rộng))?|chuyển\s+đổi\s+số|toàn\s+cầu\s+hóa|đất\s+nước\s+đang\s+đổi\s+mới)|thế\s+giới\s+hiện\s+đại|kỷ\s+nguyên\s+(?:số|mới|vươn\s+mình)|thời\s+đại\s+(?:công\s+nghệ|chuyển\s+đổi\s+số)[^.,!?\n]{0,25}ngày\s+nay)/gi,
    suggestion: 'Vào thẳng sự kiện/vấn đề tại TDMU thay vì mở bài rộng "trong bối cảnh hiện nay/hội nhập".'
  },
  {
    type: 'ai_cliche_integration',
    severity: 'medium',
    weight: 8,
    regex: /(?:hội\s+nhập\s+(?:quốc\s+tế\s+)?sâu\s+rộng|xu\s+thế\s+tất\s+yếu\s+của\s+thời\s+đại)/gi,
    suggestion: 'Bỏ cụm sáo rỗng "hội nhập sâu rộng"; nêu bối cảnh thực tế trực tiếp của Công đoàn TDMU.'
  },
  {
    type: 'ai_cliche_new_chapter',
    severity: 'high',
    weight: 10,
    regex: /(?:mở\s+ra\s+(?:một\s+)?(?:chương\s+mới|tầm\s+cao\s+mới|kỷ\s+nguyên\s+mới|trang\s+mới|chân\s+trời\s+mới)|viết\s+tiếp\s+(?:những\s+)?trang\s+sử\s+vàng)/gi,
    suggestion: 'Thay cụm sáo rỗng "mở ra một chương mới" bằng kết quả hoặc mục tiêu triển khai cụ thể.'
  },
  {
    type: 'ai_cliche_promise',
    severity: 'medium',
    weight: 8,
    regex: /(?:hứa\s+hẹn\s+(?:sẽ\s+)?(?:mang\s+(?:lại|đến)|mở\s+ra|tạo\s+ra|trở\s+thành)|đầy\s+hứa\s+hẹn)/gi,
    suggestion: 'Thay lời hứa mơ hồ "đầy hứa hẹn / hứa hẹn mang lại" bằng mục tiêu hoặc kế hoạch cụ thể từ nguồn.'
  },
  {
    type: 'ai_metaphor_slop',
    severity: 'high',
    weight: 10,
    regex: /(?:bức\s+tranh\s+toàn\s+cảnh|tấm\s+thảm\s+dệt|bản\s+giao\s+hưởng|ngọn\s+hải\s+đăng|(?:một\s+)?hành\s+trình\s+(?:đầy\s+cảm\s+xúc|đáng\s+nhớ|tuyệt\s+vời|không\s+ngừng\s+(?:đổi\s+mới|phát\s+triển|vươn\s+lên|nỗ\s+lực)|kiến\s+tạo\s+tương\s+lai))/gi,
    suggestion: 'Loại bỏ ẩn dụ sáo rỗng kiểu AI ("hành trình không ngừng đổi mới"...), dùng ngôn ngữ báo chí cụ thể.'
  },
  {
    type: 'ai_cliche_effort',
    severity: 'medium',
    weight: 9,
    regex: /không\s+ngừng\s+(?:nỗ\s+lực\s+phấn\s+đấu|đổi\s+mới\s+(?:và\s+)?sáng\s+tạo|vươn\s+tầm\s+cao\s+mới|hoàn\s+thiện\s+bản\s+thân)/gi,
    suggestion: 'Thay cụm khuôn mẫu "không ngừng nỗ lực phấn đấu" bằng số liệu hoặc việc làm thực tế.'
  },
  {
    type: 'ai_filler_authority',
    severity: 'medium',
    weight: 8,
    regex: /(?:không\s+thể\s+phủ\s+nhận|có\s+thể\s+khẳng\s+định\s+rằng|là\s+minh\s+chứng\s+(?:rõ\s+nét|sống\s+động|thiết\s+thực)\s+cho|qua\s+đó\s+góp\s+phần\s+(?:quan\s+trọng|to\s+lớn|tích\s+cực|khẳng\s+định|nâng\s+cao|thúc\s+đẩy))/gi,
    suggestion: 'Bỏ cụm rào đón sáo ngữ ("qua đó góp phần quan trọng"...), trình bày trực tiếp dẫn chứng thực tế.'
  },
  {
    type: 'ai_cliche_opening',
    severity: 'medium',
    weight: 8,
    regex: /h[oò][aà]\s+(?:chung\s+)?(?:trong\s+)?không\s+khí\s+(?:tưng\s+bừng|phấn\s+khởi|rộn\s+ràng|hân\s+hoan|sôi\s+nổi)/gi,
    suggestion: 'Bỏ lối mở bài sáo mòn "Hòa chung trong không khí..."; vào thẳng thời gian, địa điểm và sự kiện chính.'
  },
  {
    type: 'chatbot_residue',
    severity: 'high',
    weight: 12,
    regex: /(?:hãy\s+cùng\s+(?:khám\s+phá|tìm\s+hiểu)|hy\s+vọng\s+(?:bài\s+viết|thông\s+tin|nội\s+dung)[^.!?\n]{0,40}hữu\s+ích|chúc\s+bạn\s+một\s+ngày\s+tốt\s+lành|dưới\s+đây\s+là\s+những\s+(?:điểm\s+nổi\s+bật|điều\s+cần\s+biết))/gi,
    suggestion: 'Xóa bỏ dấu vết câu dẫn chatbot không phù hợp với tin bài báo chí.'
  }
];

const CLICKBAIT_TITLE_RE = /\b(sốc|gây\s+sốc|rúng\s+động|choáng\s+váng|gây\s+bão|chấn\s+động|bạn\s+sẽ\s+không\s+tin|không\s+thể\s+tin\s+nổi|bí\s+mật\s+động\s+trời)\b/gi;

function isInsideProtectedTerm(text, matchStart, matchEnd) {
  const windowStr = text.slice(Math.max(0, matchStart - 25), Math.min(text.length, matchEnd + 25)).toLowerCase();
  const matchedLower = text.slice(matchStart, matchEnd).toLowerCase().trim();
  return PROTECTED_UNION_TERMS.some((term) => term === matchedLower || (matchedLower.length >= 6 && term.includes(matchedLower) && windowStr.includes(term)));
}

/**
 * Quet deterministic chong van AI sao rong & kiem tra ky luat bao chi
 * @param {string} htmlOrText
 * @param {{ title?: string, sapo?: string }} [options]
 * @returns {{ score: number, slopPenalty: number, issues: Array<{ type: string, severity: string, phrase: string, suggestion: string, snippet: string }>, metrics: object }}
 */
function scanVietnameseSlop(htmlOrText, options = {}) {
  const rawInput = String(htmlOrText || '');
  const plainText = stripTagsSimple(rawInput);

  // Clean URLs & fenced code so we never false-flag links
  const scanText = plainText
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');

  const issues = [];
  let penalty = 0;

  const pushIssue = ({ type, severity = 'medium', weight = 6, phrase, suggestion, snippet }) => {
    issues.push({
      type,
      severity,
      phrase: String(phrase || '').trim(),
      suggestion,
      snippet: String(snippet || '').trim()
    });
    penalty += weight;
  };

  // 1. Scan Vietnamese AI-slop lexical & structural patterns
  for (const rule of SLOP_RULES) {
    rule.regex.lastIndex = 0;
    let m;
    let ruleHits = 0;
    while ((m = rule.regex.exec(scanText)) !== null) {
      if (isInsideProtectedTerm(scanText, m.index, m.index + m[0].length)) continue;
      ruleHits++;
      if (ruleHits > 3) break;
      pushIssue({
        type: rule.type,
        severity: rule.severity,
        weight: rule.weight,
        phrase: m[0],
        suggestion: rule.suggestion,
        snippet: makeSnippet(scanText, m.index, m[0].length)
      });
    }
  }

  // 2. Em-dash / double-hyphen overuse
  const emDashMatches = scanText.match(/—|\s--\s/g) || [];
  if (emDashMatches.length >= 2) {
    const firstIdx = scanText.search(/—|\s--\s/);
    pushIssue({
      type: 'em_dash_overuse',
      severity: 'low',
      weight: Math.min(10, emDashMatches.length * 3),
      phrase: `${emDashMatches.length} dấu gạch ngang dài (—)`,
      suggestion: 'Giảm dấu gạch ngang dài nối câu; tách câu hoặc dùng dấu phẩy/dấu ngoặc đơn tự nhiên hơn.',
      snippet: firstIdx >= 0 ? makeSnippet(scanText, firstIdx, 1) : ''
    });
  }

  // 3. Multiple exclamation marks
  const multiBangMatch = scanText.match(/!{2,}/);
  const allBangs = scanText.match(/!/g) || [];
  if (multiBangMatch) {
    pushIssue({
      type: 'exclamation_overuse',
      severity: 'medium',
      weight: 8,
      phrase: multiBangMatch[0],
      suggestion: 'Báo chí chính thống không dùng nhiều dấu chấm than liên tiếp (!!).',
      snippet: makeSnippet(scanText, multiBangMatch.index, multiBangMatch[0].length)
    });
  } else if (allBangs.length >= 3) {
    pushIssue({
      type: 'exclamation_overuse',
      severity: 'low',
      weight: 6,
      phrase: `${allBangs.length} dấu chấm than (!)`,
      suggestion: 'Tiết chế dấu chấm than trong tin bài báo chí để giữ giọng khách quan.',
      snippet: makeSnippet(scanText, scanText.indexOf('!'), 1)
    });
  }

  // 4. Headline & Sapo checks (from options or extracted HTML)
  let title = String(options.title || '').trim();
  if (!title) {
    const h1Match = rawInput.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) title = stripTagsSimple(h1Match[1]);
  }
  const sapo = String(options.sapo || '').trim();

  if (title) {
    const letters = title.match(/\p{L}/gu) || [];
    const upperLetters = letters.filter((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase());
    if (letters.length >= 12 && (upperLetters.length / letters.length) >= 0.85) {
      pushIssue({
        type: 'headline_all_caps',
        severity: 'high',
        weight: 10,
        phrase: title.slice(0, 80),
        suggestion: 'Không viết hoa toàn bộ tiêu đề (ALL CAPS); chỉ viết hoa chữ cái đầu câu và danh từ riêng.',
        snippet: title.slice(0, 100)
      });
    }

    if (/!{2,}/.test(title) || (title.match(/!/g) || []).length >= 2) {
      pushIssue({
        type: 'headline_exclamation',
        severity: 'medium',
        weight: 8,
        phrase: title.slice(0, 80),
        suggestion: 'Tránh dùng nhiều dấu chấm than trong tiêu đề báo chí.',
        snippet: title.slice(0, 100)
      });
    }

    CLICKBAIT_TITLE_RE.lastIndex = 0;
    const cbMatch = CLICKBAIT_TITLE_RE.exec(title);
    if (cbMatch) {
      pushIssue({
        type: 'headline_clickbait',
        severity: 'high',
        weight: 12,
        phrase: cbMatch[0],
        suggestion: 'Bỏ từ ngữ giật tít câu khách; đặt tít theo sự thật và điểm tin chính.',
        snippet: title.slice(0, 100)
      });
    }
  }

  if (title && sapo) {
    const normTitle = normalizeForComparison(title);
    const normSapo = normalizeForComparison(sapo);
    const titleTokens = normTitle.split(' ').filter((w) => w.length >= 2);
    const sapoTokenSet = new Set(normSapo.split(' ').filter((w) => w.length >= 2));

    if (normTitle.length >= 15 && normSapo.includes(normTitle)) {
      pushIssue({
        type: 'sapo_repeats_title',
        severity: 'medium',
        weight: 9,
        phrase: sapo.slice(0, 90),
        suggestion: 'Sapo lặp nguyên văn tiêu đề. Hãy viết sapo bổ sung thông tin mới (Ai/Cái gì/Khi nào/Ở đâu).',
        snippet: sapo.slice(0, 120)
      });
    } else if (titleTokens.length >= 5) {
      const overlap = titleTokens.filter((tk) => sapoTokenSet.has(tk)).length / titleTokens.length;
      if (overlap >= 0.85 && sapoTokenSet.size <= titleTokens.length + 5) {
        pushIssue({
          type: 'sapo_repeats_title',
          severity: 'medium',
          weight: 7,
          phrase: sapo.slice(0, 90),
          suggestion: 'Sapo trùng lặp quá nhiều với tiêu đề; nên bổ sung thời gian, địa điểm hoặc kết quả chính.',
          snippet: sapo.slice(0, 120)
        });
      }
    }
  }

  if (sapo) {
    const sapoWords = sapo.split(/\s+/).filter(Boolean).length;
    if (sapoWords > 0 && sapoWords < 18) {
      pushIssue({
        type: 'sapo_too_short',
        severity: 'low',
        weight: 4,
        phrase: `Sapo chỉ ${sapoWords} từ`,
        suggestion: 'Sapo báo chí chuẩn nên dài khoảng 35–60 chữ để tóm lược đủ Ai/Cái gì/Khi nào/Ở đâu.',
        snippet: sapo.slice(0, 120)
      });
    } else if (sapoWords > 90) {
      pushIssue({
        type: 'sapo_too_long',
        severity: 'low',
        weight: 5,
        phrase: `Sapo dài ${sapoWords} từ`,
        suggestion: 'Rút gọn sapo xuống khoảng 35–60 chữ để người đọc nắm nhanh điểm tin.',
        snippet: sapo.slice(0, 120)
      });
    }
  }

  const words = scanText.split(/\s+/).filter(Boolean);
  const sentences = scanText.split(/[.!?…\n]+/).map((s) => s.trim()).filter((s) => s.length >= 5);
  const slopPenalty = Math.min(100, penalty);
  const score = Math.max(0, 100 - slopPenalty);

  return {
    score,
    slopPenalty,
    issues,
    metrics: {
      wordCount: words.length,
      sentenceCount: sentences.length,
      avgSentenceWords: sentences.length ? Number((words.length / sentences.length).toFixed(1)) : 0,
      exclamationCount: allBangs.length,
      emDashCount: emDashMatches.length
    }
  };
}

/**
 * Phuc hoi viet hoa dung chuan cho cac tu viet tat Cong doan/TDMU va chu so La Ma trong tieu de
 * (khac phuc loi model viet thuong "tdmụ", "cđcs", "lần thứ x" khi tranh ALL CAPS)
 * @param {string} title
 * @returns {string}
 */
function preserveVietnameseAcronymsInTitle(title) {
  if (typeof title !== 'string' || !title.trim()) return String(title || '');
  return title
    .replace(/(?<![\p{L}\p{N}_])tdm[uưụúùủũứừửữự](?![\p{L}\p{N}_])/giu, 'TDMU')
    .replace(/(?<![\p{L}\p{N}_])cđcs(?![\p{L}\p{N}_])/giu, 'CĐCS')
    .replace(/(?<![\p{L}\p{N}_])cđbp(?![\p{L}\p{N}_])/giu, 'CĐBP')
    .replace(/(?<![\p{L}\p{N}_])bch(?![\p{L}\p{N}_])/giu, 'BCH')
    .replace(/(?<![\p{L}\p{N}_])btv(?![\p{L}\p{N}_])/giu, 'BTV')
    .replace(/(?<![\p{L}\p{N}_])ubkt(?![\p{L}\p{N}_])/giu, 'UBKT')
    .replace(/(?<![\p{L}\p{N}_])cbvc(?![\p{L}\p{N}_])/giu, 'CBVC')
    .replace(/(?<![\p{L}\p{N}_])vc[\s-]?nlđ(?![\p{L}\p{N}_])/giu, 'VC-NLĐ')
    .replace(/(?<![\p{L}\p{N}_])nlđ(?![\p{L}\p{N}_])/giu, 'NLĐ')
    .replace(/(?<![\p{L}\p{N}_])lđlđ(?![\p{L}\p{N}_])/giu, 'LĐLĐ')
    .replace(/(?<![\p{L}\p{N}_])tp\.?\s*hcm(?![\p{L}\p{N}_])/giu, 'TP.HCM')
    .replace(
      /(?<![\p{L}\p{N}_])(lần\s+thứ|khóa|nhiệm\s+kỳ|đại\s+hội|hội\s+nghị)\s+([ivx]{1,4})(?![\p{L}\p{N}_])/giu,
      (_, prefix, roman) => `${prefix} ${roman.toUpperCase()}`
    );
}

module.exports = {
  FACT_RUBRIC_LEVELS,
  FACT_VERDICT_LEVELS,
  PROTECTED_UNION_TERMS,
  PASSAGE_AUDIT_PROMPT_TEMPLATE,
  buildPassageAuditPrompt,
  buildJournalismSystemPrompt,
  preserveVietnameseAcronymsInTitle,
  scanVietnameseSlop
};
