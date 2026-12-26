/**
 * Where the map and its exit captions sit on screen (ADR-0011, spec 0009).
 *
 * Pure functions. No Phaser. All values are logical px in scene space.
 */

import viewport from "../data/viewport.json";
import type { Rect, Size } from "./button-layout";
import { type GridConfig, type TilePos, tileToPixel } from "./grid";
import type { Day1Map, ExitType } from "./map";

const MAP_AREA_HEIGHT = viewport.MAP_AREA_BOTTOM - viewport.MAP_AREA_TOP;

/** Map dimensions in tiles. */
type MapSize = Pick<Day1Map, "width" | "height">;

/**
 * Each axis on its own: a map that fits the map area is centred in it, and a
 * larger one starts at its top-left so the camera can scroll across the rest.
 */
export function mapGrid(map: MapSize): GridConfig {
  const spareX = viewport.WORKING_WIDTH - map.width * viewport.TILE_SIZE;
  const spareY = MAP_AREA_HEIGHT - map.height * viewport.TILE_SIZE;
  return {
    offset: {
      x: Math.max(0, Math.floor(spareX / 2)),
      y: viewport.MAP_AREA_TOP + Math.max(0, Math.floor(spareY / 2)),
    },
    tileSize: viewport.TILE_SIZE,
  };
}

/** The area the camera can show: one screen, plus whatever the map overflows. */
export function cameraBounds(map: MapSize): Size {
  const overflowX = map.width * viewport.TILE_SIZE - viewport.WORKING_WIDTH;
  const overflowY = map.height * viewport.TILE_SIZE - MAP_AREA_HEIGHT;
  return {
    width: viewport.WORKING_WIDTH + Math.max(0, overflowX),
    height: viewport.WORKING_HEIGHT + Math.max(0, overflowY),
  };
}

/**
 * Where each exit's caption goes, given how large its text is. A caption sits
 * above its exit, or below it where the HUD or the other caption is in the way.
 */
export function exitCaptionRects(
  map: Day1Map,
  sizes: Partial<Record<ExitType, Size>>,
): Partial<Record<ExitType, Rect>> {
  const grid = mapGrid(map);
  const bounds = cameraBounds(map);
  // The HUD's lower edge in scene space when the camera is scrolled fully down.
  const lowestHudEdge =
    viewport.HUD_HEIGHT + bounds.height - viewport.WORKING_HEIGHT;

  const rects: Partial<Record<ExitType, Rect>> = {};
  for (const { exitType, pos } of exitsOf(map)) {
    const size = sizes[exitType];
    if (size === undefined) continue;
    const tile = tileToPixel(pos, grid);
    const centred = tile.x + (viewport.TILE_SIZE - size.width) / 2;
    const above: Rect = {
      width: size.width,
      height: size.height,
      x: Math.min(Math.max(centred, 0), bounds.width - size.width),
      y: tile.y + viewport.EXIT_CAPTION_OVERLAP_ABOVE - size.height,
    };
    const below: Rect = {
      ...above,
      y: tile.y + viewport.TILE_SIZE - viewport.EXIT_CAPTION_OVERLAP_BELOW,
    };
    const isClear =
      above.y >= lowestHudEdge &&
      !Object.values(rects).some((other) => overlaps(above, other));
    rects[exitType] = isClear ? above : below;
  }
  return rects;
}

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/** Every exit on the map, top row first. */
function exitsOf(map: Day1Map): { exitType: ExitType; pos: TilePos }[] {
  return map.tiles.flatMap((tiles, row) =>
    tiles.flatMap((tile, col) =>
      tile.kind === "exit"
        ? [{ exitType: tile.exitType, pos: { col, row } }]
        : [],
    ),
  );
}
