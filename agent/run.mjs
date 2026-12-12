#!/usr/bin/env node
// Site-ops agent: collect deterministic findings on the built site, ask
// Claude to triage them (only when there are any), and write the report.
// Posting to GitHub is a separate step (agent/github.mjs), run by the
// workflow, never by the model.
//
//   node agent/run.mjs [--mode schedule|pr] [--external] [--uptime uptime.jsonl]
//     [--lighthouse .lighthouseci/assertion-results.json] [--no-triage]
//     [--out site-ops.json] [--summary $GITHUB_STEP_SUMMARY]
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { collect, loadSources } from './collect.mjs';
import { group } from './findings.mjs';
import { renderComment, renderIssue, renderSummary } from './report.mjs';
import { createSite } from './site.mjs';
import { triage } from './triage.mjs';

const { values: args } = parseArgs({
  options: {
    mode: { type: 'string', default: 'schedule' },
    external: { type: 'boolean', default: false },
    uptime: { type: 'string' },
    lighthouse: { type: 'string' },
    'no-triage': { type: 'boolean', default: false },
    out: { type: 'string', default: 'site-ops.json' },
    summary: { type: 'string' },
  },
});

const root = process.cwd();
const readJsonLines = (f) =>
  readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const optional = (f, read) => (f && existsSync(f) ? read(f) : null);

const site = createSite({ root });
const { projects } = await import(new URL('../src/data/projects.ts', import.meta.url).href);
const browser = await chromium.launch();
let collected;
try {
  collected = await collect(site, {
    browser,
    sources: loadSources(site, projects),
    external: args.external,
    uptime: optional(args.uptime, readJsonLines),
    lighthouse: optional(args.lighthouse, (f) => JSON.parse(readFileSync(f, 'utf8'))),
  });
} finally {
  await browser.close();
}

const groups = group(collected.findings);
const canTriage = !args['no-triage'] && Boolean(process.env.ANTHROPIC_API_KEY);
const result = canTriage
  ? await triage(groups, { root })
  : {
      groups,
      items: null,
      usage: null,
      note: groups.length ? 'triage skipped (no ANTHROPIC_API_KEY or --no-triage)' : null,
    };

const report = {
  mode: args.mode,
  origin: collected.origin,
  pages: collected.snapshots.length,
  ...result,
  issue: renderIssue(result),
  comment: renderComment(result),
};
writeFileSync(args.out, JSON.stringify(report, null, 2));
const summary = renderSummary(result);
if (args.summary) appendFileSync(args.summary, summary + '\n');
console.log(summary);
