import type { APIRoute } from 'astro';

// https://securitytxt.org: tells researchers how to report a problem.
// The expiry is set a year ahead at build time, so each release renews it.
export const GET: APIRoute = ({ site }) => {
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const lines = [
    `Contact: ${new URL('/contact/', site)}`,
    `Expires: ${expires}`,
    'Preferred-Languages: en',
    `Canonical: ${new URL('/.well-known/security.txt', site)}`,
    `Policy: ${new URL('/terms/', site)}`,
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
};
