import { describe, expect, test } from "bun:test";
import type { TilePos } from "./grid";
import { loadDay2Map } from "./map";
import { mapFromDrawing } from "./map-drawing";
import { hasLoS, tilesAlongLine } from "./los";
import { openTilePairs } from "./open-tile-pairs";

describe("tilesAlongLine", () => {
  test("collapses to a single tile when from === to", () => {
    const line = tilesAlongLine({ col: 3, row: 3 }, { col: 3, row: 3 });
    expect(line).toEqual([{ col: 3, row: 3 }]);
  });

  test("traces a horizontal line inclusive of endpoints", () => {
    const line = tilesAlongLine({ col: 1, row: 2 }, { col: 4, row: 2 });
    expect(line).toEqual([
      { col: 1, row: 2 },
      { col: 2, row: 2 },
      { col: 3, row: 2 },
      { col: 4, row: 2 },
    ]);
  });

  test("traces a perfect diagonal", () => {
    const line = tilesAlongLine({ col: 0, row: 0 }, { col: 3, row: 3 });
    expect(line).toEqual([
      { col: 0, row: 0 },
      { col: 1, row: 1 },
      { col: 2, row: 2 },
      { col: 3, row: 3 },
    ]);
  });
});

describe("hasLoS", () => {
  const FLOOR = mapFromDrawing(`
    .....
    .....
    .....
    .....
    .....
  `);

  test("self-LoS is true (degenerate)", () => {
    expect(hasLoS({ col: 2, row: 2 }, { col: 2, row: 2 }, FLOOR)).toBe(true);
  });

  test("adjacent tiles have LoS regardless of walls (no in-between)", () => {
    const map = mapFromDrawing("##");
    expect(hasLoS({ col: 0, row: 0 }, { col: 1, row: 0 }, map)).toBe(true);
  });

  test.each([
    ["horizontal", { col: 0, row: 1 }, { col: 4, row: 1 }],
    ["vertical", { col: 1, row: 0 }, { col: 1, row: 4 }],
    ["diagonal", { col: 0, row: 0 }, { col: 4, row: 4 }],
  ])("a clear %s line over floor returns true", (_, from, to) => {
    expect(hasLoS(from, to, FLOOR)).toBe(true);
  });

  test.each([
    ["a wall on the line blocks LoS", "...#...", false],
    ["a wall at the endpoint does NOT block LoS", "......#", true],
    ["exit tiles are transparent (do not block)", "..S.F..", true],
  ])("%s", (_, drawing, sees) => {
    const map = mapFromDrawing(drawing);
    expect(hasLoS({ col: 0, row: 0 }, { col: 6, row: 0 }, map)).toBe(sees);
  });

  test("positions off the map block LoS", () => {
    expect(hasLoS({ col: 0, row: 0 }, { col: 7, row: 0 }, FLOOR)).toBe(false);
  });
});

describe("sight works in both directions", () => {
  test("lobby: the left and right halves give the same sight", () => {
    const { map } = loadDay2Map("lobby");
    const mirror = (t: TilePos): TilePos => ({
      col: map.width - 1 - t.col,
      row: t.row,
    });
    const uneven = openTilePairs(map).filter(
      ([a, b]) => hasLoS(a, b, map) !== hasLoS(mirror(a), mirror(b), map),
    );
    expect(uneven).toEqual([]);
  });

  for (const key of ["lobby", "rooftop"] as const) {
    test(`${key}: if A sees B, B sees A`, () => {
      const { map } = loadDay2Map(key);
      const pairs = openTilePairs(map);
      expect(pairs.length).toBeGreaterThan(1000);
      const oneWay = pairs.filter(
        ([a, b]) => hasLoS(a, b, map) !== hasLoS(b, a, map),
      );
      expect(oneWay).toEqual([]);
    });
  }
});
