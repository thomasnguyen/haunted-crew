#!/usr/bin/env node
// The Haunted Crew's own command: set a project up, show where every change stands, try the crew on a sample.
//   node haunt.mjs init [--project <dir>]   copy these scripts, the agents/ files and the skills/ folder into <project>/.crew/,
//                                           write .crew/config.json if missing, keep .crew/ out of git locally, remember the project
//   node haunt.mjs status [--json]          every brief and lane of the current project with its derived status
//   node haunt.mjs demo <dir>               a fresh copy of sample/ (git repo, npm install, init, sample brief)
// A lane's status comes from files and git only: ready, building, built, passed, failed, pr-preview, pr.
// The list of projects lives in ~/.haunted-crew/projects.json (the folder can be moved with HAUNTED_CREW_HOME).
import { execFileSync } from 'node:child_process'
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { crewDir, evidenceDir, fail, git, gitOk, listLanes, loadConfig, mainRoot, readBrief } from './lib.mjs'

const CONFIG_TEMPLATE = {
  mainBranch: 'main',
  dev: { command: 'npm run dev -- --port {port}', readyPath: '/', readyTimeoutMs: 30000 },
  check: 'npm run build',
  pages: [
    { name: 'home', path: '/', size: '1440x900' },
    { name: 'home-phone', path: '/', phone: true },
  ],
  liveUrl: 'http://localhost:4173/',
  zombie: { steps: [{ say: 'open the page', goto: '/' }] },
  pr: { remote: 'origin', picturesBranch: 'crew-shots' },
}

const [command, ...rest] = process.argv.slice(2)
const flagValue = (flag) => rest[rest.indexOf(flag) + 1]

if (command === 'init') init(resolve(rest.includes('--project') ? flagValue('--project') : process.cwd()))
else if (command === 'status') status(rest.includes('--json'))
else if (command === 'demo') demo(rest.find((a) => !a.startsWith('--')))
else fail('usage: haunt.mjs init [--project <dir>] | status [--json] | demo <dir>')

function init(projectArg) {
  if (!existsSync(projectArg)) fail(`${projectArg} does not exist`)
  const main = mainRoot(projectArg)
  const target = join(crewDir(main), 'bin')
  mkdirSync(target, { recursive: true })
  if (resolve(import.meta.dirname) !== resolve(target)) {
    for (const file of readdirSync(import.meta.dirname).filter((f) => f.endsWith('.mjs'))) {
      copyFileSync(join(import.meta.dirname, file), join(target, file))
    }
  }
  // line.mjs --agents local reads these; the app's own agents/ sits next to bin/, so a project's copy sits next to .crew/bin/
  const agents = join(import.meta.dirname, '..', 'agents')
  if (existsSync(agents) && resolve(agents) !== resolve(target, '..', 'agents')) {
    mkdirSync(join(crewDir(main), 'agents'), { recursive: true })
    for (const file of readdirSync(agents).filter((f) => f.endsWith('.json'))) copyFileSync(join(agents, file), join(crewDir(main), 'agents', file))
  }
  // Outside a Crew chat kiro-cli cannot see the skills Crew registered, so the agents read these project copies
  // (resources "skill://.crew/skills/*/SKILL.md"). Overwritten on every init, like bin/.
  const skills = join(import.meta.dirname, '..', 'skills')
  if (existsSync(skills) && resolve(skills) !== resolve(crewDir(main), 'skills')) {
    cpSync(skills, join(crewDir(main), 'skills'), { recursive: true, force: true })
  }
  for (const dir of ['briefs', 'evidence']) mkdirSync(join(crewDir(main), dir), { recursive: true })

  const config = join(crewDir(main), 'config.json')
  const wroteConfig = !existsSync(config)
  if (wroteConfig) writeFileSync(config, JSON.stringify(CONFIG_TEMPLATE, null, 2) + '\n')

  keepOutOfGit(main)
  remember(main)

  console.log(`haunted-crew: ready in ${main}`)
  console.log(`  scripts   ${target}`)
  console.log(`  skills    ${join(crewDir(main), 'skills')}`)
  console.log(`  config    ${config}${wroteConfig ? ' (new, edit the dev command, check and pages to fit this project)' : ' (kept as it was)'}`)
  console.log('Next:')
  console.log('  1. write a brief in .crew/briefs/<name>.md (or ask Dracula)')
  console.log('  2. node .crew/bin/lane.mjs <name>, then build in .crew/lanes/<name>')
  console.log('  3. node .crew/bin/haunt.mjs status')
  if (!playwrightIn(main)) console.log(`  note: shots need playwright-core. Run: npm install --save-dev playwright-core (in ${main})`)
  return main
}

