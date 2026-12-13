/** The person behind the site, as structured data and llms.txt describe them. */
export const person = {
  name: 'Miguel Álvarez',
  alternateName: 'Austen Lynn',
  jobTitle: 'Software engineer',
  alumniOf: 'Universidad Iberoamericana',
  summary:
    'Software engineer in Mexico City, known online as Austen Lynn. Computer and Telecommunications Engineering graduate of Universidad Iberoamericana (December 2026). Builds web apps end to end, from the screen to the real-time systems, hardware links and machine learning behind it. Open to full-time software engineering roles in Mexico City or remote.',
} as const;

export const site = {
  name: 'Miguel Álvarez',
  /** the handle the domain and profiles use */
  alias: 'Austen Lynn',
  role: 'Software engineer',
  tagline: 'Web apps that work with the real world.',
  description:
    'Miguel Álvarez (Austen Lynn online) is a software engineer in Mexico City who builds web apps end to end, including the real-time systems, hardware links and machine learning behind them. Open to full-time roles.',
  github: 'https://github.com/AustenLynn',
  linkedin: 'https://www.linkedin.com/in/austenlynn/',
  repo: 'https://github.com/AustenLynn/austenlynn.dev',
  locale: 'en',
  // Set by the pipeline once the contact function exists. Empty means the
  // form explains that it is not connected yet instead of failing silently.
  contactEndpoint: import.meta.env.PUBLIC_CONTACT_ENDPOINT ?? '',
  // The person behind the working name, shown on the privacy and terms pages.
  legalName: 'Miguel Angel Alvarez Hernandez',
  city: 'Mexico City',
  country: 'Mexico',
  lastLegalUpdate: '2026-12-12',
} as const;

export const nav = [
  { href: '/work/', label: 'Work' },
  { href: '/#process', label: 'How I work' },
  { href: '/about/', label: 'About' },
] as const;
