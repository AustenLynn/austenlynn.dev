// Summarise a Lighthouse CI run: per page, the median and range of each
// metric across runs. Reads the reports `lhci collect` leaves in
// .lighthouseci/. usage: node scripts/lh-summary.mjs [dir]
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '.lighthouseci';
const reports = readdirSync(dir)
  .filter((f) => /^lhr-.*\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));

const metrics = {
  perf: (r) => r.categories.performance.score * 100,
  a11y: (r) => r.categories.accessibility.score * 100,
  bp: (r) => r.categories['best-practices'].score * 100,
  seo: (r) => r.categories.seo.score * 100,
  'LCP ms': (r) => r.audits['largest-contentful-paint'].numericValue,
  'FCP ms': (r) => r.audits['first-contentful-paint'].numericValue,
  CLS: (r) => r.audits['cumulative-layout-shift'].numericValue,
  'TBT ms': (r) => r.audits['total-blocking-time'].numericValue,
  KiB: (r) => r.audits['total-byte-weight'].numericValue / 1024,
  'TTFB ms': (r) => r.audits['server-response-time'].numericValue,
};

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const fmt = (name, v) =>
  name === 'CLS' ? v.toFixed(3) : name === 'KiB' ? v.toFixed(0) : Math.round(v).toString();

const byPage = new Map();
for (const r of reports) {
  const path = new URL(r.finalDisplayedUrl ?? r.finalUrl).pathname;
  byPage.set(path, [...(byPage.get(path) ?? []), r]);
}

const names = Object.keys(metrics);
console.log(`| Page | Runs | ${names.join(' | ')} |`);
console.log(`| --- | --- | ${names.map(() => '---').join(' | ')} |`);
for (const [path, runs] of [...byPage].sort()) {
  const cells = names.map((n) => {
    const xs = runs.map(metrics[n]);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const m = fmt(n, median(xs));
    return lo === hi ? m : `${m} (${fmt(n, lo)}–${fmt(n, hi)})`;
  });
  console.log(`| \`${path}\` | ${runs.length} | ${cells.join(' | ')} |`);
}
const r0 = reports[0];
console.log(
  `\nLighthouse ${r0.lighthouseVersion}, ${r0.configSettings.formFactor}, ` +
    `throttling ${r0.configSettings.throttlingMethod}, ${r0.environment.hostUserAgent.match(/Chrome\/[\d.]+/)?.[0]}`,
);
