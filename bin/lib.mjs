// Helpers the other scripts share: find the project, read its config and briefs, list lanes, run git, start the
// project's dev server, open a browser and run page steps.
// Not run on its own. `init` copies it into <project>/.crew/bin/ with the scripts that import it.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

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

// playwright-core from the project first, then from this app, so a project can pin its own version.
export async function loadPlaywright(main) {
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
export async function startServer(config, cwd, label = 'dev') {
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
