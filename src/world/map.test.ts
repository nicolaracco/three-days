import { test, expect, describe } from "bun:test";
import balance from "../data/balance.json";
import {
  type Tile,
  allTiles,
  isGateClosed,
  isWalkable,
  loadDay1Map,
  loadDay2Map,
  tileAt,
} from "./map";
import { mapFromDrawing } from "./map-drawing";

describe("loadDay1Map", () => {
  const map = loadDay1Map();

  test("matches the declared 11x15 shape", () => {
    expect(map.width).toBe(11);
    expect(map.height).toBe(15);
    expect(map.tiles).toHaveLength(15);
    for (const row of map.tiles) {
      expect(row).toHaveLength(11);
    }
  });

  test("start position is within bounds", () => {
    expect(map.start.col).toBeGreaterThanOrEqual(0);
    expect(map.start.col).toBeLessThan(map.width);
    expect(map.start.row).toBeGreaterThanOrEqual(0);
    expect(map.start.row).toBeLessThan(map.height);
  });

  test("every tile is a FloorTile in this spec (no walls yet)", () => {
    for (const row of map.tiles) {
      for (const tile of row) {
        expect(tile.kind).toBe("floor");
      }
    }
  });

  test("Tile tagged union admits FloorTile and WallTile", () => {
    const floor: Tile = { kind: "floor" };
    const wall: Tile = { kind: "wall" };
    expect(floor.kind).toBe("floor");
    expect(wall.kind).toBe("wall");
  });
});

describe("loadDay2Map (spec 0011)", () => {
  test("lobby returns a well-formed map with a commander", () => {
    const { map, enemies, key } = loadDay2Map("lobby");
    expect(key).toBe("lobby");
    expect(map.width).toBeGreaterThan(0);
    expect(map.height).toBeGreaterThan(0);
    expect(map.tiles).toHaveLength(map.height);
    for (const row of map.tiles) expect(row).toHaveLength(map.width);
    // Commander present with the boosted HP from the JSON.
    const commander = enemies.find((e) => e.isCommander);
    expect(commander).toBeDefined();
    expect(commander!.maxHP).toBe(balance.COMMANDER_HP);
    expect(commander!.currentHP).toBe(balance.COMMANDER_HP);
    expect(commander!.stunnedTurns).toBe(0);
  });

  test("rooftop returns a well-formed map with no commander but more enemies", () => {
    const lobby = loadDay2Map("lobby");
    const { map, enemies } = loadDay2Map("rooftop");
    expect(map.width).toBeGreaterThan(0);
    expect(map.height).toBeGreaterThan(0);
    expect(enemies.some((e) => e.isCommander)).toBe(false);
    // GDD §9.2: rooftop has more enemies than the lobby (proxy for
    // "more ranged enemies" until ranged ships).
    expect(enemies.length).toBeGreaterThan(lobby.enemies.length);
  });

  test("Day-2 maps contain zero exit tiles per GDD §9.3", () => {
    for (const key of ["lobby", "rooftop"] as const) {
      const { map } = loadDay2Map(key);
      for (const row of map.tiles) {
        for (const tile of row) {
          expect(tile.kind === "exit").toBe(false);
        }
      }
    }
  });

  test("start positions are inside the map and on a floor tile", () => {
    for (const key of ["lobby", "rooftop"] as const) {
      const { map } = loadDay2Map(key);
      expect(map.start.col).toBeGreaterThanOrEqual(0);
      expect(map.start.col).toBeLessThan(map.width);
      expect(map.start.row).toBeGreaterThanOrEqual(0);
      expect(map.start.row).toBeLessThan(map.height);
      expect(map.tiles[map.start.row][map.start.col].kind).toBe("floor");
    }
  });

  test("authored items land on floor tiles", () => {
    for (const key of ["lobby", "rooftop"] as const) {
      const { map } = loadDay2Map(key);
      for (const item of map.itemsOnMap) {
        expect(map.tiles[item.position.row][item.position.col].kind).toBe(
          "floor",
        );
      }
    }
  });

  test("authored enemies land on floor tiles", () => {
    for (const key of ["lobby", "rooftop"] as const) {
      const { map, enemies } = loadDay2Map(key);
      for (const enemy of enemies) {
        expect(map.tiles[enemy.position.row][enemy.position.col].kind).toBe(
          "floor",
        );
      }
    }
  });

  test("lobby has at least one ranged enemy (spec 0012)", () => {
    const { enemies } = loadDay2Map("lobby");
    const ranged = enemies.filter((e) => e.kind === "ranged");
    expect(ranged.length).toBeGreaterThanOrEqual(1);
    for (const r of ranged) {
      expect(r.weaponId).toBe("alien-pistol");
    }
  });

  test("rooftop has at least two ranged enemies (spec 0012, GDD §9.2)", () => {
    const { enemies } = loadDay2Map("rooftop");
    const ranged = enemies.filter((e) => e.kind === "ranged");
    expect(ranged.length).toBeGreaterThanOrEqual(2);
    for (const r of ranged) {
      expect(r.weaponId).toBe("alien-pistol");
    }
  });

  test("the lobby has cover and the rooftop has none (spec 0014)", () => {
    expect(loadDay2Map("lobby").map.coverTiles.length).toBeGreaterThanOrEqual(
      4,
    );
    expect(loadDay2Map("rooftop").map.coverTiles).toEqual([]);
  });
});

