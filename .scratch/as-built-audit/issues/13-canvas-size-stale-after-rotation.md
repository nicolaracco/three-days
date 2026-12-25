# 13: Canvas keeps its old size after a phone is rotated

**Status:** needs-triage
**Blocked by:** None

**What to build:** after a phone is rotated, the canvas fits the screen again without a reload.

Reproduced on 2026-12-25 in Chromium with an emulated touch phone, on the traits screen as well as in a run. Portrait 390x664 gives a canvas of 373x664. Rotating to 750x342 leaves it at 373x664, so it overflows. Rotating back to portrait gives 192x342, about half size, and it stays that way. Not yet checked on a real iPhone, where the order of browser events may differ.

Likely cause, from reading Phaser 3.90's `ScaleManager`: the orientation handler calls `refresh()` at once, which scales the canvas from the old parent size and only then records the new one. Later checks compare against the recorded size, see no change, and never rescale.

- [ ] After rotating to landscape, the overlay fits the screen.
- [ ] After rotating back to portrait, the canvas has the same size as before.
- [ ] Both hold on a real iPhone in Safari.
