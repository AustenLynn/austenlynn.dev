import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const pages = [
  '/',
  '/work/',
  '/work/evamed/',
  '/work/visualnmap/',
  '/work/drone-ground-control/',
  '/work/beyond-the-browser/',
  '/about/',
  '/contact/',
  '/contact/thanks/',
  '/privacy/',
  '/terms/',
];

/** Scroll through the page so every reveal-on-scroll element has appeared. */
async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(700);
}

for (const path of pages) {
  test.describe(path, () => {
    test('loads cleanly with the right metadata', async ({ page }) => {
      const problems: string[] = [];
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      page.on('pageerror', (e) => problems.push(String(e)));
      page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
      page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()}: ${r.url()}`));

      const response = await page.goto(path, { waitUntil: 'networkidle' });
      expect(response?.status()).toBe(200);

      await expect(page).toHaveTitle(/Austen Lynn/);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{40,}/);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        new RegExp(`${path}$`),
      );
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        /\/og\/.+\.png$/,
      );

      // Every structured-data block must be valid JSON.
      for (const block of await page
        .locator('script[type="application/ld+json"]')
        .allTextContents()) {
        expect(() => JSON.parse(block)).not.toThrow();
      }

      // Nothing is loaded from another company's servers.
      const origin = new URL(page.url()).origin;
      const foreign = await page.evaluate(
        (o) =>
          performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .filter((n) => !n.startsWith(o)),
        origin,
      );
      expect(foreign).toEqual([]);

      expect(problems).toEqual([]);
    });

    test('does not scroll sideways', async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test('has no accessibility violations', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      await scrollThrough(page);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
      ).toEqual([]);
    });
  });
}

test('sets no cookies and stores nothing', async ({ page, context }) => {
  await page.goto('/');
  await page.goto('/contact/');
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('every internal link leads somewhere', async ({ page, request }) => {
  const seen = new Set<string>();
  for (const path of pages) {
    await page.goto(path);
    const hrefs = await page
      .locator('a[href^="/"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    hrefs.forEach((h) => seen.add(h.split('#')[0]));
  }
  for (const href of seen) {
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
  }
});

test('in-page anchors exist', async ({ page }) => {
  await page.goto('/');
  for (const id of ['work', 'process', 'services', 'questions', 'main', 'top']) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
  }
  await page.goto('/about/');
  await expect(page.locator('#this-site')).toHaveCount(1);
});

test('unknown addresses get the 404 page', async ({ page }) => {
  const response = await page.goto('/no-such-page/');
  expect(response?.status()).toBe(404);
  await expect(page.locator('h1')).toContainText('nowhere');
});

test('robots, sitemap and security.txt are served', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap:');
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('/work/evamed/');
  expect(sitemap).not.toContain('/contact/thanks/');
  expect(await (await request.get('/.well-known/security.txt')).text()).toContain('Contact:');
});

test('content is readable with scripting turned off', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  // Reveal-on-scroll content must not stay hidden without the script.
  const card = page.locator('#work article').first();
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  await context.close();
});

test('the process story follows the scroll position', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the pinned stage is a desktop layout');
  await page.goto('/');
  const story = page.locator('[data-story]');
  await page
    .locator('[data-story-step="3"]')
    .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(story).toHaveAttribute('data-active', '3');
  await page
    .locator('[data-story-step="1"]')
    .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(story).toHaveAttribute('data-active', '1');
});

test('the small-screen menu opens and navigates', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the menu only exists on small screens');
  await page.goto('/');
  await page.locator('.menu summary').click();
  await page.locator('.menu a', { hasText: 'About' }).click();
  await expect(page).toHaveURL(/\/about\/$/);
});

test.describe('contact form', () => {
  const fill = async (page: Page) => {
    await page.getByLabel('Your name').fill('Ada Lovelace');
    await page.getByLabel('Email').fill('ada@example.com');
    await page
      .getByLabel('What do you need built?')
      .fill('A dashboard for the machines in our workshop.');
  };

  test('asks for the required fields before sending', async ({ page }) => {
    let called = false;
    await page.route('**/contact-endpoint.test/**', (route) => {
      called = true;
      return route.fulfill({ status: 200, json: { ok: true } });
    });
    await page.goto('/contact/');
    await page.getByRole('button', { name: 'Send message' }).click();
    expect(
      await page
        .getByLabel('Your name')
        .evaluate((el: HTMLInputElement) => el.validity.valueMissing),
    ).toBe(true);
    expect(called).toBe(false);
  });

  test('sends the message and confirms it', async ({ page }) => {
    let body: Record<string, unknown> | undefined;
    await page.route('**/contact-endpoint.test/**', (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        json: { ok: true },
        headers: { 'access-control-allow-origin': '*' },
      });
    });
    await page.goto('/contact/');
    await fill(page);
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.locator('[data-form-status]')).toContainText('on its way');
    expect(body).toMatchObject({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      company_website: '',
    });
    await expect(page.getByLabel('Your name')).toHaveValue('');
  });

  test('shows the server’s message when sending fails', async ({ page }) => {
    await page.route('**/contact-endpoint.test/**', (route) =>
      route.fulfill({
        status: 429,
        json: { error: 'Too many messages. Please try again tomorrow.' },
        headers: { 'access-control-allow-origin': '*' },
      }),
    );
    await page.goto('/contact/');
    await fill(page);
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.locator('[data-form-status]')).toContainText('Too many messages');
    // What the visitor typed is kept so they can try again.
    await expect(page.getByLabel('Your name')).toHaveValue('Ada Lovelace');
  });
});
