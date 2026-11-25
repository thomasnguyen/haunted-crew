---
inclusion: always
---

# The Haunted Crew: what this repository is

A Kiro Crew app (`app.json` at the root, installed with `kirocrew app install <path>`). It runs a web project's
changes down a small line of monsters, each with a narrow job and a narrower write scope:

request → **Dracula** writes a brief → **Frankenstein** builds it in its own git worktree (a lane) → **shots**
(script) takes the same pages before and after → **the Grim Reaper** reads the pictures and answers PASS or FAIL per
"Done when" line → a FAIL goes back to Frankenstein with the review (at most two rounds) → **the Ferryman** (script,
no model) turns a PASS into a pull request with the pictures → the owner merges. **The Zombie** walks the live site
on a phone-sized screen. **The Raven** answers read-only questions.

The narrow write scope is the point. It is enforced by each agent's `permissions.rules` (deny rules with `exclude`),
which kiro-cli honours even with `--trust-all-tools`; prompts only repeat it.

## Layout of this repository

```
app.json                 Crew manifest
agents/*.json            dracula, frankenstein, grim-reaper, raven, zombie (Ferryman is a script, not an agent)
skills/<name>/SKILL.md   haunted-line (the whole line), brief-writing (with template.md), picture-review
bin/*.mjs                the scripts, Node 22+, no npm dependencies except playwright-core (resolved from the
                         target project's node_modules, then this app's own); see "Scripts"
backend/routes.py        in-gateway routes for the UI page (stdlib + aiohttp only)
ui/                      the dashboard page (React, built to ui/dist/index.mjs, dist is committed)
sample/                  a tiny static web project with one sample brief, so the first run works out of the box
assets/                  icon.png, avatars/*.png (the monsters), diagram.svg
docs/                    run evidence from a real end-to-end run
```

## The target project (the user's repo) after `haunt init`

