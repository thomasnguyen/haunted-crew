#!/usr/bin/env node
// The same pages before and after a lane's change, side by side.
//   node shots.mjs <lane>                       shoot every page of the brief (its "Pages:" line), else every config page
//   node shots.mjs <lane> --page home-phone     only that page (repeat --page for more)
//   node shots.mjs <lane> --only before         shoot only the "before" pictures (run this before the lane is built)
//   node shots.mjs <lane> --only after          shoot only "after"; compare uses the before pictures already saved
// "Before" is the lane's merge base with the main branch, checked out in a throwaway worktree under .crew/tmp that
// borrows node_modules through a link and is removed afterwards. "After" is the lane itself. Each side starts
// config.dev.command on a free port, waits for config.dev.readyPath, shoots, then kills the server's whole process group.
// Writes .crew/evidence/<lane>/before-<page>.png, after-<page>.png, compare-<page>.png and shots.json
// (page sizes, sideways overflow, console errors, failed steps). Needs playwright-core and Chrome or Chromium.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evidenceDir, fail, git, gitOk, laneFromArgs, launchBrowser, listLanes, loadConfig, loadPlaywright, mainRoot, performStep, readBrief, startServer, stopAllServers, stopServer } from './lib.mjs'

const args = process.argv.slice(2)
const flagValues = (flag) => args.flatMap((a, i) => (a === flag && args[i + 1] ? [args[i + 1]] : []))
const only = flagValues('--only')[0]
const positional = args.find((a, i) => !a.startsWith('--') && !['--page', '--only'].includes(args[i - 1]))
if (only && !['before', 'after'].includes(only)) fail('--only takes before or after')

const main = mainRoot()
const config = loadConfig(main)
const name = laneFromArgs(positional, main)
if (!name) fail('usage: shots.mjs <lane> [--page <name>]... [--only before|after]')
const lane = listLanes(main).find((l) => l.name === name)
if (!lane) fail(`no lane ${name}. Make it with: node .crew/bin/lane.mjs ${name}`)
const brief = readBrief(main, name)
const out = evidenceDir(main, name)

const wanted = flagValues('--page').length ? flagValues('--page') : brief?.pages.length ? brief.pages : (config.pages ?? []).map((p) => p.name)
const pages = wanted.map((pageName) => {
  const spec = (config.pages ?? []).find((p) => p.name === pageName)
  if (!spec) fail(`page "${pageName}" is not in .crew/config.json (known: ${(config.pages ?? []).map((p) => p.name).join(', ') || 'none'})`)
  return spec
})
if (!pages.length) fail('no pages to shoot. Add "pages" to .crew/config.json.')

const mainBranch = config.mainBranch
const baseRef = git(lane.dir, 'merge-base', 'HEAD', mainBranch)
const headRef = git(lane.dir, 'rev-parse', 'HEAD')
const dirty = git(lane.dir, 'status', '--porcelain') !== ''
const labels = {
  before: `before · ${mainBranch} ${baseRef.slice(0, 7)}`,
  after: `after · ${lane.branch} ${headRef.slice(0, 7)}${dirty ? ' + uncommitted edits' : ''}`,
}
const caption = brief ? `${name}: ${brief.title}` : name

const chromium = await loadPlaywright(main)
const borrowed = []
let tree
let browser
let exitCode = 0

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await cleanup()
    process.exit(130)
  })
}

try {
  mkdirSync(out, { recursive: true })
  browser = await launchBrowser(chromium)
  const saved = existsSync(join(out, 'shots.json')) ? JSON.parse(readFileSync(join(out, 'shots.json'), 'utf8')) : {}
  const record = { ...saved, lane: name, title: brief?.title ?? name, mainBranch, base: baseRef, head: headRef, pages: saved.pages ?? {} }
  const written = []

  if (only !== 'after') await shootKind('before', beforeTree(baseRef), record, written)
  if (only !== 'before') await shootKind('after', lane.dir, record, written)

  for (const spec of pages) {
    const entry = (record.pages[spec.name] ??= {})
    const before = join(out, `before-${spec.name}.png`)
    const after = join(out, `after-${spec.name}.png`)
    if (existsSync(before) && existsSync(after)) {
      entry.compare = await drawCompare(spec, before, after)
      written.push(entry.compare)
    } else if (only !== 'before') {
      console.log(`shots: no compare for ${spec.name}: ${existsSync(before) ? 'after' : 'before'}-${spec.name}.png is missing`)
    }
  }
  record.shotAt = new Date().toISOString()
  writeFileSync(join(out, 'shots.json'), JSON.stringify(record, null, 2) + '\n')
  for (const file of [...written, join(out, 'shots.json')]) console.log(file)
} catch (error) {
  console.error(`shots: ${error.message}`)
  exitCode = 1
} finally {
  await browser?.close()
  await cleanup()
}
process.exit(exitCode)

