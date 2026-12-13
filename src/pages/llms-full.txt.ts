import type { APIRoute } from 'astro';
import { person } from '../data/site';
import { projects } from '../data/projects';

// Everything in llms.txt, expanded: each case study's summary, facts and
// sections as plain text.
export const GET: APIRoute = ({ site: origin }) => {
  const url = (path: string) => new URL(path, origin).href;
  const out = [`# ${person.name} (${person.alternateName})`, '', `> ${person.summary}`, ''];
  for (const p of projects) {
    out.push(`## ${p.title}`, '', `${url(`/work/${p.slug}/`)}`, '', p.summary, '');
    out.push(`Role: ${p.role}. Year: ${p.year}. Stack: ${p.stack.join(', ')}.`, '');
    if (p.facts.length) {
      out.push(...p.facts.map((f) => `- ${f.value}: ${f.label}`), '');
    }
    for (const s of p.sections) {
      out.push(`### ${s.heading}`, '', ...s.body.flatMap((b) => [b, '']));
      if (s.points?.length) out.push(...s.points.map((pt) => `- ${pt}`), '');
    }
  }
  return new Response(out.join('\n'), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
};
