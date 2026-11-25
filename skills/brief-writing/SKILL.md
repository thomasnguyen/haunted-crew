---
name: brief-writing
description: How to write a brief that a builder can finish without asking questions. Load it before writing anything into .crew/briefs/.
triggers: brief, write a brief, done when, stop if, do not touch, acceptance
---

# Writing a brief

One brief is one change a viewer can see. The builder has not seen your conversation, only this file, so everything it needs is in the file. Use `template.md` in this folder. The worked example is `sample/briefs/evening-hours.md` in this app.

## Format

Each section is a `##` heading, in the order of `template.md`: Why, then a plain `Pages:` line, then Read first, Steps, Do not touch, Stop if, Done when. The reader also accepts the older bullet form (`- **Pages:**`, `- **Done when:**` with nested bullets), but write the heading form.

## Rules

1. **Name.** Kebab-case, short, the same as the file name (`.crew/briefs/<name>.md`).
2. **Title.** `# <name>: <what changes for the viewer>`. Say what a person sees, not what code moves. It becomes the caption on the compare picture.
3. **Why.** One or two sentences.
4. **Pages.** A line `Pages: home, home-phone` right after Why, with page names exactly as in `.crew/config.json` `pages`. Only pages where the change shows, plus any page that must stay unchanged on purpose.
5. **Read first.** File paths and the exact snippets to find in them. Open the files yourself and quote real text. Never guess.
6. **Steps.** Numbered. Use Find / Replace with the exact text where you can. One edit per step.
7. **Do not touch.** Files, areas and behaviours that must stay as they are. Be specific.
8. **Stop if.** Conditions where the builder must stop and say BLOCKED, for example "the snippet in Read first is not found" or "the check fails before any edit".
9. **Done when.** Under `## Done when`, at most five bullets. Each bullet must be provable by looking at a before/after picture of a named page. "Home: the footer shows opening hours 18:00-23:00" works. "Code is clean" does not. Add one bullet for what must look unchanged.

## Before writing

- Run `node .crew/bin/haunt.mjs status` and check no brief or lane already covers the request.
- Restate the request in three lines, ask "Shall I raise it?", and write only after a yes.

## After writing

Tell the owner the path and how to start the line: `node .crew/bin/line.mjs <name>`.
