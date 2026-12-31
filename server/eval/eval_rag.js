/**
 * ============================================================================
 * NCKH 2026-2027 Evaluation Benchmark — TDMU Trade Union AI Editorial Portal
 * ============================================================================
 * Strictly read-only against live MSSQL (TDMU_TradeUnion_DB) — ZERO DB writes.
 *
 * Benchmarks:
 *   1. Retrieval Comparison: BM25 Lexical vs Hybrid (BM25 + Dense Vector RRF)
 *      across 25 grounded TDMU queries (exact-code + semantic paraphrases).
 *   2. 3-Way Deterministic Fact Verification: 16 labeled Vietnamese journalistic
 *      cases (8 injected-defect negative cases + 8 clean accurate cases).
 *   3. Bounded Self-Correction Policy Check: verifies MAX_AUTO_FIX_PASSES === 1,
 *      safe skip invariants, and single-pass before/after correction behavior.
 *
 * Usage:
 *   node server/eval/eval_rag.js
 *   node server/eval/eval_rag.js --out path/to/nckh_benchmark_results.json
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const { getMssqlPool, isMssqlConnected } = require('../repositories/connection');
const {
  searchKnowledgeBase,
  getKnowledgeBaseStatus,
  getOfficialGroundTruthSnapshot
} = require('../services/knowledgeBase.service');
const { verifyArticleFacts } = require('../services/factVerification.service');
const {
  MAX_AUTO_FIX_PASSES,
  runBoundedAutoFixPass
} = require('../controllers/editorial-ai/autopilotSteps');
const { getValidGeminiKey, getValidGroqKey } = require('../utils/noiDungBaoChi.util');

// ---------------------------------------------------------------------------
// Benchmark 1: 25 Grounded TDMU Domain Queries (Real MSSQL Corpus)
// ---------------------------------------------------------------------------
const GOLDEN_QUERIES = [
  // org_leader (3)
  {
    id: 'Q01',
    queryType: 'natural',
    domain: 'org_leader',
    q: 'Chủ tịch Công đoàn Trường ĐH Thủ Dầu Một là ai',
    expectTypes: ['org_leader'],
    mustMatch: 'Lê Thị Kim Út'
  },
  {
    id: 'Q02',
    queryType: 'natural',
    domain: 'org_leader',
    q: 'Phó Chủ tịch Công đoàn phụ trách Ủy ban Kiểm tra',
    expectTypes: ['org_leader'],
    mustMatch: 'Nguyễn Minh Danh'
  },
  {
    id: 'Q03',
    queryType: 'semantic',
    domain: 'org_leader',
    q: 'Trưởng ban Nữ công đời sống Ban Chấp hành Công đoàn TDMU',
    expectTypes: ['org_leader'],
    mustMatch: 'Phan Nguyễn Hồng Diễm'
  },

  // org_unit (3)
  {
    id: 'Q04',
    queryType: 'exact_code',
    domain: 'org_unit',
    q: 'Tổ Công đoàn Viện Công nghệ số TCD_09',
    expectTypes: ['org_unit'],
    mustMatch: 'TCD_09'
  },
  {
    id: 'Q05',
    queryType: 'semantic',
    domain: 'org_unit',
    q: 'Công đoàn bộ phận Trường Kinh tế Tài chính ai phụ trách',
    expectTypes: ['org_unit'],
    mustMatch: 'Hồ Thị Hà'
  },
  {
    id: 'Q06',
    queryType: 'exact_code',
    domain: 'org_unit',
    q: 'Tổ Công đoàn Viện Kỹ thuật Công nghệ TCD_11',
    expectTypes: ['org_unit'],
    mustMatch: 'Trần Thị Thanh'
  },

  // site_setting (3)
  {
    id: 'Q07',
    queryType: 'natural',
    domain: 'site_setting',
    q: 'địa chỉ văn phòng Công đoàn Trường Đại học Thủ Dầu Một',
    expectTypes: ['site_setting'],
    mustMatch: 'Trần Văn Ơn'
  },
  {
    id: 'Q08',
    queryType: 'natural',
    domain: 'site_setting',
    q: 'số điện thoại đường dây nóng văn phòng Công đoàn',
    expectTypes: ['site_setting'],
    mustMatch: '3.815.184'
  },
  {
    id: 'Q09',
    queryType: 'natural',
    domain: 'site_setting',
    q: 'email liên hệ chính thức của Công đoàn TDMU',
    expectTypes: ['site_setting'],
    mustMatch: 'congdoan@tdmu.edu.vn'
  },

  // template (4)
  {
    id: 'Q10',
    queryType: 'exact_code',
    domain: 'template',
    q: 'đơn xin gia nhập Công đoàn mẫu mới 2024 PDF-DGN-2024',
    expectTypes: ['template'],
    mustMatch: 'PDF-DGN-2024'
  },
  {
    id: 'Q11',
    queryType: 'exact_code',
    domain: 'template',
    q: 'biểu mẫu báo cáo hoạt động tháng năm 2024 PDF-BC-2024',
    expectTypes: ['template'],
    mustMatch: 'PDF-BC-2024'
  },
  {
    id: 'Q12',
    queryType: 'semantic',
    domain: 'template',
    q: 'mẫu tờ khai lý lịch công đoàn viên mới vào tổ chức',
    expectTypes: ['template'],
    mustMatch: 'PDF-LL-CDV'
  },
  {
    id: 'Q13',
    queryType: 'semantic',
    domain: 'template',
    q: 'tải gói tệp nén tổng hợp các biểu mẫu nghiệp vụ công đoàn',
    expectTypes: ['template'],
    mustMatch: 'RAR-TONG-HOP'
  },

  // welfare (4)
  {
    id: 'Q14',
    queryType: 'exact_code',
    domain: 'welfare',
    q: 'chương trình phúc lợi gạo Kim Sáng cho đoàn viên 90/LĐLĐ',
    expectTypes: ['welfare'],
    mustMatch: '90/LĐLĐ'
  },
  {
    id: 'Q15',
    queryType: 'exact_code',
    domain: 'welfare',
    q: 'ưu đãi giảm giá quà tặng đoàn viên Tập đoàn Khải Minh 252/LĐLĐ',
    expectTypes: ['welfare'],
    mustMatch: '252/LĐLĐ'
  },
  {
    id: 'Q16',
    queryType: 'semantic',
    domain: 'welfare',
    q: 'ưu đãi du lịch nghỉ dưỡng ven biển và tham quan di tích cho viên chức',
    expectTypes: ['welfare'],
    mustMatch: 'Thùy Vân'
  },
  {
    id: 'Q17',
    queryType: 'semantic',
    domain: 'welfare',
    q: 'chương trình hỗ trợ mua thiết bị làm mát gia dụng giá ưu đãi cho người lao động',
    expectTypes: ['welfare'],
    mustMatch: 'Ifan'
  },

  // document (5)
  {
    id: 'Q18',
    queryType: 'exact_code',
    domain: 'document',
    q: 'Quyết định thành lập các ban quần chúng nhiệm kỳ 2023-2028 08/QĐ-CĐĐHTDM',
    expectTypes: ['document'],
    mustMatch: '08/QĐ-CĐĐHTDM'
  },
  {
    id: 'Q19',
    queryType: 'exact_code',
    domain: 'document',
    q: 'Quy chế khen thưởng của tổ chức công đoàn 82/QĐ-LĐLĐ',
    expectTypes: ['document'],
    mustMatch: '82/QĐ-LĐLĐ'
  },
  {
    id: 'Q20',
    queryType: 'exact_code',
    domain: 'document',
    q: 'kế hoạch giải bóng đá truyền thống Công đoàn lần thứ X 90/KH-CĐCS',
    expectTypes: ['document'],
    mustMatch: '90/KH-CĐCS'
  },
  {
    id: 'Q21',
    queryType: 'semantic',
    domain: 'document',
    q: 'vận động quyên góp hỗ trợ đồng bào bị thiệt hại do bão số 3',
    expectTypes: ['document'],
    mustMatch: '59/CĐCS-ĐHTDM'
  },
  {
    id: 'Q22',
    queryType: 'semantic',
    domain: 'document',
    q: 'công nhận kết quả bầu cử Ban Chấp hành Công đoàn cơ sở lần thứ X',
    expectTypes: ['document'],
    mustMatch: '206/QĐ-LĐLĐ'
  },

  // article (3)
  {
    id: 'Q23',
    queryType: 'natural',
    domain: 'article',
    q: 'Phiên chợ Tết Ngựa ô đón Tết rước lộc về dinh TDMU',
    expectTypes: ['article'],
    mustMatch: 'Ngựa ô'
  },
  {
    id: 'Q24',
    queryType: 'semantic',
    domain: 'article',
    q: 'tập huấn kỹ năng nhận biết dấu hiệu và sơ cứu tai biến mạch máu não cho giảng viên',
    expectTypes: ['article'],
    mustMatch: 'Đột quỵ'
  },
  {
    id: 'Q25',
    queryType: 'semantic',
    domain: 'article',
    q: 'tọa đàm chế độ ăn uống khoa học bảo vệ sức khỏe tổ ấm gia đình',
    expectTypes: ['article'],
    mustMatch: 'Dinh dưỡng'
  }
];

// ---------------------------------------------------------------------------
// Benchmark 2: 16 Labeled Vietnamese Journalistic Fact-Verification Cases
//   - 8 negative / defective cases (expectFlag: true)
//   - 8 clean / accurate cases    (expectFlag: false)
// ---------------------------------------------------------------------------
const FACT_TEST_CASES = [
  // --- 8 DEFECTIVE (POSITIVE FOR FLAG) CASES ---
  {
    id: 'FC-N1',
    category: 'wrong_leader_title',
    name: 'Wrong leader title (Phó Chủ tịch labeled Chủ tịch)',
    title: 'Khai mạc hội nghị tổng kết hoạt động Công đoàn năm 2025',
    sapo: 'Hội nghị biểu dương các tập thể công đoàn cơ sở tiêu biểu.',
    bodyHtml: '<p>Phát biểu khai mạc hội nghị, ThS. Nguyễn Minh Danh, Chủ tịch Công đoàn Trường Đại học Thủ Dầu Một đã đánh giá cao nỗ lực của các tổ công đoàn trực thuộc.</p>',
    sourceText: '',
    expectFlag: true
  },
  {
    id: 'FC-N2',
    category: 'old_address_binh_duong',
    name: 'Outdated administrative address (Phú Hòa, Bình Dương)',
    title: 'Thông báo lịch tiếp đoàn viên tại Văn phòng Công đoàn',
    sapo: 'Văn phòng Công đoàn tiếp nhận hồ sơ hỗ trợ đoàn viên trong giờ hành chính.',
    bodyHtml: '<p>Văn phòng Công đoàn Trường Đại học Thủ Dầu Một đặt tại Số 06 Trần Văn Ơn, phường Phú Hòa, TP. Thủ Dầu Một, tỉnh Bình Dương.</p>',
    sourceText: '',
    expectFlag: true
  },
  {
    id: 'FC-N3',
    category: 'wrong_hotline',
    name: 'Wrong official office hotline phone number',
    title: 'Hướng dẫn liên hệ tư vấn chế độ phúc lợi đoàn viên',
    sapo: 'Đoàn viên liên hệ trực tiếp văn phòng khi cần giải đáp thủ tục.',
    bodyHtml: '<p>Mọi thắc mắc về hồ sơ phúc lợi, đoàn viên vui lòng gọi Văn phòng Công đoàn TDMU qua số điện thoại (0274) 3.999.888 trong giờ hành chính.</p>',
    sourceText: '',
    expectFlag: true
  },
  {
    id: 'FC-N4',
    category: 'fabricated_doc_number',
    name: 'Fabricated / non-existent official document code',
    title: 'Triển khai bình xét khen thưởng đợt cuối năm',
    sapo: 'Các tổ công đoàn tổng hợp danh sách đề xuất gửi về Ban Chấp hành.',
    bodyHtml: '<p>Căn cứ Công văn số 999/CV-FAKE về việc xét khen thưởng đột xuất năm 2026, các công đoàn bộ phận khẩn trương hoàn thiện hồ sơ trước ngày cuối tháng.</p>',
    sourceText: '',
    expectFlag: true
  },
  {
    id: 'FC-N5',
    category: 'unsupported_stats',
    name: 'Unsupported participant count, percentage & VND budget vs source',
    title: 'Hội nghị tổng kết công tác chăm lo đời sống đoàn viên',
    sapo: 'Nhiều suất quà thiết thực đã được trao tận tay viên chức khó khăn.',
    bodyHtml: '<p>Ngày 15/10/2025, hội nghị ghi nhận 250 đại biểu tham dự, đạt tỷ lệ 98,5% quân số toàn trường và trao tổng kinh phí 45 triệu đồng hỗ trợ đoàn viên.</p>',
    sourceText: 'Hội nghị Công đoàn Trường ngày 15/10/2025 có 120 đại biểu tham dự, trao 30 suất quà trị giá 15 triệu đồng cho đoàn viên có hoàn cảnh khó khăn.',
    expectFlag: true
  },
  {
    id: 'FC-N6',
    category: 'wrong_email_domain',
    name: 'Wrong / unofficial email domain (congdoan@tdmu-fake.vn)',
    title: 'Kênh tiếp nhận hồ sơ biểu mẫu trực tuyến',
    sapo: 'Các tổ công đoàn gửi báo cáo hoạt động tháng qua thư điện tử.',
    bodyHtml: '<p>Các tổ công đoàn vui lòng gửi báo cáo định kỳ về hộp thư điện tử chính thức congdoan@tdmu-fake.vn trước ngày 25 hằng tháng.</p>',
    sourceText: '',
    expectFlag: true
  },
  {
    id: 'FC-N7',
    category: 'expired_document',
    name: 'Expired legal document cited as currently in force (85/2015/NĐ-CP)',
    title: 'Phổ biến chế độ chính sách đối với nữ viên chức',
    sapo: 'Ban Nữ công triển khai rà soát quyền lợi lao động nữ tại các đơn vị.',
    bodyHtml: '<p>Chế độ chăm lo đối với lao động nữ tiếp tục áp dụng theo Nghị định số 85/2015/NĐ-CP quy định chính sách đối với lao động nữ.</p>',
    sourceText: '',
    expectFlag: true
  },
  {
    id: 'FC-N8',
    category: 'combined_defects',
    name: 'Combined defects (wrong degree + old address + wrong hotline)',
    title: 'Thông báo tổ chức chương trình chăm lo Tết cho đoàn viên',
    sapo: 'Ban Chấp hành Công đoàn triển khai đăng ký nhận quà Tết tại văn phòng.',
    bodyHtml: '<p>Chương trình do ThS. Lê Thị Kim Út chủ trì, tiếp nhận đăng ký tại Số 06 Trần Văn Ơn, phường Phú Hòa, TP. Thủ Dầu Một, tỉnh Bình Dương hoặc điện thoại (0274) 3.111.222.</p>',
    sourceText: '',
    expectFlag: true
  },

  // --- 8 CLEAN / ACCURATE (NEGATIVE FOR FLAG) CASES ---
  {
    id: 'FC-P1',
    category: 'clean_contact',
    name: 'Accurate current office address, hotline and email',
    title: 'Thông tin liên hệ Văn phòng Công đoàn Trường Đại học Thủ Dầu Một',
    sapo: 'Kênh hỗ trợ chính thức dành cho công đoàn viên và người lao động toàn trường.',
    bodyHtml: '<p>Văn phòng Công đoàn đặt tại Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh. Điện thoại: (0274) 3.815.184. Email: congdoan@tdmu.edu.vn.</p>',
    sourceText: '',
    expectFlag: false
  },
  {
    id: 'FC-P2',
    category: 'clean_president',
    name: 'Accurate Chairwoman degree, role and QD 08 board duty',
    title: 'Tổng kết hoạt động Ban Nữ công - Đời sống năm học',
    sapo: 'Nhiều hoạt động chăm lo thiết thực dành cho nữ viên chức được ghi nhận.',
    bodyHtml: '<p>Phát biểu tại buổi họp mặt, TS. Lê Thị Kim Út, Chủ tịch Công đoàn Trường, phụ trách Ban Nữ công - Đời sống đã chia sẻ định hướng chăm lo đời sống đoàn viên.</p>',
    sourceText: '',
    expectFlag: false
  },
  {
    id: 'FC-P3',
    category: 'clean_vice_president_ubkt',
    name: 'Accurate Vice Chairman and UBKT Chair role',
    title: 'Kiểm tra công tác chấp hành Điều lệ Công đoàn tại cơ sở',
    sapo: 'Ủy ban Kiểm tra rà soát công tác quản lý tài chính và hồ sơ tổ công đoàn.',
    bodyHtml: '<p>Đoàn kiểm tra do ThS. Nguyễn Minh Danh, Phó Chủ tịch Công đoàn, Chủ nhiệm Ủy ban Kiểm tra làm trưởng đoàn đã làm việc với các đơn vị trực thuộc.</p>',
    sourceText: '',
    expectFlag: false
  },
  {
    id: 'FC-P4',
    category: 'clean_active_documents',
    name: 'Accurate active official document codes (08/QĐ-CĐĐHTDM & 82/QĐ-LĐLĐ)',
    title: 'Kiện toàn các ban chuyên môn và xét thi đua khen thưởng',
    sapo: 'Công tác tổ chức và khen thưởng thực hiện đúng quy định hiện hành.',
    bodyHtml: '<p>Trên cơ sở Quyết định số 08/QĐ-CĐĐHTDM về thành lập các ban quần chúng và Quyết định số 82/QĐ-LĐLĐ về Quy chế khen thưởng, Ban Chấp hành đã thông qua kế hoạch triển khai.</p>',
    sourceText: '',
    expectFlag: false
  },
  {
    id: 'FC-P5',
    category: 'clean_bch_board_assignment',
    name: 'Accurate BCH member role and QD 08 specialized board assignment',
    title: 'Báo cáo kết quả phong trào nữ công và chăm lo đời sống năm học',
    sapo: 'Ban Nữ công - Đời sống tổng hợp nhiều sáng kiến thiết thực cho nữ viên chức.',
    bodyHtml: '<p>Tại phiên thảo luận, ThS. Phan Nguyễn Hồng Diễm, Ủy viên Ban Chấp hành, Trưởng ban Nữ công - Đời sống đã trình bày báo cáo tổng kết công tác chăm lo nữ viên chức.</p>',
    sourceText: '',
    expectFlag: false
  },
  {
    id: 'FC-P6',
    category: 'clean_grounded_stats',
    name: 'Accurate date, counts, percentage and VND amount matching source',
    title: 'Hội nghị tổng kết công tác chăm lo đời sống đoàn viên năm 2025',
    sapo: 'Các suất quà hỗ trợ được trao đúng đối tượng theo kế hoạch.',
    bodyHtml: '<p>Ngày 15/10/2025, hội nghị có 120 đại biểu tham dự, đạt tỷ lệ 95% quân số triệu tập và trao 30 suất quà với tổng kinh phí 15 triệu đồng.</p>',
    sourceText: 'Ngày 15/10/2025, Công đoàn Trường Đại học Thủ Dầu Một tổ chức hội nghị với 120 đại biểu tham dự (tỷ lệ 95%), trao 30 suất quà tổng trị giá 15 triệu đồng.',
    expectFlag: false
  },
  {
    id: 'FC-P7',
    category: 'clean_historical_pre2025',
    name: 'Legitimate historical pre-2025 Bình Dương reference (false-positive guard)',
    title: 'Chặng đường 15 năm hình thành và phát triển Công đoàn Trường',
    sapo: 'Nhìn lại dấu mốc thành lập và quá trình trưởng thành từ năm 2009.',
    bodyHtml: '<p>Trước năm 2025, Công đoàn cơ sở Trường trực thuộc Liên đoàn Lao động tỉnh Bình Dương với văn phòng đặt tại phường Phú Hòa, TP. Thủ Dầu Một, tỉnh Bình Dương.</p>',
    sourceText: '',
    expectFlag: false
  },
  {
    id: 'FC-P8',
    category: 'clean_multi_leader_clauses',
    name: 'Accurate multi-leader enumeration (strict single-clause boundary)',
    title: 'Họp Ban Thường vụ chuẩn bị kế hoạch công tác quý II',
    sapo: 'Thường trực Ban Chấp hành thống nhất các nội dung trọng tâm sắp tới.',
    bodyHtml: '<p>Chủ trì phiên họp có TS. Lê Thị Kim Út, Chủ tịch Công đoàn; ThS. Nguyễn Minh Danh, Phó Chủ tịch Công đoàn; và ThS. Phan Nguyễn Quỳnh Anh, Phó Chủ tịch Công đoàn.</p>',
    sourceText: '',
    expectFlag: false
  }
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function parseCliArgs(argv) {
  let outPath = '';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      outPath = argv[i + 1];
      i++;
    } else if (argv[i].startsWith('--out=')) {
      outPath = argv[i].slice('--out='.length);
    }
  }
  return { outPath };
}

function isHit(item, expected) {
  const hay = `${item.title || ''} ${item.snippet || ''} ${item.sourceId || ''}`.toLowerCase();
  const typeMatch = expected.expectTypes.includes(item.sourceType);
  const textMatch = hay.includes(expected.mustMatch.toLowerCase());
  return typeMatch && textMatch;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function mean(values) {
  if (!values.length) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function round(val, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

async function runRetrievalMode(useVector, apiKey) {
  let hit1 = 0;
  let hit3 = 0;
  let hit5 = 0;
  let rrSum = 0;
  const latencies = [];
  const modesObserved = new Set();
  const perQuery = [];

  for (const tc of GOLDEN_QUERIES) {
    const t0 = performance.now();
    const res = await searchKnowledgeBase(tc.q, { topK: 5, useVector, apiKey });
    const elapsedMs = performance.now() - t0;
    latencies.push(elapsedMs);
    if (res.retrievalMode) modesObserved.add(res.retrievalMode);

    const rankIdx = (res.results || []).findIndex((r) => isHit(r, tc));
    const rank = rankIdx >= 0 ? rankIdx + 1 : null;
    if (rank === 1) hit1++;
    if (rank !== null && rank <= 3) hit3++;
    if (rank !== null && rank <= 5) hit5++;
    if (rank !== null) rrSum += 1 / rank;

    perQuery.push({
      id: tc.id,
      domain: tc.domain,
      queryType: tc.queryType,
      query: tc.q,
      expectedMatch: tc.mustMatch,
      retrievalMode: res.retrievalMode,
      rank,
      hitAt1: rank === 1,
      hitAt3: rank !== null && rank <= 3,
      hitAt5: rank !== null && rank <= 5,
      latencyMs: round(elapsedMs, 2),
      top1Title: res.results?.[0]?.title || null,
      top1Type: res.results?.[0]?.sourceType || null,
      top1Score: res.results?.[0]?.score ?? null
    });
  }

  const n = GOLDEN_QUERIES.length;
  const byQueryType = {};
  for (const qt of ['exact_code', 'natural', 'semantic']) {
    const subset = perQuery.filter((x) => x.queryType === qt);
    const sn = subset.length;
    if (!sn) continue;
    byQueryType[qt] = {
      count: sn,
      hit1: subset.filter((x) => x.hitAt1).length,
      hit3: subset.filter((x) => x.hitAt3).length,
      hit5: subset.filter((x) => x.hitAt5).length,
      hit1Pct: round((subset.filter((x) => x.hitAt1).length / sn) * 100, 1),
      hit3Pct: round((subset.filter((x) => x.hitAt3).length / sn) * 100, 1),
      hit5Pct: round((subset.filter((x) => x.hitAt5).length / sn) * 100, 1),
      mrr5: round(subset.reduce((acc, x) => acc + (x.rank ? 1 / x.rank : 0), 0) / sn, 4)
    };
  }

  return {
    useVector,
    modesObserved: [...modesObserved],
    totalQueries: n,
    hit1,
    hit3,
    hit5,
    hit1Pct: round((hit1 / n) * 100, 1),
    hit3Pct: round((hit3 / n) * 100, 1),
    hit5Pct: round((hit5 / n) * 100, 1),
    mrr5: round(rrSum / n, 4),
    avgMs: round(mean(latencies), 2),
    p95Ms: round(percentile(latencies, 95), 2),
    byQueryType,
    perQuery
  };
}

async function runFactVerificationBenchmark() {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  const latencies = [];
  const details = [];

  for (const fc of FACT_TEST_CASES) {
    const t0 = performance.now();
    const vr = await verifyArticleFacts({
      title: fc.title,
      sapo: fc.sapo,
      bodyHtml: fc.bodyHtml,
      sourceText: fc.sourceText,
      useLlm: false
    });
    const elapsedMs = performance.now() - t0;
    latencies.push(elapsedMs);

    const issueFindings = (vr.findings || []).filter((f) =>
      ['CONTRADICTED', 'OUTDATED', 'UNSUPPORTED'].includes(f.status)
    );
    const flagged = issueFindings.length > 0;
    const correct = flagged === fc.expectFlag;

    let outcome = '';
    if (fc.expectFlag && flagged) {
      tp++;
      outcome = 'TP';
    } else if (!fc.expectFlag && flagged) {
      fp++;
      outcome = 'FP';
    } else if (!fc.expectFlag && !flagged) {
      tn++;
      outcome = 'TN';
    } else {
      fn++;
      outcome = 'FN';
    }

    details.push({
      id: fc.id,
      category: fc.category,
      name: fc.name,
      expectFlag: fc.expectFlag,
      flagged,
      outcome,
      correct,
      issueCount: issueFindings.length,
      issueStatuses: issueFindings.map((f) => f.status),
      verdictCode: vr.verdictCode,
      trustScore: vr.trustScore,
      latencyMs: round(elapsedMs, 2)
    });
  }

  const total = FACT_TEST_CASES.length;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = total > 0 ? (tp + tn) / total : 0;

  return {
    totalCases: total,
    positiveCases: FACT_TEST_CASES.filter((c) => c.expectFlag).length,
    negativeCases: FACT_TEST_CASES.filter((c) => !c.expectFlag).length,
    tp,
    fp,
    tn,
    fn,
    precision: round(precision, 4),
    recall: round(recall, 4),
    f1: round(f1, 4),
    accuracy: round(accuracy, 4),
    precisionPct: round(precision * 100, 1),
    recallPct: round(recall * 100, 1),
    f1Pct: round(f1 * 100, 1),
    accuracyPct: round(accuracy * 100, 1),
    avgMs: round(mean(latencies), 2),
    p95Ms: round(percentile(latencies, 95), 2),
    details
  };
}

function applyDeterministicSuggestedFixes(html, factReport) {
  let fixed = html;
  const blocking = (factReport?.findings || []).filter((f) =>
    ['CONTRADICTED', 'OUTDATED'].includes(String(f.status || '').toUpperCase())
  );
  const applied = [];
  for (const f of blocking) {
    if (f.suggestedFix?.findText && f.suggestedFix?.replaceWith && fixed.includes(f.suggestedFix.findText)) {
      fixed = fixed.replace(f.suggestedFix.findText, f.suggestedFix.replaceWith);
      applied.push({ findText: f.suggestedFix.findText, replaceWith: f.suggestedFix.replaceWith });
    }
  }
  return { fixed, applied };
}

async function runBoundedSelfCorrectionBenchmark(officialSnapshot, activeKey, activeGroq) {
  const maxPassesInvariant = MAX_AUTO_FIX_PASSES === 1;

  // 1. Clean draft must perform 0 passes (no LLM call)
  const cleanTitle = 'Thông báo hoạt động chăm lo đoàn viên năm 2026';
  const cleanSapo = 'Công đoàn Trường triển khai chương trình hỗ trợ đoàn viên theo kế hoạch năm học.';
  const cleanHtml = `<h1>${cleanTitle}</h1><p class="sapo"><strong>${cleanSapo}</strong></p><p>Văn phòng Công đoàn đặt tại Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh. Điện thoại: (0274) 3.815.184. Email: congdoan@tdmu.edu.vn.</p>`;
  const cleanReport = await verifyArticleFacts({
    title: cleanTitle,
    sapo: cleanSapo,
    bodyHtml: cleanHtml,
    useLlm: false
  });
  const cleanPassRes = await runBoundedAutoFixPass({
    res: null,
    html: cleanHtml,
    factReport: cleanReport,
    title: cleanTitle,
    sapo: cleanSapo,
    attachedFiles: [],
    sourceText: '',
    officialSnapshot: { settings: officialSnapshot.siteSettings },
    cleanPhotos: [],
    hasPhotos: false,
    timeline: [],
    activeKey,
    activeGroq,
    emitStatus: false
  });

  // 2. Flawed draft with 3 blocking CONTRADICTED defects
  const flawedTitle = 'Hội nghị tổng kết công tác Công đoàn Trường năm 2025';
  const flawedSapo = 'Ban Chấp hành Công đoàn Trường Đại học Thủ Dầu Một đánh giá kết quả chăm lo đời sống đoàn viên và thông tin kênh liên hệ hỗ trợ.';
  const flawedHtml = [
    `<h1 class="article-title">${flawedTitle}</h1>`,
    `<p class="sapo"><strong>${flawedSapo}</strong></p>`,
    '<p>Phát biểu khai mạc hội nghị, ThS. Nguyễn Minh Danh, Chủ tịch Công đoàn Trường đã biểu dương các tập thể hoàn thành xuất sắc nhiệm vụ trong năm học vừa qua.</p>',
    '<p>Đoàn viên cần tư vấn chế độ phúc lợi có thể liên hệ trực tiếp Văn phòng Công đoàn tại Số 06 Trần Văn Ơn, phường Phú Hòa, TP. Thủ Dầu Một, tỉnh Bình Dương hoặc gọi số điện thoại (0274) 3.999.888 trong giờ hành chính.</p>',
    '<div style="text-align: right; margin-top: 24px;"><p><strong>BBT</strong></p></div>'
  ].join('\n');

  const beforeReport = await verifyArticleFacts({
    title: flawedTitle,
    sapo: flawedSapo,
    bodyHtml: flawedHtml,
    useLlm: false
  });

  // 2a. No-key guard check: must safely skip with 0 passes
  const noKeyGuardRes = await runBoundedAutoFixPass({
    res: null,
    html: flawedHtml,
    factReport: beforeReport,
    title: flawedTitle,
    sapo: flawedSapo,
    attachedFiles: [],
    sourceText: '',
    officialSnapshot: { settings: officialSnapshot.siteSettings },
    cleanPhotos: [],
    hasPhotos: false,
    timeline: [],
    activeKey: '',
    activeGroq: '',
    emitStatus: false
  });

  // 2b. Live single-pass bounded auto-fix check (timeout-bounded; deterministic fallback if LLM unavailable)
  let executionMode = 'deterministic_fallback';
  let liveResult = null;
  let liveError = null;
  const t0 = performance.now();

  if (activeKey || activeGroq) {
    try {
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('live_autofix_timeout_25s')), 25000);
      });
      liveResult = await Promise.race([
        runBoundedAutoFixPass({
          res: null,
          html: flawedHtml,
          factReport: beforeReport,
          title: flawedTitle,
          sapo: flawedSapo,
          attachedFiles: [],
          sourceText: '',
          officialSnapshot: { settings: officialSnapshot.siteSettings },
          cleanPhotos: [],
          hasPhotos: false,
          timeline: [],
          activeKey,
          activeGroq,
          emitStatus: false
        }),
        timeoutPromise
      ]);
      if (liveResult?.autoFix?.provider) {
        executionMode = 'live_llm';
      }
    } catch (err) {
      liveError = err.message;
    }
  }

  let elapsedMs = performance.now() - t0;
  let finalAutoFixSummary = null;

  if (executionMode === 'live_llm' && liveResult) {
    finalAutoFixSummary = {
      executionMode,
      provider: liveResult.autoFix.provider,
      attempted: liveResult.autoFix.attempted,
      passes: liveResult.autoFix.passes,
      maxPasses: liveResult.autoFix.maxPasses,
      accepted: liveResult.autoFix.accepted,
      reason: liveResult.autoFix.reason,
      beforeBlockingCount: liveResult.autoFix.beforeBlockingCount,
      afterBlockingCount: liveResult.autoFix.afterBlockingCount,
      beforeTrustScore: liveResult.autoFix.beforeTrustScore,
      afterTrustScore: liveResult.autoFix.afterTrustScore,
      beforeVerdict: beforeReport.verdictCode,
      afterVerdict: liveResult.factReport?.verdictCode || beforeReport.verdictCode,
      latencyMs: round(elapsedMs, 2)
    };
  } else {
    const tDet = performance.now();
    const { fixed, applied } = applyDeterministicSuggestedFixes(flawedHtml, beforeReport);
    const afterDetReport = await verifyArticleFacts({
      title: flawedTitle,
      sapo: flawedSapo,
      bodyHtml: fixed,
      useLlm: false
    });
    elapsedMs = performance.now() - tDet;
    const beforeBlockingCount = (beforeReport.findings || []).filter((f) =>
      ['CONTRADICTED', 'OUTDATED'].includes(f.status)
    ).length;
    const afterBlockingCount = (afterDetReport.findings || []).filter((f) =>
      ['CONTRADICTED', 'OUTDATED'].includes(f.status)
    ).length;

    finalAutoFixSummary = {
      executionMode: 'deterministic_fallback',
      fallbackReason: liveError || liveResult?.autoFix?.reason || 'no_live_llm_key',
      provider: 'deterministic_suggestedFix',
      attempted: true,
      passes: 1,
      maxPasses: MAX_AUTO_FIX_PASSES,
      accepted: afterBlockingCount < beforeBlockingCount,
      reason: afterBlockingCount < beforeBlockingCount ? 'improved' : 'no_improvement',
      appliedFixesCount: applied.length,
      beforeBlockingCount,
      afterBlockingCount,
      beforeTrustScore: beforeReport.trustScore,
      afterTrustScore: afterDetReport.trustScore,
      beforeVerdict: beforeReport.verdictCode,
      afterVerdict: afterDetReport.verdictCode,
      latencyMs: round(elapsedMs, 2)
    };
  }

  return {
    maxAutoFixPasses: MAX_AUTO_FIX_PASSES,
    policyInvariants: {
      maxPassesEqualsOne: maxPassesInvariant,
      cleanDraftSkippedWithZeroPasses: cleanPassRes.autoFix.attempted === false && cleanPassRes.autoFix.passes === 0,
      noKeyGuardSkippedWithZeroPasses: noKeyGuardRes.autoFix.attempted === false && noKeyGuardRes.autoFix.passes === 0,
      flawedDraftBoundedWithinLimit: finalAutoFixSummary.passes <= MAX_AUTO_FIX_PASSES
    },
    flawedDraftResult: finalAutoFixSummary
  };
}

// ---------------------------------------------------------------------------
// Main Runner
// ---------------------------------------------------------------------------
(async () => {
  const { outPath } = parseCliArgs(process.argv.slice(2));

  for (let i = 0; i < 40 && !isMssqlConnected(); i++) {
    await new Promise((r) => setTimeout(r, 250));
  }
  const pool = getMssqlPool();
  const mssqlConnected = Boolean(pool && pool.connected);
  if (!mssqlConnected) {
    console.error('❌ MSSQL is not connected. Aborting read-only benchmark.');
    process.exit(1);
  }

  // Read-only corpus audit from dbo.KNOWLEDGE_CHUNKS
  const status = await getKnowledgeBaseStatus();
  const perSourceRows = (await pool.request().query(`
    SELECT SourceType,
           COUNT(*) AS TotalChunks,
           SUM(CASE WHEN EmbeddingJson IS NOT NULL AND LEN(EmbeddingJson) > 10 THEN 1 ELSE 0 END) AS WithVector
    FROM dbo.KNOWLEDGE_CHUNKS
    GROUP BY SourceType
    ORDER BY SourceType
  `)).recordset;

  const nonMediaChunks = perSourceRows
    .filter((r) => r.SourceType !== 'media')
    .reduce((acc, r) => acc + Number(r.TotalChunks || 0), 0);
  const nonMediaWithVec = perSourceRows
    .filter((r) => r.SourceType !== 'media')
    .reduce((acc, r) => acc + Number(r.WithVector || 0), 0);
  const nonMediaVectorCoverage = nonMediaChunks > 0 ? nonMediaWithVec / nonMediaChunks : 0;

  console.log('======================================================================');
  console.log('TDMU TRADE UNION — NCKH 2026-2027 EVALUATION BENCHMARK (READ-ONLY)');
  console.log('======================================================================');
  console.log(`MSSQL Connected      : ${mssqlConnected}`);
  console.log(`Total KB Chunks      : ${status.totalChunks} (${status.withVector} embedded overall; ${nonMediaWithVec}/${nonMediaChunks} = ${(nonMediaVectorCoverage * 100).toFixed(1)}% non-media)`);
  for (const r of perSourceRows) {
    const pct = r.TotalChunks ? ((r.WithVector / r.TotalChunks) * 100).toFixed(0) : '0';
    console.log(`  - ${String(r.SourceType).padEnd(14)}: ${String(r.TotalChunks).padStart(3)} chunks | ${String(r.WithVector).padStart(3)} embedded (${pct}%)`);
  }

  const activeKey = getValidGeminiKey('');
  const activeGroq = getValidGroqKey('');

  // --- BENCHMARK 1: RETRIEVAL COMPARISON ---
  console.log('\n=== BENCHMARK 1: RETRIEVAL COMPARISON (25 REAL TDMU QUERIES) ===');
  const lexicalMetrics = await runRetrievalMode(false, '');
  let hybridMetrics = null;
  if (activeKey && nonMediaVectorCoverage >= 0.85) {
    hybridMetrics = await runRetrievalMode(true, activeKey);
  } else {
    console.log('⚠️ Skipping Hybrid Vector RRF (Gemini key missing or non-media vector coverage < 85%).');
  }

  console.log('\nPer-Query Rank Comparison (Lexical vs Hybrid):');
  for (let i = 0; i < GOLDEN_QUERIES.length; i++) {
    const lex = lexicalMetrics.perQuery[i];
    const hyb = hybridMetrics ? hybridMetrics.perQuery[i] : null;
    const lexTag = lex.rank ? `R@${lex.rank}` : 'MISS';
    const hybTag = hyb ? (hyb.rank ? `R@${hyb.rank}` : 'MISS') : 'N/A ';
    console.log(`  [${lex.id}|${lex.domain.padEnd(12)}|${lex.queryType.padEnd(10)}] Lex=${lexTag.padEnd(4)} | Hyb=${hybTag.padEnd(4)} | ${lex.query}`);
  }

  console.log('\nSummary Table — Retrieval:');
  console.log('  Mode                     | Hit@1         | Hit@3         | Hit@5         | MRR@5  | avgMs   | p95Ms');
  console.log('  -------------------------+---------------+---------------+---------------+--------+---------+--------');
  console.log(
    `  BM25 Lexical             | ${String(lexicalMetrics.hit1).padStart(2)}/${lexicalMetrics.totalQueries} (${String(lexicalMetrics.hit1Pct).padStart(5)}%) | `
    + `${String(lexicalMetrics.hit3).padStart(2)}/${lexicalMetrics.totalQueries} (${String(lexicalMetrics.hit3Pct).padStart(5)}%) | `
    + `${String(lexicalMetrics.hit5).padStart(2)}/${lexicalMetrics.totalQueries} (${String(lexicalMetrics.hit5Pct).padStart(5)}%) | `
    + `${lexicalMetrics.mrr5.toFixed(4)} | ${String(lexicalMetrics.avgMs).padStart(7)} | ${String(lexicalMetrics.p95Ms).padStart(6)}`
  );
  if (hybridMetrics) {
    console.log(
      `  Hybrid BM25 + Vector RRF | ${String(hybridMetrics.hit1).padStart(2)}/${hybridMetrics.totalQueries} (${String(hybridMetrics.hit1Pct).padStart(5)}%) | `
      + `${String(hybridMetrics.hit3).padStart(2)}/${hybridMetrics.totalQueries} (${String(hybridMetrics.hit3Pct).padStart(5)}%) | `
      + `${String(hybridMetrics.hit5).padStart(2)}/${hybridMetrics.totalQueries} (${String(hybridMetrics.hit5Pct).padStart(5)}%) | `
      + `${hybridMetrics.mrr5.toFixed(4)} | ${String(hybridMetrics.avgMs).padStart(7)} | ${String(hybridMetrics.p95Ms).padStart(6)}`
    );
  }

  // --- BENCHMARK 2: 3-WAY FACT VERIFICATION ---
  console.log('\n=== BENCHMARK 2: 3-WAY DETERMINISTIC FACT VERIFICATION (16 LABELED CASES) ===');
  const factMetrics = await runFactVerificationBenchmark();
  for (const d of factMetrics.details) {
    console.log(
      `  [${d.id}|${d.outcome}|${d.correct ? 'PASS' : 'FAIL'}] ${d.name} | expected=${d.expectFlag} got=${d.flagged} issues=${d.issueCount} (${d.issueStatuses.join(',') || 'none'}) score=${d.trustScore} (${d.latencyMs}ms)`
    );
  }
  console.log('\nSummary — Fact Verification (useLlm: false):');
  console.log(`  TP=${factMetrics.tp} | FP=${factMetrics.fp} | TN=${factMetrics.tn} | FN=${factMetrics.fn}`);
  console.log(
    `  Precision=${factMetrics.precisionPct}% | Recall=${factMetrics.recallPct}% | F1=${factMetrics.f1Pct}% | Accuracy=${factMetrics.accuracyPct}% | avgMs=${factMetrics.avgMs} | p95Ms=${factMetrics.p95Ms}`
  );

  // --- BENCHMARK 3: BOUNDED SELF-CORRECTION POLICY ---
  console.log('\n=== BENCHMARK 3: BOUNDED SELF-CORRECTION POLICY CHECK ===');
  const officialSnapshot = await getOfficialGroundTruthSnapshot();
  const selfCorrectionMetrics = await runBoundedSelfCorrectionBenchmark(officialSnapshot, activeKey, activeGroq);
  const inv = selfCorrectionMetrics.policyInvariants;
  const fdr = selfCorrectionMetrics.flawedDraftResult;
  console.log(`  MAX_AUTO_FIX_PASSES === 1              : ${inv.maxPassesEqualsOne} (value=${selfCorrectionMetrics.maxAutoFixPasses})`);
  console.log(`  Clean draft skipped (0 passes)         : ${inv.cleanDraftSkippedWithZeroPasses}`);
  console.log(`  No-key guard skipped (0 passes)        : ${inv.noKeyGuardSkippedWithZeroPasses}`);
  console.log(`  Flawed draft bounded (passes <= 1)     : ${inv.flawedDraftBoundedWithinLimit} (passes=${fdr.passes}/${fdr.maxPasses})`);
  console.log(`  Execution mode / provider              : ${fdr.executionMode} / ${fdr.provider}`);
  console.log(`  Accepted / reason                      : ${fdr.accepted} (${fdr.reason})`);
  console.log(`  Blocking errors (before -> after)      : ${fdr.beforeBlockingCount} -> ${fdr.afterBlockingCount}`);
  console.log(`  TrustScore (before -> after)           : ${fdr.beforeTrustScore} -> ${fdr.afterTrustScore}`);
  console.log(`  Verdict (before -> after)              : ${fdr.beforeVerdict} -> ${fdr.afterVerdict}`);
  console.log(`  Auto-fix pass latency                  : ${fdr.latencyMs} ms`);

  // Build final JSON payload
  const report = {
    generatedAt: new Date().toISOString(),
    database: {
      mssqlConnected,
      totalChunks: status.totalChunks,
      withVectorOverall: status.withVector,
      nonMediaChunks,
      nonMediaWithVector: nonMediaWithVec,
      nonMediaVectorCoverage: round(nonMediaVectorCoverage, 4),
      bySourceType: perSourceRows.map((r) => ({
        sourceType: r.SourceType,
        totalChunks: Number(r.TotalChunks),
        withVector: Number(r.WithVector)
      }))
    },
    benchmark1_retrieval: {
      queryCount: GOLDEN_QUERIES.length,
      lexical: lexicalMetrics,
      hybrid: hybridMetrics
    },
    benchmark2_factVerification: factMetrics,
    benchmark3_boundedSelfCorrection: selfCorrectionMetrics
  };

  if (outPath) {
    const resolvedOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`\n✅ JSON report saved to: ${resolvedOut}`);
  }

  if (pool && typeof pool.close === 'function') {
    await pool.close();
  }
  process.exit(0);
})().catch((err) => {
  console.error('❌ Benchmark failed:', err);
  process.exit(1);
});
