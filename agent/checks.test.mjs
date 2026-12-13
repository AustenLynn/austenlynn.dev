import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from './site.mjs';
import { checkPage } from './checks/page.mjs';
import { checkSite } from './checks/site.mjs';
import { checkContent, numbersIn } from './checks/content.mjs';
import { checkExternal } from './checks/external.mjs';
import { checkLighthouse } from './checks/lighthouse.mjs';
import { checkUptime } from './checks/uptime.mjs';

const origin = 'https://example.dev';

/** A page snapshot as agent/browser.mjs extracts it, with nothing wrong. */
function snap(path = '/about/', over = {}) {
  return {
    path,
    title: 'About · Example',
    description: 'Who I am.',
    canonical: `${origin}${path}`,
    robots: null,
    h1: 1,
    imgs: [{ src: '/a.png', alt: 'A chart', width: '640', height: '360' }],
    links: ['/', '/work/', 'https://github.com/example', 'mailto:me@example.dev', '#main'],
    scripts: [{ src: '/_astro/site.js', inHead: false, async: false, defer: false, module: true }],
    subresources: ['/_astro/site.css', '/a.png'],
    inputs: [],
    jsonld: [
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: 'Ada',
        sameAs: ['https://github.com/example'],
      }),
    ],
    factText: '',
    cls: 0,
    resources: [{ url: '/a.png', bytes: 20_000 }],
    bytes: 60_000,
    ...over,
  };
}

const files = new Set(['/', '/work/', '/about/', '/a.png', '/_astro/site.js', '/_astro/site.css']);
const ctx = { origin, fileExists: (p) => files.has(p) };
const checks = (findings) => findings.map((f) => f.check).sort();

test('a clean page has no findings', () => {
  assert.deepEqual(checkPage(snap(), ctx), []);
});

test('page checks each detect their problem', () => {
  const cases = [
    [{ links: ['/missing/'] }, 'broken-link'],
    [{ imgs: [{ src: '/a.png', alt: null, width: '1', height: '1' }] }, 'img-alt'],
    [{ imgs: [{ src: '/a.png', alt: 'x', width: null, height: null }] }, 'img-dimensions'],
    [{ subresources: ['/gone.css'] }, 'missing-asset'],
    [{ canonical: null }, 'canonical'],
    [{ canonical: `${origin}/other/` }, 'canonical'],
    [{ description: '' }, 'meta-description'],
    [{ title: '' }, 'title'],
    [{ h1: 2 }, 'h1-count'],
    [{ h1: 0 }, 'h1-count'],
    [{ inputs: [{ name: 'email', labelled: false }] }, 'form-label'],
    [{ jsonld: ['{"@context": "https://schema.org", "@type": "Person",'] }, 'jsonld-syntax'],
    [
      { jsonld: [JSON.stringify({ '@context': 'https://schema.org', '@type': 'Persn' })] },
      'jsonld-schema',
    ],
    [
      {
        jsonld: [
          JSON.stringify({ '@context': 'https://schema.org', '@type': 'Person', name: 'Ada' }),
        ],
      },
      'jsonld-sameas',
    ],
    [
      {
        scripts: [
          { src: 'https://cdn.example.net/w.js', inHead: true, async: false, defer: false },
        ],
      },
      'third-party-script',
    ],
    [{ subresources: ['http://images.example.net/a.png'] }, 'mixed-content'],
    [{ cls: 0.25 }, 'layout-shift'],
    [{ resources: [{ url: '/big.png', bytes: 900_000 }] }, 'heavy-asset'],
    [{ bytes: 400_000 }, 'page-weight'],
  ];
  for (const [over, expected] of cases) {
    const found = checks(checkPage(snap('/about/', over), ctx));
    assert.ok(found.includes(expected), `${expected} not raised for ${JSON.stringify(over)}`);
  }
});

