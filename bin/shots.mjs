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
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { evidenceDir, fail, freePort, git, gitOk, laneFromArgs, listLanes, loadConfig, mainRoot, readBrief, splitCommands } from './lib.mjs'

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
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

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

const chromium = await loadPlaywright()
const servers = new Set()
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
  browser = await launchBrowser()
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

async function loadPlaywright() {
  for (const from of [join(main, 'package.json'), import.meta.filename]) {
    let path
    try {
      path = createRequire(from).resolve('playwright-core')
    } catch {
      continue
    }
    const module = await import(pathToFileURL(path).href)
    return module.chromium ?? module.default.chromium
  }
  return fail('playwright-core was not found in the project or in this app. Install it in the project with:\n  npm install --save-dev playwright-core')
}

// The real Chrome renders like the owner's browser; the bundled Chromium is the fallback.
async function launchBrowser() {
  try {
    return await chromium.launch({ channel: 'chrome' })
  } catch {
    try {
      return await chromium.launch()
    } catch (error) {
      throw new Error(`no browser could start (${String(error.message).split('\n')[0]}). Install Chrome, or run: npx playwright-core install chromium`)
    }
  }
}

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
  for (const child of [...servers]) await stopServer(child)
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
  const server = await startServer(root, kind)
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

async function startServer(cwd, kind) {
  const port = await freePort()
  const [command, ...rest] = splitCommands(String(config.dev?.command ?? '').replaceAll('{port}', String(port)))[0] ?? []
  if (!command) throw new Error('config.dev.command is empty. Set it in .crew/config.json.')
  const child = spawn(command, rest, { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port) } })
  servers.add(child)
  let output = ''
  let ended = null
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => (output = (output + d).slice(-3000)))
  child.on('error', (error) => (ended = `could not start: ${error.message}`))
  child.on('exit', (code, signal) => (ended = `exited early (${signal ?? `code ${code}`})`))

  const url = `http://localhost:${port}`
  const readyPath = config.dev?.readyPath ?? '/'
  const deadline = Date.now() + (config.dev?.readyTimeoutMs ?? 30000)
  while (Date.now() < deadline) {
    if (ended) break
    const answer = await fetch(url + readyPath, { signal: AbortSignal.timeout(1500) }).catch(() => null)
    if (answer && answer.status < 500) return { url, child }
    await sleep(250)
  }
  await stopServer(child)
  throw new Error(`the ${kind} dev server (${command} ${rest.join(' ')}) ${ended ?? 'did not answer in time'} in ${cwd}\n${output.trim()}`)
}

// The dev command may be npm or a shell wrapper around the real server, so the whole group gets the signal.
async function stopServer(child) {
  if (!servers.has(child)) return
  servers.delete(child)
  const gone = new Promise((done) => (child.exitCode !== null || child.signalCode ? done() : child.once('exit', done)))
  const signalGroup = (signal) => {
    try {
      process.kill(-child.pid, signal)
    } catch {
      // the group is already gone
    }
  }
  signalGroup('SIGTERM')
  await Promise.race([gone, sleep(2000)])
  signalGroup('SIGKILL')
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
    for (const step of spec.steps ?? []) await runStep(page, step, stepErrors)
    const metrics = await page.evaluate(() => ({ pageWidth: document.documentElement.scrollWidth, screenWidth: window.innerWidth, pageHeight: document.documentElement.scrollHeight }))
    const file = join(out, `${kind}-${spec.name}.png`)
    await page.screenshot({ path: file, fullPage: true })
    return { file, url: base + spec.path, size: `${width}x${height}`, phone: Boolean(spec.phone), ...metrics, overflowX: metrics.pageWidth > metrics.screenWidth, errors, stepErrors }
  } finally {
    await context.close()
  }
}

// A step that fails (a button the lane has not added yet) is recorded and the shot is still taken.
async function runStep(page, step, stepErrors) {
  try {
    if (step.click) await page.locator(step.click).first().click({ timeout: 5000 })
    else if (step.fill) await page.locator(step.fill).first().fill(step.text ?? '', { timeout: 5000 })
    else if (step.press) await page.keyboard.press(step.press)
    else if (step.wait) await page.waitForTimeout(Number(step.wait))
    else throw new Error(`unknown step ${JSON.stringify(step)}`)
    await page.waitForTimeout(300)
  } catch (error) {
    stepErrors.push(`step ${JSON.stringify(step)} failed: ${String(error.message).split('\n')[0]}`)
  }
}

// Before and after side by side, drawn by the same browser from data URLs so no image library is needed.
async function drawCompare(spec, beforeFile, afterFile) {
  const phone = Boolean(spec.phone)
  const shown = phone ? 390 : 900 // css width of each picture
  const data = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`
  const esc = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const figure = (kind, file) => `<figure style="margin:0;width:${shown}px">
      <figcaption style="margin-bottom:10px">${esc(labels[kind])} · ${esc(spec.name)}</figcaption>
      <img src="${data(file)}" style="display:block;width:${shown}px;border-radius:10px;outline:3px solid ${kind === 'after' ? '#ffc93f' : '#6b5a66'}">
    </figure>`
  const page = await browser.newPage({ viewport: { width: shown * 2 + 72, height: 400 }, deviceScaleFactor: phone ? 2 : 1 })
  try {
    await page.setContent(`<body style="margin:0;background:#1c0f1a;color:#ffe3cf;font:700 18px system-ui;padding:24px">
      <p style="margin:0 0 18px;font-size:22px;color:#ffc93f">${esc(caption)}</p>
      <div style="display:flex;gap:24px;align-items:flex-start">${figure('before', beforeFile)}${figure('after', afterFile)}</div></body>`, { waitUntil: 'load' })
    const file = join(out, `compare-${spec.name}.png`)
    await page.screenshot({ path: file, fullPage: true })
    return file
  } finally {
    await page.close()
  }
}
