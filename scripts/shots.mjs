// Review helper: scroll a page in steps and save a screenshot of each stop.
// usage: node scripts/shots.mjs <path> <name> [mobile]
import { chromium, devices } from '@playwright/test';

const [, , path = '/', name = 'page', mode = 'desktop'] = process.argv;
const base = process.env.BASE_URL ?? 'http://localhost:4321';
const out = process.env.SHOTS_DIR ?? '.playwright-mcp/shots';

const browser = await chromium.launch();
const context = await browser.newContext(
  mode === 'mobile'
    ? { ...devices['iPhone 13'] }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
);
const page = await context.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + path, { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);

const height = await page.evaluate(() => document.documentElement.scrollHeight);
const view = page.viewportSize().height;
const step = Math.round(view * 0.85);
let i = 0;
for (let y = 0; y < height; y += step) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
  await page.waitForTimeout(900);
  await page.screenshot({
    path: `${out}/${name}-${mode}-${String(i).padStart(2, '0')}.jpg`,
    type: 'jpeg',
    quality: 72,
  });
  i++;
  if (i > 30) break;
}
const overflow = await page.evaluate(
  () => document.documentElement.scrollWidth - window.innerWidth,
);
console.log(JSON.stringify({ path, mode, shots: i, height, horizontalOverflow: overflow, errors }));
await browser.close();
