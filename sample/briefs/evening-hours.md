# evening-hours: a slim banner under the header says the bakery is open late on Fridays

## Why
Friday shoppers ask whether we are open after work. The footer only lists daytime hours, so the answer is easy to miss. A one-line banner at the top of the page answers it before anyone scrolls.

Pages: home, home-phone

## Read first
- index.html: the header is the `<header class="site-header">` block, `<main>` follows it.
- style.css: colors live in `:root` (`--accent`, `--accent-dark`, `--cream`); spacing uses rem.

## Steps
1. In index.html, directly after the closing `</header>` tag and before `<main>`, add `<p class="banner" data-testid="hours-banner">Open late on Fridays, until 11 pm</p>`.
2. In style.css, add a `.banner` rule: full width, text centered, `background: var(--accent-dark)`, light text (`var(--cream)`), padding about `0.5rem 1rem`, font size about `0.95rem`, no margin. Let the text wrap on a narrow screen.
3. Run `node .crew/bin/check.mjs evening-hours` and fix anything it reports.
4. Commit in the lane with a short message.

## Do not touch
- serve.mjs, build.mjs, package.json, crew.config.json.
- The hero text, the main button, the three product cards and the footer.

## Stop if
- The header is not a `<header>` element in index.html, or the banner cannot fit a 390 px screen without changing the header.
- The change would need a new file or a new dependency.

## Done when
- On home and home-phone a slim banner sits directly under the header and reads "Open late on Fridays, until 11 pm".
- On home-phone the whole banner text is visible inside the 390 px screen and the page has no sideways scroll.
- Apart from moving down by the banner's height, the header, hero headline, main button and three product cards look the same as before on both pages.
