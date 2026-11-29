// Helpers the other scripts share: find the project, read its config and briefs, list lanes, run git, start the
// project's dev server, open a browser and run page steps.
// Not run on its own. `init` copies it into <project>/.crew/bin/ with the scripts that import it.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// The scripts use import.meta.dirname and other newer Node features; an older Node fails later with a confusing error.
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error(`The Haunted Crew needs Node 22 or newer. This is Node ${process.versions.node}.`)
  process.exit(1)
}

export function fail(message) {
  console.error(`${basename(process.argv[1] ?? 'crew', '.mjs')}: ${message}`)
  process.exit(1)
}

// git with an argument array. Throws with git's own message on failure.
export function git(cwd, ...args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch (error) {
    throw new Error(`git ${args.join(' ')}: ${String(error.stderr || error.message).trim()}`)
  }
}

export function gitOk(cwd, ...args) {
  try {
    return git(cwd, ...args)
  } catch {
    return null
  }
}

// The project's main checkout, also when this runs from inside a lane (a lane's .git points back to the main one).
export function mainRoot(from = process.cwd()) {
  const common = gitOk(from, 'rev-parse', '--path-format=absolute', '--git-common-dir')
  if (!common) fail(`${from} is not inside a git repository`)
  return resolve(common, '..')
}

// Scripts a cron job starts have no useful working directory, so they find their project from where they live,
// <project>/.crew/bin. Run from this app's own bin/ (no .crew above it) they use the current directory instead.
export function projectRoot() {
  const here = import.meta.dirname
  return basename(dirname(here)) === '.crew' ? mainRoot(resolve(here, '../..')) : mainRoot()
}

export const crewDir = (main) => join(main, '.crew')
export const laneDir = (main, name) => join(main, '.crew/lanes', name)
export const evidenceDir = (main, name) => join(main, '.crew/evidence', name)

export function loadConfig(main, { required = true } = {}) {
  const file = join(crewDir(main), 'config.json')
  if (!existsSync(file)) {
    if (!required) return { mainBranch: 'main' }
    fail(`${file} is missing. Run: node <this app>/bin/haunt.mjs init --project ${main}`)
  }
  try {
    return { mainBranch: 'main', ...JSON.parse(readFileSync(file, 'utf8')) }
  } catch (error) {
    return fail(`${file} is not valid JSON: ${error.message}`)
  }
}

export function assertLaneName(name) {
  if (!name || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(name)) {
    fail(`"${name ?? ''}" is not a lane name. Use lowercase letters, digits and dashes, 2 to 41 characters.`)
  }
}

// The lane named on the command line, else the one this shell is standing in (branch crew/<name>).
export function laneFromArgs(positional, main) {
  if (positional) return positional
  const branch = gitOk(process.cwd(), 'rev-parse', '--abbrev-ref', 'HEAD') ?? ''
  const inside = process.cwd().startsWith(join(main, '.crew/lanes') + '/')
  if (inside && branch.startsWith('crew/')) return branch.slice(5)
  return undefined
}

// Lanes are the git worktrees that live under .crew/lanes/.
export function listLanes(main) {
  const prefix = join(main, '.crew/lanes') + '/'
  const found = []
  let current
  for (const line of git(main, 'worktree', 'list', '--porcelain').split('\n')) {
    if (line.startsWith('worktree ')) current = { dir: line.slice(9) }
    else if (line.startsWith('branch ') && current) current.branch = line.slice(7).replace('refs/heads/', '')
    else if (line === '' && current) {
      if (current.dir.startsWith(prefix)) found.push({ name: basename(current.dir), ...current })
      current = undefined
    }
  }
  if (current?.dir.startsWith(prefix)) found.push({ name: basename(current.dir), ...current })
  return found
}

