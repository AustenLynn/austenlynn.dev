import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { pages } from './pages';

// Content checks read the rendered text; one browser project is enough.
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'checked once, on desktop');
});

const CV = '/cv/miguel-alvarez-cv.pdf';
const hasCv = existsSync(new URL(`../dist${CV}`, import.meta.url));

test('no page still pitches freelance work', async ({ page }) => {
  const found: string[] = [];
  for (const path of pages) {
    await page.goto(path);
    // The FAQ may name freelance as one contract type Miguel accepts; the
    // rest of the site must not pitch it.
    await page.locator('.faqs').evaluateAll((els) => els.forEach((el) => el.remove()));
    const text = await page.locator('body').innerText();
    for (const phrase of [/start a project/i, /\bbudget\b/i, /I work alone/i, /freelance/i]) {
      if (phrase.test(text)) found.push(`${path}: ${phrase}`);
    }
  }
  expect(found).toEqual([]);
});

test("the FAQ gives the owner's answers and claims no work authorisation", async ({ page }) => {
  await page.goto('/');
  const faq = page.locator('.faqs');
  await expect(faq).toContainText('Yes. I’m available for full-time work.');
  await expect(faq).toContainText('I’m based in Mexico City and open to hybrid or remote roles.');
  await expect(faq).toContainText('Any type: a permanent role, project-based work or freelance.');
  await expect(faq).not.toContainText(/authori[sz]|visa|permit/i);
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join('\n')).toContain('available for full-time work');
});

test('the home page says who Miguel is and what he is looking for', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hero .eyebrow')).toHaveText(
    'Software engineer · Open to full-time roles in Mexico City or remote',
  );
  await expect(page.locator('.hero .lede')).toContainText(
    'I’m Miguel Álvarez, Austen Lynn online.',
  );
  await expect(page.locator('.hero .lede')).toContainText('full-time');
  await expect(page.getByRole('link', { name: 'Get in touch' }).first()).toBeVisible();
});

test('header and footer connect the name and the handle', async ({ page }) => {
  await page.goto('/about/');
  const brand = page.locator('.site-header .brand');
  await expect(brand).toContainText('Miguel Álvarez');
  await expect(brand).toContainText('Austen Lynn online');
  await expect(page.locator('.site-footer')).toContainText('Based in Mexico City. Open to remote.');
});

test(`the CV link appears exactly when ${CV} exists`, async ({ page, request }) => {
  await page.goto('/');
  const links = page.locator(`a[href="${CV}"]`);
  if (!hasCv) {
    await expect(links).toHaveCount(0);
    return;
  }
  await expect(page.locator(`.hero a[href="${CV}"]`)).toHaveText(/Download CV/);
  await expect(page.locator(`.site-footer a[href="${CV}"]`)).toHaveCount(1);
  const res = await request.get(CV);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('application/pdf');
});

test('the contact page speaks to recruiters', async ({ page }) => {
  await page.goto('/contact/');
  await expect(page.locator('h1')).toHaveText('Hiring? Let’s talk.');
  await expect(page.getByLabel('Company (optional)')).not.toHaveAttribute('required', /.*/);
  await expect(page.getByLabel('What’s the role?')).toHaveAttribute('required', '');
  await expect(page.locator('form')).toContainText('usually within two working days');
});

test('the Pronatura case study has no code link and no radar data', async ({ page }) => {
  const res = await page.goto('/work/pronatura-report-service/');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('link', { name: /View on GitHub/ })).toHaveCount(0);
  await expect(page.locator('.meta')).toContainText('Private repository');
  await expect(page.locator('.meta')).toContainText('June–August 2026');
  const text = await page.locator('main').innerText();
  // Radar positions, tracks and offline windows must never be published.
  expect(text).not.toMatch(/-?\d{1,3}\.\d{4,}/); // coordinates
  expect(text).not.toMatch(/\btracks?\b/i);
  expect(text).not.toMatch(/\bpositions?\b/i);
  expect(text).not.toMatch(/offline window/i);
});

test('the EVAMED case study links to the live platform, not to its private code', async ({
  page,
}) => {
  const res = await page.goto('/work/evamed/');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('link', { name: /View on GitHub/ })).toHaveCount(0);
  await expect(page.locator('a[href*="evamed-monorepo"]')).toHaveCount(0);
  const meta = page.locator('.meta');
  await expect(meta.locator('dt', { hasText: 'Live platform' })).toHaveCount(1);
  await expect(meta.locator('dt', { hasText: 'Source' })).toHaveCount(0);
  const live = meta.getByRole('link', { name: /Open the live platform/ });
  await expect(live).toHaveAttribute('href', 'https://dev.evamediber.click/auth/login');
  await expect(live).toHaveAttribute('rel', /noopener/);
});
