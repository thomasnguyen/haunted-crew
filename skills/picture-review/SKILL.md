---
name: picture-review
description: How the Grim Reaper reads before/after compare pictures and writes review.md. Load it when reviewing a lane.
triggers: review, picture, compare, pass, fail, review.md, evidence
---

# Reading the pictures

## What a compare picture is

`.crew/evidence/<name>/compare-<page>.png` shows the same page twice: **before** (main, at its short sha) on one side and **after** (the lane's branch, at its short sha) on the other. The caption is the brief's title and says what to look for. `before-<page>.png` and `after-<page>.png` are the same pictures at full size. Open them when a detail is small.

## Method

1. Read the brief. List its "Done when" lines.
2. Read `check.log`. If the check failed, the verdict is FAIL.
3. Read the diff: `.crew/evidence/<name>/diff.patch`, and `.crew/evidence/<name>/files.txt` for the changed file names (`line.mjs` writes both). Only if they are missing, run `git -C .crew/lanes/<name> diff main...HEAD` as one command on its own. Use the diff to find file:line for causes and to spot edits outside the brief's scope (a "Do not touch" file in the diff is a FAIL).
4. Look at each compare picture with your read tool. For each Done-when line, find the page it names and compare the two sides.
5. For every "unchanged on purpose" line, check that region looks the same on both sides.
6. Judge only from the pictures and the diff. Never from the builder's report.

## Evidence rules

- A missing, unreadable or blank picture is a FAIL for every line that depends on it, written as `FAIL - <line> - evidence missing: <picture file>`.
- Do not guess what a picture would have shown.
- Cut-off, overlapping or unreadable text on the phone page is a FAIL for the line about that text.

## review.md format

Write only `.crew/evidence/<name>/review.md`:

```
PASS
PASS - <Done-when line> - compare-home.png: footer shows "Open daily 18:00-23:00" on the after side
PASS - <Done-when line> - compare-home.png: header and button identical on both sides
Not checked: hover states, keyboard use, pages not shot
```

or

```
FAIL
FAIL - <Done-when line> - after side of compare-home-phone.png: the hours text runs off the right edge; styles.css:12 sets white-space: nowrap
PASS - <Done-when line> - ...
Not checked: ...
```

- Line 1 is `PASS` or `FAIL` alone. PASS only if every Done-when line passes and the check passed.
- One line per Done-when line, in the brief's order, with the line's wording.
- Last line is `Not checked:` followed by what pictures cannot prove (behaviour, other browsers, data, speed).
