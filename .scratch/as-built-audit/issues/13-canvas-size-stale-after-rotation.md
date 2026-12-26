# 13: Canvas keeps its old size after a phone is rotated

**Status:** resolved
**Blocked by:** None

**What to build:** after a phone is rotated, the canvas fits the screen again without a reload.

Reproduced on 2026-12-25 in Chromium with an emulated touch phone, on the traits screen as well as in a run. Portrait 390x664 gives a canvas of 373x664. Rotating to 750x342 leaves it at 373x664, so it overflows. Rotating back to portrait gives 192x342, about half size, and it stays that way. Not yet checked on a real iPhone, where the order of browser events may differ.

Likely cause, from reading Phaser 3.90's `ScaleManager`: the orientation handler calls `refresh()` at once, which scales the canvas from the old parent size and only then records the new one. Later checks compare against the recorded size, see no change, and never rescale.

- [x] After rotating to landscape, the overlay fits the screen.
- [x] After rotating back to portrait, the canvas has the same size as before.
- [x] Both hold on a real iPhone in Safari.

## Comments

**2026-12-26:** Fixed in `src/main.ts`. The likely cause above was right. A `ResizeObserver` on the canvas's parent now passes every new size to Phaser, after layout and whatever order the browser's events come in.

Checked in Chromium with an emulated touch phone, on the traits screen and in a run, before and after the fix:

| Step | Before | After |
| --- | --- | --- |
| Portrait 390x664 | 374x664 | 374x664 |
| Rotated to 750x342 | 374x664, overflows | 192x342, fits |
| Back to 390x664 | 192x342 | 374x664 |

- The result is the same with the orientation event before or after the size change, 0 to 900 ms apart.
- After rotating back, taps land on the right buttons. A desktop window still rescales when resized.
- There is no unit test: the bug depends on browser layout, and the bootstrap has no automated tests (ADR-0009).

Left for a human, on a real iPhone in Safari on the preview URL, then set this to `resolved`: the third box above, on the traits screen and in a run.

**2026-12-26:** The maintainer checked it on a real iPhone and reported that it works.