/** A floor, a wall and an exit in the last column and in the last row. */
const EDGES = mapFromDrawing(`
  @...
  ...#
  ...S
  .#F.
`);

const OFF_MAP = [
  ["above", { col: 1, row: -1 }],
  ["below", { col: 1, row: 4 }],
  ["left", { col: -1, row: 1 }],
  ["right", { col: 4, row: 1 }],
] as const;

describe("tileAt", () => {
  test.each([
    [{ col: 3, row: 0 }, { kind: "floor" }],
    [{ col: 3, row: 1 }, { kind: "wall" }],
    [
      { col: 3, row: 2 },
      { kind: "exit", exitType: "stairwell", traitGate: null },
    ],
    [{ col: 0, row: 3 }, { kind: "floor" }],
    [{ col: 1, row: 3 }, { kind: "wall" }],
    [
      { col: 2, row: 3 },
      { kind: "exit", exitType: "fire-escape", traitGate: "athletic" },
    ],
    [{ col: 3, row: 3 }, { kind: "floor" }],
  ] as const)("%j is %j", (pos, tile) => {
    expect(tileAt(EDGES, pos)).toEqual(tile);
  });

  test.each(OFF_MAP)("there is no tile %s the map", (_, pos) => {
    expect(tileAt(EDGES, pos)).toBeNull();
  });
});

describe("isWalkable", () => {
  test.each([
    ["a floor", { col: 3, row: 0 }, true],
    ["a wall", { col: 3, row: 1 }, false],
    ["an exit", { col: 3, row: 2 }, true],
    ["a floor", { col: 0, row: 3 }, true],
    ["a wall", { col: 1, row: 3 }, false],
    ["a gated exit", { col: 2, row: 3 }, true],
  ] as const)("%s at %j: %p", (_, pos, walkable) => {
    expect(isWalkable(EDGES, pos)).toBe(walkable);
  });

  test.each(OFF_MAP)("a position %s the map is not", (_, pos) => {
    expect(isWalkable(EDGES, pos)).toBe(false);
  });
});

describe("isGateClosed", () => {
  const map = mapFromDrawing("@#SF");
  const FIRE_ESCAPE = { col: 3, row: 0 };

  test("the fire escape is closed without Athletic, whatever else is picked", () => {
    expect(isGateClosed(map, FIRE_ESCAPE, [])).toBe(true);
    expect(isGateClosed(map, FIRE_ESCAPE, ["vigilant", "marksman"])).toBe(true);
  });

  test("the fire escape is open with Athletic", () => {
    expect(isGateClosed(map, FIRE_ESCAPE, ["vigilant", "athletic"])).toBe(
      false,
    );
  });

  test.each([
    ["a floor", 0],
    ["a wall", 1],
    ["the stairwell", 2],
    ["a position off the map", 4],
  ])("%s has no gate to close", (_, col) => {
    expect(isGateClosed(map, { col, row: 0 }, [])).toBe(false);
  });
});

test("allTiles lists every tile with its position, row by row from the top", () => {
  expect(allTiles(mapFromDrawing("@#\n.S"))).toEqual([
    { pos: { col: 0, row: 0 }, tile: { kind: "floor" } },
    { pos: { col: 1, row: 0 }, tile: { kind: "wall" } },
    { pos: { col: 0, row: 1 }, tile: { kind: "floor" } },
    {
      pos: { col: 1, row: 1 },
      tile: { kind: "exit", exitType: "stairwell", traitGate: null },
    },
  ]);
});
