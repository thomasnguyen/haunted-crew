#!/usr/bin/env node
// The whole line for one brief, headless: lane, before pictures, Frankenstein, check, after pictures, the Grim Reaper,
// and on FAIL back to Frankenstein with the review, then the Ferryman. Frankenstein and the Grim Reaper are kiro-cli
// agents and cost credits; every other step is a script.
//   node line.mjs <brief> [--rounds 2] [--model <id>] [--open] [--agents crew|local]
//   node line.mjs --next [same options]     the first brief whose status is ready (nothing to do is not an error)
//   node line.mjs --help
// --rounds is how many times Frankenstein may build (default 2). --rounds 0 is a rehearsal: lane, before pictures,
//   check and after pictures, with no kiro-cli call, to see that the scripts and the project work.
// --open lets the Ferryman open a pull request; without it the Ferryman only writes the preview (pr.md, pr.html).
// Both modes call the agents by their names in agents/*.json: haunted-frankenstein, haunted-grim-reaper, ...
//   --agents crew (default) uses the copies Kiro Crew installed from this app.
//   --agents local copies this app's agents/*.json to <project>/.kiro/agents/haunted-<name>.json (kept out of git
//   through .git/info/exclude) and uses those, so a project copy wins over the global one with the same name.
// kiro-cli is $KIRO_CLI, else kiro-cli on PATH, else ~/.local/bin/kiro-cli. One agent call may take 25 minutes at most.
// The model of each call: --model, else "model" in .crew/config.json (one id for both, or
// { "frankenstein": "<id>", "grim-reaper": "<id>" }), else none is passed and the agent uses the model in its agents/*.json.
// Before each Grim Reaper call the lane's diff against main is saved as .crew/evidence/<lane>/diff.patch (and the changed
// file names as files.txt), because the Reaper's shell may not run git; it reads the files instead.
// A lane that already has a review.md starting with FAIL is not built again: round 1 sends Frankenstein the same "fix only
// the FAIL lines" instruction later rounds get. Before pictures that already exist for every page are not shot again.
// Every step is appended to .crew/evidence/<lane>/line.log with its time, command and exit code. The agents' own
// output is kept in frankenstein-<round>.log and reaper-<round>.log next to it.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { assertLaneName, evidenceDir, fail, findKiroCli, git, laneDir, laneStatuses, listLanes, loadConfig, projectRoot, readBrief } from './lib.mjs'

const USAGE = `usage: node .crew/bin/line.mjs <brief> [--rounds 2] [--model <id>] [--open] [--agents crew|local]
       node .crew/bin/line.mjs --next [--rounds 2] [--model <id>] [--open] [--agents crew|local]
  <brief>     the name of a brief in .crew/briefs/ (see: node .crew/bin/haunt.mjs status)
  --next      the first brief whose status is ready
  --rounds N  how many times Frankenstein may build, default 2. 0 is a rehearsal with no agents.
  --model ID  the model both agents use (kiro-cli --model); wins over "model" in .crew/config.json
  --open      let the Ferryman open a pull request (default: preview files only)
  --agents    crew: the agents Kiro Crew installed (default, named haunted-<name>). local: copies of this app's agents in <project>/.kiro/agents/, same names`

const AGENT_TIMEOUT_MS = 25 * 60 * 1000
const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE)
  process.exit(0)
}
const valueOf = (flag, fallback) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback)
const withValue = ['--rounds', '--model', '--agents']
const positional = args.filter((a, i) => !a.startsWith('--') && !withValue.includes(args[i - 1]))
const next = args.includes('--next')
if (positional.length > 1 || (!next && !positional.length) || (next && positional.length)) fail(`give one brief name, or --next\n${USAGE}`)
for (const flag of withValue) if (args.includes(flag) && (!valueOf(flag) || valueOf(flag).startsWith('--'))) fail(`${flag} needs a value\n${USAGE}`)
const rounds = Number(valueOf('--rounds', '2'))
if (!Number.isInteger(rounds) || rounds < 0) fail(`--rounds takes a whole number, 0 or more\n${USAGE}`)
const agentsMode = valueOf('--agents', 'crew')
if (!['crew', 'local'].includes(agentsMode)) fail(`--agents takes crew or local\n${USAGE}`)
const model = valueOf('--model')
const open = args.includes('--open')

const main = projectRoot()
const name = next ? laneStatuses(main).find((l) => l.status === 'ready')?.name : positional[0]
if (!name) {
  console.log('line: no brief is ready')
  process.exit(0)
}
assertLaneName(name)
if (!readBrief(main, name)) fail(`no brief .crew/briefs/${name}.md. Ask Dracula to write one.`)
const evidence = evidenceDir(main, name)
mkdirSync(evidence, { recursive: true })
const logFile = join(evidence, 'line.log')
const say = (text) => console.log(`line: ${text}`)
const models = Object.fromEntries(['frankenstein', 'grim-reaper'].map((who) => [who, modelOf(who)]))
const modelLine = `models: ${Object.entries(models).map(([who, m]) => `${who} ${m.id ?? 'agent default'} (${m.from})`).join(', ')}${rounds === 0 ? ', not called in a rehearsal' : ''}`
say(modelLine)
record(modelLine, 0)

