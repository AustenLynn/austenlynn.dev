import type { APIRoute } from 'astro';
import { person, site } from '../data/site';
import { projects } from '../data/projects';

// A plain-text guide for language models and AI search (https://llmstxt.org):
// who this is, the case studies, and how to get in touch. Generated from the
// same data as the pages, so it cannot drift from them.
export const GET: APIRoute = ({ site: origin }) => {
  const url = (path: string) => new URL(path, origin).href;
  const lines = [
    `# ${person.name} (${person.alternateName})`,
    '',
    `> ${person.summary}`,
    '',
    `Website: ${url('/')}. GitHub: ${site.github}. LinkedIn: ${site.linkedin}.`,
    '',
    '## Case studies',
    '',
    ...projects.map((p) => `- [${p.title}](${url(`/work/${p.slug}/`)}): ${p.oneLiner}`),
    '',
    '## About and contact',
    '',
    `- [About](${url('/about/')}): background, skills and how this site is built`,
    `- [Contact](${url('/contact/')}): a short form that reaches ${person.name} by email`,
    '',
    '## Optional',
    '',
    `- [Full text of every case study](${url('/llms-full.txt')})`,
    `- [Privacy notice](${url('/privacy/')})`,
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
};
