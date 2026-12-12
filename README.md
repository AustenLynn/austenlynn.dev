# austenlynn.dev

Portfolio site for Austen Lynn, a freelance web app developer. Static pages
built with [Astro](https://astro.build), served by Nginx from a container on
AWS Lightsail, with the infrastructure in Terraform and releases through
GitHub Actions.

![The home page: a dark, blue-toned hero reading “Web apps that work with the real world.”](docs/preview.jpg)

```
commit ─▶ GitHub Actions ─▶ container image ─▶ Lightsail container service ─▶ visitor
              │ types, tests, browser + accessibility checks
              └ contact form ─▶ Lambda function URL ─▶ Amazon SES ─▶ inbox
```

| Directory            | Contents                                                        |
| -------------------- | --------------------------------------------------------------- |
| `src/`               | Pages, components, styles and the one page script               |
| `src/data/`          | Project case studies, FAQ and site settings (edit content here) |
| `functions/contact/` | Contact form handler (AWS Lambda) and its tests                 |
| `docker/`            | Nginx config: caching, compression, security headers            |
| `infra/`             | Terraform: container service, contact function, deploy role     |
| `tests/`             | Browser, link and accessibility checks (Playwright, axe)        |
| `scripts/`           | Preview images, smoke test, local test server                   |
| `docs/`              | Design decisions and the launch checklist                       |

## Run it

Needs Node 22.23 or newer.

```bash
npm ci
npm run dev            # http://localhost:4321
```

## Check it

```bash
npm run check          # types
npm run test:functions # contact function unit tests
npm run build && npm run test:e2e   # browser, link and accessibility checks
npm run format:check
```

`npm run test:e2e` needs a browser once: `npx playwright install chromium`.

## Change the content

- **Projects:** `src/data/projects.ts`. Each entry drives a card, a case-study
  page and its system diagram. After changing a title or one-liner, run
  `npm run og` to regenerate the social preview images.
- **Questions and answers:** `src/data/faq.ts`.
- **Legal pages:** `src/pages/privacy.astro` and `src/pages/terms.astro`.
  Update `lastLegalUpdate` in `src/data/site.ts` when they change.

## Deploy

Merging to `main` runs every check, builds the image, pushes it to Lightsail
and rolls it out, then smoke-tests the live address. The job logs in to AWS
through GitHub's OIDC identity, so no AWS keys are stored anywhere.

Infrastructure changes are applied by hand:

```bash
export AWS_PROFILE=<your profile>
cd infra
./bootstrap-state.sh                       # once: creates the state bucket
cp terraform.tfvars.example terraform.tfvars   # once: set the inbox address
terraform init -backend-config=backend.hcl
terraform apply
```

After an apply that changes an output, copy it to the `production`
environment variables in the repository settings (`SITE_URL`,
`PUBLIC_CONTACT_ENDPOINT`, `AWS_ROLE_ARN`, `LIGHTSAIL_SERVICE`,
`CONTACT_FUNCTION`, `AWS_REGION`).

See [docs/LAUNCH.md](docs/LAUNCH.md) for the launch checklist, including how
to attach the custom domain.

## Privacy by construction

No cookies, tracking or third-party requests. Fonts are self-hosted. The
web server keeps no access log. The contact function never logs or stores a
message; it keeps only a salted, daily-rotating hash of the sender's address
for rate limiting, which expires after 24 hours. Page-speed measurement
(`src/scripts/vitals.ts`) sends one report per page view to the site itself,
without any identifier, and skips browsers that send Global Privacy Control.

## Licence

Code: MIT. Written content, diagrams and design: all rights reserved. See
[LICENSE](LICENSE).
