# pickup-note: a short note under the main button says when to order for next-morning pickup

## Why
People ring the bakery to ask how late they can order for the next morning. The answer belongs next to the button they press to see the bakes.

Pages: home, home-phone

## Read first
- index.html: the hero's main button is `<a class="button" href="#products" data-testid="cta">See today's bakes</a>`.
- style.css: colors live in `:root`; `.hero p` styles the hero paragraph.

## Steps
1. In index.html, directly after the main button, add `<p class="pickup-note" data-testid="pickup-note">Order by 4 pm for next-morning pickup</p>`.
2. In style.css, add a `.pickup-note` rule: small text (about 0.9rem), muted color, a little space above it.
3. Run `node .crew/bin/check.mjs pickup-note` and fix anything it reports.

## Do not touch
- The header, the product cards and the footer.
- serve.mjs, build.mjs, package.json.

## Stop if
- The main button is not in index.html.

## Done when
- On home and home-phone a small line directly under the "See today's bakes" button reads "Order by 4 pm for next-morning pickup".
- The footer and the three product cards look the same as before on both pages.
