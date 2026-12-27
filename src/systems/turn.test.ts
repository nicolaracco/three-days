import { test, expect, describe } from "bun:test";
import { loadDay1Enemies } from "../world/enemy";
import type { TilePos } from "../world/grid";
import { loadDay1Map } from "../world/map";
import { mapFromDrawing } from "../world/map-drawing";
import { advanceTurn, createRunStateFromMap, type RunState } from "./run-state";
import { enemyAct, enemyStep } from "./turn";

/**
 * Fixture state for tests that need shape-stable assertions.
 * Uses the static 11×15 all-floor map and the static enemy at (5, 11).
 */
function fixtureState(): RunState {
  return createRunStateFromMap({
    seed: 1,
    map: loadDay1Map(),
    enemies: loadDay1Enemies(),
  });
}

/** Helper: get to the start of an enemy turn with all enemies refilled. */
function onEnemyTurn(): RunState {
  return advanceTurn(fixtureState());
}

/** Helper: place the protagonist `n` tiles north of the (single) enemy. */
function withProtagonistRelativeToEnemy(
  state: RunState,
  dCol: number,
  dRow: number,
): RunState {
  const e = state.enemies[0];
  return {
    ...state,
    protagonist: {
      ...state.protagonist,
      position: { col: e.position.col + dCol, row: e.position.row + dRow },
    },
  };
}

describe("enemyStep", () => {
  test("moves the enemy one tile toward the protagonist when path > 2", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -3); // 3 north
    const enemy = state.enemies[0];
    const startAP = enemy.currentAP;
    const startPos = enemy.position;
    const result = enemyStep(state, enemy.id);
    expect(result.moved).toBe(true);
    const moved = result.state.enemies[0];
    // One tile closer (north)
    expect(moved.position).toEqual({
      col: startPos.col,
      row: startPos.row - 1,
    });
    expect(moved.currentAP).toBe(startAP - 1);
  });

  test("returns moved=false when the enemy is already adjacent", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -1); // adjacent north
    const enemy = state.enemies[0];
    const result = enemyStep(state, enemy.id);
    expect(result.moved).toBe(false);
    expect(result.state).toEqual(state);
  });

  test("returns moved=false when the enemy has 0 AP", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -3);
    state = {
      ...state,
      enemies: state.enemies.map((e) => ({ ...e, currentAP: 0 })),
    };
    const result = enemyStep(state, state.enemies[0].id);
    expect(result.moved).toBe(false);
  });

  test("returns moved=false for an unknown enemyId", () => {
    const state = onEnemyTurn();
    const result = enemyStep(state, "no-such-id");
    expect(result.moved).toBe(false);
  });
});

describe("enemyAct", () => {
  test("attacks when adjacent + AP ≥ apCost", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -1);
    const beforeHP = state.protagonist.currentHP;
    const result = enemyAct(state, state.enemies[0].id);
    expect(result.kind).toBe("attacked");
    if (result.kind !== "attacked") throw new Error("unreachable");
    expect(result.state.protagonist.currentHP).toBe(beforeHP - result.damage);
    expect(result.attackerId).toBe(state.enemies[0].id);
  });

  test("moves toward the player when not adjacent", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -3);
    const result = enemyAct(state, state.enemies[0].id);
    expect(result.kind).toBe("moved");
    if (result.kind !== "moved") throw new Error("unreachable");
    expect(result.from).toEqual(state.enemies[0].position);
    expect(result.to).not.toEqual(state.enemies[0].position);
  });

  test("idle when adjacent but AP < apCost (can't attack and can't usefully move)", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -1);
    state = {
      ...state,
      enemies: state.enemies.map((e) => ({ ...e, currentAP: 1 })),
    };
    const result = enemyAct(state, state.enemies[0].id);
    expect(result.kind).toBe("idle");
  });

  test("idle when AP = 0", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -3);
    state = {
      ...state,
      enemies: state.enemies.map((e) => ({ ...e, currentAP: 0 })),
    };
    const result = enemyAct(state, state.enemies[0].id);
    expect(result.kind).toBe("idle");
  });

  test("idle for an unknown enemyId", () => {
    const state = onEnemyTurn();
    const result = enemyAct(state, "no-such-id");
    expect(result.kind).toBe("idle");
  });
});

describe("enemyAct ranged behavior (spec 0012)", () => {
  /**
   * Build a state with a single ranged enemy carrying the alien-pistol,
   * ready to act. The static 11×15 all-floor map gives clear LoS in
   * every direction.
   */
  function rangedFixture(): RunState {
    const base = onEnemyTurn();
    return {
      ...base,
      enemies: base.enemies.map((e) =>
        e.id === "alien-1"
          ? {
              ...e,
              kind: "ranged",
              weaponId: "alien-pistol",
              position: { col: 5, row: 11 },
            }
          : e,
      ),
    };
  }

  /** The ranged enemy at `position` on a drawn map, the protagonist on `@`. */
  function rangedOn(drawing: string, position: TilePos): RunState {
    const base = rangedFixture();
    const map = mapFromDrawing(drawing);
    return {
      ...base,
      map,
      protagonist: { ...base.protagonist, position: map.start },
      enemies: base.enemies.map((e) => ({ ...e, position })),
    };
  }

  test("attacks when LoS is clear and AP is sufficient", () => {
    const state = withProtagonistRelativeToEnemy(rangedFixture(), 0, -5);
    const result = enemyAct(state, state.enemies[0].id);
    expect(result.kind).toBe("attacked");
    if (result.kind !== "attacked") throw new Error("unreachable");
    expect(result.attackerId).toBe("alien-1");
  });

  test("with no LoS but a reachable LoS tile, the enemy moves toward it", () => {
    // The direct line is blocked. Going around either side restores LoS.
    const state = rangedOn(
      `
        .@.
        ...
        .#.
        .#.
        .#.
        ...
        ...
      `,
      { col: 1, row: 5 },
    );
    const result = enemyAct(state, "alien-1");
    expect(result.kind).toBe("moved");
    if (result.kind !== "moved") throw new Error("unreachable");
    // Moved to a side tile, still on row 5.
    expect(result.to.row).toBe(5);
    expect([0, 2]).toContain(result.to.col);
  });

  test("is idle when every neighbouring tile is blocked", () => {
    // The wall above also blocks line of sight.
    const state = rangedOn(
      `
        .@.
        .#.
        #.#
        .#.
      `,
      { col: 1, row: 2 },
    );
    expect(enemyAct(state, "alien-1")).toEqual({
      kind: "idle",
      state,
      enemyId: "alien-1",
    });
  });
});

describe("enemyAct after the run has ended (spec 0011)", () => {
  // Adjacent: would attack. Three tiles away: would move.
  test.each([-1, -3])(
    "is idle with the protagonist at row offset %d",
    (dRow) => {
      const state = withProtagonistRelativeToEnemy(onEnemyTurn(), 0, dRow);
      const enemyId = state.enemies[0].id;
      expect(enemyAct(state, enemyId).kind).not.toBe("idle");
      const ended: RunState = {
        ...state,
        runEnd: { kind: "lost", reason: "killed" },
      };
      expect(enemyAct(ended, enemyId)).toEqual({
        kind: "idle",
        state: ended,
        enemyId,
      });
    },
  );
});
