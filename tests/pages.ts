// Every page the site serves. The browser, link, accessibility and SEO
// checks all walk this list; add new pages here.
import { projects } from '../src/data/projects';

export const pages = [
  '/',
  '/work/',
  // Listed explicitly too, so its checks fail until the case study exists.
  ...new Set([...projects.map((p) => `/work/${p.slug}/`), '/work/pronatura-report-service/']),
  '/about/',
  '/contact/',
  '/contact/thanks/',
  '/privacy/',
  '/terms/',
];
