// Uptime check for the scheduled workflow (.github/workflows/uptime.yml).
//
//   node scripts/uptime.mjs check <url> [marker]   one check; prints a JSON log line
//   node scripts/uptime.mjs incident <line.json>    opens, updates or closes the
//                                                   incident issue (needs GH_TOKEN,
//                                                   GITHUB_REPOSITORY)
//   node scripts/uptime.mjs --summary < uptime.jsonl   uptime % for a log
import { readFileSync } from 'node:fs';
import { check, classify, decide, incidentText, summarize } from '../lib/uptime.mjs';

const [command, ...args] = process.argv.slice(2);

if (command === 'check') {
  const [url, marker] = args;
  const result = await check(url);
  const outcome = classify(result, { marker });
  const { body: _body, ...facts } = result; // never log page contents
  console.log(JSON.stringify({ time: new Date().toISOString(), url, ...outcome, ...facts }));
} else if (command === 'incident') {
  const entry = JSON.parse(readFileSync(args[0], 'utf8'));
  await incident(entry);
} else if (command === '--summary') {
  const lines = readFileSync(0, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  console.log(JSON.stringify(summarize(lines), null, 2));
} else {
  console.error('usage: uptime.mjs check <url> [marker] | incident <file> | --summary');
  process.exit(2);
}

async function incident(entry) {
  const repo = process.env.GITHUB_REPOSITORY;
  const api = (path, init = {}) =>
    fetch(`https://api.github.com/repos/${repo}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${process.env.GH_TOKEN}`,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
      },
    }).then(async (r) => {
      if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${r.status} ${await r.text()}`);
      return r.json();
    });

  const [open] = await api('/issues?labels=incident&state=open&per_page=1');
  const step = decide(entry, open ?? null);
  const runbook = `https://github.com/${repo}/blob/main/docs/runbook.md`;
  if (step.action === 'open') {
    const text = incidentText(entry, { url: entry.url, runbook });
    const issue = await api('/issues', { method: 'POST', body: JSON.stringify(text) });
    console.log(`opened incident #${issue.number}`);
  } else if (step.action === 'comment') {
    const evidence = entry.error ? `error ${entry.error}` : `status ${entry.status}`;
    await api(`/issues/${step.issue}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: `Still failing at ${entry.time}: ${entry.failure}, ${evidence}, ${entry.ms} ms.`,
      }),
    });
    console.log(`updated incident #${step.issue}`);
  } else if (step.action === 'close') {
    await api(`/issues/${step.issue}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: `Recovered at ${entry.time} (${entry.ms} ms). Closing.` }),
    });
    await api(`/issues/${step.issue}`, {
      method: 'PATCH',
      body: JSON.stringify({ state: 'closed' }),
    });
    console.log(`closed incident #${step.issue}`);
  } else {
    console.log('all clear');
  }
}
