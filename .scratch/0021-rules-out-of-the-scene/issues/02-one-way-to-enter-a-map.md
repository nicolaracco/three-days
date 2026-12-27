# 02: One way to enter a map

**Status:** resolved
**Blocked by:** [ticket 17](../../as-built-audit/issues/17-one-way-source-folders.md) of the as-built audit

**What to build:** Day 1 and Day 2 put the protagonist on their map through the same function, so a trait effect that applies on each map is written once. Play is unchanged.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 4, stories 29 to 32. It comes before parts 2 and 3 because nothing in it depends on them, and ticket 04 is simpler afterwards.

- [x] One internal function sets the start tile, AP, items on the map, turn count and the trait effects of entering a map. Starting a run and entering Day 2 both use it.
- [x] Athletic, Resourceful and Hypochondriac behave the same on both days, each proven by a test on each day.
- [x] HP, starting inventory, rounds, magazines and the weapon in hand are set when a run starts and carry into Day 2.
- [x] The existing tests for starting a run and entering Day 2 pass unchanged.
- [x] Typecheck, lint and tests pass.

## Comments

**2026-12-27:** Built. `enterMap` in `src/systems/run-state.ts` is internal; `createRunStateFromMap` and `transitionToDay2` both use it.

- New tests check Athletic, Resourceful and Hypochondriac on Day 1, the Lobby and the Rooftop, and what carries into Day 2. They passed on the old code too, since play is unchanged. Breaking `enterMap` on purpose, one trait effect or carried value at a time, made them fail each time.
- The old and new code gave identical states for 200 seeds with every pair of traits, at the run start and after each exit from a used Day 1 state. The comparison was not kept.
- The existing tests pass unchanged. Not played in a browser.
