# 04: The protagonist can still be moved after winning

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** once the run ends, won or lost, map taps do nothing (spec 0011).

Found by reading the code. `handlePointerDown` checks for zero HP but not for `runEnd`, and neither does `commitStagedMove`. A win therefore leaves map input live behind the overlay.

- [ ] Map taps after a win change nothing.
- [ ] Rules reject actions once `runEnd` is set, with a unit test, so the scene is not the only guard.
