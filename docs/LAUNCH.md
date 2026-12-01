# Launch checklist

What is live, what only the owner can finish, and how to run the site day to
day. Written 2026-12-01.

## 1. Things only you can do

### 1.1 Confirm the inbox (2 minutes, blocks the contact form)

Status on 2026-12-01: not confirmed yet. The form's back end was tested live
up to the point of sending (validation, spam trap, origin check, rate limit);
the send itself was refused by SES because the inbox is unverified, which is
the expected result until you click the link. A real delivered message has
therefore not been seen yet.

Amazon SES emailed a verification link to the inbox address when the
infrastructure was created. Until that link is clicked, the form shows
visitors an error instead of delivering.

1. Open the email from Amazon Web Services ("Email Address Verification
   Request") and click the link. Check spam if it is not in the inbox.
2. Send yourself a message from the live contact page.
3. If the test message lands in spam, mark it "not spam". Mail sent _from_ a
   Gmail address through SES is not signed by Gmail, so filters distrust it.
   Step 1.2 fixes this properly.

The SES account is in its sandbox, which is fine: the form only ever sends to
your own verified inbox. No production-access request is needed.

### 1.2 Register and attach austenlynn.dev (about 20 minutes plus waiting)

1. In the AWS console, go to Route 53, "Registered domains", "Register
   domains", and buy `austenlynn.dev` ($17 a year when checked on
   2026-12-01). Registration needs your real contact details. Turn on
   privacy protection so they are not published. Registration creates the
   hosted zone automatically.
2. Add to `infra/terraform.tfvars`:
   ```hcl
   domain_name  = "austenlynn.dev"
   contact_from = "hello@austenlynn.dev"
   ```
3. Run `terraform apply` in `infra/`. This creates the certificate, its
   validation records and the mail-signing (DKIM) records. The apply may end
   with an error attaching the certificate, because it is not issued yet.
4. Wait until the certificate shows as issued in Lightsail (Account,
   Certificates), usually a few minutes, then run `terraform apply` again.
5. Update the repository's `production` environment variable `SITE_URL` to
   `https://austenlynn.dev`, then re-run the `ci` workflow on `main` so pages
   are rebuilt with the new address in their canonical links and sitemap.
6. Check `https://austenlynn.dev` and `https://www.austenlynn.dev`, then send
   a test message from the contact page.

`infra/domain.tf` passed validation but has never run against AWS, because
the domain did not exist yet. Expect to adjust it. Two things to know:

- `hello@austenlynn.dev` only _sends_. Nothing receives mail at the domain
  unless you set that up separately (for example with your mail provider's
  MX records). Replies from clients go to the reply-to address of each
  message, which is the client's own email, so the form works without it.
- A `www` to apex redirect is not configured; both names serve the site, and
  the canonical link tells search engines which one is primary.

### 1.3 Read the words

Everything on the site was written on your behalf from your public
repositories. Read it all once. These sentences commit you to something, so
change them if they are not true for you:

| Where           | Commitment                                                              |
| --------------- | ----------------------------------------------------------------------- |
| Contact, thanks | Replies "usually within two working days"                               |
| Process, step 2 | A "fixed first milestone" and an agreed scope before building           |
| Process, step 3 | "A working link from the first week"                                    |
| Process, step 4 | Code in the client's repository, hosting in the client's accounts       |
| Questions       | A written scope and a price for a first milestone before any commitment |
| Privacy         | Enquiries that go nowhere are deleted within 12 months                  |
| Privacy         | Requests about personal data are answered within 30 days                |
| Footer          | "Working remotely with clients anywhere"                                |

Also check the project pages. In particular:

- **EVAMED** is described as an existing platform you took over, merged into
  one repository and modernised, with "320+ commits since taking the project
  over". The upstream project belongs to someone else. Make sure the owner
  is comfortable with it being shown, and adjust the wording of your role if
  needed. The page links to the repository, not to the dev environment.
- **Drone ground control** says "lead developer on a university capstone
  team". Adjust if the team sees it differently.
- **About** says your background is in engineering and that you work alone.

### 1.4 Legal review

The privacy notice and terms describe what the site really does, and they
are written to be clear to a client anywhere. They are not legal advice, and
two things are missing because only you know them:

- **Who you are, legally.** The pages name "Austen Lynn" as a working name
  and give the contact form as the way to reach you. Many jurisdictions
  expect more from a business site: your legal name, a postal address or
  country, and sometimes a tax or registration number. Mexico's privacy law
  (LFPDPPP) asks for the identity and address of the party responsible for
  the data. The EU expects a controller identity, and Germany and Austria an
  imprint. Add what applies to you to both pages.
- **Governing law.** The terms do not name a country's law or courts. Add
  that once you decide where the business is based.

