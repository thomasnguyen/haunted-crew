#!/usr/bin/env node
// Runs the project's check (config.check) inside a lane and keeps the output.
//   node check.mjs <lane>      writes .crew/evidence/<lane>/check.log, exits with the check's own exit code
// The check is a command line run without a shell. Use "a && b" to run two in a row; the first failure stops it.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evidenceDir, fail, laneDir, laneFromArgs, loadConfig, mainRoot, runCommands } from './lib.mjs'

const main = mainRoot()
const name = laneFromArgs(process.argv.slice(2).find((a) => !a.startsWith('--')), main)
if (!name) fail('usage: check.mjs <lane>')
const dir = laneDir(main, name)
if (!existsSync(dir)) fail(`no lane ${name}. Make it with: node .crew/bin/lane.mjs ${name}`)

const { check } = loadConfig(main)
if (!check) fail('config.check is empty. Set it in .crew/config.json (for example "npm run build").')

const { code, log: ran } = runCommands(check, dir)
const log = `# check for lane ${name}, ${new Date().toISOString()}\n# cwd ${dir}\n${ran}`

const out = evidenceDir(main, name)
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'check.log'), log)
process.stdout.write(log)
console.log(`\ncheck ${code === 0 ? 'passed' : 'failed'}: ${join(out, 'check.log')}`)
process.exit(code)
