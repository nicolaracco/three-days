# 04: The protagonist can still be moved after winning

**Status:** resolved
**Blocked by:** None

**What to build:** once the run ends, won or lost, map taps do nothing (spec 0011).

Found by reading the code. `handlePointerDown` checks for zero HP but not for `runEnd`, and neither does `commitStagedMove`. A win therefore leaves map input live behind the overlay.

- [x] Map taps after a win change nothing.
- [x] Rules reject actions once `runEnd` is set, with a unit test, so the scene is not the only guard.

## Comments

**2026-12-25:** Fixed. `handlePointerDown` now ignores map taps once `runEnd` is set. Moving, attacking, using an item and reloading are refused with `run-ended`, `advanceTurn` returns its input unchanged, and `enemyAct` is idle.

Checked in Chromium at 1280x800 and 390x844 with a lobby state set up one hit from victory: after killing the commander, taps on the map, the action area and End Turn changed nothing. With `runEnd` cleared by hand, the same map taps moved the protagonist again.
