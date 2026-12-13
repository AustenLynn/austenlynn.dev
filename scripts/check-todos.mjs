// Runs after every build (npm "postbuild"). Fails the build if a TODO(owner)
// placeholder would be published, unless ALLOW_TODO=1 (review branches only;
// production builds never set it).
import { findTodos, MARK } from '../lib/todos.mjs';

const found = findTodos(new URL('../dist', import.meta.url).pathname);
if (found.length === 0) process.exit(0);
const allowed = process.env.ALLOW_TODO === '1';
console[allowed ? 'warn' : 'error'](
  `${found.length} ${MARK} placeholder(s) in the build${allowed ? ' (allowed on this branch)' : ''}:\n` +
    found.map((f) => `  ${f}`).join('\n'),
);
process.exit(allowed ? 0 : 1);
