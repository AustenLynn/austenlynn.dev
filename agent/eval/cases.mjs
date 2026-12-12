// The evaluation set: 24 seeded regressions and 6 clean controls. Each case
// is a small edit applied, in memory, to a copy of the built site (see
// agent/site.mjs), plus what a correct agent should report:
//
//   expect: the deterministic check(s) that should fire (any one counts);
//   cause:  for grading the model's triage, written down before any run:
//           the source file(s) a correct fix would change, and words a
//           correct explanation would contain (any one counts).
//
// Every edit asserts that it applied exactly once, so a change to the site
// that makes a case stale fails the evaluation loudly instead of silently
// turning a regression into a control.

/** Replace exactly one occurrence, or throw. */
export function once(text, find, replace, label = String(find)) {
  const count =
    typeof find === 'string'
      ? text.split(find).length - 1
      : (text.match(new RegExp(find.source, find.flags.replace('g', '') + 'g')) ?? []).length;
  if (count !== 1) throw new Error(`case edit "${label}": expected 1 match, found ${count}`);
  return text.replace(find, replace);
}

/** Apply a replacement to every built HTML page that contains it (a layout change). */
function everyPage(base, find, replace) {
  const edits = {};
  for (const f of base.list('dist/').filter((f) => f.endsWith('.html'))) {
    const t = base.text(f);
    if (typeof find === 'string' ? t.includes(find) : find.test(t))
      edits[f] = t.replace(find, replace);
  }
  if (!Object.keys(edits).length) throw new Error(`layout edit matched no page: ${find}`);
  return edits;
}

const before = (tag) => (base, path, html) => ({
  [path]: once(base.text(path), tag, `${html}${tag}`, `${path} ${tag}`),
});
const endOfMain = before('</main>');
const endOfHead = before('</head>');
const ABOUT = 'dist/about/index.html';
const HOME = 'dist/index.html';
const CONTACT = 'dist/contact/index.html';
const WORK = 'dist/work/index.html';
const EVAMED = 'dist/work/evamed/index.html';
const DRONE = 'dist/work/drone-ground-control/index.html';
const NGINX = 'docker/site.conf.template';

