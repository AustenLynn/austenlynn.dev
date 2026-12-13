// Renders the triage result as a GitHub issue (scheduled runs) or a sticky
// pull-request comment, and decides what to post. Text from the model is
// sanitised: it cannot mention people, inject HTML or embed images.

export const MARKER = '<!-- site-ops-agent -->';
export const LABEL = 'site-ops';

/** Make model or page text safe to put in a GitHub comment. */
export function sanitize(text, max = 600) {
  return String(text ?? '')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/!\[/g, '[')
    .replace(/@(?=[\w-])/g, '@​')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const code = (s) => `\`${sanitize(s, 300).replace(/`/g, "'")}\``;

function findingsTable(groups) {
  const rows = groups.map(
    (g) =>
      `| ${g.id} | ${g.severity} | ${code(g.check)} | ${g.locations.slice(0, 5).map(code).join(' ')}${g.locations.length > 5 ? ` +${g.locations.length - 5}` : ''} | ${sanitize(g.evidence, 200)} |`,
  );
  return [
    '| id | severity | check | where | evidence |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}

function triageSection(result) {
  if (!result.items) {
    return `**Not triaged:** ${sanitize(result.note ?? 'no triage')}. The findings above come from the deterministic checks.`;
  }
  const covered = new Set(result.items.flatMap((i) => i.finding_ids));
  const items = result.items.map(
    (i) =>
      `- **${i.finding_ids.join(', ')}** (${sanitize(i.severity, 20)}) in ${code(i.file)}\n  - Likely cause: ${sanitize(i.likely_cause)}\n  - Proposed fix: ${sanitize(i.proposed_fix)}`,
  );
  const missing = result.groups.filter((g) => !covered.has(g.id)).map((g) => g.id);
  return [
    result.summary ? `> ${sanitize(result.summary)}` : '',
    ...items,
    missing.length ? `- ${missing.join(', ')}: not triaged by the model; see the table.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function footer(result) {
  const u = result.usage;
  const cost = u
    ? ` Triage by ${code(u.model)}: ${u.input.toLocaleString('en-US')} input and ${u.output.toLocaleString('en-US')} output tokens, about $${(u.costUsd ?? 0).toFixed(2)}.`
    : '';
  return `<sub>Site-ops agent: deterministic checks, then a model suggests causes and fixes. It cannot change the code; every fix is a person's decision.${cost}</sub>`;
}

function body(result, heading) {
  return [
    heading,
    '',
    findingsTable(result.groups),
    '',
    '### Likely causes and proposed fixes',
    '',
    triageSection(result),
    '',
    footer(result),
  ].join('\n');
}

/** @returns {{title: string, body: string} | null} */
export function renderIssue(result) {
  const n = result.groups.length;
  if (!n) return null;
  return {
    title: `Site-ops: ${n} finding${n === 1 ? '' : 's'} on the live build`,
    body: `${MARKER}\n${body(result, `The scheduled site-ops run found ${n} problem${n === 1 ? '' : 's'}.`)}`,
  };
}

export function renderComment(result) {
  const n = result.groups.length;
  if (!n) return `${MARKER}\n**Site-ops:** no findings on this pull request's build.`;
  return `${MARKER}\n${body(result, `**Site-ops:** ${n} finding${n === 1 ? '' : 's'} on this pull request's build.`)}`;
}

export function renderSummary(result) {
  const n = result.groups.length;
  if (!n) return '### Site-ops\n\nNo findings. No model call was made.';
  const u = result.usage;
  const usage = u
    ? `\n\n| model | turns | input tokens | output tokens | cache read | cache write | est. cost |\n| --- | --- | --- | --- | --- | --- | --- |\n| ${u.model} | ${u.turns} | ${u.input.toLocaleString('en-US')} | ${u.output.toLocaleString('en-US')} | ${u.cacheRead.toLocaleString('en-US')} | ${u.cacheWrite.toLocaleString('en-US')} | $${(u.costUsd ?? 0).toFixed(2)} |`
    : '\n\nNo model call was made.';
  return `### Site-ops: ${n} finding group${n === 1 ? '' : 's'}${usage}\n\n${findingsTable(result.groups)}\n\n${triageSection(result)}`;
}

/**
 * What to post. Deterministic; the workflow executes it.
 * @param {{mode: 'schedule'|'pr', groups: object[], issue?: object, comment?: string}} report
 * @param {{openIssue?: {number: number} | null, existingComment?: {id: number} | null}} state
 */
export function plan(report, { openIssue = null, existingComment = null } = {}) {
  const clean = report.groups.length === 0;
  if (report.mode === 'pr') {
    const comment = report.comment ?? renderComment(report);
    if (existingComment) return [{ type: 'update-comment', id: existingComment.id, body: comment }];
    return clean ? [] : [{ type: 'create-comment', body: comment }];
  }
  if (clean) {
    return openIssue
      ? [
          {
            type: 'comment-issue',
            number: openIssue.number,
            body: 'The latest scheduled run found no problems. Closing.',
          },
          { type: 'close-issue', number: openIssue.number },
        ]
      : [];
  }
  const issue = report.issue ?? renderIssue(report);
  return openIssue
    ? [{ type: 'update-issue', number: openIssue.number, ...issue }]
    : [{ type: 'create-issue', labels: [LABEL], ...issue }];
}
