// Serves a site view (agent/site.mjs) over HTTP on 127.0.0.1, overlay
// included, so the browser checks see exactly the seeded build.
import { createServer } from 'node:http';
import { fileFor } from './site.mjs';

const TYPES = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  webmanifest: 'application/manifest+json',
  pdf: 'application/pdf',
};

/** @returns {Promise<{url: string, close: () => Promise<void>}>} */
export function serveSite(site) {
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    const file = fileFor(site, pathname);
    const status = file ? 200 : 404;
    const served = file ?? 'dist/404.html';
    const body = site.read(served) ?? '';
    res.writeHead(status, {
      'content-type': TYPES[served.split('.').pop()] ?? 'application/octet-stream',
    });
    res.end(body);
  });
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      done({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}
