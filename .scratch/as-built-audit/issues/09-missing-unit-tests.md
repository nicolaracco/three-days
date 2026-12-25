# 09: Spec criteria marked [unit] that have no test

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** each criterion below has a test that fails if the behaviour breaks. The audit found the behaviour itself correct unless noted. Stun is covered by ticket 05.

- [ ] 0007: the procgen retry path, and `stitch` returning null when the target exceeds connector capacity.
- [ ] 0007: the overlap test checks all sampled seeds, not only the first that succeeds.
- [ ] 0009: `reachableTiles` accepts an exit.
- [ ] 0010: every item slot is realised on the generated map. (Whether every map must have an item is ticket 10.)
- [ ] 0012: a ranged alien with every neighbour blocked stays idle (the current test also accepts "moved").
- [ ] 0013: no extra medkit without Resourceful.
- [ ] 0014: cover counts for lobby and rooftop, and cover aggregation in procgen.
- [ ] 0014: a miss reports `killed: false` and advances `rngState`, asserted unconditionally.
- [ ] 0015: `getWeapon("pistol")` stats, and AP spent on a miss.
