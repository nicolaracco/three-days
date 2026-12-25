# 01: Desktop landscape shows "Rotate to portrait" and locks the run

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** a run is playable in a landscape desktop browser. The rotate overlay appears only on touch devices held in landscape, as spec 0002 asked and ADR-0008 requires.

Reproduced on 2026-12-25 in Chromium at 1280x800: pick two traits, start, and the overlay covers the run and blocks input. `RunScene.checkOrientation` tests only `scale.isPortrait`, which follows the screen's orientation.

- [ ] A run started in a landscape desktop browser shows no overlay and accepts input.
- [ ] A touch device in landscape still shows the overlay and blocks input.
- [ ] Rotating a touch device back to portrait resumes the run.
- [ ] The decision of when to lock is a tested function outside the scene.
