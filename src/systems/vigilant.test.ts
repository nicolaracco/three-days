import { describe, expect, test } from "bun:test";
import type { Enemy, EnemyKind } from "../world/enemy";
import { mapFromDrawing } from "../world/map-drawing";
import type { TraitId } from "../world/trait";
import { createRunStateFromMap } from "./run-state";
import { vigilantTiles } from "./vigilant";

function alien(kind: EnemyKind, col: number, row: number): Enemy {
  return {
    id: `${kind}-${col}-${row}`,
    kind,
    position: { col, row },
    currentAP: 2,
    maxAP: 2,
    currentHP: 3,
    maxHP: 3,
    weaponId: kind === "ranged" ? "alien-pistol" : "improvised-melee",
    stunnedTurns: 0,
    isCommander: false,
  };
}

/** The covered tiles as a drawing: `x` is covered, `-` is not. */
function overlay(
  drawing: string,
  enemies: Enemy[],
  traits: TraitId[] = ["vigilant", "marksman"],
): string[] {
  const map = mapFromDrawing(drawing);
  const covered = vigilantTiles(
    createRunStateFromMap({ seed: 1, map, enemies, traits }),
  );
  const symbols = Array.from({ length: map.height }, () =>
    Array.from({ length: map.width }, () => "-"),
  );
  for (const { col, row } of covered) {
    // A tile listed twice would be drawn twice, and so darker.
    expect(symbols[row][col]).toBe("-");
    symbols[row][col] = "x";
  }
  return symbols.map((row) => row.join(""));
}

/** Two rooms with no line of sight between them. */
const TWO_ROOMS = `
  @.#..
  ..#.S
  ..#F.
`;

const NOTHING = ["-----", "-----", "-----"];

describe("the Vigilant overlay (spec 0022)", () => {
  test("covers every walkable tile a ranged alien sees, exits included", () => {
    expect(overlay(TWO_ROOMS, [alien("ranged", 3, 0)])).toEqual([
      "----x",
      "---xx",
      "---xx",
    ]);
  });

  test("covers a ranged alien's own tile only when another ranged alien sees it", () => {
    expect(
      overlay(TWO_ROOMS, [alien("ranged", 3, 0), alien("ranged", 4, 2)]),
    ).toEqual(["---xx", "---xx", "---xx"]);
    expect(
      overlay(TWO_ROOMS, [alien("ranged", 3, 0), alien("ranged", 0, 0)]),
    ).toEqual(["-x--x", "xx-xx", "xx-xx"]);
  });

  test("covers nothing that only a melee alien sees", () => {
    expect(
      overlay(TWO_ROOMS, [alien("ranged", 3, 0), alien("melee", 0, 0)]),
    ).toEqual(["----x", "---xx", "---xx"]);
  });

  test("covers nothing once no ranged alien is left", () => {
    expect(overlay(TWO_ROOMS, [alien("melee", 3, 0)])).toEqual(NOTHING);
    expect(overlay(TWO_ROOMS, [])).toEqual(NOTHING);
  });

  test("covers nothing without the Vigilant trait", () => {
    expect(
      overlay(TWO_ROOMS, [alien("ranged", 3, 0)], ["athletic", "marksman"]),
    ).toEqual(NOTHING);
  });
});