// A worktree of the lane's merge base. Its node_modules is a link to the lane's own, removed before the worktree is.
function beforeTree(ref) {
  const parent = join(main, '.crew/tmp')
  mkdirSync(parent, { recursive: true })
  tree = mkdtempSync(join(parent, 'shots-before-'))
  rmSync(tree, { recursive: true })
  git(main, 'worktree', 'add', '--detach', tree, ref)
  for (const source of [join(main, 'node_modules'), join(lane.dir, 'node_modules')]) {
    if (!existsSync(source)) continue
    const at = join(tree, 'node_modules')
    if (!existsSync(at)) {
      symlinkSync(source, at)
      borrowed.push(at)
    }
    break
  }
  return tree
}

async function cleanup() {
  await stopAllServers()
  for (const at of borrowed.splice(0)) {
    try {
      unlinkSync(at)
    } catch {
      // already gone
    }
  }
  if (tree) {
    gitOk(main, 'worktree', 'remove', '--force', tree)
    rmSync(tree, { recursive: true, force: true })
    gitOk(main, 'worktree', 'prune')
    tree = undefined
  }
}

async function shootKind(kind, root, record, written) {
  const server = await startServer(config, root, kind)
  try {
    for (const spec of pages) {
      const result = await shootPage(server.url, spec, kind)
      ;(record.pages[spec.name] ??= {})[kind] = result
      written.push(result.file)
      const flags = [result.overflowX ? 'sideways overflow' : '', ...result.errors, ...result.stepErrors].filter(Boolean)
      if (flags.length) console.log(`shots: ${kind} ${spec.name}: ${flags.join('; ')}`)
    }
  } finally {
    await stopServer(server.child)
  }
}

async function shootPage(base, spec, kind) {
  const [width, height] = spec.phone ? [390, 844] : (spec.size ?? '1440x900').split('x').map(Number)
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: spec.phone ? 2 : 1,
    ...(spec.phone ? { isMobile: true, hasTouch: true } : {}),
  })
  const page = await context.newPage()
  const errors = []
  const stepErrors = []
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`))
  // Browsers ask for /favicon.ico on their own, and a 404 there says nothing about the change. The console message
  // for a failed load carries no URL, so failed responses are recorded by URL instead.
  page.on('console', (msg) => msg.type() === 'error' && !msg.text().startsWith('Failed to load resource') && errors.push(`console error: ${msg.text()}`))
  page.on('response', (res) => res.status() >= 400 && !res.url().endsWith('/favicon.ico') && errors.push(`${res.status()} for ${res.url()}`))
  try {
    await page.goto(base + spec.path, { waitUntil: 'load', timeout: 30000 })
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
    for (const step of spec.steps ?? []) await runStep(page, step, stepErrors, base)
    const metrics = await page.evaluate(() => ({ pageWidth: document.documentElement.scrollWidth, screenWidth: window.innerWidth, pageHeight: document.documentElement.scrollHeight }))
    const file = join(out, `${kind}-${spec.name}.png`)
    await page.screenshot({ path: file, fullPage: true })
    return { file, url: base + spec.path, size: `${width}x${height}`, phone: Boolean(spec.phone), ...metrics, overflowX: metrics.pageWidth > metrics.screenWidth, errors, stepErrors }
  } finally {
    await context.close()
  }
}

// A step that fails (a button the lane has not added yet) is recorded and the shot is still taken.
async function runStep(page, step, stepErrors, base) {
  try {
    await performStep(page, step, { base })
  } catch (error) {
    stepErrors.push(`step ${JSON.stringify(step)} failed: ${String(error.message).split('\n')[0]}`)
  }
}

// Before and after side by side, drawn by the same browser from data URLs so no image library is needed.
// The labels share one grid row, so a label that wraps pushes both pictures down together and they start at the same y.
async function drawCompare(spec, beforeFile, afterFile) {
  const phone = Boolean(spec.phone)
  const shown = phone ? 390 : 900 // css width of each picture
  const data = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`
  const esc = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const label = (kind) => `<div style="margin-bottom:10px">${esc(labels[kind])} · ${esc(spec.name)}</div>`
  const picture = (kind, file) => `<img src="${data(file)}" style="display:block;width:${shown}px;border-radius:10px;outline:3px solid ${kind === 'after' ? '#ffc93f' : '#6b5a66'}">`
  const page = await browser.newPage({ viewport: { width: shown * 2 + 72, height: 400 }, deviceScaleFactor: phone ? 2 : 1 })
  try {
    await page.setContent(`<body style="margin:0;background:#1c0f1a;color:#ffe3cf;font:700 18px system-ui;padding:24px">
      <p style="margin:0 0 18px;font-size:22px;color:#ffc93f">${esc(caption)}</p>
      <div style="display:grid;grid-template-columns:${shown}px ${shown}px;column-gap:24px;align-items:start">${label('before')}${label('after')}${picture('before', beforeFile)}${picture('after', afterFile)}</div></body>`, { waitUntil: 'load' })
    const file = join(out, `compare-${spec.name}.png`)
    await page.screenshot({ path: file, fullPage: true })
    return file
  } finally {
    await page.close()
  }
}
