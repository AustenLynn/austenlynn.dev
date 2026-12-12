// Generates the social preview images (public/og/*.png) and the app icons.
// Run with `npm run og` after changing a project title or one-liner; the
// results are committed, so the pipeline never needs a browser to build.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
// Fonts are embedded as data URLs: a page set with setContent has no origin
// that is allowed to read local font files.
const fontData = {};
for (const file of ['geist.woff2', 'geist-mono.woff2', 'instrument-serif-italic.woff2']) {
  fontData[file] = (await readFile(path.join(pub, 'fonts', file))).toString('base64');
}
const fontUrl = (file) => `data:font/woff2;base64,${fontData[file]}`;

// Read the project list straight from the TypeScript data file.
const source = await readFile(path.join(root, 'src/data/projects.ts'), 'utf8');
const projects = [
  ...source.matchAll(
    /slug: '([^']+)',[\s\S]*?title: '([^']+)',\s*kicker: '([^']+)',\s*oneLiner:\s*'((?:[^'\\]|\\.)+)'/g,
  ),
].map(([, slug, title, kicker, oneLiner]) => ({
  slug,
  title,
  kicker,
  oneLiner: oneLiner.replace(/\\'/g, "'"),
}));
if (projects.length === 0) throw new Error('No projects found in src/data/projects.ts');

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const page = ({ eyebrow, title, serif, text }) => `<!doctype html>
<html><head><meta charset="utf-8"><style>
@font-face{font-family:Geist;src:url('${fontUrl('geist.woff2')}') format('woff2');font-weight:100 900}
@font-face{font-family:'Geist Mono';src:url('${fontUrl('geist-mono.woff2')}') format('woff2');font-weight:100 900}
@font-face{font-family:'Instrument Serif';src:url('${fontUrl('instrument-serif-italic.woff2')}') format('woff2');font-style:italic}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;display:flex;flex-direction:column;justify-content:space-between;padding:64px 72px;
  background:radial-gradient(900px 520px at 0% 0%,rgba(41,98,255,.62),transparent 65%),
             radial-gradient(700px 420px at 100% 100%,rgba(40,170,255,.22),transparent 65%),#05080f;
  color:#eef2fa;font-family:Geist,sans-serif;-webkit-font-smoothing:antialiased}
.top{display:flex;align-items:center;gap:16px;font-size:28px;font-weight:500;letter-spacing:-.02em}
.eyebrow{display:flex;align-items:center;gap:14px;font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.1em;text-transform:uppercase;color:#b9c6dd}
.eyebrow i{width:12px;height:12px;border-radius:50%;background:#4f8cff;box-shadow:0 0 0 6px rgba(79,140,255,.25)}
h1{margin-top:22px;font-size:${title.length > 22 ? 78 : 96}px;font-weight:500;line-height:1;letter-spacing:-.045em;max-width:1000px}
h1 em{font-family:'Instrument Serif',serif;font-weight:400;letter-spacing:-.015em;font-size:1.08em;color:#9cc0ff}
p{margin-top:26px;font-size:30px;line-height:1.35;color:#b9c6dd;max-width:940px}
.foot{display:flex;justify-content:space-between;align-items:center;font-family:'Geist Mono',monospace;font-size:20px;color:#9aa6bd}
.rule{height:1px;background:rgba(255,255,255,.16);margin-bottom:24px}
</style></head><body>
<div class="top">
  <svg viewBox="0 0 32 32" width="44" height="44"><path d="M8 24 16 8l8 16" fill="none" stroke="#4f8cff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="8" r="3.2" fill="#eef2fa"/><circle cx="8" cy="24" r="2.4" fill="#9cc0ff"/><circle cx="24" cy="24" r="2.4" fill="#9cc0ff"/></svg>
  Miguel Álvarez <span style="font-family:'Geist Mono',monospace;font-size:20px;color:#9aa6bd">· Austen Lynn online</span>
</div>
<div>
  <div class="eyebrow"><i></i>${escape(eyebrow)}</div>
  <h1>${escape(title)}${serif ? ` <em>${escape(serif)}</em>` : ''}</h1>
  <p>${escape(text)}</p>
</div>
<div><div class="rule"></div><div class="foot"><span>austenlynn.dev</span><span>Open to full-time roles</span></div></div>
</body></html>`;

const cards = [
  {
    name: 'default',
    eyebrow: 'Software engineer',
    title: 'Web apps that work with the',
    serif: 'real world.',
    text: 'Design, build and ship: the app, and the real-time systems, hardware and machine learning behind it.',
  },
  ...projects.map((p) => ({ name: p.slug, eyebrow: p.kicker, title: p.title, text: p.oneLiner })),
];

await mkdir(path.join(pub, 'og'), { recursive: true });
const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const card of cards) {
  await tab.setContent(page(card), { waitUntil: 'load' });
  await tab.evaluate(() => document.fonts.ready);
  const png = await tab.screenshot({ type: 'png' });
  // Palette-compress: these are flat graphics, so files stay small.
  await sharp(png)
    .png({ compressionLevel: 9, palette: true, quality: 90 })
    .toFile(path.join(pub, 'og', `${card.name}.png`));
  console.log('og', card.name);
}
await browser.close();

// Icons from the SVG mark.
const svg = await readFile(path.join(pub, 'favicon.svg'));
for (const [file, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  await sharp(svg, { density: 384 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(pub, file));
}
// favicon.ico: a single 32px PNG inside the ICO container.
const png32 = await sharp(svg, { density: 384 }).resize(32, 32).png().toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // one image
header.writeUInt8(32, 6); // width
header.writeUInt8(32, 7); // height
header.writeUInt8(0, 8); // palette
header.writeUInt8(0, 9); // reserved
header.writeUInt16LE(1, 10); // colour planes
header.writeUInt16LE(32, 12); // bits per pixel
header.writeUInt32LE(png32.length, 14); // image size
header.writeUInt32LE(22, 18); // image offset
await writeFile(path.join(pub, 'favicon.ico'), Buffer.concat([header, png32]));
console.log('icons done');
