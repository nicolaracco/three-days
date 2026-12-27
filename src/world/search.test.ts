import { describe, expect, test } from "bun:test";
import type { TilePos } from "./grid";
import { mapFromDrawing } from "./map-drawing";
import { type TileTest, reachedTiles, shortestPath } from "./search";

const at = (col: number, row: number): TilePos => ({ col, row });

/** True on exactly the given tiles. */
const on =
  (...tiles: TilePos[]): TileTest =>
  (pos) =>
    tiles.some((t) => t.col === pos.col && t.row === pos.row);

const NOTHING = on();

const ROOM = mapFromDrawing(`
  ...
  ...
  ...
`);

describe("shortestPath", () => {
  test("runs from the start to the goal, both included", () => {
    const corridor = mapFromDrawing("....");
    expect(shortestPath(corridor, at(0, 0), NOTHING, on(at(2, 0)))).toEqual([
      at(0, 0),
      at(1, 0),
      at(2, 0),
    ]);
  });

  test("takes the first of up, right, down, left when several are as short", () => {
    const paths = [at(2, 0), at(2, 2), at(0, 2), at(0, 0)].map((goal) =>
      shortestPath(ROOM, at(1, 1), NOTHING, on(goal)),
    );
    expect(paths.map((path) => path?.[1])).toEqual([
      at(1, 0),
      at(2, 1),
      at(1, 2),
      at(1, 0),
    ]);
  });

  test("goes around walls and closed tiles", () => {
    const map = mapFromDrawing(`
      ...
      .#.
      ...
    `);
    expect(shortestPath(map, at(0, 1), on(at(1, 0)), on(at(2, 1)))).toEqual([
      at(0, 1),
      at(0, 2),
      at(1, 2),
      at(2, 2),
      at(2, 1),
    ]);
  });

  test("crosses exits and can end on one, gated or not", () => {
    const map = mapFromDrawing(".SF");
    expect(shortestPath(map, at(0, 0), NOTHING, on(at(2, 0)))).toEqual([
      at(0, 0),
      at(1, 0),
      at(2, 0),
    ]);
  });

  test("ends on the nearest of several goals", () => {
    const map = mapFromDrawing(".....");
    const path = shortestPath(map, at(1, 0), NOTHING, on(at(4, 0), at(0, 0)));
    expect(path).toEqual([at(1, 0), at(0, 0)]);
  });

  test("is the start alone when the start is a goal, even if closed", () => {
    const start = at(1, 1);
    expect(shortestPath(ROOM, start, on(start), on(start))).toEqual([start]);
  });

  test.each([
    ["walled off", ".#.", NOTHING, at(2, 0)],
    ["behind a closed tile", "...", on(at(1, 0)), at(2, 0)],
    ["closed itself", "...", on(at(2, 0)), at(2, 0)],
    ["a wall", "..#", NOTHING, at(2, 0)],
    ["off the map", "...", NOTHING, at(3, 0)],
  ])("is null when the goal is %s", (_, drawing, isClosed, goal) => {
    const map = mapFromDrawing(drawing);
    expect(shortestPath(map, at(0, 0), isClosed, on(goal))).toBeNull();
  });
});

describe("reachedTiles", () => {
  test("lists every tile that can be reached with its distance, nearest first", () => {
    const map = mapFromDrawing(`
      ..#.
      .S#.
    `);
    expect(reachedTiles(map, at(0, 0), NOTHING)).toEqual([
      { pos: at(0, 0), distance: 0 },
      { pos: at(1, 0), distance: 1 },
      { pos: at(0, 1), distance: 1 },
      { pos: at(1, 1), distance: 2 },
    ]);
  });

  test("leaves out closed tiles and counts the way around them", () => {
    const reached = reachedTiles(ROOM, at(1, 0), on(at(1, 1)));
    expect(reached).toHaveLength(8);
    expect(reached).not.toContainEqual(
      expect.objectContaining({ pos: at(1, 1) }),
    );
    expect(reached).toContainEqual({ pos: at(1, 2), distance: 4 });
  });

  test("is empty from a wall or from off the map", () => {
    const map = mapFromDrawing("#.");
    expect(reachedTiles(map, at(0, 0), NOTHING)).toEqual([]);
    expect(reachedTiles(map, at(2, 0), NOTHING)).toEqual([]);
  });
});
