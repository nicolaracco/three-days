# Spec 0016: Path-based movement

**Status:** In progress
**Related ADRs:** ADR-0004, ADR-0005, ADR-0008, ADR-0009
**Origin:** Reconstructed from code on 2026-12-25 (commit `278b76d`)

## Problem Statement

[spec 0002](0002-click-to-move-with-ap.md) priced a move by its straight-line tile distance and moved the protagonist instantly. Once an enemy could stand in the way, that price was wrong: a tile two steps away could need a four-step detour. The player also could not see which way the protagonist went.

## Solution

A move costs the AP of the shortest walkable path. The map only offers tiles whose real path fits the AP left. On confirm, the protagonist walks that path one tile at a time while the AP readout counts down.

## User Stories

1. As a player, I want the AP cost on a tile to equal the AP I will be charged, so that I can plan my turn.
2. As a player, I want detours around enemies and walls included in the cost, so that a blocked route does not surprise me.
3. As a player, I want a tile left out when its detour costs more AP than I have, so that every tile offered is one I can reach.
4. As a player, I want tiles occupied by enemies left out, so that I never try to walk through one.
5. As a player, I want every reachable tile and its cost shown at once, so that I can compare options without probing each tile.
6. As a player, I want the protagonist to walk tile by tile, so that I can see the route taken.
7. As a player, I want AP to tick down with each step, so that I can connect distance with cost.
8. As a player, I want the protagonist to move at the same pace as enemies, so that movement reads consistently.
9. As a player, I want my taps ignored during the walk, so that I cannot stage something from a tile I am only passing.
10. As a player, I want End Turn ignored during the walk, so that a turn cannot end halfway through a move.
11. As a player, I want the movement options cleared during the walk and redrawn on arrival, so that I never read stale costs.
12. As a player, I want pickups and exits to trigger only where the move ends, so that passing over a tile has no side effects.

## Implementation Decisions

- The path is a breadth-first shortest path over orthogonally adjacent tiles. Floor and exit tiles are walkable; walls and enemy tiles are not.
- The cost of a move is the number of steps times the move cost per tile. The cost shown and the AP charged both come from `planMove`, so they always agree. A tile that is off the map, blocked or unreachable has infinite cost.
- Reachable tiles are found by taking every tile within the AP radius, then keeping those whose path cost fits the AP left.
- Confirming a move returns the new run state together with the path, including both ends. The input state is unchanged.
- The rules resolve the move at once. The scene then plays it back, showing the position and remaining AP for each step.
- The protagonist and enemies share one step delay of 200 ms. The first step is immediate.
- Selection returns to the protagonist when the walk starts.

## Testing Decisions

- Tests check outcomes through the pure rule functions: cost, reachable set, resulting state and returned path. They do not check how the search runs.
- Covered: cost equals straight-line distance on open floor, cost rises when an enemy blocks the direct route, reachable tiles exclude blocked tiles and long detours, and the returned path includes both ends.
- The walk, the AP countdown and the input lock belong to the scene and are checked by manual play-test, on desktop and on iPhone Safari portrait:
  - Confirm a move of several tiles. The protagonist walks each tile and AP drops at each step.
  - Tap the map and End Turn during the walk. Nothing happens.
  - Stand so that an enemy blocks the direct route. The label shows the detour cost, and that is what is charged.

## Out of Scope

- Diagonal movement and terrain with different costs.
- Choosing between paths of equal length.
- Cancelling a move once it has started.
- Smooth interpolation between tiles.

## Further Notes

- This supersedes the straight-line cost and instant move in [spec 0002](0002-click-to-move-with-ap.md).
- Status evidence: commit `f9b9925` records that the user confirmed the tile-by-tile walk and the path-based costs. No desktop check is recorded, so this stays In progress.
- In a landscape desktop browser no move was possible at all until [ticket 01](../../.scratch/as-built-audit/issues/01-desktop-landscape-locked.md).
