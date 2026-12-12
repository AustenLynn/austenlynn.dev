// Writes cloudflare/headers.generated.json from the Nginx config, so the
// Cloudflare Worker sends the same headers as the container. A test
// (cloudflare/worker.test.mjs) fails if this file is out of date.
//
//   node scripts/build-cf-headers.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { parseNginxHeaders } from '../lib/nginx-headers.mjs';

const conf = readFileSync(new URL('../docker/site.conf.template', import.meta.url), 'utf8');
const out = new URL('../cloudflare/headers.generated.json', import.meta.url);
writeFileSync(out, JSON.stringify(parseNginxHeaders(conf), null, 2) + '\n');
console.log('wrote cloudflare/headers.generated.json');
