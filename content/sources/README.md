# Case-study sources

The text each case study's numbers come from, one file per source (for
example `evamed-case-study.md`, copied from the project's own
`docs/case-study*.md`). A project lists its files in `sources` in
`src/data/projects.ts`.

The site-ops agent's content check (`agent/`) reads these files and reports
any number on a case-study page that does not appear in its sources.
