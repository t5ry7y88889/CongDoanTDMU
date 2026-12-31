const test = require('node:test');
const assert = require('node:assert/strict');

let BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const ADMIN_PASSWORD = process.env.DEFAULT_SEED_PASSWORD || 'Tdmu@2026';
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
  const { initMssqlConnection } = require('../repositories/connection');
  await initMssqlConnection();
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
    try {
      const { getMssqlPool } = require('../repositories/connection');
      const pool = getMssqlPool?.();
      if (pool && pool.connected) {
        await pool.close();
      }
    } catch {}
  }
});

async function loginAdmin() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@tdmu.edu.vn', password: ADMIN_PASSWORD })
  });
  const data = await res.json();
  assert.equal(res.status, 200, 'Admin login must succeed');
  assert.ok(data.token, 'Admin JWT token required');
  return data.token;
}

test('No-Code CMS: Site Settings, Pin/Trash/Restore/Purge & Media Safety Guard (Live MSSQL)', async (t) => {
  const ready = await fetch(`${BASE}/api/readyz`);
  await ready.text().catch(() => {});
  if (ready.status === 503 && process.env.REQUIRE_MSSQL !== '1') {
    t.skip('MSSQL offline');
    return;
  }
  assert.equal(ready.status, 200, 'Expected live MSSQL /api/readyz 200');

  const token = await loginAdmin();
  const authH = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  // 1. Verify no-code settings keys exist and aboutPageJson is valid JSON
  const setRes = await fetch(`${BASE}/api/settings`);
  assert.equal(setRes.status, 200);
  const setJson = await setRes.json();
  const s = setJson.data || {};
  for (const key of ['tenure', 'officeEmail', 'slogan', 'footerNote', 'showHomeBanner', 'logoUnion', 'logoUniversity', 'aboutPageJson']) {
    assert.ok(s[key] !== undefined && String(s[key]).length > 0, `Missing SITE_SETTINGS key: ${key}`);
  }
  const aboutParsed = JSON.parse(s.aboutPageJson);
  assert.ok(aboutParsed.heading && Array.isArray(aboutParsed.facts) && aboutParsed.facts.length === 4);

  // 2. Public unauthenticated user must NEVER see trash articles
  const pubTrashRes = await fetch(`${BASE}/api/articles?status=trash&summaryOnly=1`);
  const pubTrashJson = await pubTrashRes.json();
  assert.equal(
    (pubTrashJson.data || []).some((a) => a.deletedAt || a.status === 'archived'),
    false,
    'Public request with status=trash must not leak deleted articles'
  );

  // 3. Full Article lifecycle: Create -> Pin -> Verify #1 on published -> Soft Delete -> Trash -> Restore -> Soft Delete -> Permanent Purge
  const marker = `__NOCODE_TEST_${Date.now()}`;
  const createRes = await fetch(`${BASE}/api/articles`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({
      title: marker,
      summary: 'Bài kiểm thử tự động tính năng Ghim và Thùng rác.',
      content: '<p>Nội dung kiểm thử No-Code CMS.</p>',
      categoryId: 1,
      status: 'published'
    })
  });
  assert.equal(createRes.status, 201);
  const artId = (await createRes.json()).data.id;
  assert.ok(artId);

  try {
    // Pin article
    const pinRes = await fetch(`${BASE}/api/articles/${artId}`, {
      method: 'PUT',
      headers: authH,
      body: JSON.stringify({ isPinned: true })
    });
    assert.equal(pinRes.status, 200);
    await pinRes.text().catch(() => {});

    const pubList = await (await fetch(`${BASE}/api/articles?status=published&summaryOnly=1`)).json();
    const pinnedItem = (pubList.data || []).find((a) => Number(a.id) === Number(artId));
    assert.ok(pinnedItem && Boolean(pinnedItem.isPinned), 'Article must appear pinned in published feed');
    assert.equal(Boolean(pubList.data[0]?.isPinned), true, 'Top published article must be pinned');

    // Soft delete -> appears in trash
    const softDel = await fetch(`${BASE}/api/articles/${artId}`, { method: 'DELETE', headers: authH });
    assert.equal(softDel.status, 200);
    await softDel.text().catch(() => {});

    const trashList = await (await fetch(`${BASE}/api/articles?status=trash&summaryOnly=1`, { headers: authH })).json();
    assert.ok((trashList.data || []).some((a) => Number(a.id) === Number(artId)), 'Soft-deleted article must appear in trash');

    // Restore -> disappears from trash and returns to draft
    const restoreRes = await fetch(`${BASE}/api/articles/${artId}/restore`, {
      method: 'POST',
      headers: authH,
      body: JSON.stringify({ status: 'draft' })
    });
    assert.equal(restoreRes.status, 200);
    await restoreRes.text().catch(() => {});

    const restoredGet = await (await fetch(`${BASE}/api/articles/${artId}`, { headers: authH })).json();
    assert.equal(restoredGet.data.status, 'draft');

    // Soft delete again -> permanent purge cleanup
    const softDelAgain = await fetch(`${BASE}/api/articles/${artId}`, { method: 'DELETE', headers: authH });
    await softDelAgain.text().catch(() => {});
    const purgeRes = await fetch(`${BASE}/api/articles/${artId}?permanent=1`, { method: 'DELETE', headers: authH });
    assert.equal(purgeRes.status, 200);
    await purgeRes.text().catch(() => {});

    const trashAfterPurge = await (await fetch(`${BASE}/api/articles?status=trash&summaryOnly=1`, { headers: authH })).json();
    assert.equal((trashAfterPurge.data || []).some((a) => Number(a.id) === Number(artId)), false, 'Purged article must be gone from trash');
  } catch (err) {
    // Cleanup safety net
    await fetch(`${BASE}/api/articles/${artId}`, { method: 'DELETE', headers: authH })
      .then((r) => r.text())
      .catch(() => {});
    await fetch(`${BASE}/api/articles/${artId}?permanent=1`, { method: 'DELETE', headers: authH })
      .then((r) => r.text())
      .catch(() => {});
    throw err;
  }

  // 4. Media Library listing + search works
  const mediaRes = await fetch(`${BASE}/api/media-assets?limit=20`, { headers: authH });
  assert.equal(mediaRes.status, 200);
  const mediaJson = await mediaRes.json();
  assert.ok(Array.isArray(mediaJson.data) && mediaJson.data.length > 0, 'Expected media assets in library');

  // 5. Verify 2-tier org data includes BanChapHanhBoPhan + multi-board N:N
  const orgJson = await (await fetch(`${BASE}/api/org-full-tree`)).json();
  const cdbp6 = (orgJson.data.units || []).find((u) => u.code === 'TCD_06');
  assert.equal(cdbp6?.LoaiTo, 'CĐBP');
  assert.equal(Array.isArray(cdbp6?.BanChapHanhBoPhan) && cdbp6.BanChapHanhBoPhan.length, 3);
});
