# Apply plan: real-user vitals

For the owner. Nothing here has been applied. The code is on the branch
`job-search-upgrade` (Part B of `2026-12-11-job-search-upgrade.md`).

## What changes

| Where              | Change                                                                                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AWS (Terraform)    | New: Lambda function `austenlynn-site-vitals`, its role and policy, log group (90 days), function URL. Changed: the deploy role may also update the vitals function's code. |
| GitHub (variables) | New repository variables in the `production` environment: `VITALS_ENDPOINT`, `VITALS_FUNCTION`.                                                                             |
| Site               | Pages send one beacon per view to `/api/vitals`; Nginx forwards it to the function.                                                                                         |

Expected cost: Lambda and CloudWatch Logs at portfolio traffic are cents a
month. To cap it against a flood of fake requests sent straight to the
function, set `vitals_reserved_concurrency = 2` in `terraform.tfvars`, but
only if `aws lambda get-account-settings --query AccountLimit` shows a
concurrency limit well above 10 (new accounts are often capped at 10, and
AWS then refuses any reservation). Nginx rate-limits the site's own route
either way.

## Order

The site can ship before the function exists: with `VITALS_ENDPOINT` empty,
Nginx accepts beacons and drops them. So either order works. This one sends
data from the first deploy.

1. **Plan.** In `infra/`, with your usual credentials:

   ```bash
   terraform init -backend-config=backend.hcl
   terraform plan -out vitals.tfplan
   ```

   Expect **5 to add, 1 to change, 0 to destroy**: `aws_iam_role.vitals`,
   `aws_iam_role_policy.vitals`, `aws_cloudwatch_log_group.vitals`,
   `aws_lambda_function.vitals`, `aws_lambda_function_url.vitals`, and an
   in-place change to `aws_iam_role_policy.github_deploy`. (The provider adds
   the function URL's invoke permissions itself, as for the contact form.)
   Stop if anything else appears, especially a replace or destroy.

2. **Apply.** `terraform apply vitals.tfplan`

3. **Check the function before the site uses it:**

   ```bash
   url="$(terraform output -raw vitals_endpoint)"
   curl -s -o /dev/null -w '%{http_code}\n' -X POST --data '[{"name":"x"}]' "$url"   # 400
   curl -s -o /dev/null -w '%{http_code}\n' "$url"                                   # 405
   ```

4. **Set the repository variables** (Settings → Environments → production):
   `VITALS_ENDPOINT` = `terraform output -raw vitals_endpoint`,
   `VITALS_FUNCTION` = `terraform output -raw vitals_function_name`.

5. **Deploy** by merging the branch. The live smoke test then checks that
   `POST /api/vitals` reaches the function (400 for its deliberately invalid
   sample) and that `GET` is refused.

6. **Confirm data arrives** after visiting a page or two and switching tabs:
   CloudWatch → Logs Insights → log group `/aws/lambda/austenlynn-site-vitals`,
   query from `docs/runbook.md` ("Real-user vitals").

## Rollback

- **Stop collecting, keep the function:** clear `VITALS_ENDPOINT` and
  redeploy. Nginx then drops beacons.
- **Remove everything:** clear both variables, redeploy, then delete
  `infra/vitals.tf`, take out the `vitals` references in `infra/github.tf`
  and `infra/outputs.tf`, and apply. The log group and its data are deleted
  with it.
- The browser code can stay or be removed independently; without the route
  it posts to an endpoint that answers 204.
