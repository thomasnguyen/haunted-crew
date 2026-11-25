#!/usr/bin/env node
// A lane is a git worktree of the project at .crew/lanes/<name> on branch crew/<name>, so each change gets its own
// checkout and nothing else is disturbed.
//   node lane.mjs <name>            make the lane from the main branch (reuses branch crew/<name> if it exists)
//   node lane.mjs --list            every lane with its branch, head and commits ahead of main
//   node lane.mjs --remove <name>   remove the lane's folder; refused while it holds uncommitted work
// A new lane links the main checkout's node_modules into itself when it has none. The branch stays after --remove.
import { appendFileSync, existsSync, lstatSync, mkdirSync, symlinkSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { assertLaneName, fail, git, gitOk, laneDir, listLanes, loadConfig, mainRoot } from './lib.mjs'

const args = process.argv.slice(2)
const remove = args.includes('--remove')
const name = args.find((a) => !a.startsWith('--'))
const main = mainRoot()
const { mainBranch } = loadConfig(main, { required: false })

if (args.includes('--list')) {
  list()
} else if (remove) {
  removeLane(name)
} else if (name) {
  makeLane(name)
} else {
  fail('usage: lane.mjs <name> | --list | --remove <name>')
}

function list() {
  const lanes = listLanes(main)
  if (!lanes.length) return console.log('no lanes')
  for (const lane of lanes) {
    const ahead = gitOk(main, 'rev-list', '--count', `${mainBranch}..${lane.branch}`) ?? '?'
    console.log(`${lane.name}  ${lane.branch}  ${gitOk(lane.dir, 'rev-parse', '--short', 'HEAD')}  ${ahead} ahead of ${mainBranch}  ${lane.dir}`)
  }
}

function makeLane(laneName) {
  assertLaneName(laneName)
  const dir = laneDir(main, laneName)
  const branch = `crew/${laneName}`
  if (existsSync(dir)) fail(`${dir} already exists`)
  if (!gitOk(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${mainBranch}`)) {
    fail(`the main branch "${mainBranch}" does not exist here. Set mainBranch in .crew/config.json.`)
  }
  mkdirSync(join(main, '.crew/lanes'), { recursive: true })
  const branchExists = gitOk(main, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`) !== null
  try {
    git(main, 'worktree', 'add', ...(branchExists ? [dir, branch] : ['-b', branch, dir, mainBranch]))
  } catch (error) {
    fail(error.message)
  }
  linkModules(dir)
  console.log(`lane ${laneName}: ${dir} on ${branch}${branchExists ? ' (branch already existed)' : ` from ${mainBranch}`}`)
}

// Frameworks read node_modules next to the code, so the lane borrows the main checkout's instead of installing again.
function linkModules(dir) {
  const source = join(main, 'node_modules')
  const at = join(dir, 'node_modules')
  if (!existsSync(source) || existsSync(at)) return
  symlinkSync(source, at)
  // A pattern like "node_modules/" ignores folders but not a symlink, so git would see the link as new work and
  // refuse to remove the lane. This is the local-only exclude file, never a tracked file.
  if (gitOk(dir, 'check-ignore', '-q', 'node_modules') === null) {
    const exclude = gitOk(main, 'rev-parse', '--path-format=absolute', '--git-path', 'info/exclude')
    mkdirSync(join(exclude, '..'), { recursive: true })
    appendFileSync(exclude, '/node_modules\n')
  }
}

function removeLane(laneName) {
  assertLaneName(laneName)
  const dir = laneDir(main, laneName)
  if (!listLanes(main).some((l) => l.name === laneName)) fail(`no lane named ${laneName}`)
  const dirty = git(dir, 'status', '--porcelain')
  if (dirty) fail(`lane ${laneName} has uncommitted work, so it was kept:\n${dirty}\nCommit or discard it first.`)
  // Unlink the borrowed node_modules first so removing the folder can never reach into the main checkout.
  const link = join(dir, 'node_modules')
  if (existsSync(link) && lstatSync(link).isSymbolicLink()) unlinkSync(link)
  try {
    git(main, 'worktree', 'remove', dir)
  } catch (error) {
    if (!existsSync(link) && existsSync(dir) && existsSync(join(main, 'node_modules'))) symlinkSync(join(main, 'node_modules'), link)
    fail(error.message)
  }
  console.log(`lane ${laneName} removed. Branch crew/${laneName} is kept; delete it once merged.`)
}
