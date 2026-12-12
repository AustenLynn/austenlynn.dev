import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from './index.mjs';
import {
  clean,
  formatEmail,
  isAllowedOrigin,
  parseBody,
  parseOrigins,
  validate,
} from './logic.mjs';

const good = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  message: 'We need a dashboard for our workshop machines.',
  company: '',
  company_website: '',
  elapsedMs: 9000,
};

const event = (
  body,
  { origin = 'https://site.test', type = 'application/json', method = 'POST' } = {},
) => ({
  requestContext: { http: { method, sourceIp: '203.0.113.9' } },
  headers: { origin, 'content-type': type },
  body: typeof body === 'string' ? body : JSON.stringify(body),
  isBase64Encoded: false,
});

function setup(overrides = {}) {
  const sent = [];
  const counts = new Map();
  const logs = [];
  const handler = createHandler({
    env: {
      ALLOWED_ORIGINS: 'https://site.test, https://www.site.test/',
      RATE_PER_SENDER: '2',
      RATE_PER_DAY: '3',
    },
    send: async (mail) => void sent.push(mail),
    store: {
      saltFor: async () => 'salt',
      increment: async (key) => {
        counts.set(key, (counts.get(key) ?? 0) + 1);
        return counts.get(key);
      },
    },
    now: () => new Date('2026-12-01T10:00:00Z'),
    log: { info: (l) => logs.push(l), warn: (l) => logs.push(l), error: (l) => logs.push(l) },
    ...overrides,
  });
  return { handler, sent, counts, logs };
}

test('origins are parsed and compared without trailing slashes', () => {
  const allowed = parseOrigins('https://a.test/, https://b.test');
  assert.deepEqual(allowed, ['https://a.test', 'https://b.test']);
  assert.ok(isAllowedOrigin('https://a.test', allowed));
  assert.ok(!isAllowedOrigin('https://evil.test', allowed));
  assert.ok(!isAllowedOrigin(undefined, allowed));
});

test('clean strips control characters and can force one line', () => {
  assert.equal(clean('  a\u0000b\u0007 '), 'ab');
  assert.equal(clean('Ada\r\nBcc: x@y.z', { singleLine: true }), 'Ada Bcc: x@y.z');
  assert.equal(clean(42), '');
});

test('validate accepts a good submission and cleans it', () => {
  const result = validate({ ...good, name: ' Ada\nLovelace ' });
  assert.equal(result.ok, true);
  assert.equal(result.value.name, 'Ada Lovelace');
});

test('validate rejects bad input with a readable message', () => {
  assert.match(validate({ ...good, name: '' }).error, /name/);
  assert.match(validate({ ...good, email: 'not-an-email' }).error, /email/);
  assert.match(validate({ ...good, email: 'a@b.c, d@e.fg' }).error, /email/);
  assert.match(validate({ ...good, message: 'too short' }).error, /a little more/);
  assert.match(validate({ ...good, message: 'x'.repeat(4001) }).error, /too long/);
});

test('validate flags the trap field and instant submissions as spam', () => {
  assert.equal(validate({ ...good, company_website: 'http://spam.test' }).spam, true);
  assert.equal(validate({ ...good, elapsedMs: 300 }).spam, true);
  // A plain form post carries no timing, so it is not judged on it.
  assert.equal(validate({ ...good, elapsedMs: undefined }, 'form').spam, undefined);
});

test('parseBody reads JSON and form posts and rejects the rest', () => {
  assert.equal(parseBody(event(good)).kind, 'json');
  assert.equal(
    parseBody(event('name=Ada&email=a%40b.co', { type: 'application/x-www-form-urlencoded' })).data
      .email,
    'a@b.co',
  );
  assert.equal(parseBody(event('{oops')).error, 'bad_body');
  assert.equal(parseBody(event('[1]')).error, 'bad_body');
  assert.equal(parseBody(event('hi', { type: 'text/plain' })).error, 'bad_type');
  assert.equal(parseBody(event('x'.repeat(13000))).error, 'too_large');
  const b64 = {
    ...event(''),
    body: Buffer.from(JSON.stringify(good)).toString('base64'),
    isBase64Encoded: true,
  };
  assert.equal(parseBody(b64).data.name, 'Ada Lovelace');
});

test('formatEmail leaves out an empty company', () => {
  const { subject, text } = formatEmail({ ...good });
  assert.equal(subject, 'New message from Ada Lovelace');
  assert.ok(!text.includes('Company:'));
});

test('formatEmail names the company when given, in the subject too', () => {
  const { subject, text } = formatEmail({ ...good, company: 'Clara' });
  assert.equal(subject, 'New message from Ada Lovelace (Clara)');
  assert.ok(text.includes('Company:  Clara'));
});

test('validate keeps the company on one line and limits its length', () => {
  assert.equal(validate({ ...good, company: ' Clara\nInc ' }).value.company, 'Clara Inc');
  assert.match(validate({ ...good, company: 'x'.repeat(101) }).error, /company/i);
});

test('old budget and timeline fields are ignored, not emailed', () => {
  const result = validate({ ...good, budget: '5k', timeline: 'May' });
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.value).sort(), ['company', 'email', 'message', 'name']);
});

test('handler sends a valid message and replies ok', async () => {
  const { handler, sent } = setup();
  const res = await handler(event(good));
  assert.equal(res.statusCode, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].replyTo, 'ada@example.com');
});

test('handler redirects a plain form post to the thanks page', async () => {
  const { handler, sent } = setup();
  const body = new URLSearchParams({ ...good, elapsedMs: '' }).toString();
  const res = await handler(event(body, { type: 'application/x-www-form-urlencoded' }));
  assert.equal(res.statusCode, 303);
  assert.equal(res.headers.location, 'https://site.test/contact/thanks/');
  assert.equal(sent.length, 1);
});

test('handler refuses other origins and other methods', async () => {
  const { handler, sent } = setup();
  assert.equal((await handler(event(good, { origin: 'https://evil.test' }))).statusCode, 403);
  assert.equal((await handler(event(good, { method: 'GET' }))).statusCode, 405);
  assert.equal(sent.length, 0);
});

test('handler pretends success for spam and sends nothing', async () => {
  const { handler, sent, counts } = setup();
  const res = await handler(event({ ...good, company_website: 'x' }));
  assert.equal(res.statusCode, 200);
  assert.equal(sent.length, 0);
  assert.equal(counts.size, 0);
});

test('handler limits messages per sender and per day', async () => {
  const { handler, sent } = setup();
  assert.equal((await handler(event(good))).statusCode, 200);
  assert.equal((await handler(event(good))).statusCode, 200);
  assert.equal((await handler(event(good))).statusCode, 429);
  assert.equal(sent.length, 2);
});

test('handler never logs the message or the sender', async () => {
  const { handler, logs } = setup({
    send: async () => {
      throw Object.assign(new Error('boom ada@example.com'), { name: 'MessageRejected' });
    },
  });
  const res = await handler(event(good));
  assert.equal(res.statusCode, 500);
  const all = logs.join('\n');
  assert.ok(all.includes('MessageRejected'));
  assert.ok(!all.includes('ada@example.com'));
  assert.ok(!all.includes('dashboard'));
});
