#!/usr/bin/env node
/**
 * ============================================================================
 * TDMU Trade Union — Independent MSSQL & API Audit Tool (`npm run db:audit`)
 * Prints raw, un-beautified facts:
 *   1. Table inventory (exact rows, KB, FKs, secondary indexes)
 *   2. Referential & data integrity checks (must all be 0)
 *   3. Real SQL Server `SET STATISTICS IO ON` (Scan count & logical reads)
 *   4. Honest COLD (cache-miss) vs WARM API latency & payload size
 * ============================================================================
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const sql = require('mssql');

const BASE_URL = (process.argv.find((a) => a.startsWith('--url=')) || '--url=http://localhost:3000').split('=')[1];

const sqlConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '56205', 10),
  database: process.env.DB_DATABASE || 'TDMU_TradeUnion_DB',
  connectionTimeout: 8000,
  requestTimeout: 15000,
  options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true }
};

async function runIoProbe(pool, label, querySql) {
  const ioLines = [];
  const req = pool.request();
  req.on('info', (info) => {
    if (info && info.message && info.message.includes('logical reads')) {
      ioLines.push(info.message.trim());
    }
  });
  const t0 = performance.now();
  await req.query(`SET STATISTICS IO ON;\n${querySql};\nSET STATISTICS IO OFF;`);
  const elapsedMs = (performance.now() - t0).toFixed(2);
  console.log(`\n  [${label}] (${elapsedMs}ms)`);
  if (ioLines.length === 0) {
    console.log('    (no IO stats returned)');
  } else {
    for (const line of ioLines) {
      const m = line.match(/Table '([^']+)'\. Scan count (\d+), logical reads (\d+)/);
      if (m) {
        console.log(`    Table ${m[1].padEnd(18)} | scans=${String(m[2]).padStart(2)} | logical_reads=${m[3]}`);
      } else {
        console.log('    ' + line);
      }
    }
  }
}

async function main() {
  let pool;
  try {
    pool = await sql.connect(sqlConfig);
  } catch (err) {
    console.error(`[FAIL] Cannot connect to MSSQL (${sqlConfig.server}:${sqlConfig.port}/${sqlConfig.database}): ${err.message}`);
    process.exit(1);
  }

  console.log(`=== 1. MSSQL CONNECTED: ${sqlConfig.database} @ ${sqlConfig.server}:${sqlConfig.port} ===`);

  const tablesRes = await pool.request().query(`
    SELECT
      t.name AS table_name,
      ISNULL((SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = t.object_id AND p.index_id IN (0, 1)), 0) AS row_count,
      (SELECT COUNT(*) FROM sys.indexes i WHERE i.object_id = t.object_id AND i.is_primary_key = 0 AND i.is_unique_constraint = 0 AND i.type > 0) AS sec_idx,
      (SELECT COUNT(*) FROM sys.foreign_keys fk WHERE fk.parent_object_id = t.object_id) AS fk_out,
      ISNULL((
        SELECT SUM(a.total_pages) * 8
        FROM sys.partitions p
        JOIN sys.allocation_units a ON p.partition_id = a.container_id
        WHERE p.object_id = t.object_id
      ), 0) AS total_kb
    FROM sys.tables t
    WHERE t.name <> 'sysdiagrams'
    ORDER BY t.name;
  `);

  console.log(`\n=== 2. TABLE INVENTORY (${tablesRes.recordset.length} tables) ===`);
  let totalSecIdx = 0;
  for (const r of tablesRes.recordset) {
    totalSecIdx += r.sec_idx;
    console.log(
      `  ${r.table_name.padEnd(22)} | rows=${String(r.row_count).padStart(4)} | sec_idx=${r.sec_idx} | fk_out=${r.fk_out} | ${String(r.total_kb).padStart(5)} KB`
    );
  }
  console.log(`  Total secondary indexes: ${totalSecIdx}`);

  console.log('\n=== 3. DATA & REFERENTIAL INTEGRITY CHECKS (expected: 0 issues) ===');
  const checks = [
    ['Orphan ARTICLES.CategoryId', `SELECT COUNT(*) AS cnt FROM dbo.ARTICLES a WHERE a.CategoryId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.CATEGORIES c WHERE c.CategoryId = a.CategoryId)`],
    ['Orphan ARTICLES.MaTacGia', `SELECT COUNT(*) AS cnt FROM dbo.ARTICLES a WHERE NOT EXISTS (SELECT 1 FROM dbo.MEMBERS m WHERE m.MaNhanSu = a.MaTacGia)`],
    ['Duplicate active ARTICLES.Slug', `SELECT COUNT(*) AS cnt FROM (SELECT Slug FROM dbo.ARTICLES WHERE DeletedAt IS NULL GROUP BY Slug HAVING COUNT(*) > 1) x`],
    ['Untrusted Foreign Keys', `SELECT COUNT(*) AS cnt FROM sys.foreign_keys WHERE is_not_trusted = 1`],
    ['Non-bcrypt USERS passwords', `SELECT COUNT(*) AS cnt FROM dbo.USERS WHERE PasswordHash <> 'google_oauth_auth' AND PasswordHash NOT LIKE '$2%'`],
    ['External congdoan.tdmu.edu.vn cadre URLs', `SELECT COUNT(*) AS cnt FROM dbo.MEMBERS WHERE AvatarUrl LIKE '%congdoan.tdmu.edu.vn%'`],
    ['Audit garbage rows in TEMPLATES', `SELECT COUNT(*) AS cnt FROM dbo.TEMPLATES WHERE MaHieu LIKE '%AUDIT%' OR TenBieuMau LIKE '%__AUDIT_%'`],
    ['Inactive MEMBER_BOARDS links', `SELECT COUNT(*) AS cnt FROM dbo.MEMBER_BOARDS mb JOIN dbo.MEMBERS m ON mb.MaNhanSu = m.MaNhanSu WHERE COALESCE(m.TrangThai, 1) = 0`]
  ];

  let failedChecks = 0;
  for (const [label, q] of checks) {
    const cnt = (await pool.request().query(q)).recordset[0].cnt;
    const tag = cnt === 0 ? 'OK  ' : 'WARN';
    if (cnt !== 0) failedChecks++;
    console.log(`  [${tag}] ${label.padEnd(42)}: ${cnt}`);
  }

  console.log('\n=== 4. SQL SERVER REAL IO (SET STATISTICS IO ON) ===');
  await runIoProbe(
    pool,
    'Published Articles Feed (SARGable)',
    `SELECT a.ArticleId, a.TieuDe, a.Slug, a.CategoryId, COALESCE(c.TenChuyenMuc, N'Chung') AS cat, COALESCE(ns.HoVaTen, N'Ban Thường Vụ') AS author, a.TomTat, a.HinhAnhDaiDien, a.NgayXuatBan
     FROM dbo.ARTICLES a
     LEFT JOIN dbo.CATEGORIES c ON a.CategoryId = c.CategoryId
     LEFT JOIN dbo.MEMBERS ns ON a.MaTacGia = ns.MaNhanSu
     WHERE a.DeletedAt IS NULL AND a.TrangThai = 'published'
     ORDER BY a.NgayXuatBan DESC, a.ArticleId DESC`
  );
  await runIoProbe(
    pool,
    'Active Members Roster (no USERS join)',
    `SELECT m.MaNhanSu, m.HoVaTen, m.ChucVuCongDoan, m.AvatarUrl, tb.TenToCongDoan, o.TenToChuc
     FROM dbo.MEMBERS m
     LEFT JOIN dbo.UNION_BRANCHES tb ON m.MaToCongDoan = tb.MaToCongDoan
     LEFT JOIN dbo.ORGANIZATIONS o ON m.MaToChuc = o.MaToChuc
     WHERE COALESCE(m.TrangThai, 1) = 1
     ORDER BY m.MaNhanSu ASC`
  );
  await runIoProbe(
    pool,
    'Documents Active List',
    `SELECT DocumentId, SoHieuVanBan, TenVanBan, LoaiVanBan, NgayBanHanh FROM dbo.DOCUMENTS WHERE HieuLuc = 'con_hieu_luc' ORDER BY DocumentId DESC`
  );

  console.log(`\n=== 5. HONEST LIVE API TIMING (${BASE_URL}) ===`);
  try {
    const probe = await fetch(`${BASE_URL}/api/healthz`, { signal: AbortSignal.timeout(2500) });
    if (!probe.ok) throw new Error(`HTTP ${probe.status}`);

    const endpoints = [
      '/api/articles?status=published&summaryOnly=1',
      '/api/org-full-tree',
      '/api/documents',
      '/api/templates',
      '/api/welfare',
      '/api/external-links'
    ];
    for (const ep of endpoints) {
      const times = [];
      let kb = '0.0';
      let code = 0;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        const res = await fetch(`${BASE_URL}${ep}`);
        const txt = await res.text();
        times.push(performance.now() - t0);
        kb = (txt.length / 1024).toFixed(1);
        code = res.status;
      }
      const avg = (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1);
      console.log(`  ${ep.padEnd(46)} | HTTP ${code} | avg=${avg.padStart(5)}ms | ${kb.padStart(5)} KB`);
    }

    // Honest COLD vs WARM public search test (3 distinct probes)
    const q1 = `phuc+loi+doan+vien+${Date.now() % 10000}`;
    const q2 = `ban+chap+hanh+nhiem+ky+${(Date.now() + 77) % 10000}`;

    const t1 = performance.now();
    const r1 = await fetch(`${BASE_URL}/api/public/search?q=${q1}`);
    const j1 = await r1.json();
    const ms1 = (performance.now() - t1).toFixed(1);

    const t2 = performance.now();
    const r2 = await fetch(`${BASE_URL}/api/public/search?q=${q2}`);
    const j2 = await r2.json();
    const ms2 = (performance.now() - t2).toFixed(1);

    const t3 = performance.now();
    const r3 = await fetch(`${BASE_URL}/api/public/search?q=${q2}`);
    const j3 = await r3.json();
    const ms3 = (performance.now() - t3).toFixed(1);

    console.log(`  /api/public/search [1st call / cold cache]     | HTTP ${r1.status} | ${ms1.padStart(6)}ms | mode=${j1.retrievalMode} | hits=${(j1.results || []).length}`);
    console.log(`  /api/public/search [2nd call / NEW unseen q]   | HTTP ${r2.status} | ${ms2.padStart(6)}ms | mode=${j2.retrievalMode} | hits=${(j2.results || []).length}`);
    console.log(`  /api/public/search [3rd call / repeat q]       | HTTP ${r3.status} | ${ms3.padStart(6)}ms | mode=${j3.retrievalMode} | hits=${(j3.results || []).length}`);
  } catch (e) {
    console.log(`  [SKIP] Local server not reachable at ${BASE_URL} (${e.message})`);
  }

  await pool.close();
  if (failedChecks > 0) {
    console.error(`\n[AUDIT FAILED] ${failedChecks} integrity check(s) non-zero.`);
    process.exit(1);
  }
  console.log('\n[AUDIT COMPLETE] All integrity checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
