/**
 * Test helper: a map from a small text drawing, one line per row.
 *
 *     .  floor            S  stairwell
 *     #  wall             F  fire escape, behind its trait gate
 *     @  start tile       c  floor with cover
 *
 * Indentation and blank lines are ignored. Without an `@` the start tile is
 * the top-left one.
 */

import type { TilePos } from "./grid";
import type { Day1Map, Tile } from "./map";

export function mapFromDrawing(drawing: string): Day1Map {
  const rows = drawing
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const width = rows[0]?.length ?? 0;
  if (rows.some((row) => row.length !== width)) {
    throw new Error(`Uneven rows in map drawing:\n${rows.join("\n")}`);
  }
  const positionsOf = (symbol: string): TilePos[] =>
    rows.flatMap((line, row) =>
      [...line].flatMap((s, col) => (s === symbol ? [{ col, row }] : [])),
    );
  return {
    width,
    height: rows.length,
    start: positionsOf("@")[0] ?? { col: 0, row: 0 },
    tiles: rows.map((line) => [...line].map(tileFor)),
    spawnSlots: [],
    itemsOnMap: [],
    coverTiles: positionsOf("c"),
  };
}

function tileFor(symbol: string): Tile {
  switch (symbol) {
    case ".":
    case "@":
    case "c":
      return { kind: "floor" };
    case "#":
      return { kind: "wall" };
    case "S":
      return { kind: "exit", exitType: "stairwell", traitGate: null };
    case "F":
      return { kind: "exit", exitType: "fire-escape", traitGate: "athletic" };
    default:
      throw new Error(`Unknown symbol in map drawing: ${symbol}`);
  }
}
