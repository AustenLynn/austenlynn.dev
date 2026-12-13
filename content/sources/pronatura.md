# Pronatura report service: sources for the case study

Every number on `/work/pronatura-report-service/` must appear here. Each
passage is quoted from the report service's repository
(`AustenLynn/report-automation`, private) at `main` b8c3387, 2026-12-12, with
the file it comes from, or is a statement by the owner. Checked by the
site-ops agent's content check.

Left out on purpose, here and on the site: site names, any month or period
when a radar was offline, vessel data of any kind, the server address and the
AWS account.

## README.md

> Every month, the service downloads radar/AIS … data from the ProtectedSeas
> M2 API for each configured radar site in Baja California Sur, aggregates it
> into a branded PDF report, and emails each report to that site's recipient
> list. A Flask + HTMX admin panel (Spanish UI) lets staff manage sites,
> recipients, schedules, and re-run or download past reports.

> `infra/`: Terraform for all AWS resources: Lightsail instance + static IP +
> snapshots, Route 53 DNS & health check, SNS alerting, S3 backup bucket,
> GitHub OIDC deploy role.

> `deploy/`: … forced-command SSH deploy script with health-gated rollback,
> nightly backup …

Stack: Flask 3.1 (`flask==3.1.3`), APScheduler, WeasyPrint, waitress, SQLite,
Caddy, Docker (`FROM python:3.12-slim`, so Python 3.12), Terraform, AWS
Lightsail, GitHub Actions; triage model `claude-haiku-5-5` (Claude Haiku 5.5).

## docs/production-readiness.md and docs/handoff.md

> a monthly batch job for six radar sites

> Backups: Nightly SQLite + PDFs → S3 …; daily instance snapshots (7 kept)

## docs/case-study.md (results measured 2026-12-11)

> monthly radar-activity PDF reports for six marine conservation sites

> A deterministic rule layer classifies the known shapes
> (403/429/5xx/timeout/SMTP/render/config). Only when the rules abstain is
> Claude (claude-haiku-5-5, structured output restricted to a 9-category
> enum) consulted.

> proposes exactly one action from a fixed allowlist (`retry_site`,
> `retry_run`, `skip_site_this_month`, `notify_admin`, `no_action`) …
> Nothing executes without a staff click in the admin panel, and every
> proposal, decision and outcome is written to an append-only audit log.

> A whitelist-only redaction layer is the privacy boundary … never free-form
> message text, never radar data. Tested by feeding poisoned records …
> including a spy test on the actual LLM request body.

> Before any email goes out, the report's totals are compared against an
> independent recount of the raw rows (separate code path …) plus
> data-quality checks … Any mismatch or finding blocks the send, alerts the
> admin, and can only be released by an audited override in the panel.

> Eval set: 33 labeled failure cases (3 from real incidents, 30 synthetic
> variants)

> Classification accuracy on rule-decided cases: 27/27 (100%); the 6
> LLM-fallback cases await an API key in the measurement environment and are
> reported as skipped, not guessed.

> Proposals outside the allowlist: 0 — structurally impossible, verified by
> test

> Baseline (operator-reported): failures were noticed days after the expected
> send; now a failed run alerts in 13 ms in-process (plus SMTP transport,
> seconds), and a silent miss is bounded at ≤ ~7 h by the watchdog

Shown on the site as "13 ms" and "within about 7 hours".

> Test suite: 186 tests passing (was 116 before this work)

## docs/eval/2026-12-11.md

> Eval set: 33 labeled cases (3 from real incidents, 30 synthetic variants)

> Classification accuracy: 100.0% (27/27)

## Owner's statements (2026-12-12)

- The eval labels have been confirmed by Pronatura. (The repository's case
  study still says "labels pending maintainer confirmation".)
- The report service is deployed on AWS and already sending the monthly
  reports by email. (The repository's `docs/handoff.md` still describes the
  cutover as pending.)
- Time saved: more than 10 hours a month, by staff estimate. (The repository
  says "~5 h/month"; the owner's figure replaces it.)
- Role: Volunteer Software Developer, Pronatura Noroeste.
- Dates: June–August 2026; the work started in June (the repository's first
  commit is 2026-06-15), and the later work on the service counts as part of
  it. (Owner's statement, 2026-12-12; it replaces July–August 2026.)
