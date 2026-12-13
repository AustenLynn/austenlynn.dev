// Content consistency: every number on a case-study page must appear in that
// case study's source text (content/sources/, listed per project in
// src/data/projects.ts). Catches a figure edited on the site but not in the
// write-up it came from, or a number nobody can back up.
import { finding } from '../findings.mjs';

const UNIT = '(?:ms|s|Hz|kHz|MHz|KiB|MiB|GiB|kB|KB|MB|GB|fps|px|%|x|×)';
const NUMBER = new RegExp(`(?<![\\w.])(\\d+(?:[.,]\\d+)*)(\\+)?(?:\\s?(${UNIT}))?(?![\\w])`, 'g');
const isYear = (n) => /^(19|20)\d\d$/.test(n);
// ISO dates (2026-12-12, 2026-06): a date in a source must not vouch for a
// "12" on the page, so dates are removed before numbers are read.
const ISO_DATE = /(?<![\w.-])(19|20)\d\d-[01]\d(?:-[0-3]\d)?(?![\w-])/g;

/** Numbers in a text, as "320+", "50Hz", "1s". Years and ISO dates are left out. */
export function numbersIn(text) {
  const out = [];
  for (const m of text.replace(ISO_DATE, ' ').matchAll(NUMBER)) {
    const [, n, plus = '', unit = ''] = m;
    if (isYear(n) && !unit) continue;
    out.push({ token: `${n}${plus}${unit}`, number: n, unit });
  }
  return out;
}

/**
 * @param {{snapshots: {path: string, factText: string}[], sources: Record<string, string>}} opts
 *   sources: slug -> the text of that case study's source files
 */
export function checkContent({ snapshots, sources }) {
  const out = [];
  for (const snap of snapshots) {
    const slug = snap.path.match(/^\/work\/([^/]+)\/$/)?.[1];
    if (!slug || sources[slug] == null) continue;
    const known = numbersIn(sources[slug]);
    const tokens = new Set(known.map((k) => `${k.number}${k.unit}`));
    const bare = new Set(known.map((k) => k.number));
    const missing = new Set();
    for (const { token, number, unit } of numbersIn(snap.factText)) {
      const ok = unit ? tokens.has(`${number}${unit}`) : bare.has(number);
      if (!ok) missing.add(token);
    }
    for (const token of missing) {
      out.push(
        finding(
          'content-number',
          'medium',
          snap.path,
          `"${token}" is on the page but not in its source text (content/sources/)`,
        ),
      );
    }
  }
  return out;
}
