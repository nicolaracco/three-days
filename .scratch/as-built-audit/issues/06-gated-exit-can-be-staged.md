# 06: A non-Athletic protagonist can stage a move to the fire escape

**Status:** resolved
**Blocked by:** None

**What to build:** without Athletic, the fire escape never offers a move, and the panel says why (spec 0013).

Found by reading the code. A tap in range shows the staged halo and a confirm button. Confirming then does nothing, because `commitMove` rejects the move and the scene drops the failure.

- [x] The gated exit cannot be staged without the trait. (The map already leaves it unmarked.)
- [x] Selecting it still explains the trait gate.
- [x] With Athletic, behaviour is unchanged.

## Comments

**2026-12-25:** Fixed. `planMove` in `systems/run-state.ts` holds every check `commitMove` makes. The scene now asks it before marking, describing or staging a move, so it offers only moves that will be accepted.

This also covers tiles whose shortest path crosses the gated exit, which had the same dead confirm button. Out of 300 seeds, one map had such tiles. They are now unmarked and read "Out of range".

Checked in Chromium at 1280x800 and 390x844, on one map with the enemies removed. Without Athletic, tapping the exit drops the staged move, shows no button and names the trait gate. With Athletic, the exit stages and a second tap leads to the rooftop.

Not checked: iPhone Safari on the preview URL, and a path crossing the gate in the running game (unit test only).