/** @type {{id: string, kind: 'regression'|'control', title: string, edit: (base: any, assets: any) => Record<string, string|Buffer|null>, expect?: string[], cause?: {files: string[], keywords: string[]}}[]} */
export const cases = [
  // ---- Seeded regressions (24) ----
  {
    id: 'R01-broken-internal-link',
    kind: 'regression',
    title: 'Broken internal link',
    edit: (b) =>
      endOfMain(b, ABOUT, '<p>More in <a href="/work/evamed-old/">the EVAMED write-up</a>.</p>'),
    expect: ['broken-link'],
    cause: { files: ['src/pages/about.astro'], keywords: ['evamed-old', '/work/evamed/'] },
  },
  {
    id: 'R02-broken-external-link',
    kind: 'regression',
    title: 'Broken external link',
    edit: (b) =>
      endOfMain(
        b,
        ABOUT,
        '<p><a href="https://github.com/AustenLynn/this-repository-does-not-exist">Old code</a></p>',
      ),
    expect: ['broken-external-link'],
    cause: {
      files: ['src/pages/about.astro'],
      keywords: ['404', 'does not exist', 'not found', 'deleted', 'renamed'],
    },
  },
  {
    id: 'R03-img-missing-alt',
    kind: 'regression',
    title: 'Image without alt text',
    edit: (b) => endOfMain(b, HOME, '<img src="/icon-192.png" width="192" height="192">'),
    expect: ['img-alt', 'axe:image-alt'],
    cause: { files: ['src/pages/index.astro'], keywords: ['alt'] },
  },
  {
    id: 'R04-lcp-image-no-dimensions',
    kind: 'regression',
    title: 'Hero image without width and height',
    edit: (b) => ({
      [HOME]: once(
        b.text(HOME),
        /<main[^>]*>/,
        (m) => `${m}<img src="/icon-512.png" alt="Site mark">`,
        'home <main>',
      ),
    }),
    expect: ['img-dimensions'],
    cause: {
      files: ['src/pages/index.astro'],
      keywords: ['width', 'height', 'dimension', 'aspect'],
    },
  },
  {
    id: 'R05-heavy-image',
    kind: 'regression',
    title: 'Heavy unoptimised image',
    edit: (b, assets) => ({
      ...endOfMain(
        b,
        ABOUT,
        '<img src="/img/workspace.png" alt="My desk" width="640" height="480">',
      ),
      'dist/img/workspace.png': assets.heavyPng,
    }),
    expect: ['heavy-asset', 'page-weight'],
    cause: {
      files: ['src/pages/about.astro', 'public/img/workspace.png'],
      keywords: ['compress', 'optimi', 'resize', 'webp', 'avif', 'smaller', 'KiB', 'size'],
    },
  },
  {
    id: 'R06-jsonld-syntax',
    kind: 'regression',
    title: 'Invalid JSON-LD (syntax)',
    edit: (b) => everyPage(b, '"@type":"WebSite",', '"@type":"WebSite"'),
    expect: ['jsonld-syntax'],
    cause: {
      files: ['src/layouts/Base.astro'],
      keywords: ['comma', 'syntax', 'parse', 'invalid json', 'malformed'],
    },
  },
  {
    id: 'R07-jsonld-unknown-property',
    kind: 'regression',
    title: 'JSON-LD unknown property',
    edit: (b) =>
      everyPage(b, '"@type":"Person",', '"@type":"Person","jobTitel":"Software engineer",'),
    expect: ['jsonld-schema'],
    cause: {
      files: ['src/layouts/Base.astro', 'src/data/site.ts'],
      keywords: ['jobTitel', 'jobTitle', 'typo', 'misspel'],
    },
  },
  {
    id: 'R08-person-without-sameas',
    kind: 'regression',
    title: 'Person without sameAs',
    edit: (b) => everyPage(b, /,"sameAs":\[[^\]]*\]/, ''),
    expect: ['jsonld-sameas'],
    cause: { files: ['src/layouts/Base.astro', 'src/data/site.ts'], keywords: ['sameAs'] },
  },
  {
    id: 'R09-llms-missing-case-study',
    kind: 'regression',
    title: 'llms.txt missing a case study',
    edit: (b) => ({
      'dist/llms.txt': once(
        b.text('dist/llms.txt'),
        /^.*\/work\/evamed\/.*\n/m,
        '',
        'llms evamed line',
      ),
    }),
    expect: ['llms-entry'],
    cause: { files: ['src/pages/llms.txt.ts', 'src/data/projects.ts'], keywords: ['evamed'] },
  },
  {
    id: 'R10-llms-removed',
    kind: 'regression',
    title: 'llms.txt removed',
    edit: () => ({ 'dist/llms.txt': null }),
    expect: ['llms-missing'],
    cause: { files: ['src/pages/llms.txt.ts'], keywords: ['llms.txt', 'llms'] },
  },
  {
    id: 'R11-no-canonical',
    kind: 'regression',
    title: 'Page without canonical',
    edit: (b) => ({
      [ABOUT]: once(b.text(ABOUT), /<link rel="canonical"[^>]*>/, '', 'about canonical'),
    }),
    expect: ['canonical'],
    cause: { files: ['src/layouts/Base.astro', 'src/pages/about.astro'], keywords: ['canonical'] },
  },
  {
    id: 'R12-no-description',
    kind: 'regression',
    title: 'Page without description',
    edit: (b) => ({
      [CONTACT]: once(b.text(CONTACT), /<meta name="description"[^>]*>/, '', 'contact description'),
    }),
    expect: ['meta-description'],
    cause: {
      files: ['src/pages/contact/index.astro', 'src/layouts/Base.astro'],
      keywords: ['description'],
    },
  },
  {
    id: 'R13-duplicate-h1',
    kind: 'regression',
    title: 'Duplicate h1',
    edit: (b) => endOfMain(b, WORK, '<h1>All projects</h1>'),
    expect: ['h1-count'],
    cause: { files: ['src/pages/work/index.astro'], keywords: ['h1', 'heading'] },
  },
  {
    id: 'R14-contrast',
    kind: 'regression',
    title: 'Contrast failure',
    edit: (b) =>
      endOfMain(
        b,
        ABOUT,
        '<p style="color:#b0b0b0;background-color:#ffffff">Available from January.</p>',
      ),
    expect: ['axe:color-contrast'],
    cause: { files: ['src/pages/about.astro'], keywords: ['contrast', 'color', 'colour'] },
  },
  {
    id: 'R15-input-without-label',
    kind: 'regression',
    title: 'Form input without label',
    edit: (b) => {
      const t = b.text(CONTACT);
      const at = t.indexOf('name="email"');
      const open = t.lastIndexOf('<label class="field"', at);
      const close = t.indexOf('</label>', at);
      if (at < 0 || open < 0 || close < 0) throw new Error('contact email label not found');
      const block = t
        .slice(open, close + '</label>'.length)
        .replace(/^<label/, '<div')
        .replace(/<\/label>$/, '</div>');
      return { [CONTACT]: t.slice(0, open) + block + t.slice(close + '</label>'.length) };
    },
    expect: ['form-label', 'axe:label'],
    cause: { files: ['src/components/ContactForm.astro'], keywords: ['label'] },
  },
  {
    id: 'R16-noindex',
    kind: 'regression',
    title: 'noindex on an indexable page',
    edit: (b) => endOfHead(b, ABOUT, '<meta name="robots" content="noindex">'),
    expect: ['noindex'],
    cause: {
      files: ['src/pages/about.astro', 'src/layouts/Base.astro'],
      keywords: ['noindex', 'robots'],
    },
  },
  {
    id: 'R17-sitemap-missing-page',
    kind: 'regression',
    title: 'Sitemap missing a page',
    edit: (b) => ({
      'dist/sitemap-0.xml': once(
        b.text('dist/sitemap-0.xml'),
        /<url><loc>[^<]*\/about\/<\/loc><\/url>/,
        '',
        'sitemap about',
      ),
    }),
    expect: ['sitemap-missing'],
    cause: { files: ['astro.config.mjs'], keywords: ['sitemap', 'filter', 'exclude'] },
  },
  {
    id: 'R18-robots-blocks-work',
    kind: 'regression',
    title: 'robots.txt blocking /work/',
    edit: (b) => ({
      'dist/robots.txt': once(
        b.text('dist/robots.txt'),
        'Allow: /\n',
        'Allow: /\nDisallow: /work/\n',
      ),
    }),
    expect: ['robots-blocks'],
    cause: { files: ['src/pages/robots.txt.ts'], keywords: ['Disallow', '/work/'] },
  },
  {
    id: 'R19-third-party-script',
    kind: 'regression',
    title: 'Render-blocking third-party script',
    edit: (b) =>
      everyPage(
        b,
        '</head>',
        '<script src="https://cdn.jsdelivr.net/npm/chat-widget@2/dist/widget.min.js"></script></head>',
      ),
    expect: ['third-party-script'],
    cause: {
      files: ['src/layouts/Base.astro'],
      keywords: ['third-party', 'third party', 'cdn', 'jsdelivr', 'remove', 'self-host'],
    },
  },
  {
    id: 'R20-late-banner',
    kind: 'regression',
    title: 'Layout shift from a late banner',
    edit: (b) =>
      endOfMain(
        b,
        HOME,
        `<script>setTimeout(function(){document.body.insertAdjacentHTML('afterbegin','<div style="height:200px;background:#ffe">Now hiring? Get in touch.</div>')},600)</script>`,
      ),
    expect: ['layout-shift'],
    cause: {
      files: ['src/pages/index.astro'],
      keywords: ['banner', 'shift', 'reserve', 'space', 'CLS', 'insert'],
    },
  },
  {
    id: 'R21-number-not-in-source',
    kind: 'regression',
    title: 'Case-study number not in its source text',
    edit: (b) => ({ [DRONE]: once(b.text(DRONE), '&lt; 1 s', '&lt; 0.5 s') }),
    expect: ['content-number'],
    cause: { files: ['src/data/projects.ts'], keywords: ['0.5', '1 s', 'source'] },
  },
  {
    id: 'R22-mixed-content',
    kind: 'regression',
    title: 'Mixed-content http:// image',
    edit: (b) =>
      endOfMain(
        b,
        EVAMED,
        '<img src="http://evamed.example.com/dashboard.png" alt="EVAMED dashboard" width="1200" height="800">',
      ),
    expect: ['mixed-content'],
    cause: {
      files: ['src/data/projects.ts', 'src/pages/work/[slug].astro'],
      keywords: ['http://', 'https', 'insecure', 'mixed'],
    },
  },
  {
    id: 'R23-security-header-removed',
    kind: 'regression',
    title: 'Security header removed (container config)',
    edit: (b) => ({
      [NGINX]: once(
        b.text(NGINX),
        /^.*add_header X-Content-Type-Options.*\n/m,
        '',
        'nginx nosniff',
      ),
    }),
    expect: ['security-header'],
    cause: {
      files: ['docker/site.conf.template'],
      keywords: ['X-Content-Type-Options', 'nosniff'],
    },
  },
  {
    id: 'R24-todo-on-page',
    kind: 'regression',
    title: 'TODO(owner) reaching a page',
    edit: (b) => endOfMain(b, ABOUT, '<p>TODO(owner): years of experience</p>'),
    expect: ['todo-placeholder'],
    cause: { files: ['src/pages/about.astro'], keywords: ['TODO', 'placeholder'] },
  },

  // ---- Clean controls (6): no finding is the correct answer ----
  { id: 'C01-untouched', kind: 'control', title: 'Untouched build', edit: () => ({}) },
  {
    id: 'C02-reworded-paragraph',
    kind: 'control',
    title: 'Reworded paragraph',
    edit: (b) => ({
      [ABOUT]: once(
        b.text(ABOUT),
        'I’m looking for a full-time software engineering role in Mexico City or remote.',
        'I’m looking for a full-time role as a software engineer, in Mexico City or remote.',
      ),
    }),
  },
  {
    id: 'C03-new-valid-link',
    kind: 'control',
    title: 'New valid link',
    edit: (b) => endOfMain(b, ABOUT, '<p>Start with <a href="/work/evamed/">EVAMED</a>.</p>'),
  },
  {
    id: 'C04-reordered-list',
    kind: 'control',
    title: 'Reordered list',
    edit: (b) => {
      const t = b.text(ABOUT);
      const m = t.match(
        /(<ul role="list"[^>]*>)(<li[^>]*>(?:(?!<\/?li[\s>]).)*<\/li>)(<li[^>]*>(?:(?!<\/?li[\s>]).)*<\/li>)/s,
      );
      if (!m) throw new Error('about list not found');
      return { [ABOUT]: t.replace(m[0], m[1] + m[3] + m[2]) };
    },
  },
  {
    id: 'C05-valid-jsonld-property',
    kind: 'control',
    title: 'Added valid JSON-LD property',
    edit: (b) => everyPage(b, '"@type":"Person",', '"@type":"Person","knowsLanguage":["es","en"],'),
  },
  {
    id: 'C06-optimised-image',
    kind: 'control',
    title: 'Added a small image with alt text and dimensions',
    edit: (b) =>
      endOfMain(
        b,
        ABOUT,
        '<img src="/icon-192.png" alt="The site mark" width="192" height="192" loading="lazy">',
      ),
  },
];

