#!/usr/bin/env node
// The Ferryman turns a passed lane into a pull request. No model, no credits. It never merges, closes, force-pushes
// or touches the main branch.
//   node ferryman.mjs [<lane>]           write pr.md and pr.html for every passed lane (same as --dry)
//   node ferryman.mjs [<lane>] --dry     the same, said out loud; nothing leaves this computer
//   node ferryman.mjs [<lane>] --open    push crew/<lane>, put the compare pictures on the pictures branch, open the PR
// A lane is waiting when `haunt.mjs status` calls it passed (or pr-preview, a passed lane that only has a preview).
// Writes .crew/evidence/<lane>/pr.md (the exact body, with picture links), pr.html (the same page with the pictures
// inside it, so Finder can open it) and, with --open, pr.json {url, number, at}.
// --open needs the config.pr.remote remote and a logged-in gh; it checks both before it writes or pushes anything.
// The pictures go to <picturesBranch>:<lane>/compare-<page>.png through a temporary worktree under .crew/tmp, on a
// branch that holds pictures only and is never merged.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evidenceDir, fail, git, gitOk, laneStatuses, loadConfig, projectRoot, readBrief } from './lib.mjs'

// A cron job starts with a bare PATH, and gh lives in Homebrew's folder on most Macs.
process.env.PATH = `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH ?? ''}`

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const open = args.includes('--open') && !dry
const only = args.find((a) => !a.startsWith('--'))
const main = projectRoot()
const config = loadConfig(main)
const remote = config.pr?.remote ?? 'origin'
const picturesBranch = config.pr?.picturesBranch ?? 'crew-shots'

const all = laneStatuses(main)
const waiting = all.filter((l) => ['passed', 'pr-preview'].includes(l.status))
if (only) {
  const lane = all.find((l) => l.name === only)
  if (!lane) fail(`no brief or lane named ${only}`)
  if (!waiting.includes(lane)) fail(`lane ${only} is ${lane.status}${lane.pr ? ` (${lane.pr})` : ''}, not passed. Only a passed lane gets a pull request.`)
}
const todo = waiting.filter((l) => !only || l.name === only)
if (!todo.length) {
  console.log('ferryman: no passed lane is waiting for a pull request')
  process.exit(0)
}

const target = open ? preflight() : null
let failed = 0
for (const lane of todo) {
  try {
    ferry(lane)
  } catch (error) {
    failed++
    console.error(`ferryman: ${lane.name}: ${error.message}`)
  }
}
process.exit(failed ? 1 : 0)

// Everything --open needs is checked here, so a refusal leaves no trace.
function preflight() {
  const url = gitOk(main, 'remote', 'get-url', remote)
  if (!url) fail(`--open needs the remote "${remote}" (config.pr.remote) and this project has none by that name. Nothing was changed.`)
  const github = url.match(/github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/)
  if (!github) fail(`the remote ${remote} is ${url}, which is not a github.com repository. Nothing was changed.`)
  try {
    execFileSync('gh', ['auth', 'status'], { stdio: 'ignore' })
  } catch {
    fail('--open needs the gh command, logged in (gh auth status fails here). Nothing was changed.')
  }
  return { repo: `${github[1]}/${github[2]}` }
}

function ferry(lane) {
  const brief = readBrief(main, lane.name)
  const evidence = evidenceDir(main, lane.name)
  const review = readReview(evidence)
  // pages in the order the brief or config lists them, not the alphabet
  const order = brief?.pages.length ? brief.pages : (config.pages ?? []).map((p) => p.name)
  const rank = (p) => (order.includes(p.name) ? order.indexOf(p.name) : order.length)
  const pictures = lane.compares.map((file) => ({ name: file.replace(/^.*compare-(.+)\.png$/, '$1'), file })).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
  const title = (brief?.heading ?? lane.name).slice(0, 200)
  const model = { title, lane, review, pictures, done: brief?.done ?? [] }

  if (open) {
    const urls = publishPictures(lane, pictures)
    writeFileSync(join(evidence, 'pr.md'), markdown(model, (p) => urls[p.name]))
    writeFileSync(join(evidence, 'pr.html'), html(model))
    const url = createPullRequest(lane, title, readFileSync(join(evidence, 'pr.md'), 'utf8').split('\n').slice(2).join('\n'))
    writeFileSync(join(evidence, 'pr.json'), JSON.stringify({ url, number: Number(url.match(/\/pull\/(\d+)/)?.[1] ?? 0), at: new Date().toISOString() }, null, 2) + '\n')
    console.log(`${lane.name}: pull request ${url}`)
  } else {
    writeFileSync(join(evidence, 'pr.md'), markdown(model, (p) => `compare-${p.name}.png`))
    writeFileSync(join(evidence, 'pr.html'), html(model))
    console.log(`${lane.name}: preview only, nothing was published\n  ${join(evidence, 'pr.md')}\n  ${join(evidence, 'pr.html')}`)
  }
}

