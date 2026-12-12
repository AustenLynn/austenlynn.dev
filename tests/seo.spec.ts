import { expect, test, type APIRequestContext } from '@playwright/test';
import { validateJsonLd } from '../lib/jsonld.mjs';
import { projects, repositoryOf } from '../src/data/projects';
import { pages } from './pages';

// These read HTML and text files only, so one browser project is enough.
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'checked once, on desktop');
});

type Ld = Record<string, any>;

async function html(request: APIRequestContext, path: string) {
  const res = await request.get(path);
  expect(res.status(), path).toBe(200);
  return res.text();
}

function jsonLd(page: string): Ld[] {
  return [...page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) =>
    JSON.parse(m[1]),
  );
}

const ofType = (blocks: Ld[], type: string) =>
  blocks.filter((b) => [b['@type']].flat().includes(type));

test('every structured-data block is valid schema.org', async ({ request }) => {
  const problems: string[] = [];
  for (const path of pages) {
    for (const block of jsonLd(await html(request, path))) {
      problems.push(...validateJsonLd(block).map((e) => `${path} ${e}`));
    }
  }
  expect(problems).toEqual([]);
});

test('the Person names Miguel Álvarez, also known as Austen Lynn', async ({ request }) => {
  const [person] = ofType(jsonLd(await html(request, '/')), 'Person');
  expect(person).toMatchObject({
    name: 'Miguel Álvarez',
    alternateName: 'Austen Lynn',
    jobTitle: expect.stringMatching(/software engineer/i),
    alumniOf: { '@type': 'CollegeOrUniversity', name: 'Universidad Iberoamericana' },
  });
  expect(person.sameAs).toEqual(
    expect.arrayContaining([
      'https://github.com/AustenLynn',
      'https://www.linkedin.com/in/austenlynn/',
    ]),
  );
});

for (const path of ['/', '/about/']) {
  test(`${path} is a ProfilePage about the Person`, async ({ request }) => {
    const blocks = jsonLd(await html(request, path));
    const [person] = ofType(blocks, 'Person');
    const [profile] = ofType(blocks, 'ProfilePage');
    expect(profile, 'ProfilePage').toBeTruthy();
    expect(profile.mainEntity['@id']).toBe(person['@id']);
  });
}

for (const project of projects) {
  test(`/work/${project.slug}/ describes the project with its author`, async ({ request }) => {
    const blocks = jsonLd(await html(request, `/work/${project.slug}/`));
    const [person] = ofType(blocks, 'Person');
    const repository = repositoryOf(project);
    const type = repository ? 'SoftwareSourceCode' : 'CreativeWork';
    const [work] = ofType(blocks, type);
    expect(work, type).toBeTruthy();
    expect(work.author['@id']).toBe(person['@id']);
    expect(work.codeRepository).toBe(repository);
  });
}

test('llms.txt introduces the site and lists every case study', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/^text\/plain/);
  const text = await res.text();
  expect(text).toMatch(/^# Miguel Álvarez/);
  for (const p of projects) expect(text).toContain(`/work/${p.slug}/`);
  expect(text).toContain('/contact/');
  expect(text).toContain('/llms-full.txt');
});

test('llms-full.txt carries each case study summary', async ({ request }) => {
  const res = await request.get('/llms-full.txt');
  expect(res.status()).toBe(200);
  const text = await res.text();
  for (const p of projects) expect(text).toContain(p.summary);
});

test('the sitemap lists exactly the pages meant for search', async ({ request }) => {
  const indexable: string[] = [];
  for (const path of pages) {
    if (!/<meta name="robots" content="noindex"/.test(await html(request, path))) {
      indexable.push(path);
    }
  }
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  expect(listed.sort()).toEqual(indexable.sort());
});
