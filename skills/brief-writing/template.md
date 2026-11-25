# <name>: <what changes for the viewer>

- **Why:** <one or two sentences>
- **Pages:** <page names from .crew/config.json, comma separated>
- **Read first:**
  - `<file>`: find `<exact snippet>`
- **Steps:**
  1. In `<file>`, find `<exact text>` and replace it with `<new text>`.
  2. <next edit>
- **Do not touch:** <files and areas that must stay as they are>
- **Stop if:** <conditions where the builder says BLOCKED and changes nothing more>
- **Done when:**
  - <Page: what the picture shows after the change>
  - <Page: what still looks the same on purpose>

<!-- Worked example, delete when copying:

# evening-hours: the footer shows opening hours

- **Why:** Visitors ask when the shop is open and the page does not say.
- **Pages:** home, home-phone
- **Read first:**
  - `index.html`: find `<footer>` and the line `<p>Lantern Lane Books</p>`
- **Steps:**
  1. In `index.html`, find `<p>Lantern Lane Books</p>` and replace it with `<p>Lantern Lane Books</p><p>Open daily 18:00-23:00</p>`.
- **Do not touch:** `styles.css`, the header, the button.
- **Stop if:** `<p>Lantern Lane Books</p>` is not in `index.html`.
- **Done when:**
  - home: the footer shows "Open daily 18:00-23:00" under the shop name.
  - home-phone: the same text is visible in the footer without being cut off.
  - home: the header and the button look the same as before.
-->
