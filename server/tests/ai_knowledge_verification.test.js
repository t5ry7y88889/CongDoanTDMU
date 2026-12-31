const test = require('node:test');
const assert = require('node:assert/strict');
const { initMssqlConnection, getMssqlPool } = require('../repositories/connection');
const {
  parseHtmlToBlocks,
  applyBlockPatches,
  buildQuoteBoxHtml,
  buildPolicyBoxHtml,
  buildDataTableHtml
} = require('../utils/documentBlocks.util');

let BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const SEED_PASSWORD = process.env.DEFAULT_SEED_PASSWORD || 'Tdmu@2026';
let ephemeralServer = null;

async function loginAs(email) {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: SEED_PASSWORD })
  });
  return { status: r.status, data: await r.json() };
}

test.before(async () => {
  await initMssqlConnection();
  try {
    const probe = await fetch(`${BASE}/api/healthz`);
    const ok = probe.ok;
    await probe.text().catch(() => {});
    if (ok) return;
  } catch {}
  const app = require('../server');
  await new Promise((resolve) => {
    ephemeralServer = app.listen(0, '127.0.0.1', () => {
      const { port } = ephemeralServer.address();
      BASE = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (ephemeralServer) {
    ephemeralServer.closeAllConnections?.();
    await new Promise((resolve) => ephemeralServer.close(resolve));
  }
  try {
    const pool = getMssqlPool?.();
    if (pool && pool.connected) {
      await pool.close();
    }
  } catch {}
});

test('Document Block Parser, Patch Engine & TDMU Design Blocks', () => {
  const longBody = [
    '<h2>Mục I: Mở đầu</h2>',
    '<p>' + 'Nội dung báo chí chi tiết của Công đoàn TDMU. '.repeat(90) + '</p>',
    '<h2>Mục II: Kết quả đạt được</h2>',
    '<p>Đoạn cuối cần sửa chính xác mà không bị cắt cụt ở 3000 ký tự.</p>'
  ].join('\n');

  assert.ok(longBody.length > 3500);
  const blocks = parseHtmlToBlocks(longBody);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[3].blockId, 'B4');

  const quoteHtml = buildQuoteBoxHtml({
    speaker: 'TS. Lê Thị Kim Út',
    role: 'Chủ tịch Công đoàn cơ sở',
    quote: 'Mọi hoạt động đều hướng về quyền lợi thiết thực của đoàn viên.'
  });
  assert.ok(quoteHtml.includes('<blockquote>'));
  assert.equal(quoteHtml.includes('—'), false);

  const policyHtml = buildPolicyBoxHtml({
    title: 'Thông tin đăng ký khám sức khỏe',
    deadline: '30/11/2026',
    target: 'Toàn thể đoàn viên TDMU',
    contact: '(0274) 3.815.184',
    steps: ['Đăng ký tại Tổ Công đoàn', 'Nhận phiếu khám']
  });
  assert.ok(policyHtml.includes('tdmu-policy-box'));

  const tableHtml = buildDataTableHtml({
    caption: 'Bảng phân bổ kinh phí',
    headers: ['Hạng mục', 'Kinh phí'],
    rows: [['Khám sức khỏe', '120.000.000 đ']]
  });
  assert.ok(tableHtml.includes('<table>'));

  const patched = applyBlockPatches(longBody, [
    { op: 'replace', blockId: 'B4', html: '<p>Đoạn cuối đã được cập nhật chính xác theo blockId B4.</p>' },
    { op: 'insert_after', blockId: 'B4', html: quoteHtml },
    { op: 'append', html: policyHtml }
  ]);
  assert.equal(patched.appliedCount, 3);
  assert.ok(patched.nextHtml.includes('cập nhật chính xác theo blockId B4'));
  assert.ok(patched.nextHtml.includes('<blockquote>'));
  assert.ok(patched.nextHtml.includes('tdmu-policy-box'));
});

test('Hybrid RAG Knowledge Base Sync, RBAC & Grounded Search (MSSQL)', async () => {
  const readyRes = await fetch(`${BASE}/api/readyz`);
  await readyRes.text().catch(() => {});
  const isLiveMssql = readyRes.status === 200;
  if (!isLiveMssql) {
    if (process.env.REQUIRE_MSSQL === '1') {
      assert.equal(readyRes.status, 200, 'Expected live MSSQL /api/readyz 200 when REQUIRE_MSSQL=1');
    } else {
      assert.equal(readyRes.status, 503, 'Expected /api/readyz 200 (live MSSQL) or 503 (JSON fallback)');
    }
  }

  const contrib = await loginAs('contributor@tdmu.edu.vn');
  assert.equal(contrib.status, 200);
  const forbiddenReindex = await fetch(`${BASE}/api/ai/knowledge/reindex`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contrib.data.token}` },
    body: JSON.stringify({ withEmbeddings: false })
  });
  assert.equal(forbiddenReindex.status, 403);
  await forbiddenReindex.text().catch(() => {});

  const admin = await loginAs('admin@tdmu.edu.vn');
  assert.equal(admin.status, 200);
  const authH = { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}` };

  const syncRes = await fetch(`${BASE}/api/ai/knowledge/reindex`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ withEmbeddings: false })
  });
  assert.equal(syncRes.status, 200);
  const syncJson = await syncRes.json();
  assert.equal(syncJson.success, true);

  const statusRes = await fetch(`${BASE}/api/ai/knowledge/status`, { headers: authH });
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();

  if (isLiveMssql) {
    assert.equal(syncJson.data.mssqlPersisted, true);
    assert.ok(syncJson.data.totalChunks >= 100);
    assert.ok(statusJson.data.totalChunks >= 100);
    assert.ok((statusJson.data.bySource.org_leader || 0) >= 10);
    assert.ok((statusJson.data.bySource.org_unit || 0) >= 16);
  } else {
    assert.ok(syncJson.data.totalChunks > 0);
    assert.ok(statusJson.data.totalChunks > 0);
  }

  const searchRes = await fetch(`${BASE}/api/ai/knowledge/search`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ query: 'Chủ tịch Công đoàn Lê Thị Kim Út', topK: 5 })
  });
  assert.equal(searchRes.status, 200);
  const searchJson = await searchRes.json();
  assert.equal(searchJson.success, true);
  assert.ok(Array.isArray(searchJson.data.results) && searchJson.data.results.length > 0);
  if (isLiveMssql) {
    assert.equal(searchJson.data.results[0].sourceType, 'org_leader');
    assert.ok(searchJson.data.results[0].title.includes('Lê Thị Kim Út'));
  } else {
    assert.ok(
      searchJson.data.results.some(
        (r) => String(r.title || '').includes('Lê Thị Kim Út') || String(r.contentText || '').includes('Lê Thị Kim Út')
      ),
      'Expected grounded search in JSON fallback mode to match Lê Thị Kim Út'
    );
  }
});

