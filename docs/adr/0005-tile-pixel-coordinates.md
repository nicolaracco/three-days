# ADR-0005: Tile/pixel coordinate split

**Status:** Accepted
**Date:** 2026-04-26

## Context

Tactical-grid games have two coordinate spaces: tile coordinates (col, row) for game logic, and pixel coordinates (x, y) for rendering. Mixing the two is the most common bug class in this genre — passing a pixel value where a tile is expected (or vice versa) produces silent, off-by-tile-size bugs that look like everything else.

## Decision

- Tile space: `(col, row)`, origin top-left, both increasing rightward/downward. Type: `TilePos`.
- Pixel space: `(x, y)`, origin top-left, y-down (Phaser default). Type: `PixelPos`.
- All conversion goes through `world/grid.ts` (`tileToPixel`, `pixelToTile`).
- Function signatures keep the space explicit. `place(tile: TilePos)` and `draw(pixel: PixelPos)` — never `place({ x, y })` ambiguously.
- No `* TILE_SIZE` math inline in scenes, systems, or ui. The compiler refuses to mix `TilePos` and `PixelPos` without a conversion.

## Alternatives considered

- **Raw `{ x, y }` everywhere with comments** — convention is not type-checkable. Rejected; comments rot, types don't.
- **A single coordinate type with a `space` tag field** — runtime check instead of compile-time. Rejected for the same reason: type system is free to use.

## Consequences

- Positive: The most common bug class in the genre becomes a compile error.
- Positive: Unit tests for `world/grid.ts` are tiny but cover a load-bearing surface.
- Negative: Slight verbosity at conversion sites. Acceptable.

## Portrait constraint

ADR-0008 commits to iPhone Safari portrait at a working resolution around 360 × 640 logical px, **and** to a glyph-rich tile rendering (HP bar, threat icon, exit type / gate / item / cover markers, AP and hit-chance labels in targeting mode). Tile size is therefore not a free parameter — it is bounded above by "fits in a 360-wide canvas with enough columns to make a tactical map" and below by "glyphs remain legible at a phone-reading distance."

The chosen tile size lives in `data/balance.json` as a single constant (`TILE_SIZE`). It is the only place that constant is named; everything else flows through `world/grid.ts`. When the tile size changes, no scene or system needs to know.

## Verification

- `world/grid.ts` exports `TilePos`, `PixelPos`, `tileToPixel` and `pixelToTile`, and no other module converts between tiles and pixels.
- `src/architecture.test.ts` fails when a file other than `world/grid.ts` multiplies by the tile size.
- `rg "{ x:.*, y:" src/` results have either `TilePos` or `PixelPos` annotation nearby.

## Amendments

**2026-12-25, checked against the code:**

- `TILE_SIZE` lives in `data/viewport.json`, not `data/balance.json`.
- `world/grid.ts` also exports `GridConfig` (tile size and map offset, passed to both conversions), `isInMapArea` and `tilesInRange`.
- `RunScene` multiplies by `TILE_SIZE` in two places to get the map's size in pixels for camera placement. That measures a length and does not convert a position. New position math still goes through `world/grid.ts`.

**2026-12-26:** `RunScene` no longer multiplies by `TILE_SIZE`. `ui/map-view.ts` places the map and gets its size in pixels through `tileToPixel`, so only `world/grid.ts` multiplies by the tile size.

**2026-12-27:** `tilesInRange` is gone. The search in `world/search.ts` finds the tiles within reach ([spec 0022](../specs/0022-map-questions-and-search.md)).