// A brief is markdown: a "# <name>: <title>" line, a "Pages: a, b" line, and bullets under "## Done when".
// Older briefs used bullets instead: "- **Pages:** a, b" and "- **Done when:**" with nested bullets. Both parse.
export function readBrief(main, name) {
  const file = join(crewDir(main), 'briefs', `${name}.md`)
  if (!existsSync(file)) return null
  const text = readFileSync(file, 'utf8')
  const heading = text.match(/^#\s+(.+?)\s*$/m)?.[1] ?? name
  const title = heading.startsWith(`${name}:`) ? heading.slice(name.length + 1).trim() : heading
  const pages = (text.match(/^(?:-\s+\*\*Pages:\*\*|Pages:)[ \t]*(.+)$/m)?.[1] ?? '').split(',').map((p) => p.trim()).filter(Boolean)
  const headed = text.split(/^##\s+Done when\s*$/m)[1]
  const bulleted = text.split(/^-\s+\*\*Done when:?\*\*:?\s*$/m)[1]
  const section = headed !== undefined ? headed.split(/^##\s/m)[0] : (bulleted ?? '').split(/^(?:##\s|-\s+\*\*)/m)[0]
  const done = section
    .split('\n')
    .map((l) => l.match(/^\s*(?:[-*]|\d+\.)\s+(?:\[[ xX]\]\s+)?(.*\S)\s*$/)?.[1])
    .filter(Boolean)
  return { name, file, text, heading, title, pages, done }
}

// "npm run build && node x.mjs" becomes [['npm','run','build'], ['node','x.mjs']]. No shell is involved,
// so quotes group words and && chains commands, and nothing else is special.
export function splitCommands(command) {
  return command
    .split(/\s+&&\s+/)
    .map((part) => (part.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((t) => t.replace(/^(["'])(.*)\1$/, '$2')))
    .filter((argv) => argv.length)
}

// The environment for the dev server and the check inside a lane or a throwaway tree. Next.js takes the folder of the
// nearest lockfile inside the git worktree as its root and will not compile files outside it, and a lane's node_modules
// is a link into the main checkout. NEXT_PRIVATE_OUTPUT_TRACE_ROOT (read by Next.js, not documented) moves that root
// up to the main checkout. Other tools ignore it.
export function laneEnv(cwd, extra = {}) {
  const common = gitOk(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir')
  const main = common ? resolve(common, '..') : null
  const inLane = main && process.env.NEXT_PRIVATE_OUTPUT_TRACE_ROOT === undefined && resolve(main) !== resolve(cwd)
  return { ...process.env, ...(inLane ? { NEXT_PRIVATE_OUTPUT_TRACE_ROOT: main } : {}), ...extra }
}

// A command line from the config, run in <cwd> without a shell; the first failure stops it. Returns the exit code and a log.
export function runCommands(commandLine, cwd) {
  let log = ''
  let code = 0
  for (const [command, ...rest] of splitCommands(commandLine)) {
    log += `\n$ ${[command, ...rest].join(' ')}\n`
    const run = spawnSync(command, rest, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: laneEnv(cwd) })
    log += `${run.stdout ?? ''}${run.stderr ?? ''}`
    if (run.error) log += `could not run ${command}: ${run.error.message}\n`
    code = run.status ?? 127
    log += `exit ${code}\n`
    if (code !== 0) break
  }
  return { code, log }
}

export function freePort() {
  return new Promise((done, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => done(port))
    })
  })
}

// Every lane and brief with its derived status, as `haunt.mjs status --json` reports it. One place decides statuses.
export function laneStatuses(main) {
  const out = execFileSync(process.execPath, [join(import.meta.dirname, 'haunt.mjs'), 'status', '--json'], { cwd: main, encoding: 'utf8' })
  return JSON.parse(out).lanes
}

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

// playwright-core from the project first, then from this app (which finds <project>/.crew/node_modules), so a project
// can pin its own version and a project without a package.json can still have one.
export function findPlaywright(main) {
  for (const from of [join(main, 'package.json'), import.meta.filename]) {
    try {
      return createRequire(from).resolve('playwright-core')
    } catch {
      // not here, try the next place
    }
  }
  return null
}

export const PLAYWRIGHT_FIX = 'npm install --prefix .crew --no-audit --no-fund playwright-core'

export async function loadPlaywright(main) {
  const path = findPlaywright(main)
  if (!path) return fail(`playwright-core was not found in the project or in .crew. Install it into .crew (your package.json is not changed) with:\n  ${PLAYWRIGHT_FIX}`)
  const module = await import(pathToFileURL(path).href)
  return module.chromium ?? module.default.chromium
}

// kiro-cli is $KIRO_CLI, else kiro-cli on PATH, else ~/.local/bin/kiro-cli.
export function findKiroCli() {
  if (process.env.KIRO_CLI) return process.env.KIRO_CLI
  for (const dir of (process.env.PATH ?? '').split(':')) if (dir && existsSync(join(dir, 'kiro-cli'))) return join(dir, 'kiro-cli')
  return join(homedir(), '.local/bin/kiro-cli')
}

export function findKirocrew() {
  for (const dir of (process.env.PATH ?? '').split(':')) if (dir && existsSync(join(dir, 'kirocrew'))) return join(dir, 'kirocrew')
  const fallback = join(homedir(), '.local/bin/kirocrew')
  return existsSync(fallback) ? fallback : null
}

// A throwaway worktree of <ref> under .crew/tmp. Its node_modules is a link to the first of `modulesFrom` that exists,
// as a lane's is. removeTempTree unlinks it before the worktree goes, so removing can never reach into the real one.
export function addTempTree(main, ref, prefix, modulesFrom = [join(main, 'node_modules')]) {
  const parent = join(main, '.crew/tmp')
  mkdirSync(parent, { recursive: true })
  const dir = mkdtempSync(join(parent, prefix))
  rmSync(dir, { recursive: true })
  git(main, 'worktree', 'add', '--detach', dir, ref)
  const tree = { dir, link: null }
  const source = modulesFrom.find((from) => existsSync(from))
  if (source && !existsSync(join(dir, 'node_modules'))) {
    symlinkSync(source, join(dir, 'node_modules'))
    tree.link = join(dir, 'node_modules')
  }
  return tree
}

export function removeTempTree(main, tree) {
  if (!tree) return
  try {
    if (tree.link) unlinkSync(tree.link)
  } catch {
    // already gone
  }
  gitOk(main, 'worktree', 'remove', '--force', tree.dir)
  rmSync(tree.dir, { recursive: true, force: true })
  gitOk(main, 'worktree', 'prune')
}

// The real Chrome renders like the owner's browser; the bundled Chromium is the fallback.
export async function launchBrowser(chromium, options = {}) {
  try {
    return await chromium.launch({ channel: 'chrome', ...options })
  } catch {
    try {
      return await chromium.launch(options)
    } catch (error) {
      throw new Error(`no browser could start (${String(error.message).split('\n')[0]}). Install Chrome, or run: npx playwright-core install chromium`)
    }
  }
}

const servers = new Set()

// config.dev.command on a free port in <cwd>, resolved once config.dev.readyPath answers.
// {port} becomes the port and {bin} this folder (.crew/bin), word by word after splitting, so a path with spaces stays one word.
export async function startServer(config, cwd, label = 'dev') {
  const port = await freePort()
  const fill = (word) => word.replaceAll('{port}', String(port)).replaceAll('{bin}', import.meta.dirname)
  const [command, ...rest] = (splitCommands(String(config.dev?.command ?? ''))[0] ?? []).map(fill)
  if (!command) throw new Error('config.dev.command is empty. Set it in .crew/config.json.')
  // PORT is for servers that read it (Create React App); BROWSER=none stops Create React App opening a browser tab.
  // Astro 7 moves its dev server into the background, out of reach of stopServer, when it thinks an agent started it;
  // ASTRO_DEV_BACKGROUND=0 is its documented way to keep it in the foreground.
  const env = laneEnv(cwd, { PORT: String(port), BROWSER: 'none', ASTRO_DEV_BACKGROUND: '0' })
  const child = spawn(command, rest, { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env })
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
    // A refused connection fails at once; a server that is up but compiling its first page (Next) gets the time left.
    const answer = await fetch(url + readyPath, { signal: AbortSignal.timeout(Math.max(1500, deadline - Date.now())) }).catch(() => null)
    if (answer && answer.status < 500) return { url, child }
    await sleep(250)
  }
  await stopServer(child)
  throw new Error(`the ${label} dev server (${command} ${rest.join(' ')}) ${ended ?? 'did not answer in time'} in ${cwd}\n${output.trim()}`)
}

// The dev command may be npm or a shell wrapper around the real server, so the whole group gets the signal.
export async function stopServer(child) {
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

export async function stopAllServers() {
  for (const child of [...servers]) await stopServer(child)
}

// One page step: { goto } | { click } | { fill, text } | { press } | { scroll: <css or pixels> } | { wait: <ms> }.
// It throws when the step cannot be done; the caller decides whether that ends the run. `tap` is for touch walks.
export async function performStep(page, step, { base = '', tap = false } = {}) {
  const at = (css) => page.locator(css).first()
  if (step.goto) {
    await page.goto(/^https?:/.test(step.goto) ? step.goto : base + step.goto, { waitUntil: 'load', timeout: 30000 })
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined)
  } else if (step.click) await (tap ? at(step.click).tap({ timeout: 5000 }) : at(step.click).click({ timeout: 5000 }))
  else if (step.fill) await at(step.fill).fill(step.text ?? '', { timeout: 5000 })
  else if (step.press) await page.keyboard.press(step.press)
  else if (typeof step.scroll === 'number') await page.evaluate((y) => window.scrollBy(0, y), step.scroll)
  else if (step.scroll) await at(step.scroll).scrollIntoViewIfNeeded({ timeout: 5000 })
  else if (step.wait !== undefined) await page.waitForTimeout(Number(step.wait))
  else throw new Error(`unknown step ${JSON.stringify(step)}`)
  await page.waitForTimeout(300)
}
