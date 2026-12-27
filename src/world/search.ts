/**
 * The search of the map (spec 0022): breadth-first over tiles that share an
 * edge. Walls are always closed. The caller says which other tiles are, so
 * occupants and trait gates stay a matter for the rules.
 *
 * Every step costs the same, so breadth-first finds the shortest path.
 */

import type { TilePos } from "./grid";
import { type Day1Map, isWalkable } from "./map";

/** A yes-or-no question about a tile, such as "is it closed?". */
export type TileTest = (pos: TilePos) => boolean;

/** A tile the search got to, and how many steps it is from the start. */
export interface ReachedTile {
  pos: TilePos;
  distance: number;
}

interface Visit extends ReachedTile {
  previous: Visit | null;
}

/**
 * Up, right, down, left. The order decides which of several equally short
 * paths is taken, so changing it changes how units walk.
 */
const NEIGHBOURS: readonly TilePos[] = [
  { col: 0, row: -1 },
  { col: 1, row: 0 },
  { col: 0, row: 1 },
  { col: -1, row: 0 },
];

/** Visits every open tile, nearest first, beginning with the start itself. */
function* visits(
  map: Day1Map,
  from: TilePos,
  isClosed: TileTest,
): Generator<Visit> {
  if (!isWalkable(map, from)) return;
  const key = (pos: TilePos) => `${pos.col},${pos.row}`;
  const seen = new Set([key(from)]);
  const queue: Visit[] = [{ pos: from, distance: 0, previous: null }];
  // The queue grows while it is read.
  for (const visit of queue) {
    yield visit;
    for (const step of NEIGHBOURS) {
      const pos = {
        col: visit.pos.col + step.col,
        row: visit.pos.row + step.row,
      };
      if (seen.has(key(pos)) || !isWalkable(map, pos) || isClosed(pos)) {
        continue;
      }
      seen.add(key(pos));
      queue.push({ pos, distance: visit.distance + 1, previous: visit });
    }
  }
}

/**
 * A shortest path from `from` to the nearest tile that `isGoal` accepts, both
 * included, or null when there is none.
 *
 * `from` is never closed, and it can be the goal: a caller that has to leave
 * it says so in `isGoal`. A closed tile is never the goal.
 */
export function shortestPath(
  map: Day1Map,
  from: TilePos,
  isClosed: TileTest,
  isGoal: TileTest,
): TilePos[] | null {
  for (const visit of visits(map, from, isClosed)) {
    if (!isGoal(visit.pos)) continue;
    const path: TilePos[] = [];
    for (let v: Visit | null = visit; v !== null; v = v.previous) {
      path.push(v.pos);
    }
    return path.reverse();
  }
  return null;
}

/** Every tile that can be reached from `from`, itself first, nearest first. */
export function reachedTiles(
  map: Day1Map,
  from: TilePos,
  isClosed: TileTest,
): ReachedTile[] {
  return Array.from(visits(map, from, isClosed), ({ pos, distance }) => ({
    pos,
    distance,
  }));
}
