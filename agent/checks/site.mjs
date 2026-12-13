// Checks across the whole build: llms.txt, robots.txt, the sitemap, the
// security headers in the container's Nginx config, and owner placeholders.
import { MARK } from '../../lib/todos.mjs';
import { finding } from '../findings.mjs';

const isCaseStudy = (path) => /^\/work\/[^/]+\/$/.test(path);
const indexable = (snap) => !/noindex/i.test(snap.robots ?? '');

/** Required response headers, by the name Nginx sets them with. */
export const REQUIRED_HEADERS = [
  'Content-Security-Policy',
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'Permissions-Policy',
];

const NGINX_CONF = 'docker/site.conf.template';

function headersFrom(conf) {
  const headers = new Map();
  for (const m of conf.matchAll(/^\s*add_header\s+([\w-]+)\s+"([^"]*)"/gm)) {
    headers.set(m[1].toLowerCase(), m[2]);
  }
  return headers;
}

function robotsDisallows(text) {
  // Rules for the "*" group only; good enough for a site with one group.
  const rules = [];
  let star = false;
  for (const line of text.split('\n')) {
    const [key, ...rest] = line.split(':');
    const value = rest.join(':').trim();
    if (/^user-agent$/i.test(key.trim())) star = value === '*';
    else if (star && /^disallow$/i.test(key.trim()) && value) rules.push(value);
  }
  return rules;
}

/**
 * @param {{site: ReturnType<import('../site.mjs').createSite>, snapshots: object[], origin: string}} opts
 */
export function checkSite({ site, snapshots, origin }) {
  const out = [];
  const add = (check, severity, location, evidence) =>
    out.push(finding(check, severity, location, evidence));
  const pages = snapshots.filter(indexable);

  // llms.txt: present, and lists every case study.
  const llms = site.text('dist/llms.txt');
  if (llms == null) {
    add('llms-missing', 'high', '/llms.txt', 'the build has no llms.txt');
  } else {
    for (const p of pages.filter((s) => isCaseStudy(s.path))) {
      if (!llms.includes(origin + p.path)) {
        add(
          'llms-entry',
          'medium',
          '/llms.txt',
          `llms.txt does not list the case study ${origin + p.path}`,
        );
      }
    }
  }

  // robots.txt must not block an indexable page.
  const robots = site.text('dist/robots.txt');
  if (robots != null) {
    const rules = robotsDisallows(robots);
    for (const p of pages) {
      const rule = rules.find((r) => p.path.startsWith(r));
      if (rule)
        add(
          'robots-blocks',
          'high',
          '/robots.txt',
          `"Disallow: ${rule}" blocks ${p.path}, an indexable page`,
        );
    }
  }

  // Sitemap: every indexable page in it, nothing in it that is noindex or gone.
  const locs = new Set(
    site
      .list('dist/')
      .filter((f) => /^dist\/sitemap-\d+\.xml$/.test(f))
      .flatMap((f) => [...site.text(f).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())),
  );
  const byUrl = new Map(snapshots.map((s) => [origin + s.path, s]));
  for (const p of pages) {
    if (!locs.has(origin + p.path))
      add('sitemap-missing', 'medium', p.path, 'indexable page missing from the sitemap');
  }
  for (const loc of locs) {
    const page = byUrl.get(loc);
    const path = loc.startsWith(origin) ? loc.slice(origin.length) : loc;
    if (!page)
      add(
        'sitemap-dead',
        'medium',
        path,
        `the sitemap lists ${loc}, which the build does not have`,
      );
    else if (!indexable(page)) {
      add(
        'noindex',
        'high',
        path,
        `page is in the sitemap but has <meta name="robots" content="${page.robots}">`,
      );
    }
  }

  // Security headers the container sends on every response.
  const conf = site.text(NGINX_CONF);
  if (conf != null) {
    const headers = headersFrom(conf);
    for (const name of REQUIRED_HEADERS) {
      if (!headers.has(name.toLowerCase())) {
        add('security-header', 'high', NGINX_CONF, `${name} is no longer set`);
      }
    }
    const csp = headers.get('content-security-policy') ?? '';
    if (!headers.has('x-frame-options') && !/frame-ancestors/.test(csp)) {
      add(
        'security-header',
        'high',
        NGINX_CONF,
        'neither X-Frame-Options nor CSP frame-ancestors is set',
      );
    }
    if (/script-src[^;]*'unsafe-inline'/.test(csp)) {
      add('security-header', 'high', NGINX_CONF, "CSP allows 'unsafe-inline' scripts");
    }
  }

  // Owner placeholders that reached the build.
  for (const f of site.list('dist/').filter((f) => /\.(html|txt|xml|json|webmanifest)$/.test(f))) {
    const text = site.text(f);
    const count = text.split(MARK).length - 1;
    if (count) {
      add(
        'todo-placeholder',
        'high',
        `${f.slice('dist'.length)} (${count}×)`,
        `${MARK} placeholders reached the build`,
      );
    }
  }
  return out;
}
