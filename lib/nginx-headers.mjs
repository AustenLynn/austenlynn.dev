// Reads the response headers out of the container's Nginx config
// (docker/site.conf.template), so the Cloudflare Worker (cloudflare/) can
// send exactly the same ones. One source of truth for both hosts.

/**
 * @param {string} conf the Nginx template
 * @returns {{headers: {name: string, value: string}[], cache: {default: string, rules: {pattern: string, value: string}[]}}}
 *   headers: every `add_header` except Cache-Control, values as written
 *   (placeholders such as ${CONTACT_ORIGIN} kept); cache: the $site_cache map.
 */
export function parseNginxHeaders(conf) {
  const headers = [];
  for (const m of conf.matchAll(/^\s*add_header\s+([\w-]+)\s+"([^"]*)"\s+always;/gm)) {
    if (m[1].toLowerCase() === 'cache-control') continue;
    headers.push({ name: m[1], value: m[2] });
  }
  const block = conf.match(/map \$uri \$site_cache \{([\s\S]*?)\n\}/);
  if (!block) throw new Error('no $site_cache map in the Nginx config');
  const cache = { default: null, rules: [] };
  for (const line of block[1].split('\n')) {
    const m = line
      .replace(/#.*$/, '')
      .trim()
      .match(/^(\S+)\s+"([^"]*)";$/);
    if (!m) continue;
    if (m[1] === 'default') cache.default = m[2];
    else if (m[1].startsWith('~')) cache.rules.push({ pattern: m[1].slice(1), value: m[2] });
    else throw new Error(`unsupported map key ${m[1]}`);
  }
  if (cache.default == null) throw new Error('the $site_cache map has no default');
  return { headers, cache };
}

/** Cache-Control for a path: Nginx checks map regexes in order, first match wins. */
export function cacheFor(pathname, cache) {
  return cache.rules.find((r) => new RegExp(r.pattern).test(pathname))?.value ?? cache.default;
}
