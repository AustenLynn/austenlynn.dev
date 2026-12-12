import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cacheFor, parseNginxHeaders } from '../lib/nginx-headers.mjs';
import generated from './headers.generated.json' with { type: 'json' };
import { createWorker } from './worker.mjs';

const template = readFileSync(new URL('../docker/site.conf.template', import.meta.url), 'utf8');
const nginx = parseNginxHeaders(template);
const CONTACT = 'https://abc123.lambda-url.us-east-1.on.aws';

/** What Nginx sends for a path: every add_header, with the cache map applied. */
function nginxHeaders(pathname) {
  const out = { 'cache-control': cacheFor(pathname, nginx.cache) };
  for (const { name, value } of nginx.headers) {
    out[name.toLowerCase()] = value.replaceAll('${CONTACT_ORIGIN}', CONTACT);
  }
  return out;
}

const assets = {
  fetch: async (req) => {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/missing'))
      return new Response('<h1>Not found</h1>', {
        status: 404,
        headers: { 'content-type': 'text/html' },
      });
    return new Response('body', {
      status: 200,
      headers: {
        'content-type': 'text/plain',
        'cache-control': 'public, max-age=0, must-revalidate',
      },
    });
  },
};
const env = {
  ASSETS: assets,
  CONTACT_ORIGIN: CONTACT,
  VITALS_ENDPOINT: 'https://vitals.example.test/',
};
const ctx = () => {
  const waits = [];
  return { waits, waitUntil: (p) => waits.push(p) };
};

test('the generated header file matches the Nginx config', () => {
  assert.deepEqual(generated, nginx, 'run node scripts/build-cf-headers.mjs');
});

test('every kind of file gets exactly the headers Nginx sends', async () => {
  const worker = createWorker();
  const paths = [
    '/',
    '/about/',
    '/llms.txt',
    '/_astro/site.Ab12.js',
    '/fonts/inter.woff2',
    '/og/default.png',
    '/favicon.svg',
    '/site.webmanifest',
    '/missing/',
  ];
  for (const p of paths) {
    const res = await worker.fetch(new Request(`https://austenlynn.dev${p}`), env, ctx());
    const expected = nginxHeaders(p);
    for (const [name, value] of Object.entries(expected)) {
      assert.equal(res.headers.get(name), value, `${p}: ${name}`);
    }
    assert.doesNotMatch(
      res.headers.get('content-security-policy'),
      /\$\{/,
      'no unfilled placeholder',
    );
  }
  const missing = await worker.fetch(new Request('https://austenlynn.dev/missing/'), env, ctx());
  assert.equal(missing.status, 404);
});

test('health check', async () => {
  const res = await createWorker().fetch(new Request('https://austenlynn.dev/healthz'), env, ctx());
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok\n');
});

test('vitals: method, size and shape are checked at the edge', async () => {
  const worker = createWorker({ fetch: async () => new Response(null, { status: 204 }) });
  const post = (body) => new Request('https://austenlynn.dev/api/vitals', { method: 'POST', body });
  assert.equal(
    (await worker.fetch(new Request('https://austenlynn.dev/api/vitals'), env, ctx())).status,
    405,
  );
  assert.equal((await worker.fetch(post('x'.repeat(2000)), env, ctx())).status, 413);
  assert.equal((await worker.fetch(post('{"name":"LCP"}'), env, ctx())).status, 400);
  assert.equal((await worker.fetch(post('not json'), env, ctx())).status, 400);
});

test('vitals: a valid batch is forwarded without anything that identifies the visitor', async () => {
  const sent = [];
  const worker = createWorker({
    fetch: async (req) => (sent.push(req), new Response(null, { status: 204 })),
  });
  const sample = { name: 'LCP', value: 1200, rating: 'good', path: '/about/', device: 'mobile' };
  const c = ctx();
  const req = new Request('https://austenlynn.dev/api/vitals', {
    method: 'POST',
    body: JSON.stringify([sample]),
    headers: {
      'user-agent': 'Mozilla/5.0',
      cookie: 'a=b',
      'cf-connecting-ip': '203.0.113.9',
      'x-forwarded-for': '203.0.113.9',
      referer: 'https://austenlynn.dev/about/',
    },
  });
  const res = await worker.fetch(req, env, c);
  assert.equal(res.status, 204);
  await Promise.all(c.waits);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, env.VITALS_ENDPOINT);
  assert.deepEqual(JSON.parse(await sent[0].text()), [sample]);
  for (const h of ['user-agent', 'cookie', 'cf-connecting-ip', 'x-forwarded-for', 'referer']) {
    assert.equal(sent[0].headers.get(h), null, `${h} is not forwarded`);
  }
});

test('vitals: without an endpoint the beacon is accepted and dropped', async () => {
  const sent = [];
  const worker = createWorker({ fetch: async (r) => (sent.push(r), new Response(null)) });
  const body = JSON.stringify({
    name: 'CLS',
    value: 0.01,
    rating: 'good',
    path: '/',
    device: 'desktop',
  });
  const c = ctx();
  const res = await worker.fetch(
    new Request('https://austenlynn.dev/api/vitals', { method: 'POST', body }),
    { ...env, VITALS_ENDPOINT: '' },
    c,
  );
  assert.equal(res.status, 204);
  await Promise.all(c.waits);
  assert.equal(sent.length, 0);
});