test('JSON-LD in @graph form is checked node by node', () => {
  const graph = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [{ '@type': 'Person', name: 'Ada', sameAs: ['https://x.dev'] }],
  });
  assert.deepEqual(checkPage(snap('/about/', { jsonld: [graph] }), ctx), []);
});

test('the 404 page needs no canonical, description or sitemap entry', () => {
  const page = snap('/404.html', { canonical: null, description: '', robots: 'noindex' });
  assert.deepEqual(checkPage(page, ctx), []);
});

function siteWith(over = {}) {
  const base = {
    'dist/llms.txt': `# Example\n- [About](${origin}/about/)\n- [EVAMED](${origin}/work/evamed/)\n`,
    'dist/robots.txt': `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap-index.xml\n`,
    'dist/sitemap-0.xml': `<urlset><url><loc>${origin}/</loc></url><url><loc>${origin}/about/</loc></url><url><loc>${origin}/work/evamed/</loc></url></urlset>`,
    'dist/index.html': '<h1>Home</h1>',
    'docker/site.conf.template': [
      "add_header Content-Security-Policy \"default-src 'none'; script-src 'self'\" always;",
      'add_header Strict-Transport-Security "max-age=63072000" always;',
      'add_header X-Content-Type-Options "nosniff" always;',
      'add_header X-Frame-Options "DENY" always;',
      'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
      'add_header Permissions-Policy "camera=()" always;',
    ].join('\n'),
  };
  return createSite({ files: { ...base, ...over } });
}
const pages = [
  snap('/'),
  snap('/about/'),
  snap('/work/evamed/'),
  snap('/404.html', { robots: 'noindex' }),
];

test('a clean site has no site-level findings', () => {
  assert.deepEqual(checkSite({ site: siteWith(), snapshots: pages, origin }), []);
});

test('site checks each detect their problem', () => {
  const run = (over, snaps = pages) =>
    checks(checkSite({ site: siteWith(over), snapshots: snaps, origin }));
  assert.ok(run({ 'dist/llms.txt': null }).includes('llms-missing'));
  assert.ok(run({ 'dist/llms.txt': `- [About](${origin}/about/)\n` }).includes('llms-entry'));
  assert.ok(
    run({ 'dist/robots.txt': 'User-agent: *\nDisallow: /work/\n' }).includes('robots-blocks'),
  );
  assert.ok(
    run({ 'dist/sitemap-0.xml': `<urlset><url><loc>${origin}/</loc></url></urlset>` }).includes(
      'sitemap-missing',
    ),
  );
  const noindex = pages.map((p) =>
    p.path === '/about/' ? { ...p, robots: 'noindex, follow' } : p,
  );
  assert.ok(run({}, noindex).includes('noindex'));
  const headers = siteWith()
    .text('docker/site.conf.template')
    .replace(/^.*X-Content-Type.*$/m, '');
  assert.ok(run({ 'docker/site.conf.template': headers }).includes('security-header'));
  assert.ok(
    run({ 'dist/index.html': '<p>TODO(owner): your notice period</p>' }).includes(
      'todo-placeholder',
    ),
  );
});

test('content check: every number on a case study must appear in its sources', () => {
  const snapshots = [
    snap('/work/drone/', { factText: 'Telemetry reaches the browser in under 1 s, at 50 Hz.' }),
  ];
  const sources = { drone: 'Latency under 1 s. The link runs at 50 Hz.' };
  assert.deepEqual(checkContent({ snapshots, sources }), []);
  const changed = [snap('/work/drone/', { factText: 'Telemetry reaches the browser at 75 Hz.' })];
  const found = checkContent({ snapshots: changed, sources });
  assert.deepEqual(checks(found), ['content-number']);
  assert.match(found[0].evidence, /75 ?Hz/);
});