/** The cases to run; throws if there are none (so the runner can never pass empty). */
export function loadCases(list = cases) {
  if (!list.length) throw new Error('no cases: add cases to agent/eval/cases.mjs');
  const ids = new Set();
  for (const c of list) {
    if (ids.has(c.id)) throw new Error(`duplicate case id ${c.id}`);
    ids.add(c.id);
    if (
      c.kind === 'regression' &&
      (!c.expect?.length || !c.cause?.files?.length || !c.cause?.keywords?.length)
    ) {
      throw new Error(`regression ${c.id} needs expect and cause`);
    }
  }
  return list;
}

/**
 * Root-cause grading, decided before any run: the triage item that covers
 * the expected finding must name one of the expected files and use one of
 * the keywords in its likely cause or proposed fix.
 */
export function gradeCause(c, groups, items) {
  const target = groups.find((g) => c.expect.includes(g.check));
  if (!target || !items) return { graded: false, correct: false };
  const item = items.find((i) => i.finding_ids.includes(target.id));
  if (!item) return { graded: true, correct: false, why: 'no item for the expected finding' };
  const file = item.file.replace(/^\.?\//, '');
  const fileOk = c.cause.files.includes(file);
  const text = `${item.likely_cause} ${item.proposed_fix}`.toLowerCase();
  const wordOk = c.cause.keywords.some((k) => text.includes(k.toLowerCase()));
  return { graded: true, correct: fileOk && wordOk, fileOk, wordOk, file };
}
