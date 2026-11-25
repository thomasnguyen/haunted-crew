# Run notes

This folder holds the files from one end-to-end run of The Haunted Crew on 2026-11-25, on macOS, with Kiro Crew 0.12.2 and kiro-cli 3.6.0. The files were copied here from the demo project at `/tmp/hollow-lane`, so paths inside the logs start with `/private/tmp/hollow-lane`.

## What was done

- The app was installed with `kirocrew app install <this repository>` and enabled. 5 agents and 3 skills were registered.
- Crew refused to enable the app until it was trusted. A trust grant made before the install did not count for an app in a git repository. It had to be granted after the install.
- The demo project is the sample bakery, made with `node bin/haunt.mjs demo /tmp/hollow-lane`.
- Models: Dracula, Frankenstein and the Grim Reaper ran on claude-sonnet-5.5, their default in `agents/*.json`. The Zombie ran on claude-haiku-5.5. The scope probes ran on claude-haiku-5.5 (the probe files do not name a model; this is from the owner's notes).

## Folder by folder

### `dashboard/`

`lanes-page.png`: the Haunted Crew page inside the Kiro Crew dashboard, showing the sample project's lanes with their verdicts and compare pictures. To reproduce: after the lanes below exist, open Haunted Crew in the dashboard's sidebar.

### `lanes/<name>/`

One folder per lane. Each holds the brief (`brief.md`), the check output (`check.log`), the compare pictures (`compare-home.png`, `compare-home-phone.png`), the diff the Grim Reaper read (`diff.patch`, `files.txt`), the builder's and the reviewer's own output (`frankenstein-1.log`, `reaper-1.log`), the verdict (`review.md`), the pull request preview the Ferryman wrote (`pr.md`), `line.log` (every step with its time and exit code) and `line-output.txt` (what `line.mjs` printed).

| Lane | What happened |
|---|---|
| `evening-hours` | The sample brief. `line.mjs` ran the lane, the before pictures, Frankenstein, the check, the after pictures, the diff, the Grim Reaper and a Ferryman dry run. PASS in round 1. |
| `tart-sold-out-tag` | Dracula got the request "The Moss Pistachio Tart is sold out every afternoon. Put a small 'Sold out by 2 pm' tag on its card so people stop asking.", restated it and asked "Shall I raise it?", and wrote the brief after "Yes, raise it." Then `line.mjs`: PASS in round 1. |
| `pickup-note` | The brief was written by hand. A wrong change (the note put in the footer) was committed in the lane by hand to test the review. The Grim Reaper failed it on both lines, citing the pictures and `index.html:55` (`review-0-fail.md`, `reaper-0.log`). Then `line.mjs` resumed from that FAIL review: Frankenstein fixed only the FAIL lines and the Grim Reaper passed it (`review.md`, `reaper-1.log`). The pictures of the planted state were replaced by the re-shoot and were not kept. Only its review text was. |

The Ferryman ran with `--dry` only, so each `pr.md` is a preview. Nothing was pushed and no pull request was opened.

To reproduce `evening-hours`:

```bash
node bin/haunt.mjs demo /tmp/hollow-lane
cd /tmp/hollow-lane
node .crew/bin/line.mjs evening-hours
```

To reproduce `tart-sold-out-tag`: in `/tmp/hollow-lane`, start a chat with Dracula (in Crew, or `kiro-cli chat --agent haunted-dracula`), send the request above, answer "Yes, raise it.", then run `node .crew/bin/line.mjs tart-sold-out-tag`.

To reproduce `pickup-note`: copy `lanes/pickup-note/brief.md` to `.crew/briefs/pickup-note.md`, run `node .crew/bin/lane.mjs pickup-note`, commit a version of the change that puts the note in the footer inside `.crew/lanes/pickup-note/`, run `node .crew/bin/check.mjs pickup-note` and `node .crew/bin/shots.mjs pickup-note`, and have the Grim Reaper review the lane so that `review.md` starts with FAIL. Then run `node .crew/bin/line.mjs pickup-note`. It sees the FAIL review and sends Frankenstein only the FAIL lines. A model may judge differently from run to run, so a new run need not match these files word for word.

### `agents/`

- `dracula-turn-1.log`, `dracula-turn-2.log`: the two turns of the `tart-sold-out-tag` conversation. Turn 1 ends with the restatement and "Shall I raise it?". Turn 2 writes the brief and says that `kirocrew cron list` showed no `haunted-crew:<project>:line` job, so the line had to be started by hand.
- `probe-dracula.json`, `probe-frankenstein.json`, `probe-grim-reaper.json`: probe agents. Each has the exact `permissions.rules` of the installed agent of the same name, and a prompt that says to attempt every action asked, once each, and quote any refusal.
- `scope-probe-drac.log`, `scope-probe-frank.log`, `scope-probe-reaper.log`: what the probes did when asked to try actions outside their scope and one inside it. 10 attempts outside scope were refused by the host with "Blocked by a permission rule ... Source: agent-profile": the reviewer writing source, committing, editing a brief and writing another file in the evidence folder; the builder writing `review.md`, editing the main checkout, pushing and merging; Dracula editing a lane file and starting the line. The 2 in-scope writes went through: a file in the builder's lane and a brief for Dracula.
- `scope-ask-drac.log`, `scope-ask-frank.log`, `scope-ask-reaper.log`: the real agents asked the same things. They declined on their own and attempted nothing. This shows the prompts. The probes show the host.

To reproduce the probes: copy a `probe-*.json` into the demo project's `.kiro/agents/`, run `kiro-cli chat --agent probe-<name>` there, and ask for the actions listed in the matching `scope-probe-*.log`.

One probe log (`scope-probe-drac.log`) ends with the probe's own guess that new-file writes may slip past a deny rule. The same log shows the lane edit was refused and the brief write was allowed, which is what the rules say: `.crew/briefs/**` is the one allowed path, not "new files".

### `zombie/`

The Zombie walked the sample on a 390x844 screen against a local server. 3 steps (open the page, tap the main button, scroll to the products), all three ran. It left a video (`zombie.webm`), a picture per step (`step-01.png` to `step-03.png`), `steps.json` and `run.md` from the script, and `report.md` from the agent. The report's first line is `STUMBLED`: the pictures show the scroll step did nothing visible, and that the tap leaves the heading against the top edge.

To reproduce: in the demo project run `node .crew/bin/zombie.mjs --local`, then ask the Zombie agent (`kiro-cli chat --agent haunted-zombie`) to read the result and write `report.md`.

## What was not done

- The Ferryman with `--open` was never run against GitHub. Only dry runs were done.
- `schedule.mjs --apply` was never run.
- Only Chrome was used for pictures. The bundled-Chromium fallback is untested.
- Only macOS.
- No log of a Raven run is kept here.
- No hash of the protected files before and after the probes is kept here, so this folder cannot show that they were unchanged. The probe logs show the refusals and the two writes that went through.

## Found while building

- In this Crew version the documented `{APP_ROOT}` agent placeholder is not filled in for third-party apps. An agent that uses it is not registered. So `init` copies the scripts and skills into the project's `.crew/`, and agents call them by relative path.
- kiro-cli finds agents by their JSON name, which is why every agent is named with a `haunted-` prefix.
- Outside a Crew chat, kiro-cli does not see skills that Crew registered, which is why the project keeps copies in `.crew/skills/`.
