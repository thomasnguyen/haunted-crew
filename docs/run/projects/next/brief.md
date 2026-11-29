# party-tagline: a small orange tagline above the home heading

## Why
A test brief: one visible change, to see the line work on a Next.js app.

Pages: home, home-phone

## Read first
- app/page.tsx: the `<h1 className="max-w-xs text-3xl ...">` inside the second `<div>`

## Steps
1. In `app/page.tsx`, right before the `<h1`, add `<p className="text-sm font-semibold uppercase tracking-widest text-orange-600">Party night, Oct 31</p>`.

## Do not touch
- Every other file.

## Stop if
- `app/page.tsx` has no `<h1`.

## Done when
- home: a small orange line "PARTY NIGHT, OCT 31" sits above the heading.
- home-phone: the same line above the heading, and the page does not scroll sideways.
