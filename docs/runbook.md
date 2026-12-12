# Runbook

What to do when something goes wrong with austenlynn.dev. Each failure the
uptime check can report has a section of its own; the incident issue it
opens links here.

**Where things are:** Lightsail container service `austenlynn-site` (us-east-1),
Lambda functions `austenlynn-site-contact` and `austenlynn-site-vitals`, DNS
in Route 53 (hosted zone `austenlynn.dev`), certificate managed by Lightsail,
deploys by the `ci` workflow on GitHub.

**How you find out:**

- The external monitor emails you within its check interval (5 minutes).
- The `uptime` workflow checks every 10 minutes (GitHub may run it late) and
  opens one GitHub issue labelled `incident`; GitHub emails you. Later
  failures add comments to the same issue, and the first good check closes
  it.
- A failed deploy fails the `ci` workflow; GitHub emails you.

**First check, always:** open https://austenlynn.dev/ yourself, on mobile
data as well as Wi-Fi, to rule out your own connection.

## Site down or erroring

The site gave no answer, or answered with an error status (5xx or 404 on the
home page).

1. Lightsail console → Containers → `austenlynn-site`. Is the service
   **Running**? Is a deployment in progress or **Failed**?
2. If the latest deployment is the problem, roll back: Deployments → pick the
   previous one → **Modify and redeploy**. It takes a few minutes.
3. If the service is running but unhealthy: open its **Logs**. Nginx errors
   appear there (visits are not logged). A configuration error after a
   change to `docker/site.conf.template` prevents start-up; roll back as in 2.
4. If AWS has an outage in us-east-1 (check https://health.aws.amazon.com/),
   wait and post nothing.
5. After recovery, write down the start, detection and end times in the
   incident issue before it closes.

## Site slow

The home page answered correctly but took longer than 5 seconds.

1. Run the check again by hand: Actions → `uptime` → **Run workflow**. One
   slow answer from a GitHub runner is often the runner.
2. If it repeats, compare with Lighthouse on your own machine:
   `npx lhci collect --url=https://austenlynn.dev/ --numberOfRuns=3`.
3. Check the container's CPU and memory in the Lightsail console (Metrics).
   The nano size has little headroom; a sustained spike may mean a traffic
   surge. Scaling to the next size is a Terraform change
   (`aws_lightsail_container_service.site`, `power`).
4. If a recent deploy made pages heavier, the `lighthouse` CI job should have
   failed it; see its report artifact.

## Wrong content served

The home page answered 200 but without its headline: usually the wrong
image, a default Nginx page, or a broken build.

1. Look at the page. A plain "Welcome to nginx" means the image has no site
   in it: roll back the deployment (see "Site down or erroring", step 2).
2. If the headline changed on purpose, update the marker the check looks for
   (`MARKER` in `.github/workflows/uptime.yml`).

## Certificate problem

Browsers reject the HTTPS certificate.

1. Lightsail console → Containers → `austenlynn-site` → Custom domains. Is
   the certificate attached and **Valid**?
2. Lightsail renews it automatically while the validation records exist.
   Check that the `_…` CNAME records from `aws_route53_record.cert_validation`
   are still in Route 53; if they were deleted, `terraform apply` puts them
   back.
3. As a last resort, `terraform apply` recreates and attaches the
   certificate (see the two-stage note in `infra/domain.tf`).

## Domain not resolving

The name `austenlynn.dev` did not resolve.

1. `dig +short austenlynn.dev @8.8.8.8` and `dig +short NS austenlynn.dev`.
2. Route 53 → Registered domains: has the domain **expired** or been
   suspended? Renew it. Auto-renew should be on.
3. Route 53 → Hosted zones → `austenlynn.dev`: do the `A` alias records for
   the apex and `www` exist? `terraform apply` restores them.
4. Do the domain's name servers (Registered domains) match the hosted zone's
   `NS` record? A mismatch, for example after recreating the zone, breaks
   resolution everywhere.

## Deploy failed

The `ci` workflow failed on `main`. The previous version keeps serving.

1. Open the failed run, read the first failed step.
2. Checks (site, lighthouse, image) failing: fix on a branch, open a pull
   request; nothing was deployed.
3. "deployment failed" while rolling out: Lightsail rejected the new
   container (often a failing health check at `/healthz`). Read the
   service's logs in the Lightsail console.
4. "Check the live site" failing after a rollout: the new version is live
   but broken. Roll back in the console first, then investigate.

## Contact form failing

Visitors see an error when sending, or messages do not arrive.

1. CloudWatch → Log groups → `/aws/lambda/austenlynn-site-contact`. The
   function logs outcomes only (`sent`, `rate_limited`, an error name).
2. `MessageRejected` or `AccessDenied` from SES: check the sender identity
   is still verified (SES → Identities).
3. Many `rate_limited`: someone is flooding the form; the limits
   (`rate_per_sender`, `rate_per_day`) are doing their job.
4. Mail arrives in spam: see LAUNCH.md, step 1.1.

## Vitals endpoint failing

Page-speed beacons are refused, or no data arrives.

1. `curl -s -o /dev/null -w '%{http_code}\n' -X POST --data '[{"name":"x"}]' https://austenlynn.dev/api/vitals`
   should print 400 (the function refused an invalid sample). 204 means
   Nginx has no endpoint configured (`VITALS_ENDPOINT`); 502 or 504 means
   Nginx cannot reach the function.
2. CloudWatch → Log groups → `/aws/lambda/austenlynn-site-vitals` for
   errors.
3. Visitors are not affected either way: the beacon is sent as the page
   closes and its answer is ignored.

## Real-user vitals

p75 per metric over a period. CloudWatch → Logs Insights → log group
`/aws/lambda/austenlynn-site-vitals`:

```
filter ispresent(vital)
| stats count(*) as samples, pct(value, 75) as p75 by vital, device
| sort vital, device
```

Report the sample count with every p75. Below about 100 samples per metric,
treat the figure as indicative only.

## Uptime log

The `uptime` workflow appends one line per check to `uptime.jsonl` on the
`uptime-log` branch. Uptime % for the period it covers:

```bash
git fetch origin uptime-log
git show origin/uptime-log:uptime.jsonl | node scripts/uptime.mjs --summary
```

Time to detect, measured: start a drill with Actions → `uptime` → **Run
workflow** with `path` set to `/__drill__/` (it returns 404). The time from
starting the run to the incident issue's creation is the detection time
for a failure that starts just before a check; add up to the check interval
(10 minutes, plus GitHub's scheduling delay) for the worst case. Close the
issue after the drill.
