#!/usr/bin/env node
/**
 * Concurrent API Load Benchmark using Autocannon (`npm run perf:load`).
 * Measures real req/sec, p50, p95, p99 latency, and error rates under concurrent traffic.
 */

const autocannon = require('autocannon');

const BASE_URL = (process.argv.find((a) => a.startsWith('--url=')) || '--url=http://localhost:3000').split('=')[1];
const CONNECTIONS = parseInt((process.argv.find((a) => a.startsWith('--c=')) || '--c=20').split('=')[1], 10);
const DURATION = parseInt((process.argv.find((a) => a.startsWith('--d=')) || '--d=5').split('=')[1], 10);

const TARGETS = [
  '/api/healthz',
  '/api/articles?status=published&summaryOnly=1',
  '/api/org-full-tree',
  '/api/documents',
  '/api/public/search?q=phuc+loi'
];

function runOne(url) {
  return new Promise((resolve, reject) => {
    autocannon(
      { url, connections: CONNECTIONS, duration: DURATION, pipelining: 1 },
      (err, result) => (err ? reject(err) : resolve(result))
    );
  });
}

async function main() {
  console.log(`=== AUTOCANNON LOAD TEST (${CONNECTIONS} concurrent, ${DURATION}s each) @ ${BASE_URL} ===`);
  console.log(
    `${'Endpoint'.padEnd(46)} | ${'req/s'.padStart(7)} | ${'p50'.padStart(6)} | ${'p95'.padStart(6)} | ${'p99'.padStart(6)} | err/non2xx`
  );
  console.log('-'.repeat(100));

  for (const path of TARGETS) {
    const res = await runOne(`${BASE_URL}${path}`);
    const rps = Math.round(res.requests.average);
    const p50 = `${res.latency.p50}ms`;
    const p95 = `${res.latency.p90 ?? res.latency.p97_5}ms`;
    const p99 = `${res.latency.p99}ms`;
    const errs = `${res.errors}/${res.non2xx}`;
    console.log(
      `${path.padEnd(46)} | ${String(rps).padStart(7)} | ${p50.padStart(6)} | ${p95.padStart(6)} | ${p99.padStart(6)} | ${errs}`
    );
  }
}

main().catch((err) => {
  console.error('[perf:load] Failed:', err.message);
  process.exit(1);
});
