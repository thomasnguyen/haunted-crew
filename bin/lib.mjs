// Helpers the other scripts share: find the project, read its config and briefs, list lanes, run git.
// Not run on its own. `init` copies it into <project>/.crew/bin/ with the scripts that import it.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { basename, join, resolve } from 'node:path'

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
export function readBrief(main, name) {
  const file = join(crewDir(main), 'briefs', `${name}.md`)
  if (!existsSync(file)) return null
  const text = readFileSync(file, 'utf8')
  const heading = text.match(/^#\s+(.+?)\s*$/m)?.[1] ?? name
  const title = heading.startsWith(`${name}:`) ? heading.slice(name.length + 1).trim() : heading
  const pages = (text.match(/^Pages:[ \t]*(.+)$/m)?.[1] ?? '').split(',').map((p) => p.trim()).filter(Boolean)
  const done = (text.split(/^##\s+Done when\s*$/m)[1] ?? '')
    .split(/^##\s/m)[0]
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
