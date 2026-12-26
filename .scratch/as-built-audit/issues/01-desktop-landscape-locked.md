# 01: Desktop landscape shows "Rotate to portrait" and locks the run

**Status:** resolved
**Blocked by:** None

**What to build:** a run is playable in a landscape desktop browser. The rotate overlay appears only on touch devices held in landscape, as spec 0002 asked and ADR-0008 requires.

Reproduced on 2026-12-25 in Chromium at 1280x800: pick two traits, start, and the overlay covers the run and blocks input. `RunScene.checkOrientation` tests only `scale.isPortrait`, which follows the screen's orientation.

- [x] A run started in a landscape desktop browser shows no overlay and accepts input.
- [x] A touch device in landscape still shows the overlay and blocks input.
- [x] Rotating a touch device back to portrait resumes the run.
- [x] The decision of when to lock is a tested function outside the scene.

## Comments

**2026-12-25:** Fixed. `isRotationRequired` in `src/systems/orientation.ts` decides, and `RunScene.checkOrientation` applies it. "Touch device" means the primary pointer is a finger (`pointer: coarse`), so a laptop with a touchscreen stays playable.

Checked in Chromium, on a 1280x800 desktop and an emulated touch phone: the overlay and input behave as asked. The third box stays open because the run resumes in a half-size canvas there ([ticket 13](13-canvas-size-stale-after-rotation.md), an older and separate bug). Left for a human: rotate a real iPhone in Safari mid-run and back, on the preview URL, then set this to `resolved`.

**2026-12-26:** The maintainer checked it on a real iPhone and reported that it works.
