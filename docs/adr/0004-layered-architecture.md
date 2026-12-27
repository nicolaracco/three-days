# ADR-0004: Layered architecture

**Status:** Accepted
**Date:** 2026-04-26

## Context

Phaser couples scene management, rendering, input, and asset loading. Without discipline, game logic ends up tangled with Phaser primitives, making it untestable and tying every change to the engine. The GDD treats combat feel and information design as gating quality requirements (§12.1, §12.2); both are easier to verify with logic that can be tested headlessly.

## Decision

Code is organized into five top-level layers under `src/`:

```
src/
├── main.ts        Phaser game config + bootstrap
├── scenes/        Phaser scenes only (Boot, Menu, Run, GameOver)
├── systems/       Game logic — Phaser-free where avoidable
├── procgen/       Chunk loading, stitching, validation, placement
├── data/          Read-only static JSON
└── ui/            HUD, menus, dialog rendering
```

Layer rules:

- **`data/`** is read-only at runtime. Loaded once; never mutated.
- **`systems/`** is testable without Phaser. Pure functions where possible. State mutations live here.
- **`scenes/`** glue Phaser to systems. They render and route input but **do not own** game logic.
- **`ui/`** consumes state. It does not produce state changes directly; it dispatches events that systems handle.
- **`procgen/`** is a sibling of `systems/` because it has its own surface area and test set; same Phaser-free discipline applies.

## Alternatives considered

- **Flat `src/` with no layer rules** — fastest to start, hardest to test. Rejected; combat feel depends on logic that can be exercised in a unit test.
- **Domain-driven feature folders (`combat/`, `procgen/`, `ui/`)** — would group by capability instead of layer, but mixes Phaser-coupled and Phaser-free code in the same folder. Rejected for clarity.
- **Class hierarchy of `Scene` subclasses owning their own systems** — Phaser idiomatic but inverts the dependency we want. Rejected; composition over inheritance.

## Consequences

- Positive: `systems/` can be tested with `bun test` and no DOM.
- Positive: Swapping a Phaser version, or even Phaser itself, is bounded to `scenes/` + `ui/`.
- Positive: `/code-review` has a clear set of grep targets for layer violations.
- Negative: A small amount of ceremony when a system needs to surface state to UI (event dispatch instead of direct call).

## Verification

- `src/architecture.test.ts` fails when a file imports against the order `scenes` → `ui` → `systems` → `procgen` → `world`, type-only imports included.
- It also fails on a Phaser import in `world/`, `procgen/` or `systems/` without a comment on the import. Whether the reason is good enough is for the reviewer.
- UI code does not compute game rules; it calls reducers (ADR-0012).
- `data/*.json` is imported directly or read via a typed loader; nothing writes to imported data objects.
- File names match the layer (`systems/foo.ts` next to `systems/foo.test.ts`).

## Amendments

**2026-12-25, checked against the code:**

- `procgen/` and `ui/` were empty. Generation lived in `systems/procgen.ts` and `systems/chunk.ts`, where spec 0005 put it. The HUD, inspection panel and overlays live in `RunScene`. The decision of 2026-12-26 below settles this.
- The scenes are Boot, Traits and Run. There is no Menu or GameOver scene; the run-end screen is an overlay in `RunScene`.
- UI calls reducers directly instead of dispatching events. See [ADR-0012](0012-immutable-run-state.md).
- Scenes not owning game logic is still the rule. The stun countdown broke it until 2026-12-25, when it moved to `enemyAct`: [ticket 05](../../.scratch/as-built-audit/issues/05-stun-rule-in-scene.md).

**2026-12-26** ([ticket 11](../../.scratch/as-built-audit/issues/11-empty-ui-and-procgen-layers.md)):

- A new layer, `world/`, holds what exists and its geometry: grid, map, items, enemies, weapons, traits, line of sight, pathfinding and the random number generator. `systems/` keeps the rules of a turn.
- The layers form one line: `scenes` → `ui` → `systems` → `procgen` → `world`. A file imports only from its own layer or one further along, and `src/architecture.test.ts` enforces it. `data/` can be imported by any layer and imports nothing. `main.ts` is exempt, and the root module `build-info.ts` follows the rule for `data/`.
- This replaces "`procgen/` is a sibling of `systems/`". Run creation calls the generator and the generator needs the map types, so as siblings the two would import each other.
- `ui/` decides what the player is shown and draws the HUD, inspection panel and overlays. The two jobs stay in separate files, and only the drawing files import Phaser.
- Rejected: keeping one `systems/` folder, which hides what depends on what, and leaving the interface in `RunScene`, which would grow with every UI spec.
- The folders and the test were built by [ticket 17](../../.scratch/as-built-audit/issues/17-one-way-source-folders.md). [Ticket 18](../../.scratch/as-built-audit/issues/18-move-interface-out-of-run-scene.md) moved the drawing out of `RunScene`: `ui/hud.ts`, `panel.ts` and `overlays.ts` each take what to show and report taps. What the player is offered and told is decided in `player-options.ts` and `status-text.ts`, which stay free of Phaser; the drawing files add only looks and button labels. The scene decides whether a tap counts.
