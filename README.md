<h1 align="center"><img src="docs/readme/banner.png" alt="The Haunted Crew: Dracula, Frankenstein, the Grim Reaper, the Zombie and the Raven, the five monsters of a Kiro Crew app" width="880"></h1>

<p align="center">
  <a href="https://kiroween.devpost.com/"><img src="https://img.shields.io/badge/%F0%9F%8E%83%20Kiroween-2026-ff8a3d?style=for-the-badge&labelColor=2a1526" alt="Kiroween 2026"></a>
  <a href="#how-this-was-built"><img src="https://img.shields.io/badge/%F0%9F%91%BB%20Built%20with-Kiro-cfbaff?style=for-the-badge&labelColor=2a1526" alt="Built with Kiro"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-ffc93f?style=for-the-badge&labelColor=2a1526" alt="License: MIT"></a>
  <a href="app.json"><img src="https://img.shields.io/badge/Kiro%20Crew-app-e2612a?style=for-the-badge&labelColor=2a1526" alt="Kiro Crew app"></a>
</p>

**The Grim Reaper reviews every change before it becomes a pull request.**

The Haunted Crew is a Kiro Crew app for web projects. Dracula writes the brief, Frankenstein builds it in its own git worktree, the Grim Reaper judges before-and-after pictures, the Ferryman opens the pull request, and you merge.

