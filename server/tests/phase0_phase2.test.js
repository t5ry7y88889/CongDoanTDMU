/**
 * Automated Integration, Security & Deployment Readiness Test Suite (node:test)
 * Verifies:
 *  - Fresh-clone bootstrap seed (bcrypt hashes, official TDMU settings, no legacy bloat keys)
 *  - Health probe, Helmet security headers, PII stripping on public feedback
 *  - Pagination & summaryOnly projection, local avatar fallback
 *  - Auth hardening (no demo token, no weak passwords, forged OAuth blocked, SSRF & SVG XSS blocked)
 *  - RBAC enforcement across Admin vs Member + Local AI removal
 *  - Live MSSQL readiness, migrations, AI_RUNS, MEDIA_ASSETS & unified AUDIT_LOGS (skips honestly if MSSQL is offline unless REQUIRE_MSSQL=1)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { buildBootstrapData } = require('../db');

let BASE = process.env.TEST_BASE_URL || 'http://localhost:3000';
const DEV_PWD = process.env.DEFAULT_SEED_PASSWORD || 'Tdmu@2026';
let ephemeralServer = null;

test.before(async () => {
  try {
    const probe = await fetch(`${BASE}/api/healthz`);
    const ok = probe.ok;
    await probe.text().catch(() => {});
    if (ok) return;
  } catch {
    // No external server running on TEST_BASE_URL; boot ephemeral in-process server.
  }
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
    const connPath = require.resolve('../repositories/connection');
    if (require.cache[connPath]) {
      const { getMssqlPool } = require(connPath);
      const pool = getMssqlPool?.();
      if (pool && pool.connected) {
        await pool.close();
      }
    }
  } catch {}
});

async function loginAs(email, password = DEV_PWD) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Fresh-Clone Bootstrap Seed Integrity (server/db.js)', () => {
  const seed = buildBootstrapData();
  assert.equal(seed.users.length, 4);
  for (const u of seed.users) {
    assert.ok(u.password && u.password.startsWith('$2'), `User ${u.email} must have bcrypt hash`);
    assert.equal(bcrypt.compareSync(DEV_PWD, u.password), true);
  }
  assert.equal(seed.navigation_menus.length, 8);
  assert.ok(seed.site_settings.address.includes('Phường Phú Lợi, TP Hồ Chí Minh'));
  for (const deadKey of ['welfare_fund', 'welfare_transactions', 'aid_requests', 'visitor_sessions', 'schedules', 'publish_logs']) {
    assert.equal(deadKey in seed, false, `Bootstrap seed must not contain dropped legacy key ${deadKey}`);
  }
});

test('Health Probe & Helmet Security Headers', async () => {
  const h = await fetch(`${BASE}/api/healthz`);
  assert.equal(h.status, 200);
  const hBody = await h.json();
  assert.equal(hBody.status, 'ok');

  const res = await fetch(`${BASE}/api/settings`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('Public Portal Endpoints, PII Stripping & Official TDMU Address', async () => {
  for (const p of ['/api/banners', '/api/documents', '/api/templates', '/api/welfare', '/api/navigation-menu', '/api/stats', '/api/feedback/public']) {
    const r = await fetch(`${BASE}${p}`);
    assert.equal(r.status, 200, `Expected 200 on ${p}`);
  }
  const fbPub = await (await fetch(`${BASE}/api/feedback/public`)).json();
  assert.equal((fbPub.data || []).some((f) => 'email' in f || 'phone' in f), false, 'Public feedback must strip PII');
  const s = await (await fetch(`${BASE}/api/settings`)).json();
  assert.ok((s.data?.address || '').includes('Phường Phú Lợi, TP Hồ Chí Minh'));
});

test('Pagination & summaryOnly Projection + Clean Seed Spelling', async () => {
  const [p1, p2] = await Promise.all([
    fetch(`${BASE}/api/articles?summaryOnly=1&page=1&limit=5`).then((r) => r.json()),
    fetch(`${BASE}/api/articles?summaryOnly=1&page=2&limit=5`).then((r) => r.json())
  ]);
  assert.equal(p1.data.length, 5);
  assert.equal(p2.data.length, 5);
  assert.notEqual(p1.data[0].id, p2.data[0].id);
  assert.equal('content' in p1.data[0], false, 'summaryOnly must omit heavy content');

  const allText = JSON.stringify(p1.data) + JSON.stringify(p2.data);
  assert.equal(allText.includes('Thủ Dầy Một'), false, 'Seed typo "Thủ Dầy Một" must be cleaned');
});

test('Org Full Tree Local Avatars & Branch Structure', async () => {
  const res = await fetch(`${BASE}/api/org-full-tree`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.data.cadres) && body.data.cadres.length > 0);
  assert.ok(Array.isArray(body.data.units) && body.data.units.length >= 16);
  const anyHotlink = body.data.cadres.some((c) => String(c.photo || '').includes('congdoan.tdmu.edu.vn/img/ckeditor/Images/Danh.jpg'));
  assert.equal(anyHotlink, false, 'Cadre fallback avatar must be local');
});

test('Auth Backdoors, Forged Google OAuth & SSRF Blocked', async () => {
  const demo = await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: 'Bearer tdmu_demo_session_token' } });
  assert.equal(demo.status, 401);

  const weak123 = await loginAs('admin@tdmu.edu.vn', '123');
  assert.equal(weak123.status, 401);

  const weak123456 = await loginAs('admin@tdmu.edu.vn', '123456');
  assert.equal(weak123456.status, 401);

  const forgedGoogle = await fetch(`${BASE}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@tdmu.edu.vn', name: 'Attacker' })
  });
  assert.ok(forgedGoogle.status === 401 || forgedGoogle.status === 501);

  const ssrfLocal = await fetch(`${BASE}/api/proxy/image?url=${encodeURIComponent('http://127.0.0.1:3000/api/settings')}`);
  assert.equal(ssrfLocal.status, 403);

  const ssrfMeta = await fetch(`${BASE}/api/proxy/image?url=${encodeURIComponent('http://169.254.169.254/latest/meta-data')}`);
  assert.equal(ssrfMeta.status, 403);
});

test('RBAC Enforcement, Bcrypt Auth, SVG XSS Block & Local AI Removal', async () => {
  const unauthUsers = await fetch(`${BASE}/api/users`);
  assert.equal(unauthUsers.status, 401);

  const admin = await loginAs('admin@tdmu.edu.vn');
  assert.equal(admin.status, 200);
  assert.ok(admin.data.token);

  const member = await loginAs('doanvien@tdmu.edu.vn');
  assert.equal(member.status, 200);
  assert.ok(member.data.token);

  const usersRes = await fetch(`${BASE}/api/users`, { headers: { Authorization: `Bearer ${admin.data.token}` } });
  assert.equal(usersRes.status, 200);
  const usersJson = await usersRes.json();
  assert.equal((usersJson.data || []).some((u) => 'password' in u || 'PasswordHash' in u), false);

  assert.equal((await fetch(`${BASE}/api/users`, { headers: { Authorization: `Bearer ${member.data.token}` } })).status, 403);
  assert.equal((await fetch(`${BASE}/api/audit-logs`, { headers: { Authorization: `Bearer ${member.data.token}` } })).status, 403);
  assert.equal((await fetch(`${BASE}/api/ai/telemetry`, { headers: { Authorization: `Bearer ${member.data.token}` } })).status, 403);

  const svgB64 = 'data:image/svg+xml;base64,' + Buffer.from('<svg onload=alert(1)></svg>').toString('base64');
  const svgRes = await fetch(`${BASE}/api/upload/image`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}` },
    body: JSON.stringify({ data: svgB64, filename: 'xss.svg' })
  });
  assert.equal(svgRes.status, 400);

  // Bình luận tự do đã gỡ; mọi ý kiến tập trung về Hòm thư góp ý (/api/feedback)
  const commentsOff = await fetch(`${BASE}/api/comments`);
  assert.equal(commentsOff.status, 404);

  // Cộng tác viên bị chặn 403 khi cố gọi phát hành đa kênh trực tiếp
  const contrib = await loginAs('contributor@tdmu.edu.vn');
  assert.equal(contrib.status, 200);
  const contribPub = await fetch(`${BASE}/api/publish/now`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contrib.data.token}` },
    body: JSON.stringify({ channels: ['web'], title: 'Unauthorized publish test' })
  });
  assert.equal(contribPub.status, 403);

  // Kiểm tra kết nối FB/Zalo khi chưa có token thật phải báo false (cấm giả lập sandbox success)
  const fbTest = await fetch(`${BASE}/api/publish/test-connection`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}` },
    body: JSON.stringify({ channel: 'facebook', credentials: { pageId: '', accessToken: '' } })
  });
  assert.equal(fbTest.status, 200);
  const fbTestJson = await fbTest.json();
  assert.equal(fbTestJson.success, false);
  assert.equal(fbTestJson.mode, 'not_configured');

  const localAi = await fetch(`${BASE}/api/ai/local-engine-status`, { headers: { Authorization: `Bearer ${admin.data.token}` } });
  assert.equal(localAi.status, 404);
  const pkg = require('../../package.json');
  assert.equal('node-llama-cpp' in (pkg.dependencies || {}), false);
});

test('Article Draft Visibility & Contributor Publish RBAC', async () => {
  const pubDraftRes = await fetch(`${BASE}/api/articles?status=draft`);
  assert.equal(pubDraftRes.status, 200);
  const pubDraftJson = await pubDraftRes.json();
  assert.ok(Array.isArray(pubDraftJson.data));
  assert.equal(pubDraftJson.data.some((a) => a.status && a.status !== 'published'), false, 'Public unauthenticated GET /api/articles?status=draft must only return published articles');

  const contrib = await loginAs('contributor@tdmu.edu.vn');
  assert.equal(contrib.status, 200);
  assert.ok(contrib.data.token);

  const createRes = await fetch(`${BASE}/api/articles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contrib.data.token}` },
    body: JSON.stringify({
      title: 'Test Contributor Article RBAC',
      summary: 'Kiem tra chan tu xuat ban',
      content: '<p>Noi dung thu nghiem</p>',
      status: 'published'
    })
  });
  assert.equal(createRes.status, 201);
  const createJson = await createRes.json();
  assert.equal(createJson.data?.status, 'pending_review', 'Contributor trying to create published article must be downgraded to pending_review');

  const createdId = createJson.data?.id;
  assert.ok(createdId);

  const updatePubRes = await fetch(`${BASE}/api/articles/${createdId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${contrib.data.token}` },
    body: JSON.stringify({ status: 'published' })
  });
  assert.equal(updatePubRes.status, 403, 'Contributor trying to self-publish via PUT must receive 403');

  const admin = await loginAs('admin@tdmu.edu.vn');
  const softDel = await fetch(`${BASE}/api/articles/${createdId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${admin.data.token}` }
  });
  await softDel.text();
  const permDel = await fetch(`${BASE}/api/articles/${createdId}?permanent=1`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${admin.data.token}` }
  });
  await permDel.text();
});

test('Live MSSQL Readiness, Migrations, AI_RUNS, MEDIA_ASSETS & Unified AUDIT_LOGS', async (t) => {
  const r = await fetch(`${BASE}/api/readyz`);
  if (r.status === 503 && process.env.REQUIRE_MSSQL !== '1') {
    t.skip('MSSQL Windows service is currently offline (JSON fallback active); set REQUIRE_MSSQL=1 to enforce SQL connection');
    return;
  }

  assert.equal(r.status, 200);
  const rBody = await r.json();
  assert.equal(rBody.db, 'mssql_connected');
  assert.ok(rBody.details.appliedMigrations >= 7, 'Expected >= 7 applied migrations');

  const admin = await loginAs('admin@tdmu.edu.vn');
  assert.equal(admin.status, 200);

  const tel = await fetch(`${BASE}/api/ai/telemetry`, { headers: { Authorization: `Bearer ${admin.data.token}` } });
  assert.equal(tel.status, 200);
  const telJson = await tel.json();
  assert.equal(telJson.data.connected, true);

  const media = await fetch(`${BASE}/api/media-assets?limit=5`, { headers: { Authorization: `Bearer ${admin.data.token}` } });
  assert.equal(media.status, 200);
  const mediaJson = await media.json();
  assert.ok(mediaJson.count > 0, 'Expected backfilled MEDIA_ASSETS rows');

  const audits = await fetch(`${BASE}/api/audits`, { headers: { Authorization: `Bearer ${admin.data.token}` } });
  assert.equal(audits.status, 200);
  const auditsJson = await audits.json();
  assert.ok(auditsJson.count >= 40, `Expected >= 40 unified audit logs, got ${auditsJson.count}`);
});

test('Live MSSQL Documents & Templates Full CRUD + Auth/Validation Guards', async (t) => {
  const ready = await fetch(`${BASE}/api/readyz`);
  if (ready.status === 503 && process.env.REQUIRE_MSSQL !== '1') {
    t.skip('MSSQL offline');
    return;
  }
  assert.equal(ready.status, 200);

  const unauthDoc = await fetch(`${BASE}/api/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ so_hieu: '1/TEST', tieu_de: 'No auth' })
  });
  assert.equal(unauthDoc.status, 401);

  const admin = await loginAs('admin@tdmu.edu.vn');
  assert.equal(admin.status, 200);
  const authH = { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}` };

  const badDoc = await fetch(`${BASE}/api/documents`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ tieu_de: 'Missing so_hieu' })
  });
  assert.equal(badDoc.status, 400);

  const marker = `__TDD_DOC_${Date.now()}`;
  const docCreate = await fetch(`${BASE}/api/documents`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ so_hieu: '99/TDD', tieu_de: marker, loai_van_ban: 'kehoach', nguoi_ky: 'Test Signer', ngay_ban_hanh: '2026-12-20' })
  });
  assert.equal(docCreate.status, 201);
  const docId = (await docCreate.json()).data.id;
  assert.ok(docId);

  const docGet = await fetch(`${BASE}/api/documents/${docId}`);
  assert.equal(docGet.status, 200);
  assert.equal((await docGet.json()).data.tieu_de, marker);

  const docUpd = await fetch(`${BASE}/api/documents/${docId}`, {
    method: 'PUT',
    headers: authH,
    body: JSON.stringify({ tieu_de: `${marker}_UPD` })
  });
  assert.equal(docUpd.status, 200);
  assert.equal((await docUpd.json()).data.tieu_de, `${marker}_UPD`);

  const docDel = await fetch(`${BASE}/api/documents/${docId}`, { method: 'DELETE', headers: authH });
  assert.equal(docDel.status, 200);
  const docGone = await fetch(`${BASE}/api/documents/${docId}`);
  assert.equal(docGone.status, 404);

  const tplMissingUpd = await fetch(`${BASE}/api/templates/999999`, {
    method: 'PUT',
    headers: authH,
    body: JSON.stringify({ title: 'Ghost' })
  });
  assert.equal(tplMissingUpd.status, 404);

  const tplMarker = `__TDD_TPL_${Date.now()}`;
  const tplCreate = await fetch(`${BASE}/api/templates`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ code: 'BM-TDD', title: tplMarker, category: 'doan_vien' })
  });
  assert.equal(tplCreate.status, 201);
  const tplId = (await tplCreate.json()).data.id;
  assert.ok(tplId);

  const tplUpd = await fetch(`${BASE}/api/templates/${tplId}`, {
    method: 'PUT',
    headers: authH,
    body: JSON.stringify({ title: `${tplMarker}_UPD`, category: 'tro_cap' })
  });
  assert.equal(tplUpd.status, 200);
  const tplUpdBody = await tplUpd.json();
  assert.equal(tplUpdBody.data.title, `${tplMarker}_UPD`);
  assert.equal(tplUpdBody.data.category, 'tro_cap');

  const tplDel = await fetch(`${BASE}/api/templates/${tplId}`, { method: 'DELETE', headers: authH });
  assert.equal(tplDel.status, 200);
});

test('Feedback CRUD & Admin Dashboard RBAC (after homThuGopY split)', async (t) => {
  const ready = await fetch(`${BASE}/api/readyz`);
  if (ready.status === 503 && process.env.REQUIRE_MSSQL !== '1') {
    t.skip('MSSQL offline');
    return;
  }
  const dashUnauth = await fetch(`${BASE}/api/dashboard`);
  assert.equal(dashUnauth.status, 401);

  const admin = await loginAs('admin@tdmu.edu.vn');
  const authH = { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.data.token}` };

  const dashOk = await fetch(`${BASE}/api/dashboard`, { headers: authH });
  assert.equal(dashOk.status, 200);
  const dashBody = await dashOk.json();
  assert.equal(dashBody.success, true);
  assert.ok(dashBody.totalArticles >= 1);

  const fbMarker = `__TDD_FB_${Date.now()}`;
  // Unauthenticated guest cannot submit feedback (anti-spam + account tracking)
  const fbGuest = await fetch(`${BASE}/api/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender_name: 'Guest', title: fbMarker, content: fbMarker })
  });
  assert.equal(fbGuest.status, 401);

  const fbCreate = await fetch(`${BASE}/api/feedback`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ sender_name: 'Test User', email: 'test@tdmu.edu.vn', title: fbMarker, content: fbMarker, is_anonymous: true })
  });
  assert.equal(fbCreate.status, 200);
  const fbId = (await fbCreate.json()).data.id;
  assert.ok(fbId);

  const fbUpd = await fetch(`${BASE}/api/feedback/${fbId}`, {
    method: 'PUT',
    headers: authH,
    body: JSON.stringify({ status: 'resolved', response: 'OK test' })
  });
  assert.equal(fbUpd.status, 200);

  const fbDel = await fetch(`${BASE}/api/feedback/${fbId}`, { method: 'DELETE', headers: authH });
  assert.equal(fbDel.status, 200);

  const deadDossiers = await fetch(`${BASE}/api/dossiers`, { headers: authH });
  assert.equal(deadDossiers.status, 404);
});

test('mssql_db barrel export contract (81 required exports intact)', () => {
  const dbBarrel = require('../mssql_db');
  const expected = [
    'createUserInDb', 'deleteArticleFromDb', 'deleteBannerFromDb', 'deleteBoardFromDb',
    'deleteBookmarkFromDb', 'deleteCadreFromDb', 'deleteCategoryFromDb', 'deleteCommentFromDb',
    'deleteDocumentFromDb', 'deleteExternalLinkFromDb', 'deleteFeedbackFromDb', 'deleteNavigationMenuFromDb',
    'deleteQuickNoticeFromDb', 'deleteTemplateFromDb', 'deleteUnionBranchFromDb', 'deleteWelfarePostFromDb',
    'getArticleByIdFromDb', 'getArticleStatsFromDb', 'getArticlesFromDb', 'getBannersFromDb',
    'getBookmarksFromDb', 'getCategoriesFromDb', 'getCommentsFromDb', 'getDocumentByIdFromDb',
    'getDocumentsFromDb', 'getExternalLinksFromDb', 'getFeedbackFromDb', 'getMonthlyReportsFromDb',
    'getMssqlPool', 'getNavigationMenusFromDb', 'getOrgDataFromDb', 'getQuickNoticesFromDb',
    'getSiteSettingsFromDb', 'getTemplateByIdFromDb', 'getTemplatesFromDb', 'getUserActivityFromDb',
    'getUserByEmailFromDb', 'getUserByIdFromDb', 'getUserFeedbackThrottleInfo', 'getUsersFromDb', 'getWelfareFromDb',
    'incrementArticleReactionInDb', 'incrementDocumentDownloadInDb', 'incrementTemplateDownloadInDb', 'incrementWelfarePdfDownloadInDb',
    'insertArticleToDb', 'insertBannerToDb', 'insertBoardToDb', 'insertBookmarkToDb',
    'insertCadreToDb', 'insertCategoryToDb', 'insertCommentToDb', 'insertDocumentToDb',
    'insertExternalLinkToDb', 'insertFeedbackToDb', 'insertNavigationMenuToDb', 'insertQuickNoticeToDb',
    'insertTemplateToDb', 'insertUnionBranchToDb', 'insertWelfarePostToDb', 'isMssqlConnected',
    'purgeArticleFromDb', 'restoreArticleInDb',
    'sqlConfig', 'updateArticleInDb', 'updateBannerInDb', 'updateBoardInDb',
    'updateCadreInDb', 'updateCategoryInDb', 'updateDocumentInDb', 'updateExternalLinkInDb',
    'updateFeedbackInDb', 'updateNavigationMenuInDb', 'updateQuickNoticeInDb', 'updateSiteSettingsInDb',
    'updateTemplateInDb', 'updateUnionBranchInDb', 'updateUserLastLoginInDb', 'updateUserPasswordInDb',
    'updateUserProfileInDb', 'updateWelfarePostInDb'
  ];
  const actual = Object.keys(dbBarrel).sort();
  assert.deepEqual(actual, expected);
});