If you take on clients in the EU or UK, ask a lawyer to read both pages
once. For client work itself you will want a contract template; the site
says each project has its own written agreement.

### 1.5 Nice to have

- Photos or short videos of the hardware projects. The case-study pages have
  no media slot yet; one would go above the diagram in
  `src/pages/work/[slug].astro`.
- A testimonial from the EVAMED owner or your capstone mentor.
- A LinkedIn link in the footer (`src/components/Footer.astro`).
- Clean up the GitHub profile clients will land on: add a bio, pin the four
  repositories shown here.
- Submit `https://austenlynn.dev/sitemap-index.xml` to Google Search Console
  and Bing Webmaster Tools once the domain is attached.

## 2. What is live now

| Piece            | Where                                                                    |
| ---------------- | ------------------------------------------------------------------------ |
| Site             | `https://austenlynn-site.9thpjb70hvkj4.us-east-1.cs.amazonlightsail.com` |
| Source           | `https://github.com/AustenLynn/austenlynn.dev` (public)                  |
| Hosting          | Lightsail container service `austenlynn-site`, size nano, 1 node         |
| Contact back end | Lambda function `austenlynn-site-contact` behind a function URL          |
| Rate limiting    | DynamoDB table `austenlynn-site-contact-rate`                            |
| Pipeline login   | IAM role `austenlynn-site-github-deploy` (GitHub OIDC, `main` only)      |
| Terraform state  | S3 bucket `austenlynn-site-tfstate-<account id>`                         |

All of it is tagged `Project = austenlynn-site` and is separate from the
EVAMED resources in the same account. The one shared thing is the account's
GitHub OIDC provider, which EVAMED's Terraform owns; this project only reads
it.

## 3. Cost

| Item                              | Roughly                                                     |
| --------------------------------- | ----------------------------------------------------------- |
| Lightsail container service, nano | $7 a month                                                  |
| Lambda, DynamoDB, SES, S3 state   | Cents a month at portfolio traffic                          |
| Domain (once registered)          | $17 a year, plus $0.50 a month for the Route 53 hosted zone |

To stop all charges: `terraform destroy` in `infra/`, then empty and delete
the state bucket.

## 4. Running it

- **Change content:** edit `src/data/*.ts` or a page, open a pull request or
  push to `main`. The pipeline checks, builds and deploys.
- **A deploy failed:** the previous version keeps serving. Read the failed
  step in the Actions tab. Lightsail keeps earlier deployments, so you can
  also roll back from the Lightsail console (Deployments, "Modify and
  redeploy" on an older version).
- **Form problems:** the function logs outcomes only (sent, rate limited,
  error name), never messages, in CloudWatch under
  `/aws/lambda/austenlynn-site-contact`, kept for 14 days.
- **Limits on the form:** 5 messages per sender per day and 60 in total per
  day (`rate_per_sender`, `rate_per_day` in `infra/variables.tf`).
- **Dependency updates:** Dependabot opens grouped pull requests weekly for
  npm packages, the Docker base images, Terraform providers and the pinned
  GitHub Actions.

## 5. What was checked before launch

| Area           | How                                                                                                                                                                                                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages          | Every page loads with one `h1`, a description, canonical link and preview image                                                                                                                                                                                                        |
| Links          | Every internal link and in-page anchor resolves                                                                                                                                                                                                                                        |
| Accessibility  | axe checks (WCAG 2.2 AA) on every page, desktop and phone                                                                                                                                                                                                                              |
| No tracking    | Tests assert no cookies, no storage and no third-party requests                                                                                                                                                                                                                        |
| Without script | Content is visible and the menu works with scripting turned off                                                                                                                                                                                                                        |
| Layout         | No sideways scrolling from 320 px wide up                                                                                                                                                                                                                                              |
| Contact form   | Unit tests for validation, spam trap, rate limit and logging; browser tests for success and failure                                                                                                                                                                                    |
| Container      | Built and smoke-tested in the pipeline: status codes, security headers, caching, compression                                                                                                                                                                                           |
| Live site      | The same smoke test runs against the live address after each deploy                                                                                                                                                                                                                    |
| Speed          | Lighthouse on the live site, mobile settings, 2026-12-01. Home, about and contact: 100 for performance, accessibility, best practices and SEO. Case-study pages: performance 90 to 100 between runs, the rest 100. Largest paint 1.1 to 1.5 s, no layout shift, about 100 KiB per page |

## 6. Known gaps

- The Lightsail plugin (`lightsailctl`) is downloaded from AWS's own bucket
  at its `latest` version in the deploy job, without a checksum, because AWS
  does not publish one for it.
- Search engines will index the Lightsail address until the domain is
  attached. Canonical links move to the domain when `SITE_URL` changes.
- Security headers come from Nginx, so they depend on the container. There
  is no CDN or web application firewall in front of the site.
