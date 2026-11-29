#!/usr/bin/env node
// The Haunted Crew's own command: set a project up, check it is ready, show where every change stands, try the crew on a sample.
//   node haunt.mjs init [--project <dir>]   copy these scripts, the agents/ files and the skills/ folder into <project>/.crew/,
//                                           write .crew/config.json if missing (read from package.json, the lockfile and git),
//                                           keep .crew/ out of git locally, remember the project, install playwright-core
//                                           into .crew/ when the project has none
//   node haunt.mjs doctor [--quick]         check the project is ready for line.mjs, with a fix for each thing that is not; no
//                                           credits. --quick skips the live check (dev server, each page, the check command)
//   node haunt.mjs status [--json]          every brief and lane of the current project with its derived status
//   node haunt.mjs demo <dir>               a fresh copy of sample/ (git repo, npm install, init, sample brief)
// A lane's status comes from files and git only: ready, building, built, passed, failed, pr-preview, pr.
// The list of projects lives in ~/.haunted-crew/projects.json (the folder can be moved with HAUNTED_CREW_HOME).
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import {
  addTempTree, crewDir, evidenceDir, fail, findKiroCli, findKirocrew, findPlaywright, git, gitOk, launchBrowser, listLanes, loadConfig,
  loadPlaywright, mainRoot, PLAYWRIGHT_FIX, readBrief, removeTempTree, runCommands, startServer, stopAllServers, stopServer,
} from './lib.mjs'

const CONFIG_TEMPLATE = {
  mainBranch: 'main',
  dev: { command: 'npm run dev -- --port {port}', readyPath: '/', readyTimeoutMs: 30000 },
  check: 'npm run build',
  pages: [
    { name: 'home', path: '/', size: '1440x900' },
    { name: 'home-phone', path: '/', phone: true },
  ],
  zombie: { steps: [{ say: 'open the page', goto: '/' }] },
  pr: { remote: 'origin', picturesBranch: 'crew-shots' },
}

