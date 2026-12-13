// External links: reported only when the answer is certain (404/410, or the
// host does not exist). Sites that refuse robots (LinkedIn answers 999,
// others 403 or 429) are "could not check", not broken.
import { finding } from '../findings.mjs';

const BROKEN_STATUS = new Set([404, 410]);
const BROKEN_ERRORS = /ENOTFOUND|ECONNREFUSED|EAI_NONAME|CERT|ERR_TLS/;

/**
 * @param {{url: string, from: string}[]} links
 * @param {{fetch?: typeof fetch, cache?: Map<string, Promise<string|null>>, timeoutMs?: number}} opts
 * @returns {Promise<import('../findings.mjs').Finding[]>}
 */
export async function checkExternal(
  links,
  { fetch: get = fetch, cache = new Map(), timeoutMs = 10000 } = {},
) {
  const probe = async (url) => {
    try {
      const res = await get(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'user-agent': 'austenlynn-site-ops-link-check' },
      });
      res.body?.cancel?.();
      return BROKEN_STATUS.has(res.status) ? `HTTP ${res.status}` : null;
    } catch (e) {
      const code = String(e?.cause?.code ?? e?.code ?? '');
      return BROKEN_ERRORS.test(code) ? code : null;
    }
  };
  const out = [];
  await Promise.all(
    links.map(async ({ url, from }) => {
      if (!cache.has(url)) cache.set(url, probe(url));
      const problem = await cache.get(url);
      if (problem) out.push(finding('broken-external-link', 'medium', from, `${url}: ${problem}`));
    }),
  );
  return out.sort(
    (a, b) => a.location.localeCompare(b.location) || a.evidence.localeCompare(b.evidence),
  );
}
