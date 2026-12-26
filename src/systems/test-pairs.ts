/** Test helper: every unordered pair of different walkable tiles on a map. */

import type { TilePos } from "./grid";
import type { Day1Map } from "./map";

export function openTilePairs(map: Day1Map): [TilePos, TilePos][] {
  const open: TilePos[] = map.tiles.flatMap((tiles, row) =>
    tiles.flatMap((tile, col) => (tile.kind === "wall" ? [] : [{ col, row }])),
  );
  return open.flatMap((a, i) =>
    open.slice(i + 1).map((b): [TilePos, TilePos] => [a, b]),
  );
}
