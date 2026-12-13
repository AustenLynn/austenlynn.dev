// Runs every deterministic check on a site view and returns the findings.
// Nothing here calls a model.
import { snapshotPages } from './browser.mjs';
import { checkContent } from './checks/content.mjs';
import { checkExternal } from './checks/external.mjs';
import { checkLighthouse } from './checks/lighthouse.mjs';
import { checkPage } from './checks/page.mjs';
import { checkSite } from './checks/site.mjs';
import { checkUptime } from './checks/uptime.mjs';
import { fileFor, pagePaths } from './site.mjs';

/** The site's public origin, from the home page's canonical link. */
export function originOf(site) {
  const html = site.text('dist/index.html') ?? '';
  const href = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (!href) throw new Error('dist/index.html has no canonical link; cannot tell the site origin');
  return new URL(href).origin;
}

/** slug -> concatenated text of the project's files in content/sources/. */
export function loadSources(site, projects) {
  const out = {};
  for (const p of projects) {
    if (!p.sources?.length) continue;
    out[p.slug] = p.sources.map((f) => site.text(`content/sources/${f}`) ?? '').join('\n');
  }
  return out;
}

function externalLinks(snapshots, origin) {
  const seen = [];
  for (const s of snapshots) {
    for (const raw of s.links) {
      let url;
      try {
        url = new URL(raw, origin + s.path);
      } catch {
        continue;
      }
      if (/^https?:$/.test(url.protocol) && url.origin !== origin)
        seen.push({ url: url.href, from: s.path });
    }
  }
  return seen;
}

/**
 * @param {ReturnType<import('./site.mjs').createSite>} site
 * @param {{browser: any, sources?: Record<string,string>, external?: boolean, fetch?: typeof fetch,
 *   cache?: Map<string, Promise<string|null>>, lighthouse?: object[] | null, uptime?: object[] | null, now?: Date}} opts
 */
export async function collect(site, opts) {
  const origin = originOf(site);
  const { snapshots, axe } = await snapshotPages(site, pagePaths(site), { browser: opts.browser });
  const fileExists = (pathname) => fileFor(site, pathname) != null;
  const findings = [
    ...snapshots.flatMap((s) => checkPage(s, { origin, fileExists })),
    ...checkSite({ site, snapshots, origin }),
    ...checkContent({ snapshots, sources: opts.sources ?? {} }),
    ...axe,
  ];
  if (opts.external) {
    findings.push(
      ...(await checkExternal(externalLinks(snapshots, origin), {
        fetch: opts.fetch,
        cache: opts.cache,
      })),
    );
  }
  if (opts.lighthouse) findings.push(...checkLighthouse(opts.lighthouse));
  if (opts.uptime) findings.push(...checkUptime(opts.uptime, { now: opts.now }));
  return { origin, findings, snapshots };
}
