# 09: Spec criteria marked [unit] that have no test

**Status:** resolved
**Blocked by:** None

**What to build:** each criterion below has a test that fails if the behaviour breaks. The audit found the behaviour itself correct unless noted. Stun is covered by ticket 05.

- [x] 0007: the procgen retry path, and `stitch` returning null when the target exceeds connector capacity.
- [x] 0007: the overlap test checks all sampled seeds, not only the first that succeeds.
- [x] 0009: `reachableTiles` accepts an exit.
- [x] 0010: every item slot is realised on the generated map. (Whether every map must have an item is ticket 10.)
- [x] 0012: a ranged alien with every neighbour blocked stays idle (the current test also accepts "moved").
- [x] 0013: no extra medkit without Resourceful.
- [x] 0014: cover counts for lobby and rooftop, and cover aggregation in procgen.
- [x] 0014: a miss reports `killed: false` and advances `rngState`, asserted unconditionally.
- [x] 0015: `getWeapon("pistol")` stats, and AP spent on a miss.

## Comments

**2026-12-26:** Done. Every criterion has a test, and each test was seen to fail when its rule was broken on purpose. Play is unchanged.

- `generateMap` takes an optional chunk library, so tests can supply a poor one that forces retries.
- The shipped chunks never overlap at three chunks, so checking all seeds could not catch a missing overlap check. A second test uses chunks that do collide.
- The old boxed-in alien test claimed to cover the fallback "step toward the protagonist" (spec 0012), but the alien in it could never move. It now asserts idle, and the fallback turned out to be unreachable: [ticket 15](15-unreachable-ranged-fallback.md).