Everything the crew writes lives under `.crew/` in the target project, which `init` adds to `.git/info/exclude`
(local only, the user's tracked files are never edited):

```
.crew/config.json            dev command, pages to shoot, check command, live URL, zombie steps (see below)
.crew/bin/*.mjs              copies of this app's bin/ scripts (agents call them by these relative paths)
.crew/briefs/<name>.md       one brief per change (Dracula writes only here)
.crew/lanes/<name>/          a git worktree on branch crew/<name> (Frankenstein writes only here)
.crew/evidence/<name>/       before-<page>.png, after-<page>.png, compare-<page>.png, shots.json, check.log,
                             review.md (the Grim Reaper writes only this file), pr.md, pr.json, line.log
.crew/zombie/<stamp>/        the Zombie's walk: step-NN.png, steps.json, run.md, report.md
```

A lane's status is derived from files, never stored by an agent:
`ready` (brief, no lane) → `building` (lane, no commits ahead of main) → `built` (commits ahead, no review newer than
the last commit) → `passed` / `failed` (review.md line 1 is `PASS` or `FAIL`, newer than the last commit) → `pr`
(pr.json has a url) or `pr-preview` (pr.md written by a dry run).

### .crew/config.json

```json
{
  "mainBranch": "main",
  "dev": { "command": "node serve.mjs --port {port}", "readyPath": "/", "readyTimeoutMs": 30000 },
  "check": "npm run build",
  "pages": [
    { "name": "home", "path": "/", "size": "1440x900" },
    { "name": "home-phone", "path": "/", "phone": true }
  ],
  "liveUrl": "http://localhost:4173/",
  "zombie": { "steps": [ { "say": "open the page", "goto": "/" }, { "say": "tap the main button", "click": "[data-testid=cta]" } ] },
  "pr": { "remote": "origin", "picturesBranch": "crew-shots" }
}
```

`{port}` is replaced with a free port. A page may have `steps` run after load, in order: `{ "click": "<css>" }`,
`{ "fill": "<css>", "text": "..." }`, `{ "press": "<key>" }`, `{ "wait": <ms> }`. `phone: true` means 390x844, touch,
device scale 2.

## Scripts (bin/, each with a header comment that lists its usage lines)

- `haunt.mjs init [--project <dir>]`: copy `bin/*.mjs` into `<project>/.crew/bin/`, write `.crew/config.json` from
  a template if missing (never overwrite), add `.crew/` to `.git/info/exclude`, record the project's absolute path
  in `~/.haunted-crew/projects.json` (a JSON array, no duplicates). Prints next steps.
- `haunt.mjs status [--json]`: every brief and lane of the current project with its derived status, verdict,
  acceptance lines with their PASS/FAIL, compare picture paths and PR url. `--json` is what the UI backend reads.
- `haunt.mjs demo <dir>`: copy `sample/` to `<dir>`, `git init`, first commit, `npm install`, then `init` there.
- `lane.mjs <name>` / `--list` / `--remove <name>`: worktree `.crew/lanes/<name>` on branch `crew/<name>` from
  main; links the main checkout's `node_modules` into it when the lane has none. `--remove` refuses uncommitted work.
- `check.mjs <lane>`: run `config.check` inside the lane, save `.crew/evidence/<lane>/check.log`, exit with its code.
- `shots.mjs <lane> [--page <name>]... [--only before|after]`: for each page (the brief's `Pages:` line, else every
  config page) start `dev.command` in a throwaway worktree of the lane's merge base with main ("before") and in the
  lane ("after"), screenshot, stop the server, then draw `compare-<page>.png` (before and after side by side,
  labelled with branch and short sha, the brief's title as caption) with the same headless browser. No image library.
- `line.mjs <brief-name> [--rounds 2] [--model <id>] [--open]`: the whole line for one brief, headless, with
  kiro-cli: make the lane, shots `--only before`, Frankenstein, check, shots, Grim Reaper, and on FAIL back to
  Frankenstein with review.md (up to `--rounds` builds), then the Ferryman (`--dry` unless `--open`). Agent names
  default to the Crew-installed ones (`haunted-crew--frankenstein`, ...), `--agents local` uses
  `<project>/.kiro/agents/`. Appends every step with its time and exit code to `.crew/evidence/<lane>/line.log`.
- `ferryman.mjs [<lane>] [--open] [--dry]`: lanes that passed and have no PR. Default and `--dry` write `pr.md` and
  `pr.html` (body: the brief's title and Done-when lines, the review, the compare pictures). `--open`: push the
  branch, put the pictures on the `crew-shots` branch, `gh pr create` (ready for review), write pr.json.
  Never merges, never force-pushes, never touches main.
- `zombie.mjs [--url <url>] [--local]`: walk `config.zombie.steps` on a 390x844 touch screen against `liveUrl`
  (or a local dev server with `--local`), record a video, a screenshot per step, `steps.json`, `run.md`.
- `schedule.mjs [--apply] [--remove] [--live]`: show or register this project's jobs with `kirocrew cron add`
  (`--project-path`, `--managed-by haunted-crew:<project-dir-name>:<job>`, `--approval-mode auto`): the Ferryman
  (command, no credits), the Grim Reaper on lanes that need review (agent), the Zombie walk (command then agent).
  Jobs are paused after registering unless `--live`.

## Rules for code in this repo

- Node scripts: ESM, `node:` imports, no dependencies but playwright-core, `execFileSync` with argument arrays (no
  shell strings), small functions, a header comment with usage. Run them to check them; there is no test framework.
- Never write outside the target project's `.crew/` from a script, except `~/.haunted-crew/projects.json`, the
  lane's own branch, and (only with `--open`) a push of `crew/<name>` and `crew-shots`.
- Nothing merges itself. Nothing force-pushes. Nothing runs `git reset --hard` or `git add -A` in the main checkout.
- Only invented names and content in samples. No real person, address or company.
- Comments say why, not what. Plain words.
