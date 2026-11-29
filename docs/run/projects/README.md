# Runs on new projects

The Haunted Crew was set up on four new projects, on 2026-11-29, on macOS 26.6 with Node 25.9.0, git 2.54, npm 11.12, pnpm 10.33, playwright-core 1.65.1 and Chrome 158. Each project was made with its own tool, committed once, and then given only these commands, with no hand edit to `.crew/config.json`:

```bash
node <haunted-crew>/bin/haunt.mjs init
node .crew/bin/haunt.mjs doctor
node .crew/bin/line.mjs <brief> --rounds 0
# then a small change made by hand and committed inside .crew/lanes/<brief>
node .crew/bin/shots.mjs <brief>
node .crew/bin/check.mjs <brief>
```

**The agent steps were not run on these projects.** Every `line.mjs` run here was a rehearsal (`--rounds 0`), which calls no agent. The change in each lane was made by hand. `KIRO_CLI` was set to `/usr/bin/false` for every command, so no model could run, which is also why doctor reports kiro-cli as missing in every `doctor-output.txt`.

| Project | Made with | What init detected | What worked | What did not |
|---|---|---|---|---|
| `vite/` | `npm create vite@latest` (create-vite 9.4, React + TypeScript template; Vite 8.4, React 19.3) | branch `main`; dev `npm run dev -- --port {port} --strictPort` (the `dev` script is `vite`); check `npm run build` | doctor's live check, the rehearsal, shots and check. The compare picture shows the new heading. | nothing found |
| `next/` | `npx create-next-app@latest --yes` (16.4.6; Next 16.4.6, React 19.3, Tailwind 4.3, Turbopack) | branch `main`; dev `npm run dev -- -p {port}` (the `dev` script is `next dev`), 120 s to answer; check `npm run build` | the same, after a fix in the tool (see below). The compare picture shows the new tagline, styled by Tailwind. | Next's small dev badge ("N") is in the corner of every picture. |
| `static/` | a hand-written `index.html` and `style.css`, no `package.json` | branch `main`; dev `node {bin}/serve.mjs --port {port}` (the static server in `.crew/bin`); check: none, a command that always passes | the same. The compare picture shows the new date badge. | There is no real check: the Grim Reaper would judge from the pictures and the diff only. |
| `astro-pnpm/` | `pnpm create astro@latest --template minimal` (Astro 7.4.13) | branch `main`; dev `pnpm run dev --port {port}` (the `dev` script is `astro dev`); check `pnpm run build` | the same, after a fix in the tool (see below). The compare picture shows the new heading and line. | Astro's dev toolbar shows at the bottom edge of every picture. |

## What broke, and what was changed in the tool

- **Next.js would not start in a lane.** A lane's `node_modules` is a link to the main checkout's. Next 16 (Turbopack) takes the lane as its root and refuses files outside it, so the dev server exited and `next build` failed. The scripts now set `NEXT_PRIVATE_OUTPUT_TRACE_ROOT` to the main checkout when they start the dev server or the check inside a lane. Next.js reads this variable but does not document it, so a later Next.js may change it.
- **Astro left dev servers running.** Astro 7 moves its dev server into the background when it thinks an agent started it, so stopping the server's process group did not reach it, and the next start found the old one still running. The scripts now set `ASTRO_DEV_BACKGROUND=0`, Astro's documented way to keep it in the foreground.
- **init failed on its first real project.** It read two tables before they were set. The demo never reached that code, because it brings its own config.
- **A default branch that only exists on the remote.** init now uses `origin`'s default branch only when the same branch exists locally, because lanes start from a local branch.

## Files in each folder

- `config.json`: what init wrote, untouched
- `init-output.txt`, `doctor-output.txt`, `line-output.txt` (the rehearsal) and `line.log`
- `brief.md`: the test brief, written from `skills/brief-writing/template.md`
- `change.patch`: the change made by hand in the lane
- `shots-and-check-output.txt`, and one compare picture

Paths in the logs start with `/private/tmp/hc-test/`, where the projects were made.
