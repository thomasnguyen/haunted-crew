#!/usr/bin/env node
// Runs the project's check (config.check) inside a lane and keeps the output.
//   node check.mjs <lane>      writes .crew/evidence/<lane>/check.log, exits with the check's own exit code
// The check is a command line run without a shell. Use "a && b" to run two in a row; the first failure stops it.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evidenceDir, fail, laneDir, laneFromArgs, loadConfig, mainRoot, splitCommands } from './lib.mjs'

const main = mainRoot()
const name = laneFromArgs(process.argv.slice(2).find((a) => !a.startsWith('--')), main)
if (!name) fail('usage: check.mjs <lane>')
const dir = laneDir(main, name)
if (!existsSync(dir)) fail(`no lane ${name}. Make it with: node .crew/bin/lane.mjs ${name}`)

const { check } = loadConfig(main)
if (!check) fail('config.check is empty. Set it in .crew/config.json (for example "npm run build").')

let log = `# check for lane ${name}, ${new Date().toISOString()}\n# cwd ${dir}\n`
let code = 0
for (const [command, ...rest] of splitCommands(check)) {
  log += `\n$ ${[command, ...rest].join(' ')}\n`
  const run = spawnSync(command, rest, { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  log += `${run.stdout ?? ''}${run.stderr ?? ''}`
  if (run.error) log += `could not run ${command}: ${run.error.message}\n`
  code = run.status ?? 127
  log += `exit ${code}\n`
  if (code !== 0) break
}

const out = evidenceDir(main, name)
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'check.log'), log)
process.stdout.write(log)
console.log(`\ncheck ${code === 0 ? 'passed' : 'failed'}: ${join(out, 'check.log')}`)
process.exit(code)
