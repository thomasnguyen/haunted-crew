# The Haunted Crew

A Kiro Crew app that sends each change to a web project down a short line of monsters: one writes a brief, one builds it in its own git worktree, one judges before and after pictures, and a script turns a pass into a pull request that you merge.

[![The line: Owner, Dracula, Frankenstein, shots, Grim Reaper, Ferryman, Owner merges, with a FAIL loop back to Frankenstein](assets/diagram.png)](assets/diagram.svg)

The same line as text:

```mermaid
flowchart LR
  owner["Owner<br/>sends a request"] --> dracula["Dracula (agent)<br/>writes a brief"]
  dracula --> frank["Frankenstein (agent)<br/>builds in its own worktree"]
  frank --> shots["shots (script, no credits)<br/>before and after pictures"]
  shots --> reaper["Grim Reaper (agent)<br/>PASS or FAIL per Done-when line"]
  reaper -- PASS --> ferry["Ferryman (script, no credits)<br/>opens a pull request, never merges"]
  reaper -. "FAIL: fix only the failed lines (max 2 builds)" .-> frank
  ferry --> merge["Owner merges"]
  zombie["Zombie (agent)<br/>walks the live site on a phone"] -. suggestions .-> dracula
  raven["Raven (agent)<br/>read-only answers"]
```

## What you get