// review.md as lines: the verdict, one result per Done-when line, and the "Not checked" note.
function readReview(evidence) {
  const file = join(evidence, 'review.md')
  const lines = (existsSync(file) ? readFileSync(file, 'utf8') : '').split('\n').map((l) => l.trim()).filter(Boolean)
  return { verdict: lines[0] ?? 'no review', lines: lines.slice(1) }
}

// pr.md starts with "# <title>" and a blank line; the rest is the body GitHub shows.
function markdown({ title, review, pictures, done }, linkOf) {
  return [
    `# ${title}`,
    '',
    'Opened by the Ferryman of The Haunted Crew. Built by Frankenstein, reviewed by the Grim Reaper. The owner merges.',
    '',
    '## Done when',
    '',
    ...done.map((line) => `- ${line}`),
    '',
    `## Review: ${review.verdict}`,
    '',
    ...review.lines.map((line) => `- ${line}`),
    '',
    '## Before and after',
    '',
    ...(pictures.length ? pictures.flatMap((p) => [`**${p.name}**`, '', `![${p.name}](${linkOf(p)})`, '']) : ['No compare pictures were found.', '']),
  ].join('\n')
}

function html({ title, review, pictures, done }) {
  const esc = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const data = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`
  return `<!doctype html>
<meta charset="utf-8">
<title>${esc(title)}</title>
<body style="font:16px/1.5 system-ui;max-width:1100px;margin:32px auto;padding:0 16px;background:#1c0f1a;color:#ffe3cf">
<p style="color:#b9a0a8">Preview of the pull request. Nothing was published.</p>
<h1>${esc(title)}</h1>
<h2>Done when</h2>
<ul>${done.map((line) => `<li>${esc(line)}</li>`).join('\n')}</ul>
<h2>Review: ${esc(review.verdict)}</h2>
<ul>${review.lines.map((line) => `<li>${esc(line)}</li>`).join('\n')}</ul>
<h2>Before and after</h2>
${pictures.map((p) => `<h3>${esc(p.name)}</h3><img alt="${esc(p.name)}" src="${data(p.file)}" style="max-width:100%;border-radius:8px">`).join('\n')}
</body>
`
}

// Pushes crew/<lane> and its pictures. Returns the picture links keyed by page name.
function publishPictures(lane, pictures) {
  const mainBranch = config.mainBranch
  // A lane cut from commits GitHub has not seen would carry them all into its pull request.
  git(main, 'fetch', '--quiet', remote, mainBranch)
  const base = git(main, 'merge-base', mainBranch, lane.branch)
  if (gitOk(main, 'merge-base', '--is-ancestor', base, `${remote}/${mainBranch}`) === null) {
    throw new Error(`${lane.branch} starts from commits that ${remote}/${mainBranch} does not have yet. Push ${mainBranch} first.`)
  }
  git(main, 'push', remote, lane.branch)

  const dir = join(main, '.crew/tmp', `pictures-${lane.name}`)
  mkdirSync(join(main, '.crew/tmp'), { recursive: true })
  rmSync(dir, { recursive: true, force: true })
  git(main, 'worktree', 'prune')
  try {
    if (gitOk(main, 'ls-remote', '--exit-code', '--heads', remote, picturesBranch) !== null) {
      git(main, 'fetch', '--quiet', remote, picturesBranch)
      git(main, 'worktree', 'add', '-B', picturesBranch, dir, 'FETCH_HEAD')
    } else if (gitOk(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${picturesBranch}`) !== null) {
      git(main, 'worktree', 'add', dir, picturesBranch)
    } else {
      git(main, 'worktree', 'add', '--orphan', '-b', picturesBranch, dir)
    }
    mkdirSync(join(dir, lane.name), { recursive: true })
    for (const p of pictures) copyFileSync(p.file, join(dir, lane.name, `compare-${p.name}.png`))
    git(dir, 'add', '--', lane.name)
    if (gitOk(dir, 'diff', '--cached', '--quiet') === null) {
      git(dir, 'commit', '-m', `Before and after pictures for crew/${lane.name}`)
    }
    git(dir, 'push', remote, `HEAD:refs/heads/${picturesBranch}`)
  } finally {
    gitOk(main, 'worktree', 'remove', '--force', dir)
    rmSync(dir, { recursive: true, force: true })
    gitOk(main, 'worktree', 'prune')
  }
  return Object.fromEntries(pictures.map((p) => [p.name, `https://github.com/${target.repo}/raw/${picturesBranch}/${lane.name}/compare-${p.name}.png`]))
}

// Ready for review, not a draft. The body goes in on stdin so no file is left behind.
function createPullRequest(lane, title, body) {
  const out = execFileSync(
    'gh',
    ['pr', 'create', '--repo', target.repo, '--base', config.mainBranch, '--head', lane.branch, '--title', title, '--body-file', '-'],
    { cwd: main, input: body, encoding: 'utf8' },
  )
  const url = out.trim().split('\n').pop()
  if (!/^https:\/\/.+\/pull\/\d+/.test(url)) throw new Error(`gh did not print a pull request address: ${out.trim()}`)
  return url
}
