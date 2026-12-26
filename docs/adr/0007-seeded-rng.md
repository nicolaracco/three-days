# ADR-0007: Seeded RNG

**Status:** Accepted
**Date:** 2026-04-26

## Context

A run involves randomness in many places: chunk selection and stitching, enemy/item placement, hit rolls, loot drops, character generation. The same run must be reproducible from start to end — for debugging (the dev sees a bug, replays the seed, diagnoses), for tests (deterministic outcomes), and for the run-history record (a stranger could in principle re-play their own run).

`Math.random()` is unseeded. Mixing it with a seeded RNG produces non-reproducible runs that are *almost* deterministic, which is worse than fully non-deterministic.

## Decision

- All randomness in game logic flows through a seeded RNG in `world/rng.ts`.
- Every `RunState` carries the seed it was created from.
- `Math.random()` is **forbidden** in `systems/`, `world/`, `procgen/`, `scenes/`, and `ui/` for any decision that affects gameplay.
- Cosmetic randomness (e.g. footstep variation that doesn't gate logic) may use `Math.random()` if it is genuinely orthogonal to game state — but the default answer is "use the seeded RNG anyway."

## Alternatives considered

- **`Math.random()` everywhere** — fastest, breaks reproducibility. Rejected.
- **Multiple RNG streams (one for procgen, one for combat, one for AI)** — clean but more machinery than this build needs. The single-stream approach plus careful call ordering is enough at this scope.

## Consequences

- Positive: Run reproducibility is automatic. Debug sessions and tests both benefit.
- Positive: Run-history can record `{ seed, choices }` and re-play deterministically.
- Negative: Any change to call ordering inside a turn (e.g. resolving move, then attack, then enemy turn in a different order) changes the resulting RNG path. Tests must account for this when seeds are pinned.
- Negative: Insertion of new RNG calls in mid-development invalidates pinned-seed snapshots in tests. Acceptable; we re-pin.

## Verification

- `src/architecture.test.ts` fails on `Math.random` anywhere in `src/`. A cosmetic use that this ADR allows would need an exception there.
- `world/rng.ts` exports a typed RNG factory and the gameplay primitives (`pickOne`, `roll01`, `intInRange`, `nextRoll01`).
- `RunState` includes a `seed: number` field set at creation and never reassigned.

## Amendments

**2026-12-25, checked against the code:**

- Randomness takes two forms. Map generation uses the stateful generator from `createRng`. Combat keeps its position in `RunState.rngState` and advances it with the pure `nextRoll01`, so attack reducers stay pure (ADR-0012, spec 0014).
- The two forms share one stream. `createRunState` builds the map from the run seed, then starts `rngState` at the generator's final `state()`, so combat continues after procgen's last draw and never repeats it. Before [ticket 02](../../.scratch/as-built-audit/issues/02-combat-rng-replays-procgen.md) both started from the seed, and combat replayed the numbers that built the map.
- Because the stream is shared, a change to the number of draws procgen makes also changes the combat rolls of every seed.
- The seed comes from the clock at the start of a run and is never shown to the player or accepted as input. A run is reproducible in tests and code, but not yet from a bug report.