test('3-Way Fact Verification catches wrong title, old address, wrong phone, fake doc code & unsupported numbers', async () => {
  const admin = await loginAs('admin@tdmu.edu.vn');
  assert.equal(admin.status, 200);

  const res = await fetch(`${BASE}/api/ai/fact-check-audit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}` },
    body: JSON.stringify({
      title: 'Hội nghị Công đoàn cơ sở năm 2026',
      sapo: 'Ngày 15/11/2026 tại Số 06 Trần Văn Ơn, TP. Thủ Dầu Một, tỉnh Bình Dương, đồng chí ThS. Nguyễn Minh Danh - Chủ tịch Công đoàn chủ trì cùng 999 đoàn viên theo kế hoạch 999/KH-BIA.',
      bodyHtml: '<p>Thông tin liên hệ 0274.3822058. Tham dự có TS. Lê Thị Kim Út, Chủ tịch Công đoàn.</p>',
      sourceText: 'Hội nghị diễn ra ngày 15/11/2026 với 120 đoàn viên tham dự.',
      useLlm: false
    })
  });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);
  assert.ok(json.data.counts.contradicted >= 3);
  assert.ok(json.data.counts.unsupported >= 2);
  assert.ok(json.data.counts.verified >= 2);
  assert.ok(json.data.trustScore < 50);

  const roleErr = json.data.findings.find((f) => f.status === 'CONTRADICTED' && f.claim.includes('Nguyễn Minh Danh'));
  assert.ok(roleErr, 'Must flag wrong role for Nguyễn Minh Danh');
  assert.ok(roleErr.suggestedFix?.replaceWith.includes('Phó Chủ tịch'));

  const addrErr = json.data.findings.find((f) => f.status === 'CONTRADICTED' && f.category === 'Địa chỉ hành chính');
  assert.ok(addrErr, 'Must flag outdated address');
  assert.equal(addrErr.suggestedFix?.replaceWith, 'Phường Phú Lợi, TP Hồ Chí Minh');

  const phoneErr = json.data.findings.find((f) => f.status === 'CONTRADICTED' && f.category === 'Thông tin liên hệ');
  assert.ok(phoneErr, 'Must flag wrong hotline');
  assert.ok(phoneErr.suggestedFix?.replaceWith.includes('3.815.184'));
});
