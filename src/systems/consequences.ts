/**
 * Carrying out an action and everything that follows from it (spec 0021).
 *
 * Pure functions. No Phaser. The rules finish at once and return what
 * happened, in order; the scene plays it back and decides none of it
 * (ADR-0013).
 */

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
  checkRunEnd,
  commitMove,
  planMove,
  transitionToDay2,
} from "./run-state";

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
  | { kind: "run-end"; runEnd: RunEnd }
);

export type ActionRefusal =
  | "not-player-turn"
  | "own-tile"
  | MoveRefusal
  | AttackRefusal
  | ReloadRefusal
  | MedkitRefusal
  | FlashbangRefusal;

export type ActionResult =
  | { ok: true; consequences: Consequence[] }
  | { ok: false; reason: ActionRefusal };

/** Carry out a player action to the end. A refusal changes nothing. */
export function carryOut(state: RunState, action: Action): ActionResult {
  if (state.runEnd !== null) return { ok: false, reason: "run-ended" };
  if (state.activeTurn !== "player") {
    return { ok: false, reason: "not-player-turn" };
  }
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

/** The run end, if `state` has reached it. Nothing follows it. */
function runEndAfter(state: RunState): Consequence[] {
  const ended = checkRunEnd(state);
  if (ended.runEnd === null) return [];
  return [{ kind: "run-end", runEnd: ended.runEnd, state: ended }];
}
