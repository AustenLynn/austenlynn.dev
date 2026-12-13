// Finds TODO(owner) placeholders in a built site. Content the owner still has
// to supply is marked this way; it may appear on review branches but must
// never reach production.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export const MARK = 'TODO(owner)';
const TEXT = /\.(html|txt|xml|json|webmanifest)$/;

export function findTodos(root) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (TEXT.test(entry.name)) {
        readFileSync(path, 'utf8')
          .split('\n')
          .forEach(
            (line, i) => line.includes(MARK) && found.push(`${relative(root, path)}:${i + 1}`),
          );
      }
    }
  };
  walk(root);
  return found.sort();
}
