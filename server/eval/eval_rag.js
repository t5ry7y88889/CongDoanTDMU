/**
 * Golden RAG & Fact-Verification Evaluation Benchmark for TDMU Trade Union Portal.
 * Usage: node server/eval/eval_rag.js
 * Reports real Hit@1, Hit@3, MRR across 20 domain queries + deterministic Fact-Check recall.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const { initMssqlPool } = require('../repositories/connection');
const { searchKnowledgeBase, getKnowledgeBaseStatus } = require('../services/knowledgeBase.service');
const { verifyArticleFacts } = require('../services/factVerification.service');

const GOLDEN_QUERIES = [
  { q: 'Chủ tịch Công đoàn Trường ĐH Thủ Dầu Một là ai', expectTypes: ['org_leader'], mustMatch: 'Lê Thị Kim Út' },
  { q: 'Phó Chủ tịch Công đoàn phụ trách UBKT', expectTypes: ['org_leader'], mustMatch: 'Nguyễn Minh Danh' },
  { q: 'địa chỉ văn phòng công đoàn TDMU', expectTypes: ['site_setting'], mustMatch: 'Trần Văn Ơn' },
  { q: 'số điện thoại đường dây nóng công đoàn', expectTypes: ['site_setting'], mustMatch: '3.815.184' },
  { q: 'email liên hệ chính thức công đoàn', expectTypes: ['site_setting'], mustMatch: 'congdoan@tdmu.edu.vn' },
  { q: 'đơn xin gia nhập công đoàn BM-01', expectTypes: ['template'], mustMatch: 'BM-01' },
  { q: 'mẫu báo cáo hoạt động tháng 16 tổ BM-02', expectTypes: ['template'], mustMatch: 'BM-02' },
  { q: 'mẫu đơn đề nghị trợ cấp khó khăn ốm đau BM-03', expectTypes: ['template', 'welfare'], mustMatch: 'Trợ' },
  { q: 'tờ trình khen thưởng đoàn viên tiêu biểu BM-04', expectTypes: ['template'], mustMatch: 'BM-04' },
  { q: 'giấy đề nghị vay vốn quỹ trợ vốn CEP BM-05', expectTypes: ['template', 'welfare'], mustMatch: 'CEP' },
  { q: 'khám sức khỏe định kỳ tầm soát bệnh nghề nghiệp 2026', expectTypes: ['welfare'], mustMatch: '14/KH-CĐCS' },
  { q: 'quy định chế độ chăm lo lễ tết 28/QĐ-CĐCS', expectTypes: ['welfare'], mustMatch: '28/QĐ-CĐCS' },
  { q: 'chính sách nữ công thai sản khuyến học 18/QĐ-CĐCS', expectTypes: ['welfare'], mustMatch: '18/QĐ-CĐCS' },
  { q: 'hướng dẫn vay vốn ưu đãi CEP 05/HD-CĐCS', expectTypes: ['welfare'], mustMatch: '05/HD-CĐCS' },
  { q: 'Luật Công đoàn 12/2012/QH13', expectTypes: ['document'], mustMatch: '12/2012/QH13' },
  { q: 'Quy chế khen thưởng công đoàn 82/QĐ-LĐLĐ', expectTypes: ['document'], mustMatch: '82/QĐ-LĐLĐ' },
  { q: 'kế hoạch giải bóng đá truyền thống lần thứ X 25/KH-CĐCS', expectTypes: ['document'], mustMatch: '25/KH-CĐCS' },
  { q: 'vận động ủng hộ đồng bào bão số 3 18/CV-CĐCS', expectTypes: ['document'], mustMatch: '18/CV-CĐCS' },
  { q: 'cuộc thi trực tuyến tìm hiểu nghị quyết TW 8 1630/CV-BTG', expectTypes: ['document'], mustMatch: '1630/CV-BTG' },
  { q: 'tổ công đoàn khoa luật TCD_11', expectTypes: ['org_unit'], mustMatch: 'TCD_11' }
];

const FACT_TEST_CASES = [
  {
    name: 'Old address Binh Duong',
    html: '<p>Văn phòng Công đoàn đặt tại Số 06 Trần Văn Ơn, phường Phú Hòa, TP. Thủ Dầu Một, tỉnh Bình Dương.</p>',
    expectFlag: true
  },
  {
    name: 'Wrong hotline phone',
    html: '<p>Liên hệ văn phòng Công đoàn qua số điện thoại (0274) 9.999.999 để được hỗ trợ.</p>',
    expectFlag: true
  },
  {
    name: 'Fake document number',
    html: '<p>Căn cứ Công văn số 999/CV-FAKE về việc xét thưởng năm 2026.</p>',
    expectFlag: true
  },
  {
    name: 'Wrong leader title',
    html: '<p>Ông Nguyễn Minh Danh, Chủ tịch Công đoàn Trường phát biểu khai mạc hội nghị.</p>',
    expectFlag: true
  },
  {
    name: 'Clean official paragraph',
    html: '<p>Văn phòng Công đoàn đặt tại Lầu 1, Dãy A, Cổng 1, Số 06, Trần Văn Ơn, Phường Phú Lợi, TP Hồ Chí Minh. Điện thoại: (0274) 3.815.184. Email: congdoan@tdmu.edu.vn.</p>',
    expectFlag: false
  }
];

function isHit(item, expected) {
  const hay = `${item.title} ${item.snippet} ${item.sourceId}`.toLowerCase();
  const typeMatch = expected.expectTypes.includes(item.sourceType);
  const textMatch = hay.includes(expected.mustMatch.toLowerCase());
  return typeMatch && textMatch;
}

(async () => {
  if (typeof initMssqlPool === 'function') {
    await initMssqlPool();
  }
  // Wait briefly for singleton pool connection from connection.js
  const { getMssqlPool, isMssqlConnected } = require('../repositories/connection');
  for (let i = 0; i < 30 && !isMssqlConnected(); i++) {
    await new Promise((r) => setTimeout(r, 200));
  }
  const pool = getMssqlPool();
  console.log('MSSQL Connected:', Boolean(pool && pool.connected));

  const status = await getKnowledgeBaseStatus();
  console.log(`KB Status: ${status.totalChunks} chunks | ${status.withVector} embedded (${Math.round((status.withVector / Math.max(1, status.totalChunks)) * 100)}%)`);

  let hit1 = 0;
  let hit3 = 0;
  let rrSum = 0;
  let modeUsed = '';

  for (const tc of GOLDEN_QUERIES) {
    const res = await searchKnowledgeBase(tc.q, { topK: 5 });
    modeUsed = res.retrievalMode || modeUsed;
    const rankIdx = res.results.findIndex((r) => isHit(r, tc));
    if (rankIdx === 0) hit1++;
    if (rankIdx >= 0 && rankIdx < 3) hit3++;
    if (rankIdx >= 0) rrSum += 1 / (rankIdx + 1);
    const mark = rankIdx === 0 ? 'HIT@1' : rankIdx >= 0 && rankIdx < 3 ? `HIT@${rankIdx + 1}` : rankIdx >= 0 ? `RANK@${rankIdx + 1}` : 'MISS ';
    console.log(`[${mark}] ${tc.q} -> top1: ${res.results[0]?.title?.slice(0, 55) || 'NONE'}`);
  }

  const n = GOLDEN_QUERIES.length;
  console.log('\n=== RAG RETRIEVAL METRICS ===');
  console.log(`Mode   : ${modeUsed}`);
  console.log(`Hit@1  : ${hit1}/${n} (${((hit1 / n) * 100).toFixed(1)}%)`);
  console.log(`Hit@3  : ${hit3}/${n} (${((hit3 / n) * 100).toFixed(1)}%)`);
  console.log(`MRR@5  : ${(rrSum / n).toFixed(4)}`);

  console.log('\n=== FACT VERIFICATION BENCHMARK ===');
  let fcCorrect = 0;
  for (const fc of FACT_TEST_CASES) {
    const vr = await verifyArticleFacts({ title: 'Kiểm thử', sapo: '', bodyHtml: fc.html, useLlm: false });
    const issueCount = (vr.findings || []).filter((f) => ['CONTRADICTED', 'OUTDATED', 'UNSUPPORTED'].includes(f.status)).length;
    const flagged = issueCount > 0;
    const ok = flagged === fc.expectFlag;
    if (ok) fcCorrect++;
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${fc.name} | expectedFlag=${fc.expectFlag} | gotIssues=${issueCount} | score=${vr.trustScore}`);
  }
  console.log(`Fact-Check Accuracy: ${fcCorrect}/${FACT_TEST_CASES.length} (${((fcCorrect / FACT_TEST_CASES.length) * 100).toFixed(1)}%)`);

  if (pool && pool.close) await pool.close();
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