test('content check: dates are not numbers, in sources or on the page', () => {
  // "2026-12-12" in a source must not vouch for a "12" on the page.
  const sources = { drone: 'Measured 2026-12-12 (and 2026-06): more than 10 hours a month.' };
  const ok = [snap('/work/drone/', { factText: 'More than 10 hours a month, as of 2026-12-12.' })];
  assert.deepEqual(checkContent({ snapshots: ok, sources }), []);
  const changed = [snap('/work/drone/', { factText: 'More than 12 hours a month.' })];
  const found = checkContent({ snapshots: changed, sources });
  assert.deepEqual(checks(found), ['content-number']);
  assert.match(found[0].evidence, /"12"/);
  assert.deepEqual(
    numbersIn('2026-12-12, 2026-06 and 1.5 s').map((n) => n.token),
    ['1.5s'],
  );
});

test('content check ignores years and pages without sources', () => {
  const snapshots = [
    snap('/work/drone/', { factText: 'Built in 2026 at 50 Hz.' }),
    snap('/work/other/', { factText: '9000 users' }),
  ];
  assert.deepEqual(checkContent({ snapshots, sources: { drone: '50 Hz' } }), []);
});

test('external links: 404 and DNS failures are findings; bot walls are not', async () => {
  const answers = {
    'https://ok.dev/': 200,
    'https://gone.dev/x': 404,
    'https://linkedin.example/in/a': 999,
    'https://nowhere.invalid/': 'ENOTFOUND',
  };
  const fetch = async (url) => {
    const a = answers[url];
    if (typeof a === 'string')
      throw Object.assign(new Error('fetch failed'), { cause: { code: a } });
    return { status: a };
  };
  const found = await checkExternal(
    [
      { url: 'https://ok.dev/', from: '/' },
      { url: 'https://gone.dev/x', from: '/about/' },
      { url: 'https://linkedin.example/in/a', from: '/' },
      { url: 'https://nowhere.invalid/', from: '/' },
    ],
    { fetch },
  );
  assert.deepEqual(checks(found), ['broken-external-link', 'broken-external-link']);
  assert.ok(found.some((f) => f.location === '/about/' && /404/.test(f.evidence)));
});

test('lighthouse: failed budget assertions become findings', () => {
  const results = [
    {
      name: 'maxNumericValue',
      auditId: 'largest-contentful-paint',
      url: 'http://localhost:4322/',
      passed: false,
      actual: 3100,
      expected: 2500,
      level: 'error',
    },
    {
      name: 'minScore',
      auditId: 'categories:seo',
      url: 'http://localhost:4322/about/',
      passed: true,
      actual: 1,
      expected: 1,
      level: 'error',
    },
  ];
  const found = checkLighthouse(results);
  assert.deepEqual(checks(found), ['lighthouse-budget']);
  assert.equal(found[0].location, '/');
  assert.match(found[0].evidence, /largest-contentful-paint.*3100.*2500/);
});

test('uptime: failures in the last day are findings', () => {
  const now = new Date('2026-12-12T12:00:00Z');
  const lines = [
    { time: '2026-12-10T12:00:00Z', ok: false, failure: 'down' },
    { time: '2026-12-12T08:00:00Z', ok: true },
    { time: '2026-12-12T09:00:00Z', ok: false, failure: 'slow', ms: 7000 },
  ];
  const found = checkUptime(lines, { now });
  assert.deepEqual(checks(found), ['uptime']);
  assert.match(found[0].evidence, /slow/);
  assert.deepEqual(checkUptime(lines.slice(0, 2), { now }), []);
});

test('site view: overlay replaces, adds and deletes files without touching disk', () => {
  const site = createSite({ files: { 'dist/a.html': 'a', 'dist/b.html': 'b' } });
  const changed = site.with({ 'dist/a.html': 'A', 'dist/c.html': 'c', 'dist/b.html': null });
  assert.deepEqual(changed.list('dist/'), ['dist/a.html', 'dist/c.html']);
  assert.equal(changed.text('dist/a.html'), 'A');
  assert.equal(site.text('dist/a.html'), 'a');
  assert.equal(changed.exists('dist/b.html'), false);
});
