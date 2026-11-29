# date-badge: the meeting date shows as a badge under the club name

## Why
A test brief: one visible change, to see the line work on a plain HTML folder.

Pages: home, home-phone

## Read first
- index.html: `<p class="lede">` inside `<header>`
- style.css: the `.lede` rule

## Steps
1. In `index.html`, after the `<p class="lede">...</p>` line, add `<p class="badge">Next meeting: Thursday 4 December</p>`.
2. In `style.css`, add `.badge { display: inline-block; margin: 0; padding: 0.3rem 0.9rem; border-radius: 999px; background: var(--accent); color: #fff; font-size: 0.85rem; }`.

## Do not touch
- Everything below the header.

## Stop if
- `index.html` has no `<p class="lede">`.

## Done when
- home: a dark red pill "Next meeting: Thursday 4 December" sits under the line below the club name.
- home-phone: the same pill, and the page does not scroll sideways.
