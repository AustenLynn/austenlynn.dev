# Structured data and llms.txt, 2026-12-12

Part C of `docs/plans/2026-12-11-job-search-upgrade.md`.

## Method

`lib/jsonld.mjs` checks every JSON-LD block on every built page against a
pinned copy of the schema.org vocabulary (release 30.1, 2026-09-16, rebuilt
with `node scripts/build-schema-vocab.mjs`): each `@type` must exist and each
property must be defined on the type or a parent type. It does not check value
types or Google's rich-result requirements. `tests/seo.spec.ts` runs it in the
browser test suite, so a regression fails CI.

## Results

|                             | Before (`main` at `d1b98c7`)                                         | After (this branch)                                                                   |
| --------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Pages checked               | 12                                                                   | 12                                                                                    |
| JSON-LD blocks              | 35                                                                   | 37                                                                                    |
| Validator errors            | **4**                                                                | **0**                                                                                 |
| `Person`                    | name "Austen Lynn" only                                              | Miguel Álvarez, `alternateName` Austen Lynn, `alumniOf`, `sameAs` GitHub and LinkedIn |
| `ProfilePage`               | none                                                                 | home and About                                                                        |
| Case studies                | `CreativeWork` with `codeRepository` (not a `CreativeWork` property) | `SoftwareSourceCode` with `author` when the code is public, otherwise `CreativeWork`  |
| `llms.txt`, `llms-full.txt` | none                                                                 | both, generated from the case-study data; every case study listed                     |
| Sitemap                     | 10 pages                                                             | 10 pages, tested to equal the indexable pages exactly                                 |

The 4 errors before were on every case-study page: `codeRepository` is only
defined for `SoftwareSourceCode`, so search engines could ignore the link to
the code.

## Not yet measured

- Google's Rich Results Test and validator.schema.org on the live pages:
  only possible after deploy. Record the result here with the date.
