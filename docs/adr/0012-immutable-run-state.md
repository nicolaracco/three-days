---
status: accepted
---

# ADR-0012: Run state is an immutable value advanced by pure reducers

`RunState` is a plain object that nothing mutates in place. Every rule is a function in `systems/` that takes a `RunState` and returns a new one, and rules that can be refused return a tagged result (`{ ok: true, state, ... }` or `{ ok: false, reason }`) instead of throwing. Scenes call these functions directly, replace their copy of the state, and redraw; no event bus sits between them.

Recorded 2026-12-25 from the code as built. It amends [ADR-0002](0002-no-state-framework.md), which described mutable classes updated through Phaser events. Why the code took this shape instead of that one is not recorded anywhere, so do not read a reason into it.

## Considered Options

Spec 0002 left both choices open and resolved only the second explicitly:

- **Immutable updates or defensive copying.** The code settled on immutable updates.
- **Throwing or tagged results** for refused actions. Tagged results were chosen.

## Consequences

- A scene must redraw after replacing its state. Nothing notifies it.
- Randomness has to live in the state too: combat reads and advances `RunState.rngState` (see [ADR-0007](0007-seeded-rng.md)).
- Events promised in specs 0002, 0003 and 0004 (`event:move-committed` and similar) were never built and are not needed for rules.
- A rule computed in a scene escapes the reducers and their tests. The stun countdown did this until 2026-12-25: [ticket 05](../../.scratch/as-built-audit/issues/05-stun-rule-in-scene.md).

## Amendments

- 2026-12-27: the scene no longer calls the rules for actions and turns one by one. It calls `carryOut` or `endTurn`, which use them and return every consequence with its state ([ADR-0013](0013-consequences-played-back.md)). It still calls `putWeaponInHand` directly.
