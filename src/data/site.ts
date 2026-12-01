export const site = {
  name: 'Austen Lynn',
  role: 'Freelance web app developer',
  tagline: 'Web apps that work with the real world.',
  description:
    'Austen Lynn is a freelance developer who designs, builds and ships web apps, including the real-time systems, hardware links and machine learning behind them.',
  github: 'https://github.com/AustenLynn',
  repo: 'https://github.com/AustenLynn/austenlynn.dev',
  locale: 'en',
  // Set by the pipeline once the contact function exists. Empty means the
  // form explains that it is not connected yet instead of failing silently.
  contactEndpoint: import.meta.env.PUBLIC_CONTACT_ENDPOINT ?? '',
  lastLegalUpdate: '2026-12-01',
} as const;

export const nav = [
  { href: '/work/', label: 'Work' },
  { href: '/#process', label: 'Process' },
  { href: '/about/', label: 'About' },
] as const;
