# Drone ground control: source text (evaluation fixture)

This file exists only for the site-ops evaluation. It restates the figures the
live case study already shows, so the content check has a source to compare
the page against. It is not a new claim and is not published.

- The browser-to-radio path has 3 layers: web app, Node.js gateway, real-time C core.
- The drone disarms when no fresh command arrives for 300 ms.
- Telemetry reaches the browser in under 1 s.
- Clearing the failsafe takes a hold of 2 s.
