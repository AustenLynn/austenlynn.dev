import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from './index.mjs';
import { validateSample } from './logic.mjs';

const good = {
  name: 'LCP',
  value: 1234.5,
  rating: 'good',
  path: '/work/evamed/',
  device: 'mobile',
};

const event = (body, { method = 'POST', raw = false } = {}) => ({
  requestContext: { http: { method, sourceIp: '203.0.113.9', userAgent: 'Mozilla/5.0 test' } },
  headers: { 'content-type': 'text/plain', 'user-agent': 'Mozilla/5.0 test' },
  body: raw ? body : JSON.stringify(body),
  isBase64Encoded: false,
});

const setup = () => {
  const lines = [];
  const handler = createHandler({ log: { info: (l) => lines.push(l), warn: () => {} } });
  return { handler, lines };
};

test('a valid sample is accepted and logged as one JSON line', async () => {
  const { handler, lines } = setup();
  const res = await handler(event(good));
  assert.equal(res.statusCode, 204);
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), {
    vital: 'LCP',
    value: 1234.5,
    rating: 'good',
    path: '/work/evamed/',
    device: 'mobile',
  });
});

test('nothing that identifies a visitor is logged', async () => {
  const { handler, lines } = setup();
  await handler(event(good));
  assert.doesNotMatch(lines[0], /203\.0\.113\.9|Mozilla/);
});

test('every Core Web Vital and the two loading metrics are accepted', () => {
  for (const name of ['LCP', 'CLS', 'INP', 'FCP', 'TTFB']) {
    const value = name === 'CLS' ? 0.02 : 300;
    assert.equal(validateSample({ ...good, name, value }).ok, true, name);
  }
});

test('unknown metrics, bad ratings and bad devices are rejected', () => {
  assert.equal(validateSample({ ...good, name: 'FID' }).ok, false);
  assert.equal(validateSample({ ...good, rating: 'great' }).ok, false);
  assert.equal(validateSample({ ...good, device: 'fridge' }).ok, false);
});

test('values out of range or not finite numbers are rejected', () => {
  assert.equal(validateSample({ ...good, value: -1 }).ok, false);
  assert.equal(validateSample({ ...good, value: 60_001 }).ok, false);
  assert.equal(validateSample({ ...good, name: 'CLS', value: 11 }).ok, false);
  assert.equal(validateSample({ ...good, value: '12' }).ok, false);
  assert.equal(validateSample({ ...good, value: Number.NaN }).ok, false);
});

test('paths must be site paths: no query, no fragment, no other host', () => {
  assert.equal(validateSample({ ...good, path: '/about/?ref=x' }).ok, false);
  assert.equal(validateSample({ ...good, path: '/about/#top' }).ok, false);
  assert.equal(validateSample({ ...good, path: 'https://evil.test/' }).ok, false);
  assert.equal(validateSample({ ...good, path: '//evil.test/' }).ok, false);
  assert.equal(validateSample({ ...good, path: `/${'a'.repeat(120)}/` }).ok, false);
});

test('extra fields are refused rather than silently stored', () => {
  assert.equal(validateSample({ ...good, email: 'ada@example.com' }).ok, false);
});

test('the handler refuses other methods, oversized and unreadable bodies', async () => {
  const { handler, lines } = setup();
  assert.equal((await handler(event(good, { method: 'GET' }))).statusCode, 405);
  assert.equal((await handler(event('x'.repeat(1025), { raw: true }))).statusCode, 413);
  assert.equal((await handler(event('{not json', { raw: true }))).statusCode, 400);
  assert.equal((await handler(event({ ...good, name: 'FID' }))).statusCode, 400);
  assert.equal(lines.length, 0);
});

test('base64 bodies from the function URL are decoded', async () => {
  const { handler, lines } = setup();
  const e = event(good);
  e.body = Buffer.from(e.body).toString('base64');
  e.isBase64Encoded = true;
  assert.equal((await handler(e)).statusCode, 204);
  assert.equal(lines.length, 1);
});

test('a batch of up to five samples is accepted, one log line each', async () => {
  const { handler, lines } = setup();
  const batch = [good, { ...good, name: 'CLS', value: 0.01 }, { ...good, name: 'FCP', value: 800 }];
  assert.equal((await handler(event(batch))).statusCode, 204);
  assert.deepEqual(
    lines.map((l) => JSON.parse(l).vital),
    ['LCP', 'CLS', 'FCP'],
  );
});

test('a batch is refused whole if any sample is bad, empty or too long', async () => {
  const { handler, lines } = setup();
  assert.equal((await handler(event([good, { ...good, name: 'FID' }]))).statusCode, 400);
  assert.equal((await handler(event([]))).statusCode, 400);
  assert.equal((await handler(event(Array(6).fill(good)))).statusCode, 400);
  assert.equal(lines.length, 0);
});
