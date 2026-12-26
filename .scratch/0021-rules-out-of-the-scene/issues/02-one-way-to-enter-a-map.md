# 02: One way to enter a map

**Status:** ready-for-agent
**Blocked by:** [ticket 17](../../as-built-audit/issues/17-one-way-source-folders.md) of the as-built audit

**What to build:** Day 1 and Day 2 put the protagonist on their map through the same function, so a trait effect that applies on each map is written once. Play is unchanged.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 4, stories 29 to 32. It comes before parts 2 and 3 because nothing in it depends on them, and ticket 04 is simpler afterwards.

- [ ] One internal function sets the start tile, AP, items on the map, turn count and the trait effects of entering a map. Starting a run and entering Day 2 both use it.
- [ ] Athletic, Resourceful and Hypochondriac behave the same on both days, each proven by a test on each day.
- [ ] HP, starting inventory, rounds, magazines and the weapon in hand are set when a run starts and carry into Day 2.
- [ ] The existing tests for starting a run and entering Day 2 pass unchanged.
- [ ] Typecheck, lint and tests pass.
