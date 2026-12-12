// Loads every page of a site view in Chromium and records what the checks in
// agent/checks/page.mjs need: a DOM snapshot, layout shift after load, bytes
// loaded, and axe accessibility violations. Requests to other origins are
// blocked, so a run never depends on (or calls) third parties.
import AxeBuilder from '@axe-core/playwright';
import { finding } from './findings.mjs';
import { serveSite } from './server.mjs';

export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const SETTLE_MS = 1500;

/** Runs in the page. Keep it self-contained. */
function readPage() {
  const attr = (el, a) => el.getAttribute(a);
  const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.getAttribute('content') ?? null;
  const labelled = (el) =>
    Boolean(
      el.labels?.length ||
      attr(el, 'aria-label') ||
      attr(el, 'aria-labelledby') ||
      attr(el, 'title'),
    );
  const skipTypes = ['hidden', 'submit', 'button', 'reset', 'image'];
  return {
    title: document.title,
    description: meta('description'),
    robots: meta('robots'),
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
    h1: document.querySelectorAll('h1').length,
    imgs: [...document.images].map((i) => ({
      src: attr(i, 'src'),
      alt: attr(i, 'alt'),
      width: attr(i, 'width'),
      height: attr(i, 'height'),
    })),
    links: [...document.querySelectorAll('a[href]')].map((a) => attr(a, 'href')),
    scripts: [...document.scripts].map((s) => ({
      src: attr(s, 'src'),
      inHead: Boolean(s.closest('head')),
      async: s.hasAttribute('async'),
      defer: s.hasAttribute('defer'),
      module: s.type === 'module',
    })),
    subresources: [
      ...document.querySelectorAll(
        'img[src], script[src], link[rel~="stylesheet"][href], link[rel~="preload"][href], link[rel~="icon"][href], source[src], iframe[src], video[src], audio[src]',
      ),
    ].map((e) => attr(e, 'src') ?? attr(e, 'href')),
    inputs: [...document.querySelectorAll('input, select, textarea')]
      .filter((e) => !skipTypes.includes(e.type))
      .map((e) => ({ name: e.name || e.id || e.type, labelled: labelled(e) })),
    jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(
      (s) => s.textContent,
    ),
    factText: [...document.querySelectorAll('article p, article li')]
      .map((e) => e.textContent)
      .join('\n'),
  };
}

function watchLayoutShift() {
  window.__siteOpsCls = 0;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) window.__siteOpsCls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
}

async function snapshotOne(browser, base, path) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const origin = new URL(base).origin;
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  await page.addInitScript(watchLayoutShift);
  try {
    await page.goto(base + path, { waitUntil: 'load' });
    await page.waitForTimeout(SETTLE_MS);
    const snap = await page.evaluate(readPage);
    const perf = await page.evaluate(() => ({
      cls: window.__siteOpsCls ?? 0,
      entries: [
        ...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource'),
      ].map((e) => ({ url: e.name, bytes: e.encodedBodySize || e.transferSize || 0 })),
    }));
    const resources = perf.entries
      .filter((e) => e.url.startsWith(origin))
      .map((e) => ({ url: new URL(e.url).pathname, bytes: e.bytes }));
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    const axe = results.violations.map((v) =>
      finding(
        `axe:${v.id}`,
        ['critical', 'serious'].includes(v.impact) ? 'high' : 'medium',
        path,
        `${v.help} (${v.nodes.length} element${v.nodes.length === 1 ? '' : 's'}, e.g. ${v.nodes[0]?.target?.join(' ')})`,
      ),
    );
    return {
      snapshot: {
        path,
        ...snap,
        cls: Math.round(perf.cls * 1000) / 1000,
        resources,
        bytes: resources.reduce((n, r) => n + r.bytes, 0),
      },
      axe,
    };
  } finally {
    await context.close();
  }
}

/**
 * @param {ReturnType<import('./site.mjs').createSite>} site
 * @param {string[]} paths
 * @param {{browser: import('playwright-core').Browser, concurrency?: number}} opts
 */
export async function snapshotPages(site, paths, { browser, concurrency = 4 }) {
  const server = await serveSite(site);
  try {
    const results = new Array(paths.length);
    let next = 0;
    const worker = async () => {
      while (next < paths.length) {
        const i = next++;
        results[i] = await snapshotOne(browser, server.url, paths[i]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, paths.length) }, worker));
    return { snapshots: results.map((r) => r.snapshot), axe: results.flatMap((r) => r.axe) };
  } finally {
    await server.close();
  }
}
