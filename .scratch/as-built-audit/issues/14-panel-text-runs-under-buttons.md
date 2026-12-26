# 14: Some exit captions are hidden

**Status:** resolved
**Blocked by:** None

**What to build:** every exit caption on screen is visible. The panel text that runs under the buttons is covered by [spec 0019](../../../docs/specs/0019-weapon-in-hand-and-action-area.md), which redesigns the panel.

Found while checking ticket 07. All of this was there before it, but its larger text made captions overlap more often.

- An exit on the top row of a tall map has its caption under the HUD. Calculated for 37 of 500 seeds.
- Two exits near each other on the same row have overlapping captions, which spec 0009 rules out. Calculated for 5 of 500 seeds, up from 2 before ticket 07: 180, 196, 231, 310 and 342.

- [x] No exit caption is hidden by the HUD or by another caption.
- [x] Manual check on iPhone Safari portrait.

## Comments

**2026-12-26:** Fixed in code. A caption still sits above its exit, but goes below it when the HUD could cover it at any camera scroll, or when it would overlap the other caption. `exitCaptionRects` in `src/systems/map-view.ts` decides, with unit tests; the scene only draws the result.

- Calculated for 50,000 seeds with the caption sizes measured in Chromium: none is hidden by the HUD, the panel or the other caption. The unit test repeats this for 2,000 seeds.
- Seen in Chromium: seeds 180 and 196 (exits near each other), 4 (exit on the top row) and 64 (a map that scrolls vertically).

Left for a human: a short look at the captions on desktop and iPhone Safari portrait on the preview URL, then set this to `resolved`. Two adjacent exits have one caption above and one below, so check that it is clear which is whose.

**2026-12-26:** The maintainer checked it on an iPhone and reported that it works. On desktop it was only seen in Chromium, as listed above.
