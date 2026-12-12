// Lighthouse CI: lab performance on the production build, mobile settings
// (Lighthouse defaults: emulated mid-range phone, simulated slow 4G).
// Five runs per page; the median run is the one that counts.
module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node scripts/serve.mjs 4322',
      startServerReadyPattern: 'http',
      url: ['/', '/work/', '/work/evamed/', '/about/', '/contact/'].map(
        (p) => `http://localhost:4322${p}`,
      ),
      numberOfRuns: 5,
      settings: { chromeFlags: '--headless=new --no-sandbox' },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
