// Lighthouse CI: lab performance on the production build, mobile settings
// (Lighthouse defaults: emulated mid-range phone, simulated slow 4G).
// Five runs per page; the median run is the one checked against the budgets.
//
// Budgets: Google's "good" thresholds for LCP and CLS, Lighthouse's for TBT
// (the lab stand-in for INP), and a page weight about 50% above the heaviest
// page in the 2026-12-12 baseline (166 KiB uncompressed, docs/perf/).
const pages = ['/', '/work/', '/work/evamed/', '/about/', '/contact/'];

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node scripts/serve.mjs 4322',
      startServerReadyPattern: 'serving dist',
      url: pages.map((p) => `http://localhost:4322${p}`),
      numberOfRuns: 5,
      settings: { chromeFlags: '--headless=new --no-sandbox' },
    },
    assert: {
      aggregationMethod: 'median-run',
      assertions: {
        'categories:performance': ['error', { minScore: 0.9 }],
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:seo': ['error', { minScore: 1 }],
        'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'total-blocking-time': ['error', { maxNumericValue: 200 }],
        'total-byte-weight': ['error', { maxNumericValue: 250 * 1024 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
