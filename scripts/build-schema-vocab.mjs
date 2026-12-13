// Builds lib/schema-vocab.json, a compact copy of the schema.org vocabulary
// that the JSON-LD validator checks against. Pinned to one release so checks
// do not change under us; bump VERSION deliberately.
// usage: node scripts/build-schema-vocab.mjs
import { writeFileSync } from 'node:fs';

const VERSION = '30.1';
const url = `https://schema.org/version/${VERSION}/schemaorg-current-https.jsonld`;
const res = await fetch(url);
if (!res.ok) throw new Error(`${url}: ${res.status}`);
const graph = (await res.json())['@graph'];

const name = (id) => id.replace(/^schema:/, '');
const ids = (v) =>
  (v ? [v].flat().map((x) => x['@id']) : []).filter((i) => i.startsWith('schema:'));
const types = (n) => [n['@type']].flat();

const classes = {}; // type -> parent types
const properties = {}; // property -> types it may appear on
const members = {}; // enumeration member -> its enumeration type
for (const n of graph) {
  if (!n['@id'].startsWith('schema:')) continue;
  const t = types(n);
  if (t.includes('rdfs:Class')) classes[name(n['@id'])] = ids(n['rdfs:subClassOf']).map(name);
  else if (t.includes('rdf:Property'))
    properties[name(n['@id'])] = ids(n['schema:domainIncludes']).map(name);
  else members[name(n['@id'])] = t.filter((x) => x.startsWith('schema:')).map(name);
}

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(
  new URL('../lib/schema-vocab.json', import.meta.url),
  JSON.stringify({
    version: VERSION,
    source: url,
    classes: sorted(classes),
    properties: sorted(properties),
    members: sorted(members),
  }) + '\n',
);
console.log(
  `schema.org ${VERSION}: ${Object.keys(classes).length} types, ` +
    `${Object.keys(properties).length} properties, ${Object.keys(members).length} members`,
);
