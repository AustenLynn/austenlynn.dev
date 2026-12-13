import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKER, plan, renderComment, renderIssue, renderSummary, sanitize } from './report.mjs';

const groups = [
  {
    id: 'F1',
    check: 'broken-link',
    severity: 'high',
    locations: ['/about/'],
    evidence: 'link to /wrok/',
  },
  { id: 'F2', check: 'img-alt', severity: 'high', locations: ['/', '/work/'], evidence: 'no alt' },
];
const triaged = {
  groups,
  summary: 'Two problems from one change.',
  items: [
    {
      finding_ids: ['F1'],
      severity: 'high',
      likely_cause: 'Typo in the href.',
      file: 'src/pages/about.astro',
      proposed_fix: 'Use /work/.',
    },
  ],
  usage: {
    model: 'claude-opus-5-5',
    input: 2500,
    output: 500,
    cacheRead: 0,
    cacheWrite: 0,
    costUsd: 0.02,
    turns: 2,
  },
  note: null,
};
const clean = { groups: [], items: [], usage: null, note: null };

test('issue and comment list every finding with its triage', () => {
  const issue = renderIssue(triaged);
  assert.match(issue.title, /2 findings/);
  for (const text of [issue.body, renderComment(triaged)]) {
    assert.match(text, /F1/);
    assert.match(text, /F2/);
    assert.match(text, /src\/pages\/about\.astro/);
    assert.match(text, /Typo in the href/);
    assert.match(text, /not triaged/i, 'F2 has no triage item and says so');
  }
  assert.ok(renderComment(triaged).startsWith(MARKER));
});

test('untriaged results still list the findings', () => {
  const raw = { groups, items: null, usage: null, note: 'triage skipped (no ANTHROPIC_API_KEY)' };
  const body = renderIssue(raw).body;
  assert.match(body, /broken-link/);
  assert.match(body, /triage skipped/);
});

test('no findings: nothing to post; an open issue is closed', () => {
  assert.equal(renderIssue(clean), null);
  assert.deepEqual(plan({ ...clean, mode: 'schedule' }, { openIssue: null }), []);
  const actions = plan({ ...clean, mode: 'schedule' }, { openIssue: { number: 7 } });
  assert.deepEqual(
    actions.map((a) => a.type),
    ['comment-issue', 'close-issue'],
  );
  assert.equal(actions[1].number, 7);
  assert.deepEqual(plan({ ...clean, mode: 'pr' }, { existingComment: null }), []);
});

test('findings: create or update, never duplicate', () => {
  const report = {
    ...triaged,
    mode: 'schedule',
    issue: renderIssue(triaged),
    comment: renderComment(triaged),
  };
  assert.deepEqual(
    plan(report, { openIssue: null }).map((a) => a.type),
    ['create-issue'],
  );
  assert.deepEqual(
    plan(report, { openIssue: { number: 3 } }).map((a) => a.type),
    ['update-issue'],
  );
  const pr = { ...report, mode: 'pr' };
  assert.deepEqual(
    plan(pr, { existingComment: null }).map((a) => a.type),
    ['create-comment'],
  );
  assert.deepEqual(
    plan(pr, { existingComment: { id: 9 } }).map((a) => a.type),
    ['update-comment'],
  );
});

test('model text cannot mention people, inject HTML or images', () => {
  const s = sanitize('Ping @maintainer <img src=x onerror=alert(1)> ![x](https://evil/x.png)');
  assert.doesNotMatch(s, /@maintainer/);
  assert.doesNotMatch(s, /<img/);
  assert.doesNotMatch(s, /!\[/);
});

test('summary shows tokens and estimated cost', () => {
  const s = renderSummary(triaged);
  assert.match(s, /2,?500/);
  assert.match(s, /500/);
  assert.match(s, /\$0\.02/);
  assert.match(s, /claude-opus-5-5/);
  assert.match(renderSummary(clean), /no findings/i);
});
