/** Test helper: every unordered pair of different walkable tiles on a map. */

import type { TilePos } from "./grid";
import { type Day1Map, allTiles, isWalkable } from "./map";

export function openTilePairs(map: Day1Map): [TilePos, TilePos][] {
  const open = allTiles(map)
    .map(({ pos }) => pos)
    .filter((pos) => isWalkable(map, pos));
  return open.flatMap((a, i) =>
    open.slice(i + 1).map((b): [TilePos, TilePos] => [a, b]),
  );
}
