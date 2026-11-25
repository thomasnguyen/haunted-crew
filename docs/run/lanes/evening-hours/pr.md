# evening-hours: a slim banner under the header says the bakery is open late on Fridays

Opened by the Ferryman of The Haunted Crew. Built by Frankenstein, reviewed by the Grim Reaper. The owner merges.

## Done when

- On home and home-phone a slim banner sits directly under the header and reads "Open late on Fridays, until 11 pm".
- On home-phone the whole banner text is visible inside the 390 px screen and the page has no sideways scroll.
- Apart from moving down by the banner's height, the header, hero headline, main button and three product cards look the same as before on both pages.

## Review: PASS

- PASS - On home and home-phone a slim banner sits directly under the header and reads "Open late on Fridays, until 11 pm". - compare-home.png and compare-home-phone.png: the after side shows a full-width dark-brown strip right below the header with cream centered text "Open late on Fridays, until 11 pm"; the before side has no strip. The diff adds it right after </header> and before <main> (index.html:18).
- PASS - On home-phone the whole banner text is visible inside the 390 px screen and the page has no sideways scroll. - compare-home-phone.png: the banner text sits on one line with clear margins on both sides and nothing is cut off. shots.json reports pageWidth 390 = screenWidth 390 and overflowX false for the after shot.
- PASS - Apart from moving down by the banner's height, the header, hero headline, main button and three product cards look the same as before on both pages. - compare-home.png and compare-home-phone.png: header, headline, intro text, "See today's bakes" button and the Rye Loaf, Lantern Buns and Pistachio Tart cards have the same look, text and prices, only shifted down by the banner. The footer is unchanged too. files.txt lists only index.html and style.css, and none of them is on the "Do not touch" list. The check passed (build ok, exit 0).
- Not checked: hover and keyboard use, other browsers and screen widths besides 1440 and 390, how the banner wraps on screens narrower than 390 px, and whether the banner should appear only on Fridays (the brief asks for it always).

## Before and after

**home**

![home](compare-home.png)

**home-phone**

![home-phone](compare-home-phone.png)
