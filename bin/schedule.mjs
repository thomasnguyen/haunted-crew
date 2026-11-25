#!/usr/bin/env node
// This project's Crew jobs, registered with `kirocrew cron add`.
//   node schedule.mjs                 print the kirocrew commands it would run and which jobs already exist; changes nothing
//   node schedule.mjs --apply         register the jobs that are missing, each paused until you pass --live
//   node schedule.mjs --apply --live  register them running
//   node schedule.mjs --remove        remove this project's jobs (found by their managed-by key), and nothing else
// Jobs, every one keyed haunted-crew:<project folder name>:<job>:
//   ferryman  every 2 h   command  ferryman.mjs --open        opens pull requests for passed lanes (no credits)
//   reaper    every 2 h   agent    haunted-crew--grim-reaper   reviews up to three built lanes
//   line      every 6 h   command  line.mjs --next             runs the line on the first ready brief
//   zombie    daily 9:15  command  zombie.mjs                  walks the live site on a phone (no credits)
// Crew refuses --project-path on a command job, so the command jobs find the project from the script's own path.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { fail, projectRoot } from './lib.mjs'

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const remove = args.includes('--remove')
const live = args.includes('--live')
if (apply && remove) fail('use --apply or --remove, not both')
if (live && !apply) fail('--live goes with --apply')

const main = projectRoot()
const folder = basename(main).replace(/[^A-Za-z0-9._-]/g, '-')
const bin = join(main, '.crew/bin')
const quote = (text) => (/^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`)
const key = (job) => `haunted-crew:${folder}:${job}`

const jobs = [
  {
    job: 'ferryman',
    flags: ['--every', '7200', '--command', `node ${quote(join(bin, 'ferryman.mjs'))} --open`, '--no-persistent-session', '--minimal-context'],
    message: 'Open pull requests for passed lanes (no model).',
  },
  {
    job: 'reaper',
    flags: ['--every', '7200', '--agent', 'haunted-crew--grim-reaper', '--approval-mode', 'auto', '--project-path', main],
    message: 'Review up to three lanes whose status is `built` per `node .crew/bin/haunt.mjs status`. Write only review.md for each.',
  },
  {
    job: 'line',
    flags: ['--every', '21600', '--command', `node ${quote(join(bin, 'line.mjs'))} --next`, '--timeout', '3600', '--timeout-secs', '3700', '--no-persistent-session', '--minimal-context'],
    message: 'Run the whole line on the first brief that is ready (agents and scripts).',
  },
  {
    job: 'zombie',
    flags: ['--cron', '15 9 * * *', '--command', `node ${quote(join(bin, 'zombie.mjs'))}`, '--no-persistent-session', '--minimal-context'],
    message: 'Walk the live site on a phone-sized screen.',
  },
].map((j) => ({ ...j, key: key(j.job), name: `${folder}: ${j.job}`, add: ['cron', 'add', `${folder}: ${j.job}`, j.message, ...j.flags, '--managed-by', key(j.job)] }))

const kirocrew = findKirocrew()
const crew = (...argv) => execFileSync(kirocrew, argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const shown = (argv) => ['kirocrew', ...argv].map(quote).join(' ')
const registered = listRegistered()

if (remove) removeJobs()
else if (apply) applyJobs()
else preview()

function findKirocrew() {
  for (const dir of (process.env.PATH ?? '').split(':')) if (dir && existsSync(join(dir, 'kirocrew'))) return join(dir, 'kirocrew')
  const fallback = join(homedir(), '.local/bin/kirocrew')
  return existsSync(fallback) ? fallback : null
}

// `cron list` has no --json, so the id and the "managed by:" key are read from its two lines per job.
function listRegistered() {
  if (!kirocrew) return null
  const found = new Map()
  let id
  for (const line of crew('cron', 'list').split('\n')) {
    id = line.match(/^\s+\S+\s+([0-9a-f]{8})\s/)?.[1] ?? id
    const owner = line.match(/managed by: (\S+)/)?.[1]
    if (owner && id) found.set(owner, id)
  }
  return found
}

function preview() {
  if (!kirocrew) console.log('kirocrew was not found on PATH or in ~/.local/bin, so these are only the commands:')
  for (const j of jobs) {
    const have = registered?.get(j.key)
    console.log(`\n# ${j.job}: ${have ? `already registered (${have}), --apply leaves it alone` : 'not registered yet'}`)
    if (!have) {
      console.log(shown(j.add))
      console.log(`${shown(['cron', 'pause', '<new job id>'])}   # unless --live`)
    }
  }
  console.log('\nNothing was changed. Register the missing jobs, paused, with: node .crew/bin/schedule.mjs --apply')
}

function applyJobs() {
  if (!kirocrew) fail('kirocrew was not found on PATH or in ~/.local/bin')
  let failed = 0
  for (const j of jobs) {
    if (registered.has(j.key)) {
      console.log(`${j.job}: already registered (${registered.get(j.key)})`)
      continue
    }
    try {
      const id = crew(...j.add).match(/Added job: (\S+)/)?.[1]
      if (!id) throw new Error('kirocrew did not print a job id')
      if (!live) crew('cron', 'pause', id)
      console.log(`${j.job}: added ${id}${live ? ', running' : ', paused'}`)
    } catch (error) {
      failed++
      console.error(`${j.job}: ${String(error.stderr || error.message).trim()}`)
    }
  }
  process.exit(failed ? 1 : 0)
}

function removeJobs() {
  if (!kirocrew) fail('kirocrew was not found on PATH or in ~/.local/bin')
  for (const j of jobs) {
    if (!registered.has(j.key)) console.log(`${j.job}: not registered`)
    else console.log(crew('cron', 'remove', '--managed-by', j.key).trim())
  }
}
