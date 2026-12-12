// A read-only view of the repository and its build (dist/), with an in-memory
// overlay on top. The evaluation seeds each regression as an overlay, so the
// build on disk is never modified and cases cannot leak into each other.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const toPosix = (p) => p.split(sep).join('/');

function walk(root, dir, out) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return;
  for (const name of readdirSync(abs)) {
    const rel = dir ? `${dir}/${name}` : name;
    if (statSync(join(root, rel)).isDirectory()) walk(root, rel, out);
    else out.push(toPosix(rel));
  }
}

/**
 * @param {{root?: string, files?: Record<string, string|Buffer>, overlay?: Map<string, string|Buffer|null>}} opts
 *   root: a directory on disk; files: an in-memory tree instead (tests).
 */
export function createSite({ root, files, overlay = new Map() }) {
  const memory = files ? new Map(Object.entries(files)) : null;

  const baseRead = (path) => {
    if (memory) return memory.has(path) ? memory.get(path) : null;
    const abs = join(root, path);
    if (
      !toPosix(relative(root, abs))
        .split('/')
        .every((s) => s !== '..')
    )
      return null;
    return existsSync(abs) && statSync(abs).isFile() ? readFileSync(abs) : null;
  };

  const listCache = new Map();
  const baseList = (prefix) => {
    if (memory) return [...memory.keys()].filter((k) => k.startsWith(prefix));
    if (!listCache.has(prefix)) {
      const out = [];
      walk(root, prefix.replace(/\/$/, ''), out);
      listCache.set(prefix, out);
    }
    return listCache.get(prefix);
  };

  const site = {
    root,
    read(path) {
      if (overlay.has(path)) return overlay.get(path);
      return baseRead(path);
    },
    text(path) {
      const v = site.read(path);
      return v == null ? null : typeof v === 'string' ? v : v.toString('utf8');
    },
    exists(path) {
      return site.read(path) != null;
    },
    /** Files under a prefix (e.g. 'dist/'), sorted, overlay applied. */
    list(prefix) {
      const all = new Set(baseList(prefix));
      for (const [k, v] of overlay) {
        if (!k.startsWith(prefix)) continue;
        if (v == null) all.delete(k);
        else all.add(k);
      }
      return [...all].filter((k) => site.exists(k)).sort();
    },
    /** A new view with more overlay edits (null deletes a file). */
    with(edits) {
      const next = new Map(overlay);
      for (const [k, v] of Object.entries(edits)) next.set(k, v);
      return createSite({ root, files, overlay: next });
    },
  };
  return site;
}

/** URL path of each built page: '/', '/about/', '/404.html'. */
export function pagePaths(site) {
  return site
    .list('dist/')
    .filter((f) => f.endsWith('.html'))
    .map((f) => {
      const p = f.slice('dist'.length);
      return p.endsWith('/index.html') ? p.slice(0, -'index.html'.length) : p;
    });
}

/** The dist/ file a URL path is served from, or null. */
export function fileFor(site, pathname) {
  let p = decodeURIComponent(pathname.split(/[?#]/)[0]);
  if (p.endsWith('/')) p += 'index.html';
  const direct = `dist${p}`;
  if (site.exists(direct)) return direct;
  if (site.exists(`${direct}/index.html`)) return `${direct}/index.html`;
  return null;
}
