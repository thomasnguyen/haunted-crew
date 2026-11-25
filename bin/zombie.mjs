#!/usr/bin/env node
// The Zombie walks the site on a phone with no brain: it does each step in config.zombie.steps in order and writes
// down what happened. The Zombie agent reads these facts and judges. No credits.
//   node zombie.mjs                 walk config.liveUrl
//   node zombie.mjs --url <url>     walk that address instead
//   node zombie.mjs --local         start config.dev.command in the main checkout on a free port and walk that
// A step is { say, goto | click | fill + text | press | scroll | wait }. The screen is 390x844, touch, scale 2.
// A step that fails is recorded and the walk goes on. Exit 0 when every step worked, 1 when one did not.
// Writes .crew/zombie/<YYYY-MM-DD-HHMMSS>/ with step-01.png..., steps.json [{n, say, ok, error, picture}], run.md
// (a table, plus console and network problems) and zombie.webm (the video).
import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail, launchBrowser, loadConfig, loadPlaywright, performStep, projectRoot, startServer, stopAllServers } from './lib.mjs'

const args = process.argv.slice(2)
const urlFlag = args.includes('--url') ? args[args.indexOf('--url') + 1] : undefined
if (args.includes('--url') && (!urlFlag || urlFlag.startsWith('--'))) fail('--url needs an address')
const local = args.includes('--local')
if (local && urlFlag) fail('use --url or --local, not both')

const main = projectRoot()
const config = loadConfig(main)
const steps = config.zombie?.steps ?? []
if (!steps.length) fail('config.zombie.steps is empty. Add steps like { "say": "open the page", "goto": "/" } to .crew/config.json.')

const now = new Date()
const pad = (n) => String(n).padStart(2, '0')
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
const out = join(main, '.crew/zombie', stamp)

let browser
let context
let exitCode = 1
try {
  const base = (local ? (await startServer(config, main, 'local')).url : (urlFlag ?? config.liveUrl ?? '')).replace(/\/$/, '')
  if (!base) throw new Error('no address to walk. Set liveUrl in .crew/config.json, or pass --url or --local.')
  mkdirSync(out, { recursive: true })
  browser = await launchBrowser(await loadPlaywright(main))
  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir: out, size: { width: 390, height: 844 } },
  })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`))
  page.on('console', (msg) => msg.type() === 'error' && !msg.text().startsWith('Failed to load resource') && problems.push(`console error: ${msg.text().slice(0, 200)}`))
  page.on('requestfailed', (req) => problems.push(`request failed: ${req.url().slice(0, 120)} (${req.failure()?.errorText ?? '?'})`))
  page.on('response', (res) => res.status() >= 400 && !res.url().endsWith('/favicon.ico') && problems.push(`${res.status()} for ${res.url()}`))

  const walked = []
  // A walk whose first step is not a page load still starts on the site's front door.
  if (!steps[0].goto) await page.goto(base + '/', { waitUntil: 'load', timeout: 30000 }).catch(() => undefined)
  for (const [i, step] of steps.entries()) {
    const n = i + 1
    const record = { n, say: step.say ?? JSON.stringify(step), ok: true, error: '', picture: `step-${pad(n)}.png` }
    try {
      await performStep(page, step, { base, tap: true })
    } catch (error) {
      record.ok = false
      record.error = String(error.message).split('\n')[0].slice(0, 200)
    }
    await page.screenshot({ path: join(out, record.picture) }).catch(() => (record.picture = ''))
    walked.push(record)
    console.log(`${record.ok ? 'ok  ' : 'FAIL'} ${pad(n)} ${record.say}${record.error ? `: ${record.error}` : ''}`)
    // written after every step, so a walk that dies half way still leaves its record
    writeFileSync(join(out, 'steps.json'), JSON.stringify(walked, null, 2) + '\n')
  }

  await context.close() // the video is only complete after this
  context = undefined
  const video = readdirSync(out).find((f) => f.endsWith('.webm'))
  if (video) renameSync(join(out, video), join(out, 'zombie.webm'))
  writeFileSync(join(out, 'run.md'), report(base, walked, problems, Boolean(video)))
  console.log(`\n${out}`)
  exitCode = walked.every((s) => s.ok) ? 0 : 1
} catch (error) {
  console.error(`zombie: ${error.message}`)
} finally {
  await context?.close().catch(() => undefined)
  await browser?.close().catch(() => undefined)
  await stopAllServers()
}
process.exit(exitCode)

function report(base, walked, problems, hasVideo) {
  const worked = walked.filter((s) => s.ok).length
  const cell = (text) => String(text).replaceAll('|', '\\|')
  return [
    `# Zombie walk ${stamp}`,
    '',
    `${base} on a 390x844 touch screen. ${worked} of ${walked.length} steps worked.`,
    '',
    '| # | Step | Result | Picture | Error |',
    '|---|---|---|---|---|',
    ...walked.map((s) => `| ${s.n} | ${cell(s.say)} | ${s.ok ? 'ok' : 'FAIL'} | ${s.picture} | ${cell(s.error)} |`),
    '',
    hasVideo ? 'Video: zombie.webm' : 'Video: none was recorded',
    '',
    `Console and network problems: ${problems.length ? problems.length : 'none'}`,
    ...problems.slice(0, 20).map((p) => `- ${p}`),
    '',
  ].join('\n')
}
