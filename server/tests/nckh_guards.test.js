/**
 * Integration tests verifying core NCKH 2026-2027 guarantees:
 * 1. Hard server-side lock blocking publishing/scheduling unapproved articles (403 ARTICLE_NOT_APPROVED)
 * 2. Mandatory review reason on revision requests (400 REVISION_REASON_REQUIRED)
 * 3. Bounded 1-pass self-correction guard (MAX_AUTO_FIX_PASSES === 1)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const { initMssqlConnection, getMssqlPool } = require('../repositories/connection');

let BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const SEED_PASS = process.env.DEFAULT_SEED_PASSWORD || 'Tdmu@2026';
let ephemeralServer = null;

test.before(async () => {
  await initMssqlConnection();
  try {
    const probe = await fetch(`${BASE}/api/healthz`);
    await probe.text();
    if (probe.ok) return;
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

async function loginAs(email) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: SEED_PASS })
  });
  return { status: res.status, data: await res.json() };
}

test('NCKH hard approval lock & mandatory revision reason enforced by server', async () => {
  const admin = await loginAs('admin@tdmu.edu.vn');
  assert.equal(admin.status, 200);
  const authH = { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}` };

  // Create a draft article
  const createRes = await fetch(`${BASE}/api/articles`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({
      title: `__NCKH_GUARD_${Date.now()}`,
      summary: 'Bản thảo kiểm thử khóa xuất bản',
      content: '<p>Nội dung kiểm thử khóa xuất bản khi chưa phê duyệt.</p>',
      status: 'draft'
    })
  });
  assert.equal(createRes.status, 201);
  const draftId = (await createRes.json()).data.id;
  assert.ok(draftId);

  let tempJobId = null;
  try {
    // 1. Publishing draft directly via /api/publish/now MUST return 403 ARTICLE_NOT_APPROVED
    const pubRes = await fetch(`${BASE}/api/publish/now`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ articleId: draftId, channels: ['web', 'facebook'] })
    });
    assert.equal(pubRes.status, 403);
    const pubJson = await pubRes.json();
    assert.equal(pubJson.code, 'ARTICLE_NOT_APPROVED');

    // 2. Scheduling draft for external channel MUST return 403 ARTICLE_NOT_APPROVED
    const schFail = await fetch(`${BASE}/api/publish/schedule`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({
        articleId: draftId,
        channels: ['facebook'],
        scheduledAt: '2027-08-01T09:00:00Z'
      })
    });
    assert.equal(schFail.status, 403);
    assert.equal((await schFail.json()).code, 'ARTICLE_NOT_APPROVED');

    // 3. Direct Zalo publish on draft AND without articleId MUST return 403 ARTICLE_NOT_APPROVED
    const zaloFail = await fetch(`${BASE}/api/publish/zalo`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ articleId: draftId, content: 'Test', title: 'Test' })
    });
    assert.equal(zaloFail.status, 403);
    assert.equal((await zaloFail.json()).code, 'ARTICLE_NOT_APPROVED');

    const zaloNoArticleFail = await fetch(`${BASE}/api/publish/zalo`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ content: 'Bypass attempt without articleId', title: 'Test' })
    });
    assert.equal(zaloNoArticleFail.status, 403);
    assert.equal((await zaloNoArticleFail.json()).code, 'ARTICLE_NOT_APPROVED');

    const zaloGroupNoArticleFail = await fetch(`${BASE}/api/publish/zalo/send-group`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ groupLink: 'https://zalo.me/g/test', content: 'Bypass attempt without articleId' })
    });
    assert.equal(zaloGroupNoArticleFail.status, 403);
    assert.equal((await zaloGroupNoArticleFail.json()).code, 'ARTICLE_NOT_APPROVED');

    // 4. Requesting revision without reason MUST return 400 REVISION_REASON_REQUIRED
    const revFail = await fetch(`${BASE}/api/articles/${draftId}/review`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ action: 'request_revision', reviewNotes: '   ' })
    });
    assert.equal(revFail.status, 400);
    assert.equal((await revFail.json()).code, 'REVISION_REASON_REQUIRED');

    // 5. Requesting revision WITH reason succeeds
    const revOk = await fetch(`${BASE}/api/articles/${draftId}/review`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ action: 'request_revision', reviewNotes: 'Cần bổ sung căn cứ công văn.' })
    });
    assert.equal(revOk.status, 200);
    assert.equal((await revOk.json()).status, 'requires_revision');

    // 6. Approve article -> scheduling on 'web' (safe future date, NEVER facebook!) succeeds
    const approveRes = await fetch(`${BASE}/api/articles/${draftId}/review`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ action: 'approve', reviewNotes: 'Đạt chuẩn kiểm thử' })
    });
    assert.equal(approveRes.status, 200);
    assert.equal((await approveRes.json()).status, 'approved');

    const schOk = await fetch(`${BASE}/api/publish/schedule`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({
        articleId: draftId,
        channels: ['web'],
        scheduledAt: '2027-08-01T09:00:00Z'
      })
    });
    assert.equal(schOk.status, 200);
    const schJson = await schOk.json();
    tempJobId = schJson.data?.id;
    assert.ok(tempJobId);

    // Cancel temp schedule immediately
    const cancelRes = await fetch(`${BASE}/api/publish/schedule/${tempJobId}`, { method: 'DELETE', headers: authH });
    assert.equal(cancelRes.status, 200);
  } finally {
    // Cleanup temp PUBLISH_JOBS row if SQL connected, then purge temp article
    if (tempJobId && String(tempJobId).startsWith('job_')) {
      const pool = getMssqlPool();
      if (pool && pool.connected) {
        const numId = parseInt(String(tempJobId).replace('job_', ''), 10);
        if (numId) {
          await pool.request().query(`DELETE FROM dbo.PUBLISH_JOBS WHERE JobId = ${numId}`).catch(() => {});
        }
      }
    }
    const del1 = await fetch(`${BASE}/api/articles/${draftId}`, { method: 'DELETE', headers: authH }).catch(() => null);
    if (del1) await del1.text().catch(() => {});
    const del2 = await fetch(`${BASE}/api/articles/${draftId}?permanent=1`, { method: 'DELETE', headers: authH }).catch(() => null);
    if (del2) await del2.text().catch(() => {});
  }
});

test('NCKH 1-pass bounded self-correction strictly caps MAX_AUTO_FIX_PASSES === 1', async () => {
  const { MAX_AUTO_FIX_PASSES, runBoundedAutoFixPass } = require('../controllers/editorial-ai/autopilotSteps');
  assert.equal(MAX_AUTO_FIX_PASSES, 1);

  const { verifyArticleFacts } = require('../services/factVerification.service');
  const badHtml = '<h1>Hội nghị kiểm thử</h1><p class="sapo"><strong>Tại số 06 Trần Văn Ơn, TP. Thủ Dầu Một, tỉnh Bình Dương, đồng chí ThS. Nguyễn Minh Danh - Chủ tịch Công đoàn chủ trì hội nghị.</strong></p><p>Hội nghị có sự tham dự của các cán bộ công đoàn.</p>';
  const beforeReport = await verifyArticleFacts({
    title: 'Hội nghị kiểm thử',
    sapo: 'Tại số 06 Trần Văn Ơn, TP. Thủ Dầu Một, tỉnh Bình Dương, đồng chí ThS. Nguyễn Minh Danh - Chủ tịch Công đoàn chủ trì hội nghị.',
    bodyHtml: badHtml,
    useLlm: false
  });
  const blockingBefore = (beforeReport.findings || []).filter((f) => ['CONTRADICTED', 'OUTDATED'].includes(f.status));
  assert.ok(blockingBefore.length >= 2, `Expected >=2 blocking issues, got ${blockingBefore.length}`);

  // Verify graceful bounded behavior without burning API quota when no keys passed
  const noKeyOutcome = await runBoundedAutoFixPass({
    html: badHtml,
    factReport: beforeReport,
    title: 'Hội nghị kiểm thử',
    sapo: '',
    activeKey: '',
    activeGroq: '',
    emitStatus: false
  });
  assert.equal(noKeyOutcome.autoFix.maxPasses, 1);
  assert.equal(noKeyOutcome.autoFix.passes, 0);
  assert.equal(noKeyOutcome.autoFix.attempted, false);
});

test('Zalo OA token masking, expired-token detector & group-link RBAC validation', async () => {
  const { isZaloTokenExpiredError, refreshZaloOaAccessToken } = require('../services/dichVuZalo.service');
  assert.equal(typeof refreshZaloOaAccessToken, 'function');
  assert.equal(isZaloTokenExpiredError(new Error('Zalo API Error [-216]: Access token has expired')), true);
  assert.equal(isZaloTokenExpiredError(new Error('Zalo API Error [-124]: Invalid access token')), true);
  assert.equal(isZaloTokenExpiredError(new Error('Network timeout')), false);

  const contrib = await loginAs('contributor@tdmu.edu.vn');
  assert.equal(contrib.status, 200);
  const contribPatch = await fetch(`${BASE}/api/publish/zalo/group-link`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contrib.data.token}` },
    body: JSON.stringify({ groupLink: 'https://zalo.me/g/test123' })
  });
  await contribPatch.text();
  assert.equal(contribPatch.status, 403, 'Contributor must not update Zalo group link');

  const editor = await loginAs('editor@tdmu.edu.vn');
  assert.equal(editor.status, 200);
  const editorBadUrl = await fetch(`${BASE}/api/publish/zalo/group-link`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editor.data.token}` },
    body: JSON.stringify({ groupLink: 'javascript:alert(1)' })
  });
  assert.equal(editorBadUrl.status, 400, 'Editor must reach endpoint and invalid protocol must be rejected with 400');
  await editorBadUrl.text();

  const editorNonZaloHost = await fetch(`${BASE}/api/publish/zalo/group-link`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editor.data.token}` },
    body: JSON.stringify({ groupLink: 'https://evil.example/g/1' })
  });
  assert.equal(editorNonZaloHost.status, 400, 'Non-Zalo hostname must be rejected with 400');
  await editorNonZaloHost.text();

  const editorUnknownAccount = await fetch(`${BASE}/api/publish/zalo/group-link`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${editor.data.token}` },
    body: JSON.stringify({ accountId: 'nonexistent-zalo-id', groupLink: 'https://zalo.me/g/test' })
  });
  assert.equal(editorUnknownAccount.status, 404, 'Unknown explicit accountId must return 404');
  await editorUnknownAccount.text();

  const accRes = await fetch(`${BASE}/api/publish/accounts`, {
    headers: { Authorization: `Bearer ${editor.data.token}` }
  });
  assert.equal(accRes.status, 200);
  const accJson = await accRes.json();
  assert.equal(accJson.success, true);
  for (const ch of ['facebook', 'zalo']) {
    for (const acc of (accJson.data?.[ch] || [])) {
      assert.equal('accessToken' in acc, false, `Raw accessToken leaked in ${ch}`);
      assert.equal('refreshToken' in acc, false, `Raw refreshToken leaked in ${ch}`);
      assert.equal('appSecret' in acc, false, `Raw appSecret leaked in ${ch}`);
    }
  }
});

test.after(async () => {
  if (ephemeralServer) {
    ephemeralServer.closeAllConnections?.();
    await new Promise((resolve) => ephemeralServer.close(resolve));
  }
  try {
    const pool = getMssqlPool?.();
    if (pool && pool.connected) await pool.close();
  } catch {}
});
