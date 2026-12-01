// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SITE_URL is the public origin the site is served from. The pipeline sets it
// (Lightsail's default address until the custom domain is attached).
const site = process.env.SITE_URL ?? 'https://austenlynn.dev';

export default defineConfig({
  site,
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // Styles and scripts ship as files so the Content-Security-Policy can
    // forbid inline code entirely.
    inlineStylesheets: 'never',
  },
  vite: {
    build: { assetsInlineLimit: 0 },
  },
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/404') && !page.includes('/contact/thanks'),
    }),
  ],
});
