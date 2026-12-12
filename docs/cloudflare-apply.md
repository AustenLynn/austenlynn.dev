# Moving austenlynn.dev to Cloudflare: apply, verify, roll back

Part E of `docs/plans/2026-12-11-job-search-upgrade.md`, option (b): the
static site is served by a Cloudflare Worker with static assets, and the
contact form stays on its AWS Lambda function. **Nothing in this document has
been run.** Every step that changes something is yours to run, in order, and
the DNS step only after the Worker is verified on its `workers.dev` address.

## What is in the branch

| File                                | What it does                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `cloudflare/wrangler.toml`          | The Worker: `dist/` as static assets, 404 page with status 404, trailing-slash handling as in Nginx, request logs off.                    |
| `cloudflare/worker.mjs`             | Runs first on every request: the Nginx headers, `/healthz`, and `/api/vitals` (checked at the edge, forwarded without visitor details).   |
| `cloudflare/headers.generated.json` | The headers, generated from `docker/site.conf.template` by `node scripts/build-cf-headers.mjs`. A test fails if it is out of date.        |
| `cloudflare/worker.test.mjs`        | Header parity with Nginx for every kind of file, the vitals checks, and that no visitor detail is forwarded. Runs in `npm run test:unit`. |

Why a Worker and not a `_headers` file: Nginx's cache rules depend on the
path in an order-sensitive way, and duplicated `_headers` rules are joined
with commas. Running the Worker first gives exactly the container's headers,
with one source of truth, and is tested.

## Trade-offs (from the plan)

- **For:** HTML served from Cloudflare's edge, so lower time to first byte
  away from us-east-1. No container to run or pay for. Matches the stack in
  the job posting (Astro on Cloudflare).
- **Against:** two providers (Cloudflare for the site, AWS for the contact
  form, the vitals function and email). DNS moves to Cloudflare, so the SES
  and verification records move with it. Rolling back DNS takes as long as
  nameserver changes take to spread (often an hour or two, up to 48 hours).
- **Kept on AWS on purpose:** the contact form. Moving it to a Worker would
  mean storing an AWS access key in Cloudflare, which gives up "no stored
  AWS keys".

## Apply

You need a Cloudflare account (the free plan is enough), and Node 24.

1. **Log in and dry-run.** From `cloudflare/`:
   `npx wrangler@4 login`, then
   `npm --prefix .. run build && npx wrangler@4 deploy --dry-run`.
   Expected: the bundle builds, with no errors about the `[assets]`
   settings.
2. **Fill in the variables.** In `wrangler.toml`, set `CONTACT_ORIGIN` to
   the origin of `terraform output -raw contact_endpoint` (scheme and host
   only) and `VITALS_ENDPOINT` to `terraform output -raw vitals_endpoint`
   (empty if the vitals function is not applied yet). The site must be built
   with the same `PUBLIC_CONTACT_ENDPOINT` as the container build in CI.
3. **Deploy to workers.dev only.** `npx wrangler@4 deploy`. No route or
   custom domain is set yet, so this is reachable only at
   `https://austenlynn-site.<your-subdomain>.workers.dev`.
4. **Verify on workers.dev:**
   - `BASE=https://austenlynn-site.<sub>.workers.dev; bash scripts/smoke.sh $BASE`
     (pages, headers, llms.txt).
   - `curl -sI $BASE/ | grep -i content-security-policy` shows the contact
     origin, not an empty value.
   - Send the contact form once. Lambda checks the `Origin` header, so expect
     a refusal from workers.dev. That is correct, and confirms the form still
     points at the Lambda.
   - Run the baseline method on the workers.dev URL
     (`docs/perf/2026-12-12-baseline.md`, "Live site" commands) and keep the
     summary.
5. **Move DNS to Cloudflare.** Add the site in the Cloudflare dashboard
   (free plan). Before you change nameservers, check that every record in
   Route 53 exists in Cloudflare (`aws route53 list-resource-record-sets`).
   They are the 3 SES DKIM CNAMEs, the apex TXT (Google Search Console
   verification), and any MX or SPF records added later. Leave the apex and
   `www` A records out, because the Worker takes those names. Then change the
   nameservers at the registrar to Cloudflare's. **Keep the Route 53 zone**:
   it is the rollback.
6. **Attach the domain.** Uncomment `routes` in `wrangler.toml` and
   `npx wrangler@4 deploy`. Cloudflare issues the certificate.
7. **Verify on the domain:** `bash scripts/smoke.sh https://austenlynn.dev live`, the
   contact form end to end (a real message arrives), the uptime workflow
   stays green, and Search Console still shows the property verified.

## Measure (after step 7)

- **Lab:** rerun the baseline method on `https://austenlynn.dev`, 5 runs per
  page, and compare TTFB and LCP with the 2026-12-12 live table (TTFB
  62–119 ms, LCP 1257–1408 ms from Mexico City). Record the results in
  `docs/perf/<date>-cloudflare.md`, with the location, because TTFB depends
  on where it is measured.
- **Real users:** p75 LCP, INP and TTFB from the vitals log (runbook,
  "Real-user vitals" query), for 7 days before and 7 days after. Give the
  sample size, and call it unmeasured if there are too few page views.

## Roll back

- **Before step 5:** nothing public changed. `npx wrangler@4 delete` removes
  the Worker.
- **After step 5:** set the registrar's nameservers back to the Route 53 zone
  (`aws route53 get-hosted-zone`, delegation set). The Lightsail service
  kept running the whole time, so the site comes back as nameservers spread.
  Keep the Lightsail service and its deploy pipeline until the Cloudflare
  setup has run cleanly for at least two weeks.
- **Never** delete the Route 53 zone or the Lightsail service as part of this
  change. Retiring them is a separate decision, made later.
