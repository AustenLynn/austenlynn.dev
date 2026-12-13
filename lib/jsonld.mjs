// Checks schema.org JSON-LD against the vocabulary: every @type must exist,
// and every property must be defined on the type or one of its ancestors.
// It does not check value types; Google's Rich Results Test covers that.
import { readFileSync } from 'node:fs';

const vocab = JSON.parse(readFileSync(new URL('./schema-vocab.json', import.meta.url), 'utf8'));
export const vocabVersion = vocab.version;

const ancestorCache = new Map();
/** The type and every type above it. */
function lineage(type) {
  if (ancestorCache.has(type)) return ancestorCache.get(type);
  const seen = new Set([type]);
  for (const parent of vocab.classes[type] ?? []) for (const a of lineage(parent)) seen.add(a);
  ancestorCache.set(type, seen);
  return seen;
}

const allowedOn = (property, types) =>
  (vocab.properties[property] ?? []).some((domain) => types.some((t) => lineage(t).has(domain)));

/**
 * @param {unknown} node a parsed JSON-LD object
 * @returns {string[]} problems, each prefixed with where it was found
 */
export function validateJsonLd(node) {
  const errors = [];
  const top = Array.isArray(node) ? node : [node];
  for (const item of top) {
    const types = [item?.['@type'] ?? []].flat();
    const where = types[0] ?? '(no @type)';
    if (item?.['@context'] !== 'https://schema.org') {
      errors.push(`${where}: @context must be https://schema.org`);
    }
    walk(item, where, errors);
  }
  return errors;
}

function walk(node, path, errors) {
  if (Array.isArray(node)) {
    node.forEach((n, i) => walk(n, `${path}[${i}]`, errors));
    return;
  }
  if (!node || typeof node !== 'object') return;

  const types = [node['@type'] ?? []].flat();
  const unknown = types.filter((t) => !(t in vocab.classes));
  for (const t of unknown) errors.push(`${path}: unknown type "${t}"`);
  const known = types.filter((t) => t in vocab.classes);

  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('@')) continue;
    const here = `${path}.${key}`;
    if (!(key in vocab.properties)) {
      errors.push(`${here}: "${key}" is not a property of ${known[0] ?? 'any type'}`);
      continue;
    }
    // A bare reference ({"@id": ...}) or a node without @type cannot be
    // checked for its own type, but its properties still can.
    if (known.length && !allowedOn(key, known)) {
      errors.push(`${here}: "${key}" is not a property of ${known.join(', ')}`);
      continue;
    }
    walk(value, Array.isArray(value) ? here : `${here}`, errors);
  }
}