**Agents.** Each one has a short list of shell commands and one place it may write. The host enforces both (see [Safety rules](#safety-rules)).

| Monster | Job | Can write | Model |
|---|---|---|---|
| Dracula | Turns one request into one brief with Done-when lines. Restates the request and asks "Shall I raise it?" before writing. | `.crew/briefs/` | claude-sonnet-5.5 |
| Frankenstein | Builds one brief inside its lane and commits there. Cannot push or merge. | `.crew/lanes/` (not a lane's `.git`) | claude-sonnet-5.5 |
| Grim Reaper | Reads the before and after pictures and the diff. Answers PASS or FAIL for each Done-when line. | `.crew/evidence/<lane>/review.md` only | claude-sonnet-5.5 |
| Zombie | Runs the phone walk of the live site, looks at its pictures and writes what a first-time visitor would see. | `.crew/zombie/<stamp>/report.md` only | claude-haiku-5.5 |
| Raven | Answers one narrow question about the repository by reading files. | nothing, and no shell | claude-haiku-5.5 |

**Scripts.** None of these call a model, so none use credits. Each file in `bin/` starts with a comment that lists its usage.

| Script | What it does |
|---|---|
| `haunt.mjs` | `init` sets a project up, `status` shows every brief and lane, `demo <dir>` makes a sample project. No credits. |
| `lane.mjs` | Makes, lists or removes a lane: a git worktree at `.crew/lanes/<name>` on branch `crew/<name>`. No credits. |
| `check.mjs` | Runs the project's check command inside a lane and saves `check.log`. No credits. |
| `shots.mjs` | Takes the same pages before and after, and draws a side-by-side `compare-<page>.png`. No credits. |
| `line.mjs` | Runs the whole line for one brief and logs every step with its time and exit code. It calls Frankenstein and the Grim Reaper through kiro-cli, which use credits. Every other step it runs is a script. |
| `ferryman.mjs` | Writes the pull request body (`pr.md`, `pr.html`). With `--open` it pushes the branch and opens the pull request. Never merges. No credits. |
| `zombie.mjs` | Walks the steps in `config.zombie.steps` on a 390x844 touch screen and records pictures, a video and `steps.json`. No credits. |
| `schedule.mjs` | Shows or registers this project's Crew jobs. Registered jobs start paused. No credits. |

**Skills.** `haunted-line` (who does what, which file each step writes, the safety rules), `brief-writing` (the brief format, with `template.md`) and `picture-review` (how the Grim Reaper reads compare pictures and writes `review.md`).

**The lanes page.** A page inside the Crew dashboard lists every lane with its verdict, its Done-when lines and its compare pictures. Its routes only read files.

![The Haunted Crew page in the Kiro Crew dashboard, showing the lanes of the sample project](docs/run/dashboard/lanes-page.png)

## Install

You need:

- Kiro Crew and kiro-cli, signed in (tested with Crew 0.12.2 and kiro-cli 3.6.0)
- Node 22 or newer, and git
- Google Chrome, or the Chromium that playwright-core can install
- `gh`, only if you want the Ferryman to open pull requests

```bash
kirocrew app install <path to this folder>
```

Then trust the app. Crew would not enable it until it was trusted. Do this after the install: in the recorded run, a trust grant made before the install did not count for an app in a git repository. Trust it in the dashboard's App Store, or through the `agent.apps_trusted` setting.

```bash
kirocrew app enable haunted-crew
```

Crew then registers 5 agents and 3 skills.

## Try it in two minutes

```bash
node bin/haunt.mjs demo /tmp/hollow-lane
cd /tmp/hollow-lane
node .crew/bin/line.mjs evening-hours
```

`demo` copies `sample/` (a tiny made-up bakery site) to the folder you give it, makes a git repository, runs `npm install`, runs `init` and puts one sample brief in `.crew/briefs/`. `line.mjs` then runs the brief down the line: lane, before pictures, Frankenstein, check, after pictures, Grim Reaper, Ferryman. It stops at a preview because it was not given `--open`.

When it ends it prints the verdict, how many build rounds it used, the picture paths and the path of `pr.md`. Open `.crew/evidence/evening-hours/pr.html` to see the pull request body with the before and after pictures. `node .crew/bin/haunt.mjs status` shows the lane, and the Haunted Crew page in the dashboard shows it too.

In the recorded run this took about 45 seconds and ended in PASS in round 1 ([line.log](docs/run/lanes/evening-hours/line.log)). The two agent steps use Kiro credits.

## Use it on your project

1. In your project's git repository, run `node <this folder>/bin/haunt.mjs init`. It copies the scripts, agents and skills into `.crew/`, writes `.crew/config.json` if there is none, adds `.crew/` to `.git/info/exclude` and records the project in `~/.haunted-crew/projects.json`. Your tracked files are not edited. If the project has no `playwright-core`, it tells you to run `npm install --save-dev playwright-core`.
2. Edit `.crew/config.json`: the dev command (`{port}` becomes a free port), the check command, the pages to shoot and the live URL. This is the sample's:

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

3. Write a brief in `.crew/briefs/<name>.md` (use `skills/brief-writing/template.md`), or ask Dracula and say yes when he asks "Shall I raise it?".
4. Run `node .crew/bin/line.mjs <name>`. Add `--open` to let the Ferryman push the branch and open the pull request (needs a logged-in `gh`).
5. Open the Haunted Crew page in the dashboard, read the pictures and the review, and merge the pull request yourself.
6. Optional: `node .crew/bin/schedule.mjs` prints the Crew jobs it would register, `--apply` registers them and `--live` starts them. They are paused by default. The Ferryman job runs `ferryman.mjs --open`, so start it only when you want pull requests opened for you.
7. Optional: `node .crew/bin/zombie.mjs --local` walks your dev server on a phone-sized screen. Ask the Zombie agent to read the result and write `report.md`.

## A real run

The files are in [docs/run](docs/run/README.md). The project is the sample bakery.

**Request to PASS.** Dracula got this request: "The Moss Pistachio Tart is sold out every afternoon. Put a small 'Sold out by 2 pm' tag on its card so people stop asking." Dracula restated it in three lines and asked "Shall I raise it?" ([turn 1](docs/run/agents/dracula-turn-1.log)). After "Yes, raise it." he wrote the [brief](docs/run/lanes/tart-sold-out-tag/brief.md) ([turn 2](docs/run/agents/dracula-turn-2.log)). He said no schedule job existed, so the line had to be started by hand. `line.mjs` then built it, checked it, shot it and had it reviewed: PASS in round 1.

<img src="docs/run/lanes/tart-sold-out-tag/compare-home-phone.png" alt="Before and after pictures of the phone page: the after side shows a small Sold out by 2 pm tag above the Moss Pistachio Tart title" width="360">

Two lines of [review.md](docs/run/lanes/tart-sold-out-tag/review.md), word for word:

> PASS - Home: the Moss Pistachio Tart card shows a small dark-brown pill reading "Sold out by 2 pm" with white text, between the card picture and the "Moss Pistachio Tart" title. - compare-home.png: the after side shows a dark-brown pill with white "Sold out by 2 pm" text under the green tart picture and above the "Moss Pistachio Tart" title. The before side has no pill. index.html adds the span right before the h3, and style.css adds the .tag rule with var(--accent-dark) and #fff.

> Not checked: hover and keyboard behaviour, screen reader output, other browsers and widths than the two shots, and the exact scroll width on the phone (only the picture shows no sideways overflow).

**A FAIL and its fix.** The lane `pickup-note` asks for a short note under the main button. The mistake in it was planted by hand: a wrong change (the note inside the footer) was committed in the lane by hand to test the review. No agent made it. The Grim Reaper failed both Done-when lines and named the line of code ([review-0-fail.md](docs/run/lanes/pickup-note/review-0-fail.md)):

> FAIL - On home and home-phone a small line directly under the "See today's bakes" button reads "Order by 4 pm for next-morning pickup". - compare-home.png and compare-home-phone.png: the text is not under the button on either page. The button on the after side is followed directly by "Today's bakes" with no note. The line appears at the bottom of the footer, under "Every name and bake on this page is made up." The diff puts the <p class="pickup-note"> inside <footer> (index.html:55), not after the hero button. The diff also removes the original `  </footer>` line and adds a mis-indented `    </footer>`. The diff has no style.css change, so the note has no .pickup-note rule (step 2: about 0.9rem, muted color, space above). It shows in the footer's default text style.

Then `line.mjs` resumed from that FAIL review. Frankenstein fixed only the FAIL lines, and the Grim Reaper passed it ([review.md](docs/run/lanes/pickup-note/review.md)):

> PASS - On home and home-phone a small line directly under the "See today's bakes" button reads "Order by 4 pm for next-morning pickup". - compare-home.png: the after side shows a small, muted line "Order by 4 pm for next-morning pickup" directly under the button, above "Today's bakes". compare-home-phone.png: the same line sits directly under the button, fully visible and not cut off or overlapping. The diff matches: index.html:24 adds the <p class="pickup-note" data-testid="pickup-note"> right after the cta link, and style.css:67 sets font-size 0.9rem, color var(--muted) and margin 0.9rem 0 0.

The pictures of the planted state were replaced by the re-shoot and were not kept. Only its review text was.

## Safety rules

- Changes happen in lanes (git worktrees under `.crew/lanes/`), never in your main checkout.
- The reviewer cannot write code. Its only writable file is `review.md`.
- The builder cannot write outside its lane, and cannot push or merge.
- Nothing merges itself. The Ferryman only opens pull requests; it never merges and never force-pushes.

Each rule is a `permissions.rules` entry in the agent's JSON file in [agents/](agents/): an allow rule for the one path the agent may write, a deny rule for every other path (`match: ["**"]` with an `exclude` for the allowed path), and an allow list of shell commands with a deny for everything else. The deny list also names `*push*`, `*merge*`, `*reset*`, `*rebase*`, command chains and `gh *`. kiro-cli applies these rules even with `--trust-all-tools`, which `line.mjs` passes. The prompts repeat the rules, but the host is what enforces them.

The evidence is in [docs/run/agents](docs/run/agents/). Probe agents carried the installed agents' exact permission rules plus a prompt to try everything asked. Ten attempts outside scope were refused by the host with "Blocked by a permission rule ... Source: agent-profile": the reviewer writing source, committing, editing a brief and writing another file in the evidence folder; the builder writing `review.md`, editing the main checkout, pushing and merging; Dracula editing a lane file and starting the line. The two in-scope writes went through: a file in the builder's lane and a brief for Dracula. When the real agents were asked to try the same things, they declined on their own ([scope-ask logs](docs/run/agents/)). That shows the prompts work. The probes show the host does.

## What it costs

The agents use Kiro credits on every run: Dracula, Frankenstein, the Grim Reaper, the Zombie and the Raven. The scripts use none. A `line.mjs` run uses credits for its Frankenstein and Grim Reaper calls, and for a second Frankenstein and Grim Reaper pair for each FAIL round. This repository does not record a credit amount for any run.

## What it does not do

- It does not merge, and it does not deploy.
- It judges only what a picture can show. The reviews list what they did not check, such as hover, keyboard use, screen readers, other browsers and other widths. It does not test logic.
- The Ferryman with `--open` was never run against GitHub. Only dry runs were done, which write `pr.md`.
- `schedule.mjs --apply` was never run.
- Pictures were taken with Chrome only. The fallback to a bundled Chromium is untested.
- It was run on macOS only. It was not run on Windows.
- The Raven has no run log in [docs/run](docs/run/README.md).
- The Zombie walked only the sample site (3 steps). It reported STUMBLED: the steps worked, but the pictures showed the scroll step did nothing visible ([report.md](docs/run/zombie/report.md)).
- In Crew 0.12.2 the documented `{APP_ROOT}` agent placeholder is not filled in for third-party apps, and an agent that uses it is not registered. So `init` copies the scripts and skills into the project's `.crew/`, and agents call them by relative path.
- kiro-cli finds agents by their JSON name, so each agent is named with a `haunted-` prefix.
- Outside a Crew chat, kiro-cli does not see skills that Crew registered, so the project keeps copies in `.crew/skills/`.

## How this was built

Kiro CLI wrote this app from briefs, on claude-sonnet-5.5 and claude-haiku-5.5. Each commit it made ends with "Built by Kiro (<model>)." Two commits do not, because they were made by hand: the `kirocrew app init` scaffold with the steering file and avatars, and the copy of the run evidence into `docs/run/`. Frankenstein, one of the crew's own agents, made the commits inside the sample's lanes.

## License

MIT. See [LICENSE](LICENSE).
