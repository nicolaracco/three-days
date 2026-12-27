/**
 * Carrying out an action and everything that follows from it (spec 0021).
 *
 * Pure functions. No Phaser. The rules finish at once and return what
 * happened, in order; the scene plays it back and decides none of it
 * (ADR-0013).
 */

import type { Enemy } from "../world/enemy";
import type { TilePos } from "../world/grid";
import { type ItemKind, pickupItemAt } from "../world/item";
import type { ExitType } from "../world/map";
import { type AttackRefusal, commitAttack } from "./combat";
import {
  type FlashbangRefusal,
  type MedkitRefusal,
  type MoveRefusal,
  type ReloadRefusal,
  type RunEnd,
  type RunState,
  reloadPistol,
  useFlashbang,
  useMedkit,
  advanceTurn,
  checkRunEnd,
  commitMove,
  planMove,
  transitionToDay2,
} from "./run-state";
import { enemyAct } from "./turn";

/** Something the protagonist spends AP on. */
export type Action =
  | { kind: "move"; pos: TilePos }
  /** Always made with the weapon in hand. */
  | { kind: "attack"; targetId: string }
  | { kind: "reload" | ItemKind };

/** `"protagonist"`, or an enemy's id. */
export type UnitId = string;

/** One thing that happened, with the run state right after it. */
export type Consequence = { state: RunState } & (
  | { kind: "step"; unitId: UnitId; from: TilePos; to: TilePos }
  | {
      kind: "attack";
      attackerId: UnitId;
      targetId: UnitId;
      weaponId: string;
      hit: boolean;
      damage: number;
      killed: boolean;
    }
  | { kind: "reload" | "medkit" }
  | { kind: "flashbang"; stunned: number }
  | { kind: "pickup"; item: ItemKind }
  /** The state is already on Day 2. */
  | { kind: "exit"; exitType: ExitType }
  /** A turn starting. */
  | { kind: "enemy-turn" | "player-turn" }
  /** An enemy that does not act this enemy turn, because of stun. */
  | { kind: "turn-lost"; unitId: UnitId }
  | { kind: "run-end"; runEnd: RunEnd }
);

/** Why the player can do nothing at all now. */
export type TurnRefusal = "not-player-turn" | "run-ended";

export type ActionRefusal =
  | TurnRefusal
  | "own-tile"
  | MoveRefusal
  | AttackRefusal
  | ReloadRefusal
  | MedkitRefusal
  | FlashbangRefusal;

export type ActionResult =
  | { ok: true; consequences: Consequence[] }
  | { ok: false; reason: ActionRefusal };

export type EndTurnResult =
  | { ok: true; consequences: Consequence[] }
  | { ok: false; reason: TurnRefusal };

/** Carry out a player action to the end. A refusal changes nothing. */
export function carryOut(state: RunState, action: Action): ActionResult {
  const reason = refusalNow(state);
  if (reason) return { ok: false, reason };
  switch (action.kind) {
    case "move":
      return move(state, action.pos);
    case "attack":
      return attack(state, action.targetId);
    case "reload": {
      const result = reloadPistol(state);
      return result.ok ? only({ kind: "reload", state: result.state }) : result;
    }
    case "medkit": {
      const result = useMedkit(state);
      return result.ok ? only({ kind: "medkit", state: result.state }) : result;
    }
    case "flashbang": {
      const result = useFlashbang(state);
      if (!result.ok) return result;
      const { stunned, state: after } = result;
      return only({ kind: "flashbang", stunned, state: after });
    }
  }
}

function only(consequence: Consequence): ActionResult {
  return { ok: true, consequences: [consequence] };
}

function move(state: RunState, target: TilePos): ActionResult {
  const plan = planMove(state, target);
  if (!plan.ok) return plan;
  if (plan.cost === 0) return { ok: false, reason: "own-tile" };
  const consequences: Consequence[] = [];
  let current = state;
  for (const to of plan.path.slice(1)) {
    const from = current.protagonist.position;
    const step = commitMove(current, to);
    if (!step.ok) return step;
    current = step.state;
    consequences.push({
      kind: "step",
      unitId: "protagonist",
      from,
      to,
      state: current,
    });
  }
  const { state: collected, picked } = pickupItemAt(current, target);
  if (picked) {
    current = collected;
    consequences.push({ kind: "pickup", item: picked, state: current });
  }
  const tile = current.map.tiles[target.row][target.col];
  if (tile.kind === "exit" && current.currentDay === 1) {
    const { exitType } = tile;
    consequences.push({
      kind: "exit",
      exitType,
      state: transitionToDay2(current, exitType),
    });
  }
  return { ok: true, consequences };
}

function attack(state: RunState, targetId: string): ActionResult {
  const weaponId = state.protagonist.weaponInHand;
  const result = commitAttack(state, {
    attackerSide: "player",
    weaponId,
    targetId,
  });
  if (!result.ok) return result;
  const { hit, damage, killed } = result;
  return {
    ok: true,
    consequences: [
      {
        kind: "attack",
        attackerId: "protagonist",
        targetId,
        weaponId,
        hit,
        damage,
        killed,
        state: result.state,
      },
      ...runEndAfter(result.state),
    ],
  };
}

function refusalNow(state: RunState): TurnRefusal | null {
  if (state.runEnd !== null) return "run-ended";
  return state.activeTurn === "player" ? null : "not-player-turn";
}

/**
 * End the player turn: the whole enemy turn, then the start of the next player
 * turn. A refusal changes nothing.
 */
export function endTurn(state: RunState): EndTurnResult {
  const reason = refusalNow(state);
  if (reason) return { ok: false, reason };
  let current = advanceTurn(state);
  const consequences: Consequence[] = [{ kind: "enemy-turn", state: current }];
  for (const enemy of current.enemies) {
    consequences.push(...enemyConsequences(current, enemy));
    current = consequences[consequences.length - 1].state;
    if (current.runEnd !== null) return { ok: true, consequences };
  }
  current = advanceTurn(current);
  consequences.push({ kind: "player-turn", state: current });
  consequences.push(...runEndAfter(current));
  return { ok: true, consequences };
}

/** Everything one enemy does in its enemy turn. Empty if it does nothing. */
function enemyConsequences(state: RunState, enemy: Enemy): Consequence[] {
  const unitId = enemy.id;
  const consequences: Consequence[] = [];
  let current = state;
  while (true) {
    const act = enemyAct(current, unitId);
    current = act.state;
    switch (act.kind) {
      case "idle":
        return consequences;
      case "stunned":
        return [{ kind: "turn-lost", unitId, state: current }];
      case "moved": {
        const { from, to } = act;
        consequences.push({ kind: "step", unitId, from, to, state: current });
        break;
      }
      case "attacked": {
        const { hit, damage, killed } = act;
        consequences.push({
          kind: "attack",
          attackerId: unitId,
          targetId: "protagonist",
          weaponId: enemy.weaponId,
          hit,
          damage,
          killed,
          state: current,
        });
        const end = runEndAfter(current);
        if (end.length > 0) return [...consequences, ...end];
      }
    }
  }
}

/** The run end, if `state` has reached it. Nothing follows it. */
function runEndAfter(state: RunState): Consequence[] {
  const ended = checkRunEnd(state);
  if (ended.runEnd === null) return [];
  return [{ kind: "run-end", runEnd: ended.runEnd, state: ended }];
}
