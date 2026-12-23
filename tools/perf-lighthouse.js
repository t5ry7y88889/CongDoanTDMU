#!/usr/bin/env node
/**
 * Real Google Lighthouse Audit (`npm run perf:lighthouse`).
 * Auto-detects Chrome/Edge/Playwright Chromium and reports exact 0-100 scores
 * plus Core Web Vitals (FCP, LCP, CLS, TBT, TTFB).
 */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const os = require('os');

const TARGET_URL = (process.argv.find((a) => a.startsWith('--url=')) || '--url=http://localhost:3000/').split('=')[1];
const OUT_FILE = path.join(__dirname, '../scratch/lighthouse-report.json');

function findChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }

  // Fallback: Playwright bundled chromium
  try {
    const pw = require('playwright-core');
    const ep = pw.chromium.executablePath();
    if (ep && fs.existsSync(ep)) return ep;
  } catch { /* ignore */ }

  return null;
}

async function main() {
  const chromePath = findChromePath();
  if (!chromePath) {
    console.error('[perf:lighthouse] No Chrome/Edge/Chromium binary found. Install Chrome or run `npx playwright install chromium`.');
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const lhBin = path.join(__dirname, '../node_modules/lighthouse/cli/index.js');
  const args = [
    lhBin,
    TARGET_URL,
    '--output=json',
    `--output-path=${OUT_FILE}`,
    '--preset=desktop',
    '--chrome-flags=--headless=new --no-sandbox --disable-gpu',
    '--quiet'
  ];

  console.log(`=== LIGHTHOUSE AUDIT (desktop) @ ${TARGET_URL} ===`);
  console.log(`Using browser: ${chromePath}`);

  await new Promise((resolve, reject) => {
    const child = execFile(process.execPath, args, {
      env: { ...process.env, CHROME_PATH: chromePath, TMPDIR: os.tmpdir() },
      maxBuffer: 20 * 1024 * 1024
    }, (err, _stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      resolve();
    });
    child.on('error', reject);
  });

  const report = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
  const cats = report.categories || {};
  const audits = report.audits || {};
  const score = (c) => (c && typeof c.score === 'number' ? Math.round(c.score * 100) : 'N/A');

  console.log('\nScores (0-100):');
  console.log(`  Performance   : ${score(cats.performance)}`);
  console.log(`  Accessibility : ${score(cats.accessibility)}`);
  console.log(`  Best Practices: ${score(cats['best-practices'])}`);
  console.log(`  SEO           : ${score(cats.seo)}`);

  console.log('\nCore Web Vitals & Timings:');
  for (const [k, label] of [
    ['server-response-time', 'TTFB'],
    ['first-contentful-paint', 'FCP '],
    ['largest-contentful-paint', 'LCP '],
    ['total-blocking-time', 'TBT '],
    ['cumulative-layout-shift', 'CLS ']
  ]) {
    console.log(`  ${label}: ${audits[k]?.displayValue || 'N/A'}`);
  }

  console.log(`\nFull report saved to: ${path.relative(process.cwd(), OUT_FILE)}`);
}

main().catch((err) => {
  console.error('[perf:lighthouse] Failed:', err.message);
  process.exit(1);
});
