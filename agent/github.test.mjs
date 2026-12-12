import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentState, execute } from './github.mjs';
import { MARKER } from './report.mjs';

function fakeApi(responses = {}) {
  const calls = [];
  const api = async (method, path, body) => {
    calls.push({ method, path, body });
    return responses[`${method} ${path.split('?')[0]}`] ?? {};
  };
  return { api, calls };
}

test('finds the open site-ops issue and the bot comment with the marker', async () => {
  const { api } = fakeApi({
    'GET /repos/o/r/issues': [{ number: 4, pull_request: undefined }],
    'GET /repos/o/r/issues/12/comments': [
      { id: 1, body: 'human comment', user: { type: 'User' } },
      { id: 2, body: `${MARKER}\nold`, user: { type: 'User' } },
      { id: 3, body: `${MARKER}\nold`, user: { type: 'Bot' } },
    ],
  });
  assert.deepEqual(await currentState(api, { repo: 'o/r', mode: 'schedule' }), {
    openIssue: { number: 4 },
    existingComment: null,
  });
  const pr = await currentState(api, { repo: 'o/r', mode: 'pr', pr: 12 });
  assert.equal(pr.existingComment.id, 3, 'a human comment that quotes the marker is never edited');
});

test('executes each action with the right call', async () => {
  const { api, calls } = fakeApi();
  await execute(
    [
      { type: 'create-issue', title: 't', body: 'b', labels: ['site-ops'] },
      { type: 'update-issue', number: 4, title: 't', body: 'b' },
      { type: 'comment-issue', number: 4, body: 'c' },
      { type: 'close-issue', number: 4 },
      { type: 'create-comment', body: 'c' },
      { type: 'update-comment', id: 3, body: 'c' },
    ],
    api,
    { repo: 'o/r', pr: 12 },
  );
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.path}`),
    [
      'POST /repos/o/r/issues',
      'PATCH /repos/o/r/issues/4',
      'POST /repos/o/r/issues/4/comments',
      'PATCH /repos/o/r/issues/4',
      'POST /repos/o/r/issues/12/comments',
      'PATCH /repos/o/r/issues/comments/3',
    ],
  );
  assert.equal(calls[3].body.state, 'closed');
});
