import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAILURES, check, classify, decide, summarize } from './uptime.mjs';

const ok = { status: 200, ms: 180, body: '<h1>Web apps that work with the real world.</h1>' };
const marker = 'real world';

test('a fast 200 with the expected text is up', () => {
  assert.deepEqual(classify(ok, { marker }), { ok: true, failure: null });
});

test('each kind of failure is named', () => {
  assert.equal(classify({ status: 503, ms: 90, body: '' }, { marker }).failure, 'down');
  assert.equal(classify({ status: 404, ms: 90, body: '' }, { marker }).failure, 'down');
  assert.equal(classify({ ...ok, ms: 9000 }, { marker }).failure, 'slow');
  assert.equal(
    classify({ ...ok, body: '<h1>Welcome to nginx</h1>' }, { marker }).failure,
    'content',
  );
  assert.equal(classify({ error: 'ENOTFOUND austenlynn.dev' }, { marker }).failure, 'dns');
  assert.equal(classify({ error: 'CERT_HAS_EXPIRED' }, { marker }).failure, 'tls');
  assert.equal(classify({ error: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }, { marker }).failure, 'tls');
  assert.equal(classify({ error: 'ETIMEDOUT' }, { marker }).failure, 'down');
});

test('every failure kind has a section in the runbook', () => {
  const runbook = readFileSync(new URL('../docs/runbook.md', import.meta.url), 'utf8');
  for (const [kind, { heading }] of Object.entries(FAILURES)) {
    assert.match(runbook, new RegExp(`^## ${heading}$`, 'm'), `${kind}: "## ${heading}"`);
  }
});

test('a failure with no open incident opens one', () => {
  assert.deepEqual(decide({ ok: false, failure: 'down' }, null), { action: 'open' });
});

test('a failure with an open incident adds to it instead of opening another', () => {
  assert.deepEqual(decide({ ok: false, failure: 'down' }, { number: 7 }), {
    action: 'comment',
    issue: 7,
  });
});

test('recovery closes the open incident; all clear does nothing', () => {
  assert.deepEqual(decide({ ok: true }, { number: 7 }), { action: 'close', issue: 7 });
  assert.deepEqual(decide({ ok: true }, null), { action: 'none' });
});

test('uptime and time to detect are computed from the log', () => {
  const log = [
    { time: '2026-12-12T10:00:00Z', ok: true },
    { time: '2026-12-12T10:10:00Z', ok: false, failure: 'down' },
    { time: '2026-12-12T10:20:00Z', ok: false, failure: 'down' },
    { time: '2026-12-12T10:30:00Z', ok: true },
  ];
  assert.deepEqual(summarize(log), {
    checks: 4,
    failed: 2,
    uptimePercent: 50,
    incidents: 1,
    from: '2026-12-12T10:00:00Z',
    to: '2026-12-12T10:30:00Z',
  });
});

test('check() reports what the server answered, without throwing', async () => {
  const fake = async () => new Response('hello real world', { status: 200 });
  const r = await check('https://site.test/', { fetch: fake });
  assert.equal(r.status, 200);
  assert.match(r.body, /real world/);
  assert.equal(typeof r.ms, 'number');
  const broken = async () => {
    throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
  };
  assert.deepEqual(Object.keys(await check('https://site.test/', { fetch: broken })).sort(), [
    'error',
    'ms',
  ]);
});

test('the incident issue names the failure, the evidence and the runbook section', async () => {
  const { incidentText } = await import('./uptime.mjs');
  const text = incidentText(
    { time: '2026-12-12T10:10:00Z', ok: false, failure: 'down', status: 503, ms: 92 },
    { url: 'https://austenlynn.dev/', runbook: 'https://github.com/o/r/blob/main/docs/runbook.md' },
  );
  assert.equal(text.title, 'Incident: site down or erroring');
  assert.match(text.body, /503/);
  assert.match(text.body, /2026-12-12T10:10:00Z/);
  assert.match(text.body, /runbook\.md#site-down-or-erroring/);
  assert.equal(text.labels.includes('incident'), true);
});
