// Renders the README brand pictures from the HTML pages beside this file, with headless Chrome at 2x.
// Usage:
//   node render.mjs prep            copy the five busts and round avatars into art/ at a repo-friendly size
//   node render.mjs all             banner.png, social.png, icon-proposal.png into docs/readme/
//   node render.mjs shot <page.html> <cssW> <cssH> <out.png>
//   node render.mjs frames <page.html> <cssW> <cssH> <fps> <seconds> <dir>   stepped frames for banner.avif
// Playwright comes from PLAYWRIGHT_DIR (a node_modules folder), default the PartySim checkout's.
import { createRequire } from 'node:module';
import { mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const readme = resolve(here, '../..');
const pwDir = process.env.PLAYWRIGHT_DIR ?? new URL('../../../../node_modules/', import.meta.url).pathname;
const { chromium } = createRequire(pwDir.endsWith('/') ? pwDir : pwDir + '/')('playwright');

const CAST = ['dracula', 'frankenstein', 'reaper', 'zombie', 'raven'];
const CUTOUTS = process.env.CUTOUTS ?? new URL('./art/', import.meta.url).pathname;

async function withPage(w, h, fn, scale = 2) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  try { return await fn(page); } finally { await browser.close(); }
}

async function shot(html, w, h, out) {
  await withPage(w, h, async (page) => {
    await page.goto(pathToFileURL(resolve(here, html)).href);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    await page.screenshot({ path: out, omitBackground: false });
  });
  console.log('wrote', out);
}

// The 1024 px cutouts are ~800 KB each; a 640 px copy is plenty for a 2x banner and keeps the repo light.
function prep() {
  mkdirSync(join(here, 'art'), { recursive: true });
  for (const name of CAST) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(CUTOUTS, `${name}-cutout.png`),
      '-vf', 'scale=640:640:flags=lanczos', join(here, 'art', `${name}.png`)]);
    console.log('art', name);
  }
}

async function frames(html, w, h, fps, seconds, dir) {
  mkdirSync(dir, { recursive: true });
  const n = Math.round(fps * seconds);
  await withPage(w, h, async (page) => {
    await page.goto(pathToFileURL(resolve(here, html)).href + `?t=0`);
    await page.evaluate(() => document.fonts.ready);
    for (let i = 0; i < n; i++) {
      // The page exposes setT(seconds); CSS animations are off, so each frame is exact.
      await page.evaluate((t) => window.setT(t), i / fps);
      await page.screenshot({ path: join(dir, `f${String(i).padStart(4, '0')}.png`) });
    }
  });
  console.log('frames', n, dir);
}

const [cmd, ...a] = process.argv.slice(2);
if (cmd === "prep") prep();
else if (cmd === 'shot') await shot(a[0], +a[1], +a[2], resolve(a[3]));
else if (cmd === 'frames') await frames(a[0], +a[1], +a[2], +a[3], +a[4], resolve(a[5]));
else if (cmd === 'all') {
  if (!existsSync(join(here, 'art', 'reaper.png'))) prep();
  await shot('banner.html', 880, 320, join(readme, 'banner.png'));
  await shot('social.html', 640, 320, join(readme, 'social.png'));
  await shot('icon.html', 256, 256, join(readme, 'icon-proposal.png'));
} else console.log('usage: see the comment at the top of render.mjs');