function playwrightIn(main) {
  return existsSync(join(main, 'node_modules/playwright-core/package.json'))
}

// Only the local exclude file changes, so the project's tracked files stay untouched.
function keepOutOfGit(main) {
  const exclude = git(main, 'rev-parse', '--path-format=absolute', '--git-path', 'info/exclude')
  mkdirSync(join(exclude, '..'), { recursive: true })
  const lines = existsSync(exclude) ? readFileSync(exclude, 'utf8').split('\n').map((l) => l.trim()) : []
  if (lines.some((l) => ['.crew', '.crew/', '/.crew', '/.crew/'].includes(l))) return
  const needsBreak = existsSync(exclude) && readFileSync(exclude, 'utf8') !== '' && !readFileSync(exclude, 'utf8').endsWith('\n')
  appendFileSync(exclude, `${needsBreak ? '\n' : ''}.crew/\n`)
}

function remember(main) {
  const home = process.env.HAUNTED_CREW_HOME ?? join(homedir(), '.haunted-crew')
  const file = join(home, 'projects.json')
  let projects = []
  if (existsSync(file)) {
    try {
      projects = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      projects = null
    }
    if (!Array.isArray(projects)) fail(`${file} is not a JSON array. Fix or delete it, then run init again.`)
  }
  if (projects.includes(main)) return
  mkdirSync(home, { recursive: true })
  writeFileSync(file, JSON.stringify([...projects, main], null, 2) + '\n')
}

function demo(dirArg) {
  if (!dirArg) fail('usage: haunt.mjs demo <dir>')
  const sample = resolve(import.meta.dirname, '..', 'sample')
  if (!existsSync(sample)) fail(`${sample} not found. Run demo from the Haunted Crew app folder, not from a project's .crew/bin.`)
  const dir = resolve(dirArg)
  if (existsSync(dir) && readdirSync(dir).length) fail(`${dir} is not empty`)

  const skip = new Set(['briefs', 'crew.config.json', 'node_modules', '.crew'])
  cpSync(sample, dir, { recursive: true, filter: (from) => !skip.has(relative(sample, from).split('/')[0]) })

  git(dir, 'init', '-b', 'main')
  // a fresh machine may have no git identity, and a commit without one fails
  if (!gitOk(dir, 'config', 'user.email')) {
    git(dir, 'config', 'user.name', 'Hollow Lane Baker')
    git(dir, 'config', 'user.email', 'baker@example.invalid')
  }
  git(dir, 'add', '--', ...listFiles(dir))
  git(dir, 'commit', '-m', 'Hollow Lane Bakery: first version')
  // without a lockfile the demo repo stays clean after install
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--no-package-lock'], { cwd: dir, stdio: 'inherit' })

  const main = init(dir)
  copyFileSync(join(sample, 'crew.config.json'), join(crewDir(main), 'config.json'))
  const briefs = join(sample, 'briefs')
  for (const brief of existsSync(briefs) ? readdirSync(briefs).filter((f) => f.endsWith('.md')) : []) {
    copyFileSync(join(briefs, brief), join(crewDir(main), 'briefs', brief))
  }
  console.log(`\ndemo ready: ${main}\n  cd ${main} && node .crew/bin/lane.mjs evening-hours`)
}

function listFiles(root, from = root) {
  return readdirSync(from, { withFileTypes: true }).flatMap((entry) => {
    const path = join(from, entry.name)
    if (entry.name === '.git') return []
    return entry.isDirectory() ? listFiles(root, path) : [relative(root, path)]
  })
}

// ---- status -------------------------------------------------------------------------------------------------------

