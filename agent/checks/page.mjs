// Checks on one page, from the snapshot agent/browser.mjs takes of it in a
// real browser. Pure: no I/O, so each rule is unit-tested on a hand-written
// snapshot.
import { validateJsonLd } from '../../lib/jsonld.mjs';
import { finding } from '../findings.mjs';

/** Budgets, matching lighthouserc.cjs where Lighthouse has the same one. */
export const LIMITS = {
  cls: 0.1,
  pageBytes: 250 * 1024,
  assetBytes: 150 * 1024,
};

const skipScheme = /^(mailto:|tel:|javascript:|data:|#)/i;
const isLocalHost = (host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

/** Absolute URL for an attribute value, as the page at `path` resolves it. */
function resolve(raw, origin, path) {
  try {
    return new URL(raw, origin + path);
  } catch {
    return null;
  }
}

/** Every node in a JSON-LD block, unwrapping @graph and arrays. */
function nodesOf(doc) {
  const top = Array.isArray(doc) ? doc : [doc];
  return top.flatMap((d) =>
    Array.isArray(d?.['@graph'])
      ? d['@graph'].map((n) => ({ '@context': d['@context'], ...n }))
      : [d],
  );
}

const hasSameAs = (n) => (Array.isArray(n.sameAs) ? n.sameAs.length > 0 : Boolean(n.sameAs));

/**
 * @param {object} snap page snapshot
 * @param {{origin: string, fileExists: (pathname: string) => boolean}} ctx
 */
export function checkPage(snap, { origin, fileExists }) {
  const out = [];
  const at = snap.path;
  const add = (check, severity, evidence) => out.push(finding(check, severity, at, evidence));
  const indexable = !/noindex/i.test(snap.robots ?? '');

  // Links between pages.
  for (const raw of snap.links) {
    if (!raw || skipScheme.test(raw)) continue;
    const url = resolve(raw, origin, at);
    if (!url || url.origin !== origin) continue;
    if (!fileExists(url.pathname))
      add('broken-link', 'high', `link to ${raw}: no such page in the build`);
  }

  // Files the page loads.
  for (const raw of snap.subresources) {
    const url = resolve(raw, origin, at);
    if (!url) continue;
    if (url.protocol === 'http:' && !isLocalHost(url.host) && url.origin !== origin) {
      add('mixed-content', 'high', `insecure http:// resource ${raw}`);
    } else if (url.origin === origin && !fileExists(url.pathname)) {
      add('missing-asset', 'high', `${raw} is not in the build`);
    }
  }

  for (const img of snap.imgs) {
    if (img.alt == null) add('img-alt', 'high', `<img src="${img.src}"> has no alt attribute`);
    if (!img.width || !img.height) {
      add(
        'img-dimensions',
        'medium',
        `<img src="${img.src}"> has no width and height, so the layout shifts when it loads`,
      );
    }
  }

  if (!snap.title?.trim()) add('title', 'high', 'the page has no <title>');
  if (snap.h1 !== 1) add('h1-count', 'medium', `${snap.h1} <h1> elements (expected exactly one)`);
  if (indexable) {
    const expected = origin + at;
    if (!snap.canonical) add('canonical', 'medium', 'no <link rel="canonical">');
    else if (snap.canonical !== expected) {
      add('canonical', 'medium', `canonical is ${snap.canonical}, expected ${expected}`);
    }
    if (!snap.description?.trim())
      add('meta-description', 'medium', 'no <meta name="description">');
  }

  for (const input of snap.inputs) {
    if (!input.labelled) add('form-label', 'high', `form field "${input.name}" has no label`);
  }

  for (const raw of snap.jsonld) {
    let doc;
    try {
      doc = JSON.parse(raw);
    } catch (e) {
      add('jsonld-syntax', 'high', `JSON-LD does not parse: ${e.message}`);
      continue;
    }
    for (const node of nodesOf(doc)) {
      for (const problem of validateJsonLd(node)) add('jsonld-schema', 'medium', problem);
      const types = [node?.['@type'] ?? []].flat();
      if (types.includes('Person') && !hasSameAs(node)) {
        add(
          'jsonld-sameas',
          'medium',
          'Person has no sameAs (profile links that tie the site to the person)',
        );
      }
    }
  }

  for (const s of snap.scripts) {
    if (!s.src) continue;
    const url = resolve(s.src, origin, at);
    if (!url || url.origin === origin) continue;
    const blocking = s.inHead && !s.async && !s.defer && !s.module;
    add(
      'third-party-script',
      'high',
      `script from ${url.origin}${blocking ? ' (render-blocking, in <head>)' : ''}; the site loads no third-party code`,
    );
  }

  if (snap.cls > LIMITS.cls) {
    add(
      'layout-shift',
      'high',
      `layout shift ${snap.cls.toFixed(3)} after load (budget ${LIMITS.cls})`,
    );
  }
  for (const r of snap.resources) {
    if (r.bytes > LIMITS.assetBytes) {
      add(
        'heavy-asset',
        'medium',
        `${r.url} is ${Math.round(r.bytes / 1024)} KiB (limit ${LIMITS.assetBytes / 1024} KiB per file)`,
      );
    }
  }
  if (snap.bytes > LIMITS.pageBytes) {
    add(
      'page-weight',
      'medium',
      `page loads ${Math.round(snap.bytes / 1024)} KiB (budget ${LIMITS.pageBytes / 1024} KiB)`,
    );
  }
  return out;
}
