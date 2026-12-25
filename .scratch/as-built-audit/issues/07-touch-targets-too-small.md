# 07: Buttons and text fall below the touch and legibility minimums

**Status:** resolved
**Blocked by:** None

**What to build:** every button has a hit area of at least 44x44 logical px that lines up with what is drawn, and text meets ADR-0008's 14 px body minimum.

Found by reading the code:

- End Turn's hit area is shifted 22 px to the right, so the left quarter of the button is dead.
- The primary action button is 132x36 and Start is 200x40.
- HUD text is 13 px, trait descriptions 11 px, and hit-chance and exit labels 10 px.
- With two action buttons, "Medkit (1 AP)" and "Reload (2)" are probably too wide for the first slot.
- With two action buttons, the first keeps its full-width hit area, so a tap in the gap triggers it.

- [x] Every hit area is at least 44x44 and covers the whole drawn button.
- [x] Text is at least 14 px, or ADR-0008 is amended with the exceptions and why.
- [x] Labels fit in one-button and two-button layouts.
- [x] Manual check on iPhone Safari portrait.

## Comments

**2026-12-25:** Fixed in code. The action buttons' positions and hit areas, and End Turn's hit area, come from `systems/button-layout.ts`, which has unit tests. Start and the trait cards respond exactly where they are drawn.

- The HUD is 44 px tall instead of 40, so End Turn's full hit area fits inside it. The panel gave up the 4 px, and the map area is still 480 px.
- Action buttons are 132x44. Two buttons now stack instead of sharing the width: at 14 px, "Medkit (1 AP)" needs 110 px and half a slot was 62. The longest label is 119 px.
- All text is at least 14 px except the 9 px build tag, an exception recorded in ADR-0008.
- The larger map labels needed more than a new size. Exit captions are kept inside the map's edges, and both kinds of label have an outline and moved clear of the move costs.

Checked in Chromium: taps near all four corners, in the middle and just outside End Turn and each action button at 390x693, the same for End Turn and the first action button at 1280x800, and two corners of Start at 390x693.

Known limit: hit-chance labels of neighbouring enemies overlap more than before (added to ticket 08). Exit captions overlap each other on 5 of 500 seeds, up from 2, and some panel text is hidden behind buttons: both are ticket 14.

Left for a human: check iPhone Safari portrait on the preview URL, then set this to `resolved`.

**2026-12-25:** The maintainer checked on a phone and confirmed that the melee and pistol buttons, End Turn, the trait picker, and the exit captions and hit-chance labels all look fine.
