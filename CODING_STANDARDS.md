# Coding standards

Read at review time. `/code-review` grades a diff against this file on its Standards axis. Typecheck, lint and tests already cover what tooling can catch.

## Architecture

- **ADRs bind.** For each ADR in `docs/adr/` that touches the changed area, run its Verification checks against the diff. Read its Amendments first.
- **Rules live in `systems/`.** Scenes render state and route input. A rule that exists only in a scene is a violation (ADR-0004).
- **State is immutable.** Rules are functions that return a new `RunState` or a tagged failure (ADR-0012).
- **Folders import one way:** `scenes` → `ui` → `systems` → `procgen` → `world`. A file imports only from its own folder or one further along. `data/` can be imported by any of them and imports nothing. `src/architecture.test.ts` checks this and the ADR rules a search can find (ADR-0004).
- **Phaser stays out of `systems/`, `procgen/` and `world/`.** An exception carries a `//` comment on the import saying why.
- **Randomness is seeded.** Game logic draws from `world/rng.ts` (ADR-0007).
- **Coordinates name their space.** Signatures use `TilePos` or `PixelPos`, and conversion goes through `world/grid.ts` (ADR-0005).
- **A decision that is hard to reverse, surprising and a real trade-off needs an ADR first.** Smaller conventions are added to this file. Neither is set by precedent in code.

## Code

- Every `any` carries a comment justifying it. Prefer `unknown` and narrowing.
- Variant data is a tagged union. Classes are for Phaser scenes, which share code by composition, not inheritance.
- Tunable numbers live in `src/data/*.json`.
- New names come from `GLOSSARY.md`. Existing identifiers that differ (`Connector`, `Day1Map` for Day 2) are not findings.
- Tests sit beside their source: `foo.ts` and `foo.test.ts`.
- Comments explain why.
- A spec or ADR links to a ticket for its state, and leaves out counts that a search can give. Copies go stale.
- A new dependency is justified in the change. If 30 lines would do, write the 30 lines.

## UI

- Every fact the player needs is visible on the map or in the inspection panel. Nothing depends on hover (ADR-0008).
- Hit areas are at least 44x44 logical px. Input uses pointer events only.
- UI drawn over the world is built with `pinToScreen`, and pointer handlers reject the HUD and panel bands before converting to world coordinates (ADR-0011).

## Quality bar

GDD §12 is the source for the bar. When a diff touches one of these areas, check it against that section:

| Area | Section |
| --- | --- |
| Hit, miss and damage feedback, enemy turn length, hit-chance consistency | §12.1 |
| What the player can always see | §12.2 |
| Palette, fonts, sprites | §12.3 |
| Sound for actions and UI | §12.4 |
| Hints, cause of death | §12.5 |

A review cannot confirm feel by reading code. List each affected manual play-test, for desktop and iPhone Safari portrait, and say whether there is a record that it was done.

## Scope

- The diff does what its spec asks. Extra behaviour is a finding, even when it is an improvement.
- These need explicit human approval and a GDD edit: a backend, runtime LLM, telemetry, multiplayer, accounts, quests, dialogue or procedural narrative, tutorial pop-ups, a mid-run save, a third enemy type, a fourth weapon, half cover, procgen on Day 2.
