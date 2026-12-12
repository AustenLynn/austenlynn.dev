import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cases, gradeCause, loadCases, once } from './cases.mjs';

test('the runner refuses to run without cases', () => {
  assert.throws(() => loadCases([]), /no cases/);
});

test('24 seeded regressions and 6 clean controls, each well-formed', () => {
  const list = loadCases(cases);
  assert.equal(list.filter((c) => c.kind === 'regression').length, 24);
  assert.equal(list.filter((c) => c.kind === 'control').length, 6);
});

test('a case edit that no longer applies fails loudly', () => {
  assert.throws(() => once('<p>a</p>', '<h1>', 'x'), /expected 1 match, found 0/);
  assert.throws(() => once('<p>a</p><p>b</p>', /<p>/, 'x'), /found 2/);
  assert.equal(once('a\nb\n', /^b\n/m, ''), 'a\n');
});

test('root cause is graded on file and wording, decided before the run', () => {
  const c = cases.find((x) => x.id === 'R01-broken-internal-link');
  const groups = [{ id: 'F1', check: 'broken-link' }];
  const item = (file, cause) => [
    { finding_ids: ['F1'], file, likely_cause: cause, proposed_fix: 'Fix the link.' },
  ];
  assert.equal(
    gradeCause(c, groups, item('src/pages/about.astro', 'The link points to /work/evamed-old/.'))
      .correct,
    true,
  );
  assert.equal(
    gradeCause(c, groups, item('src/pages/index.astro', 'The link points to /work/evamed-old/.'))
      .correct,
    false,
  );
  assert.equal(
    gradeCause(c, groups, item('src/pages/about.astro', 'Something is wrong.')).correct,
    false,
  );
  assert.equal(gradeCause(c, groups, null).graded, false);
});
