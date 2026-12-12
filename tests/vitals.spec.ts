import { expect, test, type Page, type Request } from '@playwright/test';

const FIELDS = ['device', 'name', 'path', 'rating', 'value'];

/** Make the page report itself as hidden, the way a tab switch or close does. */
async function hide(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    // Browsers fire it on the document, bubbling to the window.
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
}

test('one beacon with the page’s vitals is sent to the site itself when the page is hidden', async ({
  page,
}) => {
  const beacons: Request[] = [];
  page.on('request', (r) => r.url().includes('/api/vitals') && beacons.push(r));
  // The request event cannot show a Blob body, so record what the page sends.
  await page.addInitScript(() => {
    const send = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      const w = window as any;
      w.__beacons ??= [];
      void (data as Blob).text().then((t) => w.__beacons.push(t));
      return send(url, data);
    };
  });

  await page.goto('/work/evamed/?from=test#top', { waitUntil: 'networkidle' });
  await page.mouse.click(5, 5); // a first input lets LCP finish
  await hide(page);
  await expect.poll(() => beacons.length).toBe(1);

  const beacon = beacons[0];
  expect(new URL(beacon.url()).origin).toBe(new URL(page.url()).origin);
  expect(beacon.method()).toBe('POST');

  const bodies = () => page.evaluate(() => ((window as any).__beacons ?? []) as string[]);
  await expect.poll(async () => (await bodies()).length).toBe(1);
  const samples = JSON.parse((await bodies())[0]);
  expect(Array.isArray(samples)).toBe(true);
  const names = samples.map((s: { name: string }) => s.name);
  expect(names).toEqual(expect.arrayContaining(['LCP', 'FCP', 'TTFB']));
  for (const s of samples) {
    expect(Object.keys(s).sort()).toEqual(FIELDS);
    expect(s.path).toBe('/work/evamed/'); // no query string or fragment
    expect(['mobile', 'desktop']).toContain(s.device);
  }

  // Hiding again never sends a metric a second time.
  await hide(page);
  await page.waitForTimeout(300);
  const sent = (await bodies()).flatMap((b) => JSON.parse(b).map((x: { name: string }) => x.name));
  expect(new Set(sent).size).toBe(sent.length);
});

test('no beacon is sent when the browser signals Global Privacy Control', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }),
  );
  let sent = 0;
  page.on('request', (r) => r.url().includes('/api/vitals') && sent++);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.mouse.click(5, 5);
  await hide(page);
  await page.waitForTimeout(500);
  expect(sent).toBe(0);
});

test('measuring sets no cookies and stores nothing', async ({ page, context }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await hide(page);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('the privacy notice explains the performance measurement', async ({ page }) => {
  await page.goto('/privacy/');
  const section = page
    .locator('section, .prose')
    .filter({ hasText: 'How fast pages load' })
    .first();
  await expect(page.getByRole('heading', { name: 'How fast pages load' })).toBeVisible();
  await expect(section).toContainText('Global Privacy Control');
  await expect(section).toContainText('90 days');
  await expect(section).toContainText('does not include your IP address');
});
