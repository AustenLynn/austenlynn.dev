# Design: austenlynn.dev

Written 2026-12-01. Records what was decided, why, and what was left to the
builder's judgment.

## Intent

A portfolio that wins freelance web app work for Austen Lynn. A visitor is a
potential client who needs something built. They should leave knowing three
things: this person ships real software, they can handle the parts beyond the
browser, and starting a conversation is easy.

## Goals

- Lead with shipped products, shown as the systems they are.
- One main action on every page: "Start a project".
- Very visual and motion-led, without photos (none exist yet).
- Launch-ready: privacy, terms, SEO, accessibility, performance, hosting.

## Non-goals

- A blog, a CMS, analytics, or anything that needs cookies.
- A recruiter-facing résumé site (the first plan; dropped by the owner).

## Anti-goals

- Invented clients, logos, testimonials or numbers. Every fact on the site
  comes from a public repository.
- Motion that slows people down or ignores the reduced-motion setting.

## Decisions the owner made

| Decision   | Choice                                                                |
| ---------- | --------------------------------------------------------------------- |
| Audience   | Freelance clients who need web apps                                   |
| Name       | The "Austen Lynn" alias                                               |
| Language   | English only                                                          |
| Look       | Dark, blue-toned, type-led, motion-focused                            |
| References | tubaozkan.com/point-of-view, aerukart.com                             |
| Work order | EVAMED, VisualNmap, drone ground control, then ML and sensor work     |
| Contact    | A short form on the site                                              |
| Framework  | Astro (Astryx was tried and dropped as a poor fit for a bespoke site) |
| Hosting    | AWS Lightsail container service, Terraform, GitHub Actions            |
| Domain     | austenlynn.dev via Route 53, to be registered by the owner            |

## Approaches considered

**Framework.** Astro (chosen: content as data, almost no JavaScript shipped),
Next.js (heavier than a static site needs), Angular with pre-rendering (known
to the owner, but built for apps), plain HTML (layout drifts between pages).

**Hosting on Lightsail.** Container service (chosen: no server to patch,
managed HTTPS, shows Docker, Terraform and a pipeline together), a virtual
server (more upkeep), a bucket with CDN (cheapest, but clean URLs were
uncertain).

**Visuals without photos.** Animated system diagrams built from HTML (chosen:
sharp at any size, readable by screen readers, reflow to a column on phones),
SVG illustrations with fixed coordinates (unreadable on small screens),
stock imagery (says nothing about the work).

## Builder's calls

These were not specified. Each is easy to change.

- **Contact back end is a Lambda function URL, not code inside the
  container.** The site stays fully static, and the function gets its own
  role, so no access keys exist anywhere. Lightsail containers cannot assume
  a role, so mailing from the container would have needed stored keys.
- **Terraform is applied by hand; the pipeline deploys only the app.** A
  pipeline that can change IAM and DNS needs far broader permissions than one
  that pushes an image. The deploy role can do exactly three things: push an
  image, roll out a deployment, update the contact function's code.
- **No analytics and no access log.** That removes the need for a cookie
  banner and keeps the privacy notice short and true.
- **Type:** Geist for text, Geist Mono for labels and numbers, Instrument
  Serif italic for one emphasised word per headline. All self-hosted.
- **Signature elements:** the flow diagrams with a travelling pulse, the
  pinned "process" story, the hero window that straightens as it scrolls.
- **Motion rules** (after Emil Kowalski's guidance): strong ease-out curves,
  interface transitions under 300 ms, press feedback on everything
  clickable, hover effects only for mouse pointers, loops paused off screen,
  movement removed under reduced motion.
- **Résumé link left out.** No résumé file was provided, and the site now
  targets clients. Add one to the footer if wanted.
- **Copy.** All wording was written for the owner and should be read and
  adjusted. Sentences that commit the owner to something are listed in
  LAUNCH.md.

## What is deliberately not done

- The custom domain: `infra/domain.tf` is written but not applied.
- Project photos, video and client testimonials: none exist yet.
