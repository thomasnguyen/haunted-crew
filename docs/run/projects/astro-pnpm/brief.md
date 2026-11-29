# welcome-line: the home page greets visitors under the heading

## Why
A test brief: one visible change, to see the line work on an Astro site run with pnpm.

Pages: home, home-phone

## Read first
- src/pages/index.astro: `<h1>Astro</h1>` inside `<body>`

## Steps
1. In `src/pages/index.astro`, replace `<h1>Astro</h1>` with `<h1>Hollow Hill Haunt</h1>` followed by `<p style="color:#8a3b2e;font:600 1.1rem system-ui">Doors open at dusk. Bring a lantern.</p>`.

## Do not touch
- Every other file.

## Stop if
- `src/pages/index.astro` has no `<h1>Astro</h1>`.

## Done when
- home: the heading reads "Hollow Hill Haunt" with a dark red line "Doors open at dusk. Bring a lantern." under it.
- home-phone: the same, and the page does not scroll sideways.
