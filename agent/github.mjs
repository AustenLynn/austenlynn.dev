#!/usr/bin/env node
// Posts the site-ops report: one issue for scheduled runs (updated, or
// closed when the site is clean), one sticky comment on pull requests. This
// is the only part that writes to GitHub, and it runs in the workflow with a
// token scoped to issues and pull requests. The model never calls it.
//
//   GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo [PR_NUMBER=12] node agent/github.mjs site-ops.json
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LABEL, MARKER, plan } from './report.mjs';

export async function currentState(api, { repo, mode, pr }) {
  if (mode === 'pr') {
    const comments = await api('GET', `/repos/${repo}/issues/${pr}/comments?per_page=100`);
    const mine = comments.find((c) => c.user?.type === 'Bot' && c.body?.startsWith(MARKER));
    return { openIssue: null, existingComment: mine ? { id: mine.id } : null };
  }
  const issues = await api('GET', `/repos/${repo}/issues?state=open&labels=${LABEL}&per_page=10`);
  const open = issues.find((i) => !i.pull_request);
  return { openIssue: open ? { number: open.number } : null, existingComment: null };
}

export async function execute(actions, api, { repo, pr }) {
  for (const a of actions) {
    if (a.type === 'create-issue')
      await api('POST', `/repos/${repo}/issues`, {
        title: a.title,
        body: a.body,
        labels: a.labels,
      });
    else if (a.type === 'update-issue')
      await api('PATCH', `/repos/${repo}/issues/${a.number}`, { title: a.title, body: a.body });
    else if (a.type === 'comment-issue')
      await api('POST', `/repos/${repo}/issues/${a.number}/comments`, { body: a.body });
    else if (a.type === 'close-issue')
      await api('PATCH', `/repos/${repo}/issues/${a.number}`, {
        state: 'closed',
        state_reason: 'completed',
      });
    else if (a.type === 'create-comment')
      await api('POST', `/repos/${repo}/issues/${pr}/comments`, { body: a.body });
    else if (a.type === 'update-comment')
      await api('PATCH', `/repos/${repo}/issues/comments/${a.id}`, { body: a.body });
    else throw new Error(`unknown action ${a.type}`);
  }
}

function githubApi(token) {
  return async (method, path, body) => {
    const res = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'austenlynn-site-ops',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${await res.text()}`);
    return res.status === 204 ? {} : res.json();
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = JSON.parse(readFileSync(process.argv[2] ?? 'site-ops.json', 'utf8'));
  const repo = process.env.GITHUB_REPOSITORY;
  const pr = process.env.PR_NUMBER;
  const token = process.env.GITHUB_TOKEN;
  if (!token || !repo || (report.mode === 'pr' && !pr))
    throw new Error('needs GITHUB_TOKEN, GITHUB_REPOSITORY and, for pr mode, PR_NUMBER');
  const api = githubApi(token);
  const actions = plan(report, await currentState(api, { repo, mode: report.mode, pr }));
  await execute(actions, api, { repo, pr });
  console.log(actions.length ? actions.map((a) => a.type).join(', ') : 'nothing to post');
}