if (agentsMode === 'local' && rounds > 0) copyLocalAgents()

const script = (file, ...argv) => {
  const path = join(import.meta.dirname, file)
  return run(['node', relative(main, path), ...argv], process.execPath, [path, ...argv])
}

// a. the lane. A lane that already has a FAIL review (the scheduled Grim Reaper may have written it) is fixed, not rebuilt.
const laneExisted = listLanes(main).some((l) => l.name === name)
const resuming = rounds > 0 && laneExisted && reviewSaysFail()
if (laneExisted) record(`lane ${name} exists, kept`, 0)
else if (script('lane.mjs', name).code !== 0) stop('could not make the lane')
if (resuming) {
  record('resuming from a FAIL review', 0)
  say('resuming from a FAIL review')
}
// b. before pictures, from main, before anything is built. Kept when every page already has one.
if (beforePicturesExist()) record('before pictures exist for every page, shots --only before skipped', 0)
else if (script('shots.mjs', name, '--only', 'before').code !== 0) stop('could not take the before pictures')

let used = 0
let failedStep = false
let ferryFailed = false
let verdict = rounds === 0 ? 'not judged (rehearsal, --rounds 0)' : 'FAIL'
for (let round = 1; round <= Math.max(rounds, 1); round++) {
  failedStep = false
  if (rounds > 0) {
    used = round
    // c. Frankenstein builds, or fixes the FAIL lines of the last review
    const retry = round > 1 || resuming ? ` The Grim Reaper failed this build. Fix only the FAIL lines in .crew/evidence/${name}/review.md.` : ''
    const built = agent('frankenstein', `frankenstein-${round}.log`, `Build brief .crew/briefs/${name}.md in lane .crew/lanes/${name}.${retry}`)
    if (built.code !== 0) stop(`Frankenstein did not finish (see ${join(evidence, `frankenstein-${round}.log`)})`)
  }
  // d. the check and e. the after pictures run even when the check fails: the Grim Reaper reads both
  if (script('check.mjs', name).code !== 0) failedStep = true
  if (script('shots.mjs', name).code !== 0) failedStep = true
  if (rounds === 0) break
  // f. the Grim Reaper
  saveDiff()
  const started = Date.now()
  agent('grim-reaper', `reaper-${round}.log`, `Review lane ${name} against .crew/briefs/${name}.md. Read .crew/evidence/${name}/diff.patch first: it is the whole change. .crew/evidence/${name}/files.txt lists the changed files. Look at every .crew/evidence/${name}/compare-*.png. Write .crew/evidence/${name}/review.md.`)
  verdict = readVerdict(started, round)
  say(`round ${round}: ${verdict}`)
  if (verdict === 'PASS') break
}

// g. the Ferryman, or the review of a build that never passed
let prLine = rounds === 0 ? 'none (rehearsal)' : 'none (the lane did not pass)'
if (verdict === 'PASS') {
  const ferry = script('ferryman.mjs', name, open ? '--open' : '--dry')
  ferryFailed = ferry.code !== 0
  const pr = readJson(join(evidence, 'pr.json'))?.url
  prLine = pr ?? (existsSync(join(evidence, 'pr.md')) ? `preview ${join(evidence, 'pr.md')}` : 'none (the Ferryman wrote nothing)')
} else if (rounds > 0) {
  console.log(`\n${readFileSync(join(evidence, 'review.md'), 'utf8').trim()}\n`)
}

const pictures = readdirSync(evidence).filter((f) => /^compare-.+\.png$/.test(f)).sort()
console.log(`lane      ${name} (branch crew/${name})`)
console.log(`rounds    ${used} of ${rounds} build${rounds === 1 ? '' : 's'} used`)
console.log(`verdict   ${verdict}`)
console.log(`pictures  ${pictures.length ? `${pictures.length} in ${evidence}: ${pictures.join(', ')}` : 'none'}`)
console.log(`result    ${prLine}`)
process.exit(rounds === 0 ? (failedStep ? 1 : 0) : verdict === 'PASS' && !ferryFailed ? 0 : 1)

