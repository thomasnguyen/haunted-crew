# tart-sold-out-tag: the Moss Pistachio Tart card carries a small "Sold out by 2 pm" tag

## Why
The tart sells out every afternoon and visitors keep asking whether it is still available. A small tag on its card answers that before they ask.

Pages: home, home-phone

## Read first
- index.html: the tart card is the third `<li class="card">` inside `<ul class="cards">`. It contains `<div class="card-art art-tart" ...></div>`, then `<h3>Moss Pistachio Tart</h3>`, then a description `<p>` and `<p class="price">$6</p>`.
- style.css: colors live in `:root` (`--accent-dark`, `--cream`, `--crust`). The rule `.card p { color: var(--muted); }` styles card paragraphs, so the tag is a `<span>` to avoid it. The line `.price { font: 700 1.1rem system-ui, sans-serif; color: var(--accent-dark) !important; }` sits just above `.card-art { height: 8rem; ...}`.

## Steps
1. In `index.html`, find `<h3>Moss Pistachio Tart</h3>` (it appears once) and replace it with these two lines, keeping the same indentation:
   `<span class="tag" data-testid="sold-out-tag">Sold out by 2 pm</span>`
   `<h3>Moss Pistachio Tart</h3>`
2. In `style.css`, directly after the line starting `.price { font: 700 1.1rem system-ui`, add a `.tag` rule: `display: inline-block`, `margin-bottom: 0.6rem`, `padding: 0.15rem 0.7rem`, `border-radius: 999px`, `background: var(--accent-dark)`, `color: #fff`, `font: 700 0.8rem system-ui, sans-serif`.
3. Run `node .crew/bin/check.mjs tart-sold-out-tag` and fix anything it reports.
4. Commit in the lane with a short message.

## Do not touch
- The Hollow Rye Loaf and Lantern Buns cards.
- The tart's name, description, price and picture block.
- The header, hero, main button and footer.
- serve.mjs, build.mjs, package.json and `.crew/`.
- Any other `.card` or `.card p` rule in style.css. Add only the new `.tag` rule.

## Stop if
- `<h3>Moss Pistachio Tart</h3>` is not found exactly once in index.html.
- `npm run build` fails before any edit.
- The change would need a new file or a new dependency.

## Done when
- Home: the Moss Pistachio Tart card shows a small dark-brown pill reading "Sold out by 2 pm" with white text, between the card picture and the "Moss Pistachio Tart" title.
- Home-phone: the same pill shows on the tart card, the whole text is on one line or wraps cleanly inside the card, and the page has no sideways scroll.
- Both pages: the Hollow Rye Loaf and Lantern Buns cards, the header, the hero and the footer look the same as before. The tart card is taller only by the height of the pill.
