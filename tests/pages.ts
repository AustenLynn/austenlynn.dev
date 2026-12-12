// Every page the site serves. The browser, link, accessibility and SEO
// checks all walk this list; add new pages here.
import { projects } from '../src/data/projects';

export const pages = [
  '/',
  '/work/',
  ...projects.map((p) => `/work/${p.slug}/`),
  '/about/',
  '/contact/',
  '/contact/thanks/',
  '/privacy/',
  '/terms/',
];