// One step: run it in the main checkout, log it, show the end of its output when a script failed.
// `shown` is how the command is written in the log; `command` and `argv` are what really runs.
function run(shown, command, argv, { output, timeout } = {}, note = '') {
  const started = Date.now()
  const result = spawnSync(command, argv, { cwd: main, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...(timeout ? { timeout } : {}) })
  const text = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `could not run ${command}: ${result.error.message}\n` : ''}`
  const code = result.status ?? 1
  if (output) writeFileSync(output, text)
  record(shown.join(' '), code, started, `${result.signal ? `, ${result.signal}` : ''}${note}`)
  if (code !== 0) {
    say(`${shown[0] === 'node' ? shown[1] : shown[0]} exited ${code}`)
    if (!output) process.stdout.write(text.split('\n').slice(-16).join('\n'))
  }
  return { code, text }
}

// The diff is main...HEAD (what the lane added since it left main), not main..HEAD, so later commits on main do not show up.
function saveDiff() {
  const started = Date.now()
  const { mainBranch } = loadConfig(main)
  const lane = laneDir(main, name)
  let code = 0
  try {
    writeFileSync(join(evidence, 'diff.patch'), git(lane, 'diff', `${mainBranch}...HEAD`) + '\n')
    writeFileSync(join(evidence, 'files.txt'), git(lane, 'diff', '--name-only', `${mainBranch}...HEAD`) + '\n')
  } catch (error) {
    code = 1
    say(error.message)
  }
  record(`git -C ${relative(main, lane)} diff ${mainBranch}...HEAD > diff.patch, files.txt`, code, started)
}

// Line 1 of review.md is the verdict; this reads an existing one without caring how old it is.
function reviewSaysFail() {
  const file = join(evidence, 'review.md')
  return existsSync(file) && readFileSync(file, 'utf8').split('\n')[0].trim() === 'FAIL'
}

// The same page list shots.mjs uses: the brief's Pages: line, else every config page.
function beforePicturesExist() {
  const briefPages = readBrief(main, name).pages
  const wanted = briefPages.length ? briefPages : (loadConfig(main).pages ?? []).map((p) => p.name)
  return wanted.length > 0 && wanted.every((page) => existsSync(join(evidence, `before-${page}.png`)))
}

function record(shown, code, started = Date.now(), note = '') {
  appendFileSync(logFile, `${new Date(started).toISOString()}  ${shown}  exit ${code}  ${((Date.now() - started) / 1000).toFixed(1)}s${note}\n`)
}

function stop(reason) {
  console.error(`line: ${reason}. The steps so far are in ${logFile}`)
  process.exit(1)
}

// kiro-cli chat, one prompt, no questions asked back. The agent's write scope comes from its permissions.rules.
function agent(who, logName, prompt) {
  const cli = findKiroCli()
  const { id, from } = models[who]
  const argv = ['chat', '--no-interactive', '--trust-all-tools', '--agent', `haunted-${who}`, ...(id ? ['--model', id] : []), prompt]
  const shown = ['kiro-cli', ...argv.slice(0, -1), JSON.stringify(prompt.length > 70 ? `${prompt.slice(0, 70)}...` : prompt)]
  say(`${who}, ${logName.replace('.log', '')}, model ${id ?? 'agent default'} (${from})`)
  return run(shown, cli, argv, { output: join(evidence, logName), timeout: AGENT_TIMEOUT_MS }, `, model ${id ?? 'agent default'} (${from})`)
}

// The id passed to kiro-cli, or none; `from` says where the choice came from, for the log.
function modelOf(who) {
  if (model) return { id: model, from: '--model' }
  const set = loadConfig(main).model
  const id = typeof set === 'string' ? set : set?.[who]
  if (id) return { id, from: 'config.json' }
  const own = readJson(join(import.meta.dirname, '..', 'agents', `${who}.json`))?.model
  return { id: null, from: own ? `agents/${who}.json says ${own}` : 'kiro-cli default' }
}

// review.md line 1 is the verdict. A review written before this reaper call began is an old one, so it does not count.
function readVerdict(started, round) {
  const file = join(evidence, 'review.md')
  if (!existsSync(file) || statSync(file).mtimeMs < started) {
    writeFileSync(file, `FAIL\nFAIL - no review written - the Grim Reaper left no new review.md in round ${round} (see reaper-${round}.log)\n`)
    return 'FAIL'
  }
  return readFileSync(file, 'utf8').split('\n')[0].trim() === 'PASS' ? 'PASS' : 'FAIL'
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

// Local agents keep the names in agents/*.json (haunted-<name>), so a project copy replaces the Crew-installed one.
function copyLocalAgents() {
  const source = join(import.meta.dirname, '..', 'agents')
  if (!existsSync(source)) fail(`${source} not found, so there are no agents to copy. Run: node <this app>/bin/haunt.mjs init --project ${main}`)
  const target = join(main, '.kiro/agents')
  mkdirSync(target, { recursive: true })
  for (const file of readdirSync(source).filter((f) => f.endsWith('.json'))) {
    const definition = JSON.parse(readFileSync(join(source, file), 'utf8'))
    const local = definition.name ?? `haunted-${file.slice(0, -5)}`
    writeFileSync(join(target, `${local}.json`), JSON.stringify({ ...definition, name: local }, null, 2) + '\n')
  }
  const exclude = git(main, 'rev-parse', '--path-format=absolute', '--git-path', 'info/exclude')
  const rule = '/.kiro/agents/haunted-*.json'
  const lines = existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''
  if (!lines.split('\n').includes(rule)) appendFileSync(exclude, `${lines && !lines.endsWith('\n') ? '\n' : ''}${rule}\n`)
}
