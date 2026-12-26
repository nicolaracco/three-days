import { describe, expect, test } from "bun:test";
import type { Rect, Size } from "./button-layout";
import type { TilePos } from "../world/grid";
import type { Day1Map, ExitType, Tile } from "../world/map";
import { exitCaptionRects } from "./map-view";
import { generateMap } from "../procgen/procgen";
import { createRng } from "../world/rng";

/** What the two captions measure in the browser, outline included. */
const CAPTION_SIZE: Record<ExitType, Size> = {
  stairwell: { width: 165, height: 20 },
  "fire-escape": { width: 190, height: 20 },
};

/** A floor-only map with the given exits. */
function mapWithExits(
  width: number,
  height: number,
  exits: Partial<Record<ExitType, TilePos>>,
): Day1Map {
  const tiles: Tile[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, (): Tile => ({ kind: "floor" })),
  );
  for (const exitType of ["stairwell", "fire-escape"] as const) {
    const pos = exits[exitType];
    if (pos === undefined) continue;
    tiles[pos.row][pos.col] = { kind: "exit", exitType, traitGate: null };
  }
  return {
    width,
    height,
    start: { col: 0, row: 0 },
    tiles,
    spawnSlots: [],
    itemsOnMap: [],
    coverTiles: [],
  };
}

function exitRowOf(map: Day1Map, exitType: ExitType): number {
  return map.tiles.findIndex((row) =>
    row.some((tile) => tile.kind === "exit" && tile.exitType === exitType),
  );
}

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/**
 * Whether the HUD (above y 44) or the panel (from y 524) cuts into a caption at
 * some camera scroll that shows its whole exit. `exitRow` is the exit's row.
 */
function isHiddenWithExitInView(
  map: Day1Map,
  exitRow: number,
  rect: Rect,
): boolean {
  // Maps up to 15 rows fit in the 480 px map area and are centred in it.
  const overflow = map.height * 32 - 480;
  const exitTop = 44 + Math.max(0, -overflow / 2) + exitRow * 32;
  for (let scroll = 0; scroll <= Math.max(0, overflow); scroll++) {
    const exitInView = exitTop - scroll >= 44 && exitTop + 32 - scroll <= 524;
    const captionInView =
      rect.y - scroll >= 44 && rect.y + rect.height - scroll <= 524;
    if (exitInView && !captionInView) return true;
  }
  return false;
}

describe("exitCaptionRects (spec 0009)", () => {
  test("a caption sits above its exit, reaching 4 px into the tile", () => {
    // 10x10 map: 20 px side margins, first row at y 124, so row 5 is at 284.
    const map = mapWithExits(10, 10, { stairwell: { col: 5, row: 5 } });
    expect(exitCaptionRects(map, CAPTION_SIZE).stairwell).toEqual({
      x: 113.5,
      y: 268,
      width: 165,
      height: 20,
    });
  });

  test("a caption on the top row of a tall map goes below its exit, clear of the HUD", () => {
    // 15 rows fill the map area: the tile spans y 44 to 76, under a 44 px HUD.
    const map = mapWithExits(10, 15, { stairwell: { col: 5, row: 0 } });
    expect(exitCaptionRects(map, CAPTION_SIZE).stairwell?.y).toBe(68);
  });

  test("a caption the camera could scroll under the HUD goes below its exit", () => {
    // 20 rows scroll by up to 160 px. Row 2 spans y 108 to 140.
    const map = mapWithExits(10, 20, { stairwell: { col: 5, row: 2 } });
    expect(exitCaptionRects(map, CAPTION_SIZE).stairwell?.y).toBe(132);
  });

  test("a caption near the side of the map stays inside it", () => {
    const left = mapWithExits(10, 10, { stairwell: { col: 0, row: 5 } });
    expect(exitCaptionRects(left, CAPTION_SIZE).stairwell?.x).toBe(0);
    // 15 columns are 480 px wide, so the camera scrolls sideways.
    const right = mapWithExits(15, 10, { stairwell: { col: 14, row: 5 } });
    expect(exitCaptionRects(right, CAPTION_SIZE).stairwell?.x).toBe(315);
  });

  test("of two neighbouring exits on a row, the second has its caption below", () => {
    const map = mapWithExits(10, 10, {
      "fire-escape": { col: 4, row: 7 },
      stairwell: { col: 5, row: 7 },
    });
    // Row 7 spans y 348 to 380.
    const rects = exitCaptionRects(map, CAPTION_SIZE);
    expect(rects["fire-escape"]?.y).toBe(332);
    expect(rects.stairwell?.y).toBe(372);
  });

  test("on generated maps, no caption is hidden by the HUD, the panel or the other caption", () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const map = generateMap(createRng(seed));
      const rects = exitCaptionRects(map, CAPTION_SIZE);
      const { stairwell, "fire-escape": fireEscape } = rects;
      if (!stairwell || !fireEscape) {
        throw new Error(`seed ${seed} is missing a caption`);
      }
      const hidden = (["stairwell", "fire-escape"] as const).filter((type) =>
        isHiddenWithExitInView(
          map,
          exitRowOf(map, type),
          type === "stairwell" ? stairwell : fireEscape,
        ),
      );
      expect({ seed, hidden }).toEqual({ seed, hidden: [] });
      expect({ seed, overlap: overlaps(stairwell, fireEscape) }).toEqual({
        seed,
        overlap: false,
      });
    }
  });
});
