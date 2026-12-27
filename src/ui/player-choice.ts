/**
 * What the player's taps select, stage and confirm (spec 0021).
 *
 * Pure functions. No Phaser. The choice is not part of the run state: the
 * scene keeps it, passes taps in, and carries out what comes back.
 */

import type { Consequence } from "../systems/consequences";
import { type RunState, moveCost } from "../systems/run-state";
import type { TilePos } from "../world/grid";
import type { CarriedWeaponId } from "../world/weapon";
import {
  type ActionId,
  type PlayerChoice,
  type Selection,
  type StagedAction,
  playerOptions,
} from "./player-options";

export type Tap =
  | { kind: "tile"; pos: TilePos }
  | { kind: "outside-map" }
  | { kind: "weapon"; id: CarriedWeaponId }
  | { kind: "action"; id: ActionId }
  | { kind: "confirm" };

/** What a tap asks the scene to carry out. */
export type TapRequest =
  | { kind: "act"; action: StagedAction }
  | { kind: "put-in-hand"; weapon: CarriedWeaponId };

export interface TapResult {
  choice: PlayerChoice;
  request: TapRequest | null;
}

/** The protagonist selected, with nothing staged: the choice as a run starts. */
export const DEFAULT_CHOICE: PlayerChoice = {
  selection: { kind: "protagonist" },
  staged: null,
  refusedAction: null,
};

/** What a tap changes. A reason being explained lasts until the next tap. */
export function tapResult(
  state: RunState,
  previous: PlayerChoice,
  tap: Tap,
): TapResult {
  const isOver = state.runEnd !== null || state.protagonist.currentHP <= 0;
  const isOnMap = tap.kind === "tile" || tap.kind === "outside-map";
  // During the enemy turn the player may still inspect the map.
  if (isOver || (state.activeTurn !== "player" && !isOnMap)) {
    return { choice: previous, request: null };
  }
  const choice: PlayerChoice = { ...previous, refusedAction: null };
  switch (tap.kind) {
    case "outside-map":
      return { choice: DEFAULT_CHOICE, request: null };
    case "tile":
      return tapTile(state, choice, tap.pos);
    case "weapon":
      if (tap.id === state.protagonist.weaponInHand) {
        return { choice, request: null };
      }
      return {
        choice: { ...choice, staged: null },
        request: { kind: "put-in-hand", weapon: tap.id },
      };
    case "action":
      return tapAction(state, choice, tap.id);
    case "confirm":
      return {
        choice,
        request: choice.staged && { kind: "act", action: choice.staged },
      };
  }
}

/** The choice once `action` is carried out. `state` is the state after it. */
export function choiceAfterAction(
  state: RunState,
  choice: PlayerChoice,
  action: StagedAction,
): PlayerChoice {
  switch (action.kind) {
    case "move":
      return DEFAULT_CHOICE;
    case "attack": {
      const survives = state.enemies.some((e) => e.id === action.targetId);
      if (!survives) return DEFAULT_CHOICE;
      return {
        ...DEFAULT_CHOICE,
        selection: { kind: "enemy", id: action.targetId },
      };
    }
    default:
      return { ...DEFAULT_CHOICE, selection: choice.selection };
  }
}

/**
 * The choice once `consequence` is on screen. The player turn ending or
 * starting resets it; anything else leaves what the player is inspecting.
 */
export function choiceAfterConsequence(
  choice: PlayerChoice,
  consequence: Consequence,
): PlayerChoice {
  switch (consequence.kind) {
    case "enemy-turn":
    case "player-turn":
      return DEFAULT_CHOICE;
    default:
      return choice;
  }
}

function tapAction(
  state: RunState,
  choice: PlayerChoice,
  id: ActionId,
): TapResult {
  const option = playerOptions(state, choice).actions.find((a) => a.id === id);
  if (!option || option.blocked !== null) {
    return { choice: { ...choice, refusedAction: id }, request: null };
  }
  const action: StagedAction = { kind: id };
  if (option.staged) return { choice, request: { kind: "act", action } };
  return { choice: { ...choice, staged: action }, request: null };
}

function tapTile(
  state: RunState,
  choice: PlayerChoice,
  pos: TilePos,
): TapResult {
  if (isSameTile(pos, state.protagonist.position)) {
    return { choice: DEFAULT_CHOICE, request: null };
  }
  const { staged } = choice;
  const enemy = state.enemies.find((e) => isSameTile(e.position, pos));
  if (enemy) {
    // A marked enemy is one the weapon in hand can hit now.
    const canHit = playerOptions(state, choice).marks.some(
      (m) => m.enemyId === enemy.id,
    );
    return selectOrConfirm(
      choice,
      { kind: "enemy", id: enemy.id },
      canHit ? { kind: "attack", targetId: enemy.id } : null,
      staged?.kind === "attack" && staged.targetId === enemy.id,
    );
  }
  const canMove =
    state.activeTurn === "player" && moveCost(state, pos) !== null;
  return selectOrConfirm(
    choice,
    { kind: "tile", pos },
    canMove ? { kind: "move", pos } : null,
    staged?.kind === "move" && isSameTile(staged.pos, pos),
  );
}

/** Select a target and stage its action, or confirm it if already staged. */
function selectOrConfirm(
  choice: PlayerChoice,
  selection: Selection,
  action: StagedAction | null,
  isStaged: boolean,
): TapResult {
  if (action && isStaged) return { choice, request: { kind: "act", action } };
  return {
    choice: { selection, staged: action, refusedAction: null },
    request: null,
  };
}

function isSameTile(a: TilePos, b: TilePos): boolean {
  return a.col === b.col && a.row === b.row;
}
