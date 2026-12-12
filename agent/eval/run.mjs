#!/usr/bin/env node
// Evaluation of the site-ops agent: 24 seeded regressions and 6 clean
// controls (agent/eval/cases.mjs), each applied in memory to the current
// build. Reports detection rate, false positives and, when an Anthropic API
// key is available, the correct root-cause rate of the model's triage.
//
//   npm run build && npm run eval:agent -- [--write docs/eval/<date>.md] [--only R01-...]
//     [--no-external] [--no-triage]
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { collect, loadSources } from '../collect.mjs';
import { group } from '../findings.mjs';
import { createSite } from '../site.mjs';
import { DEFAULT_MODEL, triage } from '../triage.mjs';
import { cases as allCases, gradeCause, loadCases } from './cases.mjs';

const { values: args } = parseArgs({
  options: {
    write: { type: 'string' },
    only: { type: 'string' },
    'no-external': { type: 'boolean', default: false },
    'no-triage': { type: 'boolean', default: false },
  },
});

const root = new URL('../..', import.meta.url).pathname;
const list = loadCases(args.only ? allCases.filter((c) => c.id === args.only) : allCases);
const withTriage = !args['no-triage'] && Boolean(process.env.ANTHROPIC_API_KEY);

const real = createSite({ root });
if (!real.exists('dist/index.html')) throw new Error('no build: run npm run build first');

// The evaluation base: the real build with the owner placeholders filled
// with neutral text (they are real findings, reported separately), and a
// source text for one case study so the content check has something to
// compare against.
const fill = {};
for (const f of real.list('dist/').filter((f) => /\.(html|txt|xml|json)$/.test(f))) {
  const t = real.text(f);
  if (t.includes('TODO(owner)')) {
    fill[f] = t.replace(/TODO\(owner\):\s*/g, '').replace(/TODO\(owner\)/g, 'Placeholder');
  }
}
// Real findings on the current build that are not placeholders, fixed in the
// base for the same reason (each is listed under "The real build").
const BASE_FIXES = [
  {
    why: 'the EVAMED repository is private, so its link answers 404 to visitors',
    find: 'https://github.com/AustenLynn/evamed-monorepo',
    replace: 'https://github.com/AustenLynn',
  },
];
for (const fix of BASE_FIXES) {
  for (const f of real.list('dist/').filter((f) => f.endsWith('.html'))) {
    const t = fill[f] ?? real.text(f);
    if (t.includes(fix.find)) fill[f] = t.replaceAll(fix.find, fix.replace);
  }
}
const fixture = readFileSync(
  new URL('./fixtures/drone-ground-control.md', import.meta.url),
  'utf8',
);
const base = real.with(fill);
const { projects } = await import(new URL('../../src/data/projects.ts', import.meta.url).href);
const sources = { ...loadSources(real, projects), 'drone-ground-control': fixture };

// A noisy 640x480 PNG of several hundred KiB: an unoptimised photo export.
const noise = Buffer.alloc(640 * 480 * 3);
let seed = 2463534242;
for (let i = 0; i < noise.length; i++) {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  noise[i] = seed & 255;
}
const heavyPng = await sharp(noise, { raw: { width: 640, height: 480, channels: 3 } })
  .png()
  .toBuffer();
const assets = { heavyPng };

const browser = await chromium.launch();
const browserVersion = browser.version();
const cache = new Map();
const opts = { browser, sources, external: !args['no-external'], cache };
const results = [];
let realFindings;
try {
  realFindings = group((await collect(real, opts)).findings);
  for (const c of list) {
    const started = performance.now();
    const site = base.with(c.edit(base, assets));
    const groups = group((await collect(site, opts)).findings);
    const checks = [...new Set(groups.map((g) => g.check))];
    const detected = c.kind === 'regression' ? c.expect.some((e) => checks.includes(e)) : null;
    let tri = null;
    let grade = null;
    if (withTriage && groups.length) {
      tri = await triage(groups, { root });
      if (c.kind === 'regression') grade = gradeCause(c, groups, tri.items);
    }
    const seconds = Math.round(performance.now() - started) / 1000;
    results.push({
      id: c.id,
      kind: c.kind,
      title: c.title,
      expect: c.expect ?? [],
      checks,
      groups,
      detected,
      triage: tri,
      grade,
      seconds,
    });
    const mark =
      c.kind === 'regression'
        ? detected
          ? 'detected'
          : 'MISSED'
        : groups.length
          ? `FALSE POSITIVE x${groups.length}`
          : 'clean';
    const cause = grade ? `  root cause: ${grade.correct ? 'correct' : 'wrong'}` : '';
    console.log(
      `${c.id.padEnd(30)} ${mark.padEnd(20)} ${checks.join(', ') || '-'}${cause}  (${seconds}s)`,
    );
  }
} finally {
  await browser.close();
}

