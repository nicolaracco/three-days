/**
 * The Vigilant overlay (spec 0022): the tiles where a ranged alien can see the
 * protagonist. The scene draws them as they are.
 */

import type { TilePos } from "../world/grid";
import { hasLoS } from "../world/los";
import { allTiles, isWalkable } from "../world/map";
import type { RunState } from "./run-state";

/**
 * Every walkable tile in line of sight of a ranged alien, or none without the
 * Vigilant trait. An alien does not count for the tile it stands on.
 */
export function vigilantTiles(state: RunState): TilePos[] {
  if (!state.traits.includes("vigilant")) return [];
  const { map } = state;
  const ranged = state.enemies.filter((e) => e.kind === "ranged");
  return allTiles(map)
    .map(({ pos }) => pos)
    .filter(
      (pos) =>
        isWalkable(map, pos) &&
        ranged.some(
          ({ position }) =>
            !(position.col === pos.col && position.row === pos.row) &&
            hasLoS(position, pos, map),
        ),
    );
}
