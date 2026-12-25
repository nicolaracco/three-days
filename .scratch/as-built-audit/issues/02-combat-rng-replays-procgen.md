# 02: Combat rolls replay the random numbers that built the map

**Status:** resolved
**Blocked by:** None

**What to build:** hit rolls are independent of the map layout, and the same seed still reproduces the same run (ADR-0007).

`createRunState` seeds procgen with the run seed, and `createRunStateFromMap` starts `rngState` from that same seed. Both use the same algorithm, so the first hit roll of a run equals procgen's first draw, which picks the chunk count. The audit sampled 20,000 seeds: on 3-chunk maps that first roll always landed inside the "probable" threshold. Spec 0014 intended one continuing stream.

- [x] Combat continues from procgen's final RNG state, or uses a stream derived from a different seed.
- [x] A test proves combat's first draws differ from procgen's first draws for the same seed.
- [x] A test proves the same seed gives the same map and the same combat rolls.
- [x] ADR-0007's amendment is updated to describe the result.

## Comments

**2026-12-25:** Combat continues procgen's stream, as spec 0014 intended. `createRunState` passes the generator's final `state()` as the starting `rngState`.