function status(asJson) {
  const main = mainRoot()
  const lanes = collect(main)
  if (asJson) return console.log(JSON.stringify({ project: main, lanes }, null, 2))
  console.log(`${main}`)
  if (!lanes.length) return console.log('  no briefs and no lanes yet')
  for (const lane of lanes) {
    console.log(`\n${lane.name}  [${lane.status}]  ${lane.title}`)
    if (lane.branch) console.log(`  branch ${lane.branch}, ${lane.ahead} commit(s) ahead`)
    for (const a of lane.acceptance) console.log(`  ${a.verdict ?? '-   '}  ${a.line}`)
    for (const file of lane.compares) console.log(`  picture ${file}`)
    if (lane.pr) console.log(`  pull request ${lane.pr}`)
  }
}

function collect(main) {
  const { mainBranch } = loadConfig(main, { required: false })
  const briefDir = join(crewDir(main), 'briefs')
  const briefNames = existsSync(briefDir) ? readdirSync(briefDir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)) : []
  const lanes = listLanes(main)
  const names = [...new Set([...briefNames, ...lanes.map((l) => l.name)])].sort()
  return names.map((name) => describe(main, mainBranch, name, readBrief(main, name), lanes.find((l) => l.name === name)))
}

function describe(main, mainBranch, name, brief, lane) {
  const evidence = evidenceDir(main, name)
  const reviewFile = join(evidence, 'review.md')
  const result = {
    name,
    title: brief?.title ?? name,
    status: 'ready',
    branch: lane?.branch ?? null,
    ahead: 0,
    verdict: null,
    acceptance: (brief?.done ?? []).map((line) => ({ line, verdict: null })),
    compares: existsSync(evidence) ? readdirSync(evidence).filter((f) => /^compare-.+\.png$/.test(f)).sort().map((f) => join(evidence, f)) : [],
    review: existsSync(reviewFile) ? reviewFile : null,
    pr: null,
  }

  const prFile = join(evidence, 'pr.json')
  if (existsSync(prFile)) {
    try {
      result.pr = JSON.parse(readFileSync(prFile, 'utf8')).url ?? null
    } catch {
      // a half-written pr.json counts as no pull request
    }
  }

  if (lane) {
    result.ahead = Number(gitOk(main, 'rev-list', '--count', `${mainBranch}..${lane.branch}`) ?? 0)
    result.status = result.ahead === 0 ? 'building' : 'built'
    if (result.ahead > 0 && result.review) {
      const committed = Number(git(lane.dir, 'log', '-1', '--format=%ct')) * 1000
      const review = existsSync(reviewFile) && statSync(reviewFile).mtimeMs > committed ? parseReview(readFileSync(reviewFile, 'utf8'), result.acceptance) : null
      if (review) {
        result.verdict = review.verdict
        result.acceptance = review.acceptance
        result.status = review.verdict === 'PASS' ? 'passed' : 'failed'
      }
    }
    if (result.status === 'passed' && existsSync(join(evidence, 'pr.md'))) result.status = 'pr-preview'
  }
  if (result.pr) result.status = 'pr'
  return result
}

// Line 1 is PASS or FAIL. Then one line per acceptance line: "PASS - <line> - <evidence>".
// A review whose first line is neither is not a verdict yet.
function parseReview(text, expected) {
  const lines = text.split('\n').map((l) => l.trimEnd())
  const verdict = lines[0]?.trim()
  if (verdict !== 'PASS' && verdict !== 'FAIL') return null
  const found = new Map()
  const extra = []
  for (const line of lines.slice(1)) {
    const m = line.match(/^(PASS|FAIL) - (.+)$/)
    if (!m) continue
    // The brief's own line is the best key because the evidence after it may contain " - " too.
    const known = expected.find((e) => m[2] === e.line || m[2].startsWith(`${e.line} - `))
    if (known) found.set(known.line, m[1])
    else extra.push({ line: m[2].split(' - ')[0], verdict: m[1] })
  }
  const acceptance = expected.map((e) => ({ line: e.line, verdict: found.get(e.line) ?? null }))
  return { verdict, acceptance: [...acceptance, ...extra] }
}
