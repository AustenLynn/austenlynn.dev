// Minimal static server for dist/, used by the end-to-end tests. It mirrors
// what Nginx does in production: directory indexes, and 404.html for misses.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const port = Number(process.argv[2] ?? 4322);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

async function resolve(urlPath) {
  const file = path.join(root, path.normalize(decodeURIComponent(urlPath)));
  if (!file.startsWith(root)) return null;
  try {
    const info = await stat(file);
    if (info.isDirectory())
      return urlPath.endsWith('/') ? path.join(file, 'index.html') : { redirect: `${urlPath}/` };
    return file;
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  // Nginx forwards this to the vitals function; locally it is accepted and dropped.
  if (pathname === '/api/vitals') {
    req.resume();
    res.writeHead(req.method === 'POST' ? 204 : 405).end();
    return;
  }
  const found = await resolve(pathname);
  if (found?.redirect) {
    res.writeHead(301, { location: found.redirect }).end();
    return;
  }
  try {
    const file = found ?? path.join(root, '404.html');
    const body = await readFile(file);
    res.writeHead(found ? 200 : 404, {
      'content-type': types[path.extname(file)] ?? 'application/octet-stream',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(port, () => console.log(`serving dist on http://localhost:${port}`));
