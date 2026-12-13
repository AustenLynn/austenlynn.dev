# EVAMED: sources for the case study

Every number on `/work/evamed/` must appear here. Each passage is quoted from
the EVAMED repository (`AustenLynn/evamed-monorepo`, private) at `main`
b6230bb, 2026-12-12, with the file it comes from. Checked by the site-ops
agent's content check.

## README.md

> A web app for the life-cycle assessment (LCA) of buildings: you model a
> project's materials, construction, use and end of life, and get its
> environmental impacts under EN 15804+A2, using ecoinvent, EPiC and EPD data.

Stack table: Django 5.2, Django REST Framework, PostgreSQL 17; Angular 22;
Firebase Authentication; one AWS Lightsail instance (Docker Compose, Caddy),
Terraform; description translation with Claude Haiku 5.5.

> Live environment (dev): https://dev.evamediber.click — you need an account
> to sign in. Every push to `main` that passes CI deploys there automatically.

## Git history

373 commits on `main` from 2026-06-08 ("Initial commit: consolidate frontend
and backend into monorepo") to 2026-12-12. Shown on the site as 370+.

## .github/workflows/tests.yml

Jobs `backend`, `frontend` and `audit`; `deploy` has
`needs: [backend, frontend, audit]`, runs only on `refs/heads/main`, and logs
in with `role-to-assume` and `id-token: write` (OIDC). 0 AWS keys stored.

## docs/history/2026-06-home-performance-fixes.md

> 15+ API calls fired simultaneously on init

> Full lifecycle impact results (Producción / Construcción / Uso / FinDeVida
> phases …) were recomputed in JavaScript for every project on every page load.

Fixes: index on `UserPlatform.email`; `select_related` / `prefetch_related` on
17 ViewSet querysets; duplicate `getECDP()` call removed; results loaded only
when a project's Results tab opens.

## backend/evamed-api/evals/translation/README.md (results 2026-12-11)

> The material explorer translates a catalogue description into Mexican
> Spanish with Claude Haiku 5.5

> the test split, only descriptions the app actually sends to Claude (51
> English items), each translated 3 times. "Pass" means an item passed all
> seven checks

> `baseline`: the prompt the app ships | 87.6% (134/153)

> `decimal-point`: baseline plus one line on decimal points | 96.7% (148/153)

> What it breaks: 1 item … So the variant isn't shipped yet.

> USD 0.056 for 300 translations

Shown on the site as "about USD 0.06".

## docs/qa/2026-12-11-qa-report.md

> `ng test`: 84 files, 674 tests, all pass

> Bugs fixed | 12

> Server errors (5xx) in the Django log for the whole run | 0

Bug 1 (high, data loss): after an Excel import, only the sheets the user
opened were saved. Bugs 2 and 3: deletes with no confirmation. The fixes are
on `main` in 2fe2630 ("fix: QA pass - import data loss, delete confirmations,
direct-URL crashes"), 2026-12-11.

Who ran it: the owner ran the QA pass (owner's statement, 2026-12-12). The
report itself does not name who ran it.

## Role (owner's CV)

Full-Stack Web Development Intern, Universidad Iberoamericana, Jan. 2026 –
Nov. 2026. Joined after the original team left and continued development of
the platform (owner, 2026-12-12).
