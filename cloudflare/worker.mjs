// Cloudflare Worker for austenlynn.dev (Part E, option b). Not deployed:
// see docs/cloudflare-apply.md.
//
// The static build (dist/) is served by Workers static assets. This Worker
// runs first on every request and does what Nginx does in the container:
// - the same response headers (security headers and the cache map), read
//   from docker/site.conf.template at build time (headers.generated.json);
// - /healthz;
// - /api/vitals: checks the beacon and forwards it to the existing vitals
//   function without the visitor's address, browser or cookies.
// The contact form keeps posting to its Lambda function URL (CONTACT_ORIGIN).
import { MAX_BODY, validateBatch } from '../functions/vitals/logic.mjs';
import config from './headers.generated.json' with { type: 'json' };

const cacheRules = config.cache.rules.map((r) => ({ re: new RegExp(r.pattern), value: r.value }));
const cacheFor = (pathname) =>
  cacheRules.find((r) => r.re.test(pathname))?.value ?? config.cache.default;

function withHeaders(response, pathname, env) {
  const res = new Response(response.body, response);
  res.headers.set('Cache-Control', cacheFor(pathname));
  for (const { name, value } of config.headers) {
    res.headers.set(name, value.replaceAll('${CONTACT_ORIGIN}', env.CONTACT_ORIGIN ?? ''));
  }
  return res;
}

const plain = (status, body = null) => new Response(body, { status });

async function vitals(request, env, ctx, upstream) {
  if (request.method !== 'POST') return plain(405);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) return plain(413);
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return plain(400);
  }
  const result = validateBatch(data);
  if (!result.ok) return plain(400);
  if (env.VITALS_ENDPOINT) {
    // A fresh request: only the body and its type, nothing about the visitor.
    const forward = new Request(env.VITALS_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: raw,
    });
    ctx.waitUntil(upstream(forward).catch(() => {}));
  }
  return plain(204);
}

/** @param {{fetch?: typeof fetch}} deps */
export function createWorker({ fetch: upstream = (r) => fetch(r) } = {}) {
  return {
    async fetch(request, env, ctx) {
      const { pathname } = new URL(request.url);
      let response;
      if (pathname === '/healthz')
        response = new Response('ok\n', { headers: { 'content-type': 'text/plain' } });
      else if (pathname === '/api/vitals') response = await vitals(request, env, ctx, upstream);
      else response = await env.ASSETS.fetch(request);
      return withHeaders(response, pathname, env);
    },
  };
}

export default createWorker();
