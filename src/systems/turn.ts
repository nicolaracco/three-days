/**
 * What one enemy does next: a step or an attack.
 *
 * - `enemyStep` is the **move-only** primitive: walks one tile toward the
 *   protagonist (melee) or toward a shot (ranged), or returns `moved: false`.
 * - `enemyAct` is the **decision** layer (spec 0004+): if the enemy can
 *   attack (adjacent + AP ≥ weapon.apCost), it commits the attack;
 *   otherwise it falls back to `enemyStep`. A stunned enemy does neither
 *   and loses its turn (spec 0010).
 *
 * `endTurn` in `consequences.ts` calls `enemyAct` until each enemy's turn is
 * over (spec 0021).
 */

import { commitAttack } from "./combat";
import type { Enemy } from "../world/enemy";
import { type TilePos, isSameTile } from "../world/grid";
import { hasLoS } from "../world/los";
import { shortestPath } from "../world/search";
import { PROTAGONIST_ID, type RunState } from "./run-state";

export interface EnemyStepResult {
  state: RunState;
  moved: boolean;
}

export type EnemyActResult =
  | {
      kind: "attacked";
      state: RunState;
      attackerId: string;
      damage: number;
      killed: boolean;
      /** Spec 0014 — false on a miss. */
      hit: boolean;
    }
  | {
      kind: "moved";
      state: RunState;
      enemyId: string;
      from: TilePos;
      to: TilePos;
    }
  /**
   * Spec 0010: the enemy lost this turn to stun, and `state` has the stun
   * counted down. Its turn is over: calling `enemyAct` again for it in the
   * same enemy turn would let it act.
   */
  | { kind: "stunned"; state: RunState; enemyId: string }
  | { kind: "idle"; state: RunState; enemyId: string };

/**
 * Advance one enemy by at most one tile (move-only).
 *
 * Returns `moved: false` when the enemy can't or shouldn't move:
 * - Unknown enemyId.
 * - Enemy has 0 AP.
 * - No path exists.
 * - A melee enemy is already adjacent to the protagonist.
 */
export function enemyStep(state: RunState, enemyId: string): EnemyStepResult {
  const enemy = state.enemies.find((e) => e.id === enemyId);
  if (!enemy) return { state, moved: false };
  if (enemy.currentAP <= 0) return { state, moved: false };

  const path =
    enemy.kind === "ranged"
      ? pathToShot(state, enemy)
      : pathToProtagonist(state, enemy);
  const nextStep = path?.[1];
  if (!nextStep || isSameTile(nextStep, state.protagonist.position)) {
    return { state, moved: false };
  }

  return {
    state: {
      ...state,
      enemies: state.enemies.map((e) =>
        e.id === enemyId
          ? { ...e, position: nextStep, currentAP: e.currentAP - 1 }
          : e,
      ),
    },
    moved: true,
  };
}

/** Trait gates are for the protagonist: only other enemies close a tile. */
function isTakenByAnother(
  state: RunState,
  enemy: Enemy,
  pos: TilePos,
): boolean {
  return state.enemies.some(
    (e) => e.id !== enemy.id && isSameTile(e.position, pos),
  );
}

function pathToProtagonist(state: RunState, enemy: Enemy): TilePos[] | null {
  return shortestPath(
    state.map,
    enemy.position,
    (pos) => isTakenByAnother(state, enemy, pos),
    (pos) => isSameTile(pos, state.protagonist.position),
  );
}

/**
 * Spec 0012: the way to the nearest tile with line of sight to the
 * protagonist, never through the protagonist. The enemy's own tile does not
 * count, so an enemy with AP left after shooting still moves (spec 0022).
 */
function pathToShot(state: RunState, enemy: Enemy): TilePos[] | null {
  const target = state.protagonist.position;
  return shortestPath(
    state.map,
    enemy.position,
    (pos) => isSameTile(pos, target) || isTakenByAnother(state, enemy, pos),
    (pos) => !isSameTile(pos, enemy.position) && hasLoS(pos, target, state.map),
  );
}

/**
 * Decide and apply one enemy action: skip the turn if stunned, else attack
 * if adjacent + AP-sufficient, else move one tile, else idle.
 *
 * Returns the new state plus a `kind` discriminator. After `"stunned"` and
 * `"idle"` the enemy's turn is over.
 */
export function enemyAct(state: RunState, enemyId: string): EnemyActResult {
  // Checked here too: a refused attack would otherwise fall back to a move.
  if (state.runEnd !== null) return { kind: "idle", state, enemyId };
  const enemy = state.enemies.find((e) => e.id === enemyId);
  if (!enemy) return { kind: "idle", state, enemyId };
  // Before the AP check: stun counts down even if the enemy could not act.
  if (enemy.stunnedTurns > 0) {
    return {
      kind: "stunned",
      state: {
        ...state,
        enemies: state.enemies.map((e) =>
          e.id === enemyId ? { ...e, stunnedTurns: e.stunnedTurns - 1 } : e,
        ),
      },
      enemyId,
    };
  }
  if (enemy.currentAP <= 0) return { kind: "idle", state, enemyId };

  // Try attack first.
  const attack = commitAttack(state, {
    attackerSide: "enemy",
    attackerId: enemyId,
    weaponId: enemy.weaponId,
    targetId: PROTAGONIST_ID,
  });
  if (attack.ok) {
    return {
      kind: "attacked",
      state: attack.state,
      attackerId: enemyId,
      damage: attack.damage,
      killed: attack.killed,
      hit: attack.hit,
    };
  }

  // Else try a move step. Ranged enemies need no chase as a fallback: a path
  // to the protagonist ends next to them, which has line of sight.
  const stepResult = enemyStep(state, enemyId);
  if (stepResult.moved) {
    const moved = stepResult.state.enemies.find((e) => e.id === enemyId);
    return {
      kind: "moved",
      state: stepResult.state,
      enemyId,
      from: enemy.position,
      to: moved?.position ?? enemy.position,
    };
  }

  return { kind: "idle", state, enemyId };
}
