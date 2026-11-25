---
name: haunted-line
description: The whole Haunted Crew line, who does what, which files each step writes, and the safety rules. Load it when you need to know where a change is in the line or which command moves it on.
triggers: haunted crew, the line, lane, brief status, pull request, ferryman, haunt, crew status
---

# The Haunted Line

A request goes down a line of monsters. Each has a narrow job and a narrow write scope, enforced by its `permissions.rules`.

## In order

| Step | Who | Writes | Costs credits |
|---|---|---|---|
| 1. Brief | **Dracula** (agent) | `.crew/briefs/<name>.md` | yes |
| 2. Lane | `lane.mjs <name>` (script) | worktree `.crew/lanes/<name>/` on branch `crew/<name>` | no |
| 3. Before pictures | `shots.mjs <name> --only before` | `.crew/evidence/<name>/before-<page>.png` | no |
| 4. Build | **Frankenstein** (agent) | files and commits inside the lane | yes |
| 5. Check | `check.mjs <name>` | `.crew/evidence/<name>/check.log` | no |
| 6. After pictures | `shots.mjs <name>` | `after-<page>.png`, `compare-<page>.png`, `shots.json` | no |
| 7. Review | **Grim Reaper** (agent) | `.crew/evidence/<name>/review.md` | yes |
| 8. Retry | on FAIL, Frankenstein gets `review.md` and fixes only the FAIL lines, at most two build rounds | | yes |
| 9. Pull request | `ferryman.mjs` (script, no model) | `pr.md`, `pr.html`, and with `--open` `pr.json` | no |
| 10. Merge | the owner | | |

Also: **the Zombie** (agent) walks the live site on a 390x844 touch screen and writes `.crew/zombie/<stamp>/report.md`. **The Raven** (agent, read-only) answers one narrow question about the repository.

## Statuses (derived from files, never stored)

- `ready`: a brief, no lane.
- `building`: a lane with no commits ahead of main.
- `built`: commits ahead, and no review newer than the last commit.
- `passed` / `failed`: `review.md` line 1 is `PASS` or `FAIL` and is newer than the last commit.
- `pr`: `pr.json` has a url. `pr-preview`: `pr.md` written by a dry run.

## Commands (run from the project root)

- `node .crew/bin/haunt.mjs init [--project <dir>]`: set up `.crew/` in a project.
- `node .crew/bin/haunt.mjs status [--json]`: every brief and lane, status, verdict, acceptance lines, compare pictures, PR url.
- `node <app>/bin/haunt.mjs demo <dir>`: copy the sample project to `<dir>` and init it.
- `node .crew/bin/lane.mjs <name>` | `--list` | `--remove <name>`: manage lanes. `--remove` refuses uncommitted work.
- `node .crew/bin/check.mjs <lane>`: run `config.check` in the lane, exit with its code.
- `node .crew/bin/shots.mjs <lane> [--page <name>]... [--only before|after]`: before/after/compare pictures.
- `node .crew/bin/line.mjs <brief-name> [--rounds 2] [--model <id>] [--open]`: the whole line for one brief. Writes `.crew/evidence/<name>/line.log`.
- `node .crew/bin/ferryman.mjs [<lane>] [--open] [--dry]`: pull request body for passed lanes. `--open` pushes and opens the PR.
- `node .crew/bin/zombie.mjs [--url <url>] [--local]`: the phone walk.
- `node .crew/bin/schedule.mjs [--apply] [--remove] [--live]`: show or register this project's Crew jobs. Jobs are paused unless `--live`.

## Safety rules

- Builders work only in lanes, never in the main checkout.
- The reviewer cannot write code. Its only file is `review.md`.
- Each agent writes only its own scope. Do not try to widen it.
- Nothing merges itself. The Ferryman never merges, never force-pushes and never touches main.
- Nobody runs `git reset --hard` or `git add -A` in the main checkout.
- Everything the crew writes lives under `.crew/`, which is excluded from git locally.

## Cost

Agents (Dracula, Frankenstein, the Grim Reaper, the Zombie, the Raven) use credits. Every script (`lane`, `check`, `shots`, `ferryman`, `zombie`, `haunt`, `schedule`) uses none. `line.mjs` runs scripts plus the Frankenstein and Grim Reaper agents.
