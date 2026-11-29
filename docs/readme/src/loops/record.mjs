// Records a README loop frame by frame and encodes it to AVIF, plus a poster still. No model calls, no network.
// Usage: node record.mjs <line|fail|zombie> [--still <seconds>] [--fps 60]
//   --still writes only one frame to out/<name>-<t>.png (for checking a moment by eye).
// Needs playwright (or playwright-core with a Chromium) on the module path, and ffmpeg with libsvtav1.
// Output: ../../<name>.avif and ../../<name>.png (docs/readme/), work files in out/ (safe to delete).
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(process.cwd(), 'noop.js'));
const { chromium } = require('playwright');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

// size is the CSS page; it is shot at 2x and scaled down to outWidth with lanczos
const LOOPS = {
  line: { page: 'line.html', w: 1320, h: 720, outWidth: 1320, poster: 9.6 },
  fail: { page: 'fail.html', w: 1320, h: 720, outWidth: 1320, poster: 3.9 },
  zombie: { page: 'zombie.html', w: 300, h: 620, outWidth: 600, poster: 2.5 },
};

const args = process.argv.slice(2);
const name = args[0];
const cfg = LOOPS[name];
if (!cfg) { console.error('usage: node record.mjs <line|fail|zombie> [--still <s>] [--fps 60]'); process.exit(1); }
const flag = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const fps = Number(flag('--fps') || 60);
const still = flag('--still');

const out = join(here, 'out');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: cfg.w, height: cfg.h }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(join(here, cfg.page)).href + '?rec');
await page.evaluate(() => document.fonts.ready);
await page.evaluate(() => Promise.all([...document.images].map((im) => im.decode().catch(() => {}))));
if (await page.evaluate(() => typeof window.__ready === 'function')) await page.evaluate(() => window.__ready());
const duration = await page.evaluate(() => window.__duration);

const shoot = async (t, file) => {
  await page.evaluate((x) => window.__render(x), t);
  await page.screenshot({ path: file, type: 'png' });
};

if (still !== null) {
  const file = join(out, `${name}-${still}.png`);
  await shoot(Number(still), file);
  console.log(file);
  await browser.close();
  process.exit(0);
}

const frames = join(out, `${name}-frames`);
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
const count = Math.round(duration * fps);
for (let i = 0; i < count; i++) {
  await shoot(i / fps, join(frames, `${String(i).padStart(5, '0')}.png`));
  if (i % 60 === 0) process.stdout.write(`\r${name}: frame ${i}/${count}`);
}
await shoot(cfg.poster, join(out, `${name}-poster-2x.png`));
await browser.close();
process.stdout.write(`\r${name}: ${count} frames\n`);

const master = join(out, `${name}-master.mp4`);
const avif = resolve(here, '..', '..', `${name}.avif`);
const poster = resolve(here, '..', '..', `${name}.png`);
const run = (a) => execFileSync(FFMPEG, ['-v', 'error', '-y', ...a], { stdio: 'inherit' });
run(['-framerate', String(fps), '-i', join(frames, '%05d.png'), '-c:v', 'libx264', '-crf', '10', '-preset', 'slow', '-pix_fmt', 'yuv444p', master]);
run(['-i', master, '-vf', `scale=${cfg.outWidth}:-2:flags=lanczos`, '-c:v', 'libsvtav1', '-preset', '5', '-crf', '26', '-pix_fmt', 'yuv420p10le', '-r', '60', avif]);
run(['-i', join(out, `${name}-poster-2x.png`), '-vf', `scale=${cfg.outWidth}:-2:flags=lanczos`, poster]);
console.log(`${avif}  ${(statSync(avif).size / 1e6).toFixed(2)} MB, ${duration}s`);
console.log(poster);
