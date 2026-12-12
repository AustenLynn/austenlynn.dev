// Uptime checks: fetch a page, name what went wrong, decide what to do about
// the incident issue, and summarise the log. Used by scripts/uptime.mjs (the
// scheduled workflow) and by the site-ops agent.

/** Failure kinds and the runbook section that covers each (docs/runbook.md). */
export const FAILURES = {
  down: { heading: 'Site down or erroring', summary: 'no answer, or an error status' },
  slow: { heading: 'Site slow', summary: 'answered, but slower than the limit' },
  content: { heading: 'Wrong content served', summary: 'answered 200 without the expected text' },
  tls: { heading: 'Certificate problem', summary: 'HTTPS certificate rejected' },
  dns: { heading: 'Domain not resolving', summary: 'the name did not resolve' },
};

export const SLOW_MS = 5000;

/** Fetch once; never throws. */
export async function check(url, { fetch: get = fetch, timeoutMs = 15000 } = {}) {
  const start = performance.now();
  try {
    const res = await get(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'austenlynn-site-uptime' },
    });
    const body = await res.text();
    return { status: res.status, ms: Math.round(performance.now() - start), body };
  } catch (e) {
    const code = e?.cause?.code ?? e?.code ?? e?.name ?? 'error';
    return { error: String(code), ms: Math.round(performance.now() - start) };
  }
}

/** @returns {{ok: boolean, failure: keyof FAILURES | null}} */
export function classify(result, { marker, slowMs = SLOW_MS }) {
  const fail = (failure) => ({ ok: false, failure });
  if (result.error) {
    if (/ENOTFOUND|EAI_AGAIN/.test(result.error)) return fail('dns');
    if (/CERT|SSL|TLS|SIGNATURE|SELF_SIGNED/i.test(result.error)) return fail('tls');
    return fail('down');
  }
  if (result.status !== 200) return fail('down');
  if (marker && !result.body.includes(marker)) return fail('content');
  if (result.ms > slowMs) return fail('slow');
  return { ok: true, failure: null };
}

/** What to do with the incident issue, given this check and the open one. */
export function decide(outcome, openIssue) {
  if (!outcome.ok)
    return openIssue ? { action: 'comment', issue: openIssue.number } : { action: 'open' };
  return openIssue ? { action: 'close', issue: openIssue.number } : { action: 'none' };
}

/** Uptime over a log of {time, ok} entries; an incident is a run of failures. */
export function summarize(log) {
  const failed = log.filter((e) => !e.ok).length;
  let incidents = 0;
  log.forEach((e, i) => !e.ok && (i === 0 || log[i - 1].ok) && incidents++);
  return {
    checks: log.length,
    failed,
    uptimePercent: log.length
      ? Math.round(((log.length - failed) / log.length) * 10000) / 100
      : null,
    incidents,
    from: log[0]?.time ?? null,
    to: log.at(-1)?.time ?? null,
  };
}

const anchor = (heading) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');

/** Title, body and labels for the incident issue. */
export function incidentText(entry, { url, runbook }) {
  const { heading, summary } = FAILURES[entry.failure];
  const evidence = entry.error ? `error \`${entry.error}\`` : `status ${entry.status}`;
  return {
    title: `Incident: ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`,
    labels: ['incident'],
    body: [
      `**${heading}**: ${summary}.`,
      '',
      `- Checked: ${url}`,
      `- First failed check: ${entry.time}`,
      `- Evidence: ${evidence}, ${entry.ms} ms`,
      '',
      `What to do: [runbook, ${heading}](${runbook}#${anchor(heading)})`,
      '',
      'Later failures are added as comments; the first good check closes this issue.',
    ].join('\n'),
  };
}
