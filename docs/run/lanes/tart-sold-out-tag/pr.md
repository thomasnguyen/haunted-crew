# tart-sold-out-tag: the Moss Pistachio Tart card carries a small "Sold out by 2 pm" tag

Opened by the Ferryman of The Haunted Crew. Built by Frankenstein, reviewed by the Grim Reaper. The owner merges.

## Done when

- Home: the Moss Pistachio Tart card shows a small dark-brown pill reading "Sold out by 2 pm" with white text, between the card picture and the "Moss Pistachio Tart" title.
- Home-phone: the same pill shows on the tart card, the whole text is on one line or wraps cleanly inside the card, and the page has no sideways scroll.
- Both pages: the Hollow Rye Loaf and Lantern Buns cards, the header, the hero and the footer look the same as before. The tart card is taller only by the height of the pill.

## Review: PASS

- PASS - Home: the Moss Pistachio Tart card shows a small dark-brown pill reading "Sold out by 2 pm" with white text, between the card picture and the "Moss Pistachio Tart" title. - compare-home.png: the after side shows a dark-brown pill with white "Sold out by 2 pm" text under the green tart picture and above the "Moss Pistachio Tart" title. The before side has no pill. index.html adds the span right before the h3, and style.css adds the .tag rule with var(--accent-dark) and #fff.
- PASS - Home-phone: the same pill shows on the tart card, the whole text is on one line or wraps cleanly inside the card, and the page has no sideways scroll. - compare-home-phone.png: the after side shows the pill on the tart card with "Sold out by 2 pm" on one line, fully inside the card border. The page edges, cards and footer all sit inside the frame with nothing cut off on the right.
- PASS - Both pages: the Hollow Rye Loaf and Lantern Buns cards, the header, the hero and the footer look the same as before. The tart card is taller only by the height of the pill. - compare-home.png and compare-home-phone.png: header, hero, button, footer text and colours, and the Rye Loaf and Lantern Buns content (picture, title, text, price) are identical on both sides. The tart card is about one pill taller (about 20px on home). On the desktop home page the two neighbouring cards share the grid row, so their boxes stretch to the same height as the tart card. Their content does not move. The footer sits lower by the same amount. The diff touches only index.html and style.css, adds one span and one .tag rule, and files.txt names no "Do not touch" file. The check passed (check.log: build ok, exit 0).
- Not checked: hover and keyboard behaviour, screen reader output, other browsers and widths than the two shots, and the exact scroll width on the phone (only the picture shows no sideways overflow).

## Before and after

**home**

![home](compare-home.png)

**home-phone**

![home-phone](compare-home-phone.png)
