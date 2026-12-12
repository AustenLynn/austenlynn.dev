import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findTodos } from './todos.mjs';

const site = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'todos-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
};

test('a built site without placeholders passes', () => {
  assert.deepEqual(findTodos(site({ 'index.html': '<p>Done.</p>', 'llms.txt': 'ok' })), []);
});

test('placeholders in pages and text files are found with file and line', () => {
  const dir = site({
    'index.html': '<p>fine</p>\n<p>TODO(owner): add the result</p>',
    'work/x/index.html': '<p>TODO(owner)</p>',
    'llms-full.txt': 'a\nb\nTODO(owner): summary',
    'og/x.png': 'TODO(owner)', // binary files are not checked
  });
  assert.deepEqual(findTodos(dir), ['index.html:2', 'llms-full.txt:3', 'work/x/index.html:1']);
});