// Checked in order, so a meta-framework wins over the Vite inside it. `bin` is the word its dev script starts with;
// `direct` runs the framework itself when the script cannot be trusted to pass the port on. Create React App takes PORT.
const FRAMEWORKS = [
  { name: 'Next.js', dep: 'next', bin: 'next', direct: 'next dev', port: '-p {port}', timeout: 120000 },
  { name: 'Astro', dep: 'astro', bin: 'astro', direct: 'astro dev', port: '--port {port}' },
  { name: 'SvelteKit', dep: '@sveltejs/kit', bin: 'vite', direct: 'vite dev', port: '--port {port} --strictPort' },
  { name: 'Vite', dep: 'vite', bin: 'vite', direct: 'vite', port: '--port {port} --strictPort' },
  { name: 'Create React App', dep: 'react-scripts', bin: 'react-scripts', direct: 'react-scripts start', port: '', script: 'start' },
]
const LOCKFILES = [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun'], ['package-lock.json', 'npm']]

const [command, ...rest] = process.argv.slice(2)
const flagValue = (flag) => rest[rest.indexOf(flag) + 1]

if (command === 'init') init(resolve(rest.includes('--project') ? flagValue('--project') : process.cwd()))
else if (command === 'doctor') await doctor(rest.includes('--quick'))
else if (command === 'status') status(rest.includes('--json'))
else if (command === 'demo') demo(rest.find((a) => !a.startsWith('--')))
else fail('usage: haunt.mjs init [--project <dir>] | doctor [--quick] | status [--json] | demo <dir>')

function init(projectArg, { detectConfig = true } = {}) {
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
  const found = wroteConfig && detectConfig ? detect(main) : null
  if (wroteConfig) writeFileSync(config, JSON.stringify(found?.config ?? CONFIG_TEMPLATE, null, 2) + '\n')

  keepOutOfGit(main)
  remember(main)

  console.log(`haunted-crew: ready in ${main}`)
  console.log(`  scripts   ${target}`)
  console.log(`  skills    ${join(crewDir(main), 'skills')}`)
  console.log(`  config    ${config}${wroteConfig ? ' (new)' : ' (kept as it was)'}`)
  if (found) {
    console.log('Detected (edit .crew/config.json if any of this is wrong):')
    for (const line of found.why) console.log(`  ${line}`)
  }
  // shots and the Zombie need it. Into .crew/, so the project's package.json and lockfile stay as they are.
  if (!findPlaywright(main)) {
    console.log(`playwright-core: not in the project, installing it into .crew/ (${PLAYWRIGHT_FIX})`)
    const install = spawnSync('npm', ['install', '--prefix', crewDir(main), '--no-audit', '--no-fund', '--loglevel=error', 'playwright-core'], { stdio: 'inherit' })
    if (install.status !== 0) console.log(`  that did not work. Run it yourself in ${main}:\n  ${PLAYWRIGHT_FIX}`)
  }
  console.log('Next:')
  console.log('  1. node .crew/bin/haunt.mjs doctor')
  console.log('  2. write a brief in .crew/briefs/<name>.md (from .crew/skills/brief-writing/template.md, or ask Dracula)')
  console.log('  3. node .crew/bin/line.mjs <name> --rounds 0 (a rehearsal: no agents, no credits), then without --rounds 0')
  return main
}

// A new config from what the project has: its branches, package.json and lockfile. `why` is what init prints.
function detect(main) {
  const pkg = readJson(join(main, 'package.json'))
  const scripts = pkg?.scripts ?? {}
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies }
  const lock = LOCKFILES.find(([file]) => existsSync(join(main, file)))
  const pm = lock?.[1] ?? pkg?.packageManager?.match(/^(npm|pnpm|yarn|bun)@/)?.[1] ?? 'npm'
  const pmWhy = lock ? `from ${lock[0]}` : pkg?.packageManager ? 'from packageManager in package.json' : 'no lockfile'
  // only npm needs "--" before the script's own flags; pnpm, yarn and bun pass them on (pnpm would pass a "--" on too)
  const runScript = (name, args = '') => `${pm} run ${name}${args ? `${pm === 'npm' ? ' --' : ''} ${args}` : ''}`
  const exec = { npm: 'npx', pnpm: 'pnpm exec', yarn: 'yarn', bun: 'bunx' }[pm]
  const branch = mainBranchOf(main)

  const framework = FRAMEWORKS.find((f) => deps[f.dep])
  let dev
  let devWhy
  if (framework) {
    const script = framework.script ?? 'dev'
    const own = scripts[script]
    // the project's own script is used when it is just the framework: no chain, no port of its own
    const plain = own && own.split(/\s+/)[0] === framework.bin && !/&&|\|\||[;|]|(^|\s)(-p|--port)\b/.test(own)
    dev = plain ? runScript(script, framework.port) : `${exec} ${framework.direct}${framework.port ? ` ${framework.port}` : ''}`
    devWhy = `${framework.name}: ${plain ? `the "${script}" script ("${own}")` : own ? `"${script}" is "${own}", so the framework is run directly` : `no "${script}" script, so the framework is run directly`}`
    if (!framework.port) devWhy += ', port from PORT'
  } else if (scripts.dev) {
    dev = runScript('dev', '--port {port}')
    devWhy = `no known framework: the "dev" script ("${scripts.dev}"), assumed to take --port`
  } else {
    dev = 'node {bin}/serve.mjs --port {port}'
    devWhy = `${pkg ? 'no "dev" script' : 'no package.json'}, so the static server in .crew/bin serves the project folder`
  }

  const checkScript = ['build', 'lint', 'test'].find((name) => scripts[name] && !/no test specified/.test(scripts[name]))
  const check = checkScript ? runScript(checkScript) : `node -e "console.log('no check: the project has no build, lint or test script')"`
  const checkWhy = checkScript ? `the "${checkScript}" script${checkScript === 'build' ? '' : ', as there is no build script'}` : 'no build, lint or test script, so a check that always passes'

  const config = {
    ...CONFIG_TEMPLATE,
    mainBranch: branch.name,
    dev: { command: dev, readyPath: '/', readyTimeoutMs: framework?.timeout ?? (framework ? 60000 : 30000) },
    check,
    ...(/^https?:\/\//.test(pkg?.homepage ?? '') ? { liveUrl: pkg.homepage } : {}),
  }
  const why = [
    `main branch  ${branch.name} (${branch.why})`,
    `dev          ${dev} (${devWhy}${pkg ? `; ${pm}, ${pmWhy}` : ''})`,
    `check        ${checkScript ? check : 'none'} (${checkWhy})`,
    `pages        home at 1440x900 and home-phone at 390x844, both "/"${config.liveUrl ? `; liveUrl ${config.liveUrl} from package.json homepage` : ''}`,
  ]
  return { config, why }
}

// The remote's default branch, else main or master, else whatever is checked out. Lanes start from a local branch,
// so each must exist here.
function mainBranchOf(main) {
  const has = (branch) => gitOk(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`) !== null
  const remote = gitOk(main, 'symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD')?.replace(/^origin\//, '')
  if (remote && has(remote)) return { name: remote, why: "origin's default branch" }
  const local = ['main', 'master'].find(has)
  if (local) return { name: local, why: 'the local branch of that name' }
  const current = gitOk(main, 'symbolic-ref', '--quiet', '--short', 'HEAD')
  return current ? { name: current, why: 'the branch checked out now' } : { name: 'main', why: 'no branch found, so the default' }
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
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

  const main = init(dir, { detectConfig: false })
  copyFileSync(join(sample, 'crew.config.json'), join(crewDir(main), 'config.json'))
  const briefs = join(sample, 'briefs')
  for (const brief of existsSync(briefs) ? readdirSync(briefs).filter((f) => f.endsWith('.md')) : []) {
    copyFileSync(join(briefs, brief), join(crewDir(main), 'briefs', brief))
  }
  console.log(`\ndemo ready: ${main}\n  cd ${main} && node .crew/bin/line.mjs evening-hours\n  (add --rounds 0 for a rehearsal with no agents and no credits)`)
}

function listFiles(root, from = root) {
  return readdirSync(from, { withFileTypes: true }).flatMap((entry) => {
    const path = join(from, entry.name)
    if (entry.name === '.git') return []
    return entry.isDirectory() ? listFiles(root, path) : [relative(root, path)]
  })
}

// ---- doctor -------------------------------------------------------------------------------------------------------

// Each line is ok, missing or warning, with the fix as a command. Missing means a line.mjs run would fail; a warning
// is only needed for some things (--open, the Zombie, the schedule). Calls no model: kiro-cli is only asked --version.
async function doctor(quick) {
  const tally = { ok: 0, missing: 0, warning: 0 }
  const fixes = []
  const report = (state, what, fix) => {
    tally[state]++
    console.log(`${state.padEnd(8)} ${what}`)
    if (fix) console.log(`${' '.repeat(9)}fix: ${fix}`)
    if (fix && state === 'missing') fixes.push(fix)
  }
  const finish = () => {
    const briefs = main && existsSync(join(crewDir(main), 'briefs')) ? readdirSync(join(crewDir(main), 'briefs')).filter((f) => f.endsWith('.md')) : []
    const next = fixes[0] ?? (briefs.length ? `node .crew/bin/line.mjs ${briefs[0].slice(0, -3)} --rounds 0` : 'write .crew/briefs/<name>.md from .crew/skills/brief-writing/template.md, then: node .crew/bin/line.mjs <name> --rounds 0')
    console.log(`\n${tally.ok} ok, ${tally.missing} missing, ${tally.warning} warning${tally.warning === 1 ? '' : 's'}${quick ? ' (--quick: the live check was skipped)' : ''}`)
    console.log(`next: ${next}`)
    process.exit(tally.missing ? 1 : 0)
  }

  report('ok', `node ${process.versions.node}`) // lib.mjs has already refused anything older than 22
  const common = gitOk(process.cwd(), 'rev-parse', '--path-format=absolute', '--git-common-dir')
  const main = common ? resolve(common, '..') : null
  if (!main) {
    report('missing', 'git repository: this folder is not inside one', 'git init && git add -A && git commit -m "First version"')
    return finish()
  }
  const hasCommit = gitOk(main, 'rev-parse', '--verify', '--quiet', 'HEAD') !== null
  const dirty = hasCommit ? git(main, 'status', '--porcelain').split('\n').filter(Boolean).length : 0
  if (!hasCommit) report('missing', 'git repository has no commit yet, and lanes start from one', 'git add -A && git commit -m "First version"')
  else if (dirty) report('warning', `git: ${dirty} uncommitted change${dirty === 1 ? '' : 's'} in the main checkout. Lanes and before pictures start from the last commit, so they will not see them`, 'git add -A && git commit -m "<what changed>"')
  else report('ok', `git repository, branch ${gitOk(main, 'branch', '--show-current') || '(detached)'}, nothing uncommitted`)

  const initFix = `node ${join(import.meta.dirname, 'haunt.mjs')} init`
  if (!existsSync(join(crewDir(main), 'bin', 'line.mjs'))) {
    report('missing', '.crew/ is not set up in this project', `${initFix}   (from the haunted-crew folder's bin/ if this is not it)`)
    return finish()
  }
  if (gitOk(main, 'check-ignore', '-q', '.crew') === null) report('warning', '.crew/ is not ignored by git, so it may show up as new files', initFix)
  const config = checkConfig(main, report)

  const playwright = findPlaywright(main)
  let browser
  if (!playwright) report('missing', 'playwright-core is not in the project or in .crew/', PLAYWRIGHT_FIX)
  else {
    const version = readJson(join(dirname(playwright), 'package.json'))?.version ?? '?'
    report('ok', `playwright-core ${version} (${relative(main, dirname(playwright)) || '.'})`)
    try {
      browser = await launchBrowser(await loadPlaywright(main))
      report('ok', `browser ${browser.version()} (Chrome if installed, else the bundled Chromium)`)
    } catch (error) {
      report('missing', `browser: ${error.message.split('. Install')[0]}`, 'install Google Chrome, or run: npx playwright-core install chromium')
    }
  }

  const cli = findKiroCli()
  const version = spawnSync(cli, ['--version'], { encoding: 'utf8', timeout: 15000 })
  if (version.status === 0) report('ok', `${version.stdout.trim() || 'kiro-cli'} (${cli.startsWith(homedir()) ? `~${cli.slice(homedir().length)}` : cli}; sign-in is not checked)`)
  else report('missing', `kiro-cli: ${cli} ${version.error ? 'was not found' : `did not answer --version (exit ${version.status})`}. line.mjs calls the agents through it`, 'install kiro-cli and sign in (kiro-cli login), or set KIRO_CLI to its path')

  checkAgents(main, report)
  const kirocrew = findKirocrew()
  if (kirocrew) report('ok', `kirocrew found (only the schedule and the lanes page need it)`)
  else report('warning', 'kirocrew was not found on PATH or in ~/.local/bin. Only schedule.mjs and the lanes page need it', 'install Kiro Crew, then: kirocrew app install <the haunted-crew folder>')

  const gh = spawnSync('gh', ['auth', 'status'], { encoding: 'utf8', timeout: 15000 })
  const remote = config?.pr?.remote ?? 'origin'
  const remoteUrl = gitOk(main, 'remote', 'get-url', remote)
  if (gh.error) report('warning', 'gh was not found. Only line.mjs --open needs it, to open the pull request', 'install the GitHub CLI, then: gh auth login')
  else if (gh.status !== 0) report('warning', 'gh is not logged in. Only line.mjs --open needs it', 'gh auth login')
  else report('ok', 'gh is logged in (only --open needs it)')
  if (!remoteUrl) report('warning', `no git remote "${remote}". Only --open needs one, on github.com`, `git remote add ${remote} https://github.com/<you>/<repo>.git`)
  else if (!/github\.com[:/]/.test(remoteUrl)) report('warning', `remote ${remote} is not on github.com, and --open only knows GitHub`)
  else report('ok', `remote ${remote} is on github.com`)

  if (quick) {
    await browser?.close()
    return finish()
  }
  if (!config || !hasCommit || !browser) {
    report('missing', 'live check skipped: it needs a valid config, a commit and a browser (see above)')
    await browser?.close()
    return finish()
  }
  await liveCheck(main, config, browser, report)
  await browser.close()
  finish()
}

// Every field the scripts read, with the exact fix. Returns the config when it can be used, else null.
function checkConfig(main, report) {
  const file = join(crewDir(main), 'config.json')
  const fix = (what) => `edit .crew/config.json: ${what}`
  if (!existsSync(file)) {
    report('missing', '.crew/config.json does not exist', 'node .crew/bin/haunt.mjs init')
    return null
  }
  let config
  try {
    config = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    report('missing', `.crew/config.json is not valid JSON: ${error.message}`, fix('make it valid JSON (or delete it and run init again)'))
    return null
  }
  let bad = 0
  const problem = (what, how) => {
    bad++
    report('missing', `config: ${what}`, fix(how))
  }
  const branches = git(main, 'branch', '--format=%(refname:short)').split('\n').filter(Boolean)
  const mainBranch = config.mainBranch ?? 'main'
  if (typeof mainBranch !== 'string' || !branches.includes(mainBranch)) problem(`mainBranch "${mainBranch}" is not a branch here`, `set "mainBranch" to one of: ${branches.join(', ') || '(no branch yet: make a commit first)'}`)
  const dev = config.dev ?? {}
  if (typeof dev.command !== 'string' || !dev.command.trim()) problem('dev.command is missing', 'set "dev": { "command": "npm run dev -- --port {port}" }')
  else if (!dev.command.includes('{port}')) report('warning', 'config: dev.command has no {port}, so the server must take its port from the PORT variable', fix('add {port} where the command takes its port'))
  if (dev.readyPath !== undefined && (typeof dev.readyPath !== 'string' || !dev.readyPath.startsWith('/'))) problem('dev.readyPath must start with /', 'set "readyPath": "/"')
  if (dev.readyTimeoutMs !== undefined && !(Number(dev.readyTimeoutMs) > 0)) problem('dev.readyTimeoutMs must be a number of milliseconds', 'set "readyTimeoutMs": 60000')
  if (typeof config.check !== 'string' || !config.check.trim()) problem('check is missing', 'set "check": "npm run build"')
  const pages = Array.isArray(config.pages) ? config.pages : []
  if (!pages.length) problem('pages is empty', 'set "pages": [{ "name": "home", "path": "/", "size": "1440x900" }]')
  const names = new Set()
  for (const page of pages) {
    const label = `page ${JSON.stringify(page?.name ?? page)}`
    if (typeof page?.name !== 'string' || !/^[A-Za-z0-9_-]+$/.test(page.name)) problem(`${label}: name must be letters, digits, - or _ (it names the picture files)`, 'give it a name like "home"')
    else if (names.has(page.name)) problem(`${label} is listed twice`, 'give each page its own name')
    else names.add(page.name)
    if (typeof page?.path !== 'string' || !page.path.startsWith('/')) problem(`${label}: path must start with /`, 'set "path": "/"')
    if (page?.size !== undefined && !/^\d+x\d+$/.test(String(page.size))) problem(`${label}: size must look like 1440x900`, 'set "size": "1440x900", or "phone": true')
    if (page?.steps !== undefined && !Array.isArray(page.steps)) problem(`${label}: steps must be a list`, 'set "steps": [] or remove it')
  }
  // a brief that names a page the config does not have stops shots.mjs
  const briefDir = join(crewDir(main), 'briefs')
  for (const brief of existsSync(briefDir) ? readdirSync(briefDir).filter((f) => f.endsWith('.md')) : []) {
    const unknown = (readBrief(main, brief.slice(0, -3))?.pages ?? []).filter((p) => !names.has(p))
    if (unknown.length) problem(`brief ${brief} names page${unknown.length === 1 ? '' : 's'} ${unknown.join(', ')}, which the config does not have`, `add ${unknown.join(', ')} to "pages", or change the brief's Pages: line`)
  }
  const model = config.model
  const roles = ['frankenstein', 'grim-reaper']
  if (model !== undefined && typeof model !== 'string' && (typeof model !== 'object' || !model || Object.entries(model).some(([k, v]) => !roles.includes(k) || typeof v !== 'string'))) {
    problem('model must be one id, or { "frankenstein": "<id>", "grim-reaper": "<id>" }', 'fix "model", or remove it to use each agent\'s own default')
  }
  if (config.liveUrl !== undefined && !/^https?:\/\//.test(String(config.liveUrl))) problem('liveUrl must start with http:// or https://', 'set "liveUrl": "https://<your site>/"')
  if (config.pr !== undefined && (typeof (config.pr.remote ?? '') !== 'string' || typeof (config.pr.picturesBranch ?? '') !== 'string')) problem('pr.remote and pr.picturesBranch must be names', 'set "pr": { "remote": "origin", "picturesBranch": "crew-shots" }')
  if (bad) return null
  const modelText = model === undefined ? 'each agent\'s own model' : typeof model === 'string' ? `model ${model}` : `models ${JSON.stringify(model)}`
  report('ok', `config: main branch ${mainBranch}, ${pages.length} page${pages.length === 1 ? '' : 's'} (${[...names].join(', ')}), ${modelText}`)
  if (!config.liveUrl) report('warning', 'config: no liveUrl. Only zombie.mjs needs it (or run it with --local)', fix('set "liveUrl": "https://<your site>/"'))
  if (!Array.isArray(config.zombie?.steps) || !config.zombie.steps.length) report('warning', 'config: no zombie.steps. Only zombie.mjs needs them', fix('set "zombie": { "steps": [{ "say": "open the page", "goto": "/" }] }'))
  return { mainBranch, ...config }
}

// The agents line.mjs calls, by the names in agents/*.json. kiro-cli finds them by name in ~/.kiro/agents (where Kiro
// Crew installs them) or in <project>/.kiro/agents (line.mjs --agents local). Read from the files, nothing is changed.
function checkAgents(main, report) {
  const source = join(import.meta.dirname, '..', 'agents')
  const wanted = existsSync(source) ? readdirSync(source).filter((f) => f.endsWith('.json')).map((f) => readJson(join(source, f))?.name).filter(Boolean) : []
  const namesIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(join(dir, f))?.name) : [])
  const installed = new Set([...namesIn(join(homedir(), '.kiro/agents')), ...namesIn(join(main, '.kiro/agents'))])
  const absent = wanted.filter((name) => !installed.has(name))
  const fix = 'kirocrew app install <the haunted-crew folder> && kirocrew app enable haunted-crew, or run line.mjs with --agents local'
  if (!wanted.length) report('warning', 'agents: .crew/agents/ is empty, so the agents cannot be checked', 'node <the haunted-crew folder>/bin/haunt.mjs init')
  else if (!absent.length) report('ok', `agents: all ${wanted.length} found (${wanted.join(', ')})`)
  else if (absent.some((name) => ['haunted-frankenstein', 'haunted-grim-reaper'].includes(name))) report('missing', `agents: ${absent.join(', ')} not found in ~/.kiro/agents or .kiro/agents`, fix)
  else report('warning', `agents: ${absent.join(', ')} not found (line.mjs does not call ${absent.length === 1 ? 'it' : 'them'})`, fix)
}

// What a lane does, once: a throwaway worktree of the main branch, the dev server, each page, then the check command.
async function liveCheck(main, config, browser, report) {
  let tree
  const seconds = (from) => `${((Date.now() - from) / 1000).toFixed(1)}s`
  const tail = (text, lines = 8) => text.trim().split('\n').slice(-lines).map((l) => `${' '.repeat(9)}| ${l}`).join('\n')
  try {
    tree = addTempTree(main, config.mainBranch, 'doctor-')
    let started = Date.now()
    let server
    try {
      server = await startServer(config, tree.dir, 'doctor')
      report('ok', `dev server answered ${config.dev.readyPath ?? '/'} in ${seconds(started)} (${config.dev.command})`)
    } catch (error) {
      const [first, ...output] = error.message.split('\n')
      report('missing', `dev server: ${first.replace(tree.dir, '<a worktree of ' + config.mainBranch + '>')}`, 'change "dev.command" (and "readyTimeoutMs" for a slow first start) in .crew/config.json')
      if (output.length) console.log(tail(output.join('\n')))
    }
    if (server) {
      for (const spec of config.pages) {
        started = Date.now()
        const [width, height] = spec.phone ? [390, 844] : (spec.size ?? '1440x900').split('x').map(Number)
        const context = await browser.newContext({ viewport: { width, height }, ...(spec.phone ? { isMobile: true, hasTouch: true } : {}) })
        const page = await context.newPage()
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]))
        try {
          const answer = await page.goto(server.url + spec.path, { waitUntil: 'load', timeout: 60000 })
          const code = answer?.status() ?? 0
          const text = (await page.locator('body').innerText().catch(() => '')).trim()
          if (code >= 400) report('missing', `page ${spec.name} (${spec.path}): HTTP ${code}`, `make ${spec.path} load on ${config.mainBranch}, or change its "path" in .crew/config.json`)
          else if (!text) report('warning', `page ${spec.name} (${spec.path}): HTTP ${code} but the page shows no text after load`)
          else if (errors.length) report('warning', `page ${spec.name} (${spec.path}): HTTP ${code}, ${errors.length} page error${errors.length === 1 ? '' : 's'}: ${errors[0]}`)
          else report('ok', `page ${spec.name} (${spec.path} at ${width}x${height}): HTTP ${code} in ${seconds(started)}`)
        } catch (error) {
          report('missing', `page ${spec.name} (${spec.path}) did not load: ${String(error.message).split('\n')[0]}`, `make ${spec.path} load, or change its "path" in .crew/config.json`)
        } finally {
          await context.close()
        }
      }
      await stopServer(server.child)
    }
    started = Date.now()
    const { code, log } = runCommands(config.check, tree.dir)
    if (code === 0) report('ok', `check passed in ${seconds(started)} (${config.check})`)
    else {
      report('missing', `check failed with exit ${code} on ${config.mainBranch} (${config.check})`, `make it pass on ${config.mainBranch}, or change "check" in .crew/config.json`)
      console.log(tail(log))
    }
  } catch (error) {
    report('missing', `live check: ${error.message.split('\n')[0]}`)
  } finally {
    await stopAllServers()
    removeTempTree(main, tree)
  }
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