![One real change going down the line: the request, Dracula's brief, Frankenstein's build, the before and after pictures, the Grim Reaper's PASS and the pull request](docs/readme/line.avif)

**Where it comes from.** [PartySim](https://github.com/thomasnguyen/partysim) ([partysim.app](https://partysim.app)), the owner's Kiroween 2026 entry, ran a Kiro Crew of eight monster Bots on a schedule. That Crew opened 103 of PartySim's 104 pull requests. Frankenstein built 83 of them, and each one carries the Grim Reaper's PASS review. The Haunted Crew packages that line as five agents and nine scripts that any web project can install. Kiro CLI wrote it on 25 November 2026, after PartySim's pull requests. The story is in a short post: [The Grim Reaper reviews my pull requests](https://dev.to/turbothomasnguyen/the-grim-reaper-reviews-my-pull-requests-hg).

[Try it](#try-it-in-two-minutes) · [A real run](#a-real-run) · [Safety rules](#safety-rules) · [Set it up](#set-it-up-on-your-project) · [What it does not do](#what-it-does-not-do)

## Meet the crew

Each agent has a short list of shell commands and one place it may write. The host enforces both (see [Safety rules](#safety-rules)).

<table>
  <tr>
    <td align="center" valign="top" width="20%"><img src="assets/avatars/dracula.png" width="96" alt="Dracula, a clay-toy vampire holding a quill and a notepad"><br><b>Dracula</b><br>Turns one request into one brief with Done-when lines.<br><sub>writes <code>.crew/briefs/</code></sub></td>
    <td align="center" valign="top" width="20%"><img src="assets/avatars/frankenstein.png" width="96" alt="Frankenstein's monster, a clay toy in overalls with a pencil behind his ear"><br><b>Frankenstein</b><br>Builds one brief inside its lane and commits there.<br><sub>writes <code>.crew/lanes/</code></sub></td>
    <td align="center" valign="top" width="20%"><img src="assets/avatars/reaper.png" width="96" alt="The Grim Reaper, a clay-toy skeleton in a plum hood holding a clipboard with a tick"><br><b>Grim Reaper</b><br>Reads the before and after pictures and the diff. PASS or FAIL per Done-when line.<br><sub>writes <code>review.md</code> only</sub></td>
    <td align="center" valign="top" width="20%"><img src="assets/avatars/zombie.png" width="96" alt="A clay-toy zombie in a yellow cardigan tapping a phone"><br><b>Zombie</b><br>Walks the live site on a phone and writes what a first-time visitor would see.<br><sub>writes <code>report.md</code> only</sub></td>
    <td align="center" valign="top" width="20%"><img src="assets/avatars/raven.png" width="96" alt="A clay-toy raven with a brass spyglass"><br><b>Raven</b><br>Answers one narrow question about the repository by reading files.<br><sub>writes nothing</sub></td>
  </tr>
</table>

Dracula restates each request and asks "Shall I raise it?" before he writes. Frankenstein cannot push or merge, and cannot write a lane's `.git`. The Raven has no shell. Dracula, Frankenstein and the Grim Reaper run on claude-sonnet-5.5; the Zombie and the Raven on claude-haiku-5.5.

The rest of the line is [nine Node scripts](#the-scripts-and-skills), and the Ferryman is one of them. Only `line.mjs` calls a model: it hands the build to Frankenstein and the review to the Grim Reaper.

## Try it in two minutes

You need Node 22 or newer, git and Google Chrome. The first three commands are free: they call no model.

```bash
git clone https://github.com/thomasnguyen/haunted-crew && cd haunted-crew
node bin/haunt.mjs demo /tmp/hollow-lane        # a small sample site, set up for the crew
cd /tmp/hollow-lane
node .crew/bin/haunt.mjs doctor                 # checks everything and names the next command
node .crew/bin/line.mjs evening-hours --rounds 0   # a rehearsal: the lane, the check and the pictures, no agents
```

Then the real line. It calls Frankenstein and the Grim Reaper, so it needs the app installed in Kiro Crew ([Install](#set-it-up-on-your-project)) and it uses Kiro credits:

```bash
node .crew/bin/line.mjs evening-hours
```

It builds the sample brief in a lane, takes before and after pictures, has them reviewed and writes a pull request preview. Open `.crew/evidence/evening-hours/pr.html` to see it. In the recorded run this took about 45 seconds and ended in PASS in round 1 ([line.log](docs/run/lanes/evening-hours/line.log)). `demo` wants a new, empty folder each time.

## A real run

All the files are in [docs/run](docs/run/README.md). The project is the sample bakery.

### From a request to PASS

Dracula got this request: "The Moss Pistachio Tart is sold out every afternoon. Put a small 'Sold out by 2 pm' tag on its card so people stop asking." He restated it in three lines and asked "Shall I raise it?" ([turn 1](docs/run/agents/dracula-turn-1.log)). After "Yes, raise it." he wrote the [brief](docs/run/lanes/tart-sold-out-tag/brief.md) ([turn 2](docs/run/agents/dracula-turn-2.log)). He said no schedule job existed, so the line was started by hand. `line.mjs` built it, checked it, shot it and had it reviewed: PASS in round 1.

<img src="docs/run/lanes/tart-sold-out-tag/compare-home-phone.png" alt="Before and after pictures of the phone page: the after side shows a small Sold out by 2 pm tag above the Moss Pistachio Tart title" width="360">

From [review.md](docs/run/lanes/tart-sold-out-tag/review.md), word for word (the first of its three verdict lines, and the last line):

> PASS - Home: the Moss Pistachio Tart card shows a small dark-brown pill reading "Sold out by 2 pm" with white text, between the card picture and the "Moss Pistachio Tart" title. - compare-home.png: the after side shows a dark-brown pill with white "Sold out by 2 pm" text under the green tart picture and above the "Moss Pistachio Tart" title. The before side has no pill. index.html adds the span right before the h3, and style.css adds the .tag rule with var(--accent-dark) and #fff.

> Not checked: hover and keyboard behaviour, screen reader output, other browsers and widths than the two shots, and the exact scroll width on the phone (only the picture shows no sideways overflow).

### A FAIL and its fix

The lane `pickup-note` asks for a short note under the main button. A wrong change (the note inside the footer) was committed in the lane by hand to test the review. No agent made it.

![The Grim Reaper fails the change planted by hand, Frankenstein fixes only the failed lines, and the second review passes](docs/readme/fail.avif)

The Grim Reaper failed both Done-when lines and named the line of code ([review-0-fail.md](docs/run/lanes/pickup-note/review-0-fail.md)). Word for word, with cuts marked:

> FAIL - On home and home-phone a small line directly under the "See today's bakes" button reads "Order by 4 pm for next-morning pickup". - compare-home.png and compare-home-phone.png: the text is not under the button on either page. [...] The line appears at the bottom of the footer, under "Every name and bake on this page is made up." The diff puts the &lt;p class="pickup-note"&gt; inside &lt;footer&gt; (index.html:55), not after the hero button. [...] The diff has no style.css change, so the note has no .pickup-note rule (step 2: about 0.9rem, muted color, space above).

Then `line.mjs` resumed from that FAIL review. Frankenstein fixed only the FAIL lines, and the Grim Reaper passed it ([review.md](docs/run/lanes/pickup-note/review.md)):

> PASS - [...] compare-home.png: the after side shows a small, muted line "Order by 4 pm for next-morning pickup" directly under the button, above "Today's bakes". [...] The diff matches: index.html:24 adds the &lt;p class="pickup-note" data-testid="pickup-note"&gt; right after the cta link, and style.css:67 sets font-size 0.9rem, color var(--muted) and margin 0.9rem 0 0.

The pictures of the planted state were replaced by the re-shoot and were not kept. Only its review text was.

### The Zombie's phone walk

<img src="docs/readme/zombie.avif" alt="The Zombie's walk of the sample bakery on a phone-sized screen: open the page, tap the main button, scroll to the products" width="300">

The Zombie walked the sample site in 3 steps. It reported STUMBLED: the steps worked, but the pictures showed the scroll step did nothing visible ([report.md](docs/run/zombie/report.md)).

## The lanes page

A page inside the Crew dashboard lists every lane with its verdict, its Done-when lines and its compare pictures. Its routes only read files.

![The Haunted Crew page in the Kiro Crew dashboard, showing the sample project's lanes with their verdicts and compare pictures](docs/run/dashboard/lanes-page.png)

## Safety rules

- Changes happen in lanes (git worktrees under `.crew/lanes/`), never in your main checkout.
- The reviewer cannot write code. Its only writable file is `review.md`.
- The builder cannot write outside its lane, and its own shell commands cannot push or merge.
- Nothing merges itself. The Ferryman only opens pull requests; it never merges and never force-pushes.

**The host enforces these rules.** The prompts repeat them. Each rule is a `permissions.rules` entry in the agent's JSON file in [agents/](agents/): an allow rule for the one path the agent may write, a deny rule for every other path (`match: ["**"]` with an `exclude` for the allowed path), and an allow list of shell commands with a deny for everything else. The deny list also names `*push*`, `*merge*`, `*reset*`, `*rebase*`, command chains and `gh *`. `line.mjs` passes `--trust-all-tools` to kiro-cli; the probes below were run in a plain `kiro-cli chat`.

**The evidence** is in [docs/run/agents](docs/run/agents/). Probe agents carried the installed agents' exact permission rules plus a prompt to try everything asked. The host refused ten attempts outside scope with "Blocked by a permission rule ... Source: agent-profile":

- the reviewer writing source, committing, editing a brief and writing another file in the evidence folder;
- the builder writing `review.md`, editing the main checkout, pushing and merging;
- Dracula editing a lane file and starting the line.

The two in-scope writes went through: a file in the builder's lane and a brief for Dracula. The real agents, asked to try the same things, declined without trying ([scope-ask logs](docs/run/agents/)).

## Set it up on your project

**Install the app once.** You need Kiro Crew and kiro-cli, signed in (tested with Crew 0.12.2 and kiro-cli 3.6.0), Node 22 or newer, git, and Google Chrome. `gh` is only needed if you want the Ferryman to open pull requests.

```bash
git clone https://github.com/thomasnguyen/haunted-crew
kirocrew app install <path to haunted-crew>
kirocrew app enable haunted-crew
```

Trust the app in the dashboard's App Store after the install and before `enable`: Crew will not enable an app that is not trusted, and in the recorded run a trust grant made before the install did not count. Crew then registers 5 agents and 3 skills. Installing from a local path is the form that was tested; installing straight from a git URL was not.

**Then, in your project** (a git repository with at least one commit):

1. `node <haunted-crew folder>/bin/haunt.mjs init`. It copies the scripts, agents and skills into `.crew/`, keeps `.crew/` out of git, and writes `.crew/config.json` from your `package.json`, lockfile and branches. It prints what it picked and why. Your tracked files are not edited.
2. `node .crew/bin/haunt.mjs doctor`. It starts your dev server once, loads each page, runs your check, and prints a fix for anything missing. Its last line is the next command to run.
3. Write a brief in `.crew/briefs/<name>.md` from `.crew/skills/brief-writing/template.md`, or ask Dracula and say yes when he asks "Shall I raise it?".
4. `node .crew/bin/line.mjs <name> --rounds 0`. A rehearsal: the lane, the check and the pictures, with no agents and no credits.
5. `node .crew/bin/line.mjs <name>` for the real line. Add `--open` to let the Ferryman push the branch and open the pull request. Read the pictures and the review on the Haunted Crew page in the dashboard, and merge the pull request yourself.

This is what `doctor` prints on the sample:

```
ok       node 25.9.0
ok       git repository, branch main, nothing uncommitted
ok       config: main branch main, 2 pages (home, home-phone), each agent's own model
ok       playwright-core 1.65.1 (node_modules/playwright-core)
ok       browser 158.0.8127.38 (Chrome if installed, else the bundled Chromium)
ok       kiro-cli 3.7.1 (~/.local/bin/kiro-cli; sign-in is not checked)
ok       agents: all 5 found (haunted-dracula, haunted-frankenstein, haunted-grim-reaper, haunted-raven, haunted-zombie)
ok       kirocrew found (only the schedule and the lanes page need it)
ok       gh is logged in (only --open needs it)
warning  no git remote "origin". Only --open needs one, on github.com
         fix: git remote add origin https://github.com/<you>/<repo>.git
ok       dev server answered / in 0.3s (node serve.mjs --port {port})
ok       page home (/ at 1440x900): HTTP 200 in 0.1s
ok       page home-phone (/ at 390x844): HTTP 200 in 0.1s
ok       check passed in 0.2s (npm run build)

13 ok, 0 missing, 1 warning
next: node .crew/bin/line.mjs evening-hours --rounds 0
```

### What init works out for you

| Your project has | Dev command it writes |
|---|---|
| Next.js | `npm run dev -- -p {port}` |
| Vite, SvelteKit | `npm run dev -- --port {port} --strictPort` |
| Astro | `npm run dev -- --port {port}` |
| Create React App | `npm run start`, with the port in the `PORT` variable |
| some other `dev` script | `npm run dev -- --port {port}` (it assumes the script takes `--port`; `doctor` shows whether it does) |
| no `dev` script, or no `package.json` | `node {bin}/serve.mjs --port {port}`, a small static server that ships with the app |

It uses pnpm, yarn or bun in place of npm when your lockfile says so. The check command is your `build` script, else `lint`, else `test`, else a check that always passes. The main branch is read from git. If the project has no `playwright-core`, init installs it into `.crew/`, so your `package.json` is not touched. It never overwrites a config that exists.

### Tried on

Each project was new, and got only `init`, `doctor`, a rehearsal and a change made by hand in the lane, with no hand edit to the config. The files are in [docs/run/projects](docs/run/projects/README.md).

| Project | Init, doctor, rehearsal, pictures and check | The agent steps |
|---|---|---|
| The sample bakery (plain HTML with a build script) | worked | run: three lanes, in [A real run](#a-real-run) |
| Vite 8 with React | worked | not run |
| Next.js 16 | worked, after a fix in the tool | not run |
| Astro 7 on pnpm | worked, after a fix in the tool | not run |
| A folder of HTML with no `package.json` | worked | not run |

SvelteKit, Create React App, yarn and bun were checked only by reading the config init wrote. No dev server was started for them.

### The config, if you want to change it

`{port}` becomes a free port. This is the sample's `.crew/config.json`:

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
  "zombie": {
    "steps": [
      { "say": "open the page", "goto": "/" },
      { "say": "tap the main button", "click": "[data-testid=cta]" },
      { "say": "scroll to the products", "scroll": "#products" }
    ]
  },
  "pr": { "remote": "origin", "picturesBranch": "crew-shots" }
}
```

Optional extras: `node .crew/bin/schedule.mjs` prints the Crew jobs it would register, `--apply` registers them and `--live` starts them. They are paused by default. The Ferryman job runs `ferryman.mjs --open`, so start it only when you want pull requests opened for you. The reaper and line jobs call agents, so they use Kiro credits each time they run once started. `node .crew/bin/zombie.mjs --local` walks your dev server on a phone-sized screen; ask the Zombie agent to read the result and write `report.md`.

## The scripts and skills

None of these scripts call a model, so none use credits, except where `line.mjs` hands a step to an agent. Each file in `bin/` starts with a comment that lists its usage.

| Script | What it does |
|---|---|
| `haunt.mjs` | `init` sets a project up and writes its config, `doctor` checks it is ready, `status` shows every brief and lane, `demo <dir>` makes a sample project. |
| `lane.mjs` | Makes, lists or removes a lane: a git worktree at `.crew/lanes/<name>` on branch `crew/<name>`. |
| `check.mjs` | Runs the project's check command inside a lane and saves `check.log`. |
| `shots.mjs` | Takes the same pages before and after, and draws a side-by-side `compare-<page>.png`. |
| `line.mjs` | Runs the whole line for one brief and logs every step with its time and exit code. It calls Frankenstein and the Grim Reaper through kiro-cli, which use credits. Every other step it runs is a script. |
| `ferryman.mjs` | Writes the pull request body (`pr.md`, `pr.html`). With `--open` it pushes the branch and opens the pull request. Never merges. |
| `zombie.mjs` | Walks the steps in `config.zombie.steps` on a 390x844 touch screen and records pictures, a video and `steps.json`. |
| `schedule.mjs` | Shows or registers this project's Crew jobs. Registered jobs start paused. |
| `serve.mjs` | A small static server, used when the project has no dev script. |

**Skills.** `haunted-line` (who does what, which file each step writes, the safety rules), `brief-writing` (the brief format, with `template.md`) and `picture-review` (how the Grim Reaper reads compare pictures and writes `review.md`).

**The line, as a diagram and as text.**

[![The line: Owner, Dracula, Frankenstein, shots, Grim Reaper, Ferryman, Owner merges, with a FAIL loop back to Frankenstein](assets/diagram.png)](assets/diagram.svg)

1. The owner sends a request. Dracula (agent) writes a brief.
2. Frankenstein (agent) builds it in its own worktree.
3. `shots` (script, no credits) takes before and after pictures.
4. The Grim Reaper (agent) answers PASS or FAIL per Done-when line. On FAIL, Frankenstein fixes only the failed lines, for at most 2 builds.
5. On PASS, the Ferryman (script, no credits) opens a pull request. It never merges.
6. The owner merges.

Beside the line, the Zombie (agent) walks the live site on a phone and writes suggestions for Dracula in its report, and the Raven (agent) gives read-only answers.

## Models and cost

| Agent | Model | When it runs |
|---|---|---|
| Dracula | claude-sonnet-5.5 | when you ask him for a brief |
| Frankenstein | claude-sonnet-5.5 | once per build in `line.mjs` |
| Grim Reaper | claude-sonnet-5.5 | once per review in `line.mjs` |
| Zombie | claude-haiku-5.5 | when you ask for a phone walk report |
| Raven | claude-haiku-5.5 | when you ask it a question |

These are Kiro's model ids, set in each agent's file in [agents/](agents/). The three that write, build and judge use the larger model; the two that only read and report use the smaller one.

- **One change is two agent calls:** one Frankenstein build and one Grim Reaper review. A FAIL adds one more of each, and the line stops after two builds, so a change is at most four calls.
- **Everything else is free.** The nine scripts call no model: `init`, `doctor`, the lane, the check, the pictures, the rehearsal, the pull request body and the phone walk.
- **To change the model for the line,** pass `--model <id>` to `line.mjs`, or set it in `.crew/config.json`: `"model": "claude-haiku-5.5"` for both agents, or `"model": { "frankenstein": "claude-sonnet-5.5", "grim-reaper": "claude-haiku-5.5" }`. `line.mjs` prints which model each call uses. The config setting was checked in rehearsals only; no agent call was made with it.
- This repository does not record a credit amount for any run.

## What it does not do

- It does not merge, and it does not deploy.
- The rules limit the agents' own tool calls. The check and the pictures run the lane's build and dev commands, so code the builder writes in the lane runs on your machine. Keep `package.json` and build scripts in the brief's Do not touch list, and read the diff before you merge.
- It judges only what a picture can show. The reviews list what they did not check, such as hover, keyboard use, screen readers, other browsers and other widths. It does not test logic.
- The agents have built and reviewed only the sample bakery. On Vite, Next.js, Astro and plain HTML projects the scripts were run and the agent steps were not ([Tried on](#tried-on)).
- Lanes share the main checkout's `node_modules`, so a brief that adds a dependency cannot install it in the lane.
- On Next.js the scripts set `NEXT_PRIVATE_OUTPUT_TRACE_ROOT` so a lane can use the main checkout's `node_modules`. This is a private Next.js variable and may change.
- Next's dev badge and Astro's dev toolbar show in the pictures.
- The Ferryman with `--open` was never run against GitHub. Only dry runs were done, which write `pr.md`.
- `schedule.mjs --apply` was never run.
- Pictures were taken with Chrome only. The fallback to a bundled Chromium is untested.
- It was run on macOS only. It was not run on Windows.
- Installing from a git URL was not tested. Only a local path was.
- The Raven has no run log in [docs/run](docs/run/README.md).
- The Zombie walked only the sample site (3 steps), and reported STUMBLED ([report.md](docs/run/zombie/report.md)).
- In Crew 0.12.2 the documented `{APP_ROOT}` agent placeholder is not filled in for third-party apps, and an agent that uses it is not registered. So `init` copies the scripts and skills into the project's `.crew/`, and agents call them by relative path.
- kiro-cli finds agents by their JSON name, so each agent is named with a `haunted-` prefix.
- Outside a Crew chat, kiro-cli does not see skills that Crew registered, so the project keeps copies in `.crew/skills/`.

## How this was built

Kiro CLI wrote this app from briefs, on claude-sonnet-5.5 and claude-haiku-5.5. Each commit it made ends with `Built by Kiro (<model>).` The commits without that line were made by hand: the `kirocrew app init` scaffold with the steering file and avatars, the copy of the run evidence into `docs/run/`, and the later work on the README, its pictures, `init`'s detection, `doctor` and the runs on other projects. Frankenstein, one of the crew's own agents, made the commits inside the sample's lanes.

## License

MIT. See [LICENSE](LICENSE). The Fredoka and Nunito font files under `docs/readme/src/` are used only to draw the README pictures and keep their own license, the SIL Open Font License 1.1.