const regs = results.filter((r) => r.kind === 'regression');
const controls = results.filter((r) => r.kind === 'control');
const graded = regs.filter((r) => r.grade?.graded);
const usage = results.filter((r) => r.triage?.usage).map((r) => r.triage.usage);
const sum = (k) => usage.reduce((n, u) => n + (u[k] ?? 0), 0);
const metrics = {
  detection: `${regs.filter((r) => r.detected).length}/${regs.length}`,
  falsePositives: controls.reduce((n, r) => n + r.groups.length, 0),
  controlsWithFindings: `${controls.filter((r) => r.groups.length).length}/${controls.length}`,
  rootCause: withTriage
    ? `${graded.filter((r) => r.grade.correct).length}/${graded.length}`
    : 'unmeasured (no ANTHROPIC_API_KEY)',
  tokens: withTriage
    ? {
        input: sum('input'),
        output: sum('output'),
        cacheRead: sum('cacheRead'),
        costUsd: Math.round(sum('costUsd') * 100) / 100,
      }
    : null,
  seconds: Math.round(results.reduce((n, r) => n + r.seconds, 0)),
};
console.log('\n' + JSON.stringify(metrics, null, 2));

if (args.write) {
  const sh = (cmd) => execSync(cmd, { cwd: root, encoding: 'utf8' }).trim();
  const commit =
    sh('git rev-parse --short HEAD') +
    (sh('git status --porcelain') ? ' (with uncommitted changes)' : '');
  const date = new Date().toISOString().slice(0, 10);
  const code = (s) => `\`${s}\``;
  const outcome = (r) =>
    r.kind === 'regression'
      ? r.detected
        ? 'yes'
        : '**no**'
      : r.groups.length
        ? `**${r.groups.length} finding(s)**`
        : 'none';
  const cause = (r) =>
    r.grade
      ? r.grade.correct
        ? 'correct'
        : `wrong (${r.grade.file ?? r.grade.why})`
      : withTriage
        ? '-'
        : 'unmeasured';
  const row = (r) =>
    `| ${r.id} | ${r.title} | ${r.expect.map(code).join(' or ') || '(none)'} | ${outcome(r)} | ${r.checks.map(code).join(', ') || '-'} | ${cause(r)} |`;
  const external = args['no-external']
    ? ''
    : ', and external links over the network (one request per unique URL, cached across cases)';
  const md = `# Site-ops agent evaluation, ${date}

Generated by \`npm run eval:agent -- --write ${args.write}${args['no-external'] ? ' --no-external' : ''}\` at commit
${commit}, Node ${process.version}, Chromium ${browserVersion}${withTriage ? `, triage model \`${DEFAULT_MODEL}\`` : ''}.

## Results

| metric | value |
| --- | --- |
| Detection rate (seeded regressions where the expected check fired) | **${metrics.detection}** |
| False positives (finding groups raised on the clean controls) | **${metrics.falsePositives}** (${metrics.controlsWithFindings} controls with any finding) |
| Correct root-cause rate (model triage, graded on file and wording) | **${metrics.rootCause}** |
| Tokens and cost | ${metrics.tokens ? `${metrics.tokens.input.toLocaleString('en-US')} input, ${metrics.tokens.output.toLocaleString('en-US')} output, about $${metrics.tokens.costUsd}` : 'none: no model call was made'} |
| Wall time | ${metrics.seconds} s for ${results.length} cases |

## Method

- Each case is an edit applied in memory to the current build (\`dist/\`) or
  the container's Nginx config; nothing on disk changes. The cases, their
  expected checks and their expected root causes are in
  \`agent/eval/cases.mjs\`, written before any run.
- The base for every case is the real build with its owner placeholders
  (\`TODO(owner)\`) filled with neutral text${BASE_FIXES.length ? ', and these other real findings fixed: ' + BASE_FIXES.map((f) => f.why).join('; ') : ''}.
  They are listed under "The real build". The drone case study gets
  a source text (\`agent/eval/fixtures/\`) so the content check has
  something to compare against.
- Every check runs on every page for every case: a browser snapshot (DOM,
  layout shift after load, bytes loaded), axe (WCAG 2.2 AA tags), the
  site-wide checks (llms.txt, robots.txt, sitemap, security headers,
  placeholders), the content check${external}.
- Detection: a regression counts when one of its expected checks fires.
  False positives: every finding group on a control counts.
- Root cause: the triage item that covers the expected finding must name an
  expected file and use an expected word.${withTriage ? '' : ' No API key was available for this run, so the model was not called and the rate is unmeasured.'}

## Cases

| case | what was seeded | expected check | detected / findings | checks that fired | root cause |
| --- | --- | --- | --- | --- | --- |
${results.map(row).join('\n')}

## Limits

- The checks and these cases were written together, by the same author, so
  the detection rate shows that each kind of regression on the list is
  caught on this site; it is not a blind benchmark. New kinds of
  regression need a new case before they count.
- One browser (desktop Chromium, 1280 by 800) and one network: the
  cross-browser and phone runs live in the end-to-end tests, and external
  link results depend on the sites linked to.
- Layout shift is measured for 1.5 s after load; a shift later than that is
  not seen.

## The real build

On the build as it is (placeholders not filled), the agent reports
${realFindings.length} finding group${realFindings.length === 1 ? '' : 's'}:

${realFindings.map((g) => `- \`${g.check}\` on ${g.locations.join(', ')}: ${g.evidence}`).join('\n') || '- none'}
`;
  writeFileSync(new URL(`../../${args.write}`, import.meta.url), md);
  writeFileSync(
    new URL(`../../${args.write.replace(/\.md$/, '.json')}`, import.meta.url),
    JSON.stringify({ metrics, results }, null, 2) + '\n',
  );
  console.log(`wrote ${args.write}`);
}
