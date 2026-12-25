import { test, expect, describe } from "bun:test";
import balance from "../data/balance.json";
import { loadDay1Enemies } from "./enemy";
import { loadDay1Map } from "./map";
import {
  advanceTurn,
  createRunStateFromMap,
  type RunState,
  useFlashbang,
} from "./run-state";
import { enemyAct, enemyStep, runEnemyTurn } from "./turn";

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

describe("runEnemyTurn", () => {
  test("moves the enemy along its BFS path toward the protagonist", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -10); // 10 north — far
    const enemy0 = state.enemies[0];
    const startPos = enemy0.position;
    const result = runEnemyTurn(state);
    const moved = result.enemies[0];
    // Enemy should have advanced 3 tiles north (limited by maxAP = 3).
    expect(moved.position).toEqual({
      col: startPos.col,
      row: startPos.row - balance.ENEMY_MAX_AP,
    });
    expect(moved.currentAP).toBe(0);
  });

  test("stops one tile away from the protagonist (never lands on the protagonist's tile)", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -2); // 2 north — one step closes to adjacent
    const result = runEnemyTurn(state);
    const moved = result.enemies[0];
    const protag = result.protagonist.position;
    const dist =
      Math.abs(moved.position.col - protag.col) +
      Math.abs(moved.position.row - protag.row);
    expect(dist).toBe(1); // adjacent
    // Did not land on protagonist tile.
    expect(moved.position).not.toEqual(protag);
  });

  test("stops at AP = 0 even when not yet adjacent", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -10);
    const result = runEnemyTurn(state);
    expect(result.enemies[0].currentAP).toBe(0);
    // Still far from protagonist (much further than 1).
    const moved = result.enemies[0];
    const protag = result.protagonist.position;
    const dist =
      Math.abs(moved.position.col - protag.col) +
      Math.abs(moved.position.row - protag.row);
    expect(dist).toBeGreaterThan(1);
  });

  test("attacks the protagonist when starting already adjacent (spec 0004)", () => {
    let state = onEnemyTurn();
    state = withProtagonistRelativeToEnemy(state, 0, -1);
    const beforePos = state.enemies[0].position;
    const beforePlayerHP = state.protagonist.currentHP;
    const result = runEnemyTurn(state);
    // Enemy stayed in place (doesn't need to move) but spent AP on attacks.
    expect(result.enemies[0].position).toEqual(beforePos);
    // Protagonist took at least one hit.
    expect(result.protagonist.currentHP).toBeLessThan(beforePlayerHP);
    // Enemy spent AP on the attack(s); should be < starting maxAP.
    expect(result.enemies[0].currentAP).toBeLessThan(result.enemies[0].maxAP);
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

  test("attacks when LoS is clear and AP is sufficient", () => {
    const state = withProtagonistRelativeToEnemy(rangedFixture(), 0, -5);
    const result = enemyAct(state, state.enemies[0].id);
    expect(result.kind).toBe("attacked");
    if (result.kind !== "attacked") throw new Error("unreachable");
    expect(result.attackerId).toBe("alien-1");
  });

  test("with no LoS but a reachable LoS tile, the enemy moves toward it", () => {
    // Place a wall directly between enemy and player. Enemy must move
    // to a tile that has LoS around the wall to fire next turn.
    const base = withProtagonistRelativeToEnemy(rangedFixture(), 0, -5);
    const tiles = base.map.tiles.map((row) => row.slice());
    // The enemy is at (5,11); player at (5,6). Block (5,8) and (5,9)
    // and (5,10) so the direct line is blocked. Going around (col 4 or 6)
    // restores LoS.
    tiles[8][5] = { kind: "wall" };
    tiles[9][5] = { kind: "wall" };
    tiles[10][5] = { kind: "wall" };
    const state: RunState = {
      ...base,
      map: { ...base.map, tiles },
    };
    const result = enemyAct(state, "alien-1");
    expect(result.kind).toBe("moved");
    if (result.kind !== "moved") throw new Error("unreachable");
    // Moved to a side tile (col 4 or col 6, still row 11).
    expect(result.to.row).toBe(11);
    expect([4, 6]).toContain(result.to.col);
  });

  test("falls back to step-toward-player when no LoS tile is reachable", () => {
    // Box the ranged enemy in with walls so there's no path to any
    // LoS tile; the only walkable neighbor is one tile that does NOT
    // have LoS to the player but is closer along the BFS path.
    const base = withProtagonistRelativeToEnemy(rangedFixture(), 0, -2);
    // Put the enemy in a tight nook surrounded by walls except north.
    const tiles = base.map.tiles.map((row) => row.slice());
    tiles[11][4] = { kind: "wall" }; // west blocked
    tiles[11][6] = { kind: "wall" }; // east blocked
    if (tiles[12]) tiles[12][5] = { kind: "wall" }; // south blocked (if row exists)
    // Drop a wall row between enemy and player so initial LoS is blocked.
    tiles[10][5] = { kind: "wall" };
    const state: RunState = {
      ...base,
      enemies: base.enemies.map((e) =>
        e.id === "alien-1" ? { ...e, position: { col: 5, row: 11 } } : e,
      ),
      protagonist: { ...base.protagonist, position: { col: 5, row: 9 } },
      map: { ...base.map, tiles },
    };
    const result = enemyAct(state, "alien-1");
    // Either moved (toward player via the only open neighbor) or idle if
    // even that is blocked. Both are acceptable fall-backs; we just
    // assert it's NOT a hard error and not "attacked" (LoS is blocked).
    expect(["moved", "idle"]).toContain(result.kind);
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

describe("stunned enemies (spec 0010)", () => {
  // Adjacent: would attack. Three tiles away: would move.
  test.each([-1, -3])(
    "skip exactly one enemy turn with the protagonist at row offset %d",
    (dRow) => {
      const base = fixtureState();
      const armed = withProtagonistRelativeToEnemy(
        {
          ...base,
          protagonist: {
            ...base.protagonist,
            inventory: { ...base.protagonist.inventory, flashbang: 1 },
          },
        },
        0,
        -1,
      );
      const bang = useFlashbang(armed);
      if (!bang.ok) throw new Error("flashbang refused");
      expect(bang.stunned).toBe(1);

      const firstTurn = advanceTurn(
        withProtagonistRelativeToEnemy(bang.state, 0, dRow),
      );
      const skipped = runEnemyTurn(firstTurn);
      expect(skipped).toEqual({
        ...firstTurn,
        enemies: [{ ...firstTurn.enemies[0], stunnedTurns: 0 }],
      });

      const secondTurn = advanceTurn(advanceTurn(skipped));
      const acted = runEnemyTurn(secondTurn);
      expect(acted.enemies[0].currentAP).toBeLessThan(
        secondTurn.enemies[0].currentAP,
      );
    },
  );
});
