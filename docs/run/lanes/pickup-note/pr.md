# pickup-note: a short note under the main button says when to order for next-morning pickup

Opened by the Ferryman of The Haunted Crew. Built by Frankenstein, reviewed by the Grim Reaper. The owner merges.

## Done when

- On home and home-phone a small line directly under the "See today's bakes" button reads "Order by 4 pm for next-morning pickup".
- The footer and the three product cards look the same as before on both pages.

## Review: PASS

- PASS - On home and home-phone a small line directly under the "See today's bakes" button reads "Order by 4 pm for next-morning pickup". - compare-home.png: the after side shows a small, muted line "Order by 4 pm for next-morning pickup" directly under the button, above "Today's bakes". compare-home-phone.png: the same line sits directly under the button, fully visible and not cut off or overlapping. The diff matches: index.html:24 adds the <p class="pickup-note" data-testid="pickup-note"> right after the cta link, and style.css:67 sets font-size 0.9rem, color var(--muted) and margin 0.9rem 0 0.
- PASS - The footer and the three product cards look the same as before on both pages. - compare-home.png and compare-home-phone.png: the three cards (Hollow Rye Loaf $7, Lantern Buns $4, Moss Pistachio Tart $6) and the footer text ("Hollow Lane Bakery", "Open Tuesday to Sunday, 7 am to 6 pm. Sold out is sold out.", "Every name and bake on this page is made up.") are identical on both sides. They sit lower by the height of the new line, as expected. The diff does not touch the header, cards or footer markup.
- Check: check.log shows `npm run build`, build ok, exit 0. files.txt lists only index.html and style.css. No "Do not touch" file (serve.mjs, build.mjs, package.json) changed.
- Not checked: hover, focus and keyboard behaviour, other browsers and widths, the contrast ratio of the muted note colour, and whether the button link scrolls to the products.

## Before and after

**home**

![home](compare-home.png)

**home-phone**

![home-phone](compare-home-phone.png)
