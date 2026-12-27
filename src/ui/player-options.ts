/**
 * What the player is offered right now (spec 0019): the weapons and actions in
 * the panel, the enemies to mark on the map, and the panel's detail line. Also
 * the objective in the HUD (spec 0020).
 *
 * Pure functions. No Phaser. The scene draws the result and sends taps back;
 * it decides nothing itself (ADR-0004).
 */

import balance from "../data/balance.json";
import {
  type AttackResult,
  attackApCost,
  attackResult,
} from "../systems/combat";
import type { HitChance } from "../systems/cover";
import type { Enemy } from "../world/enemy";
import type { TilePos } from "../world/grid";
import type { ItemKind } from "../world/item";
import type { ExitType } from "../world/map";
import {
  type ActionCheck,
  type FlashbangRefusal,
  type MedkitRefusal,
  type ReloadRefusal,
  type RunState,
  checkFlashbang,
  checkMedkit,
  checkReload,
  enemiesInFlashbangReach,
  moveCost,
} from "../systems/run-state";
import { getTrait } from "../world/trait";
import {
  CARRIED_WEAPON_IDS,
  type CarriedWeaponId,
  getWeapon,
} from "../world/weapon";

export type Selection =
  | { kind: "protagonist" }
  | { kind: "tile"; pos: TilePos }
  | { kind: "enemy"; id: string };

/**
 * Actions other than attacking and moving, in the order of their buttons.
 */
export const ACTION_IDS = ["reload", "medkit", "flashbang"] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/** An attack is always made with the weapon in hand. */
export type StagedAction =
  | { kind: "move"; pos: TilePos }
  | { kind: "attack"; targetId: string }
  | { kind: ActionId };

/** What the player has chosen so far. None of it is part of the run. */
export interface PlayerChoice {
  selection: Selection;
  staged: StagedAction | null;
  /** The unavailable action the player just tapped, to explain it. */
  refusedAction: ActionId | null;
}

export interface WeaponOption {
  id: CarriedWeaponId;
  cost: number;
  /** Null for a weapon that needs no rounds. */
  rounds: { left: number; capacity: number } | null;
  inHand: boolean;
  /** Whether it can hit any enemy now. */
  hasTarget: boolean;
}

export interface ActionOption {
  id: ActionId;
  cost: number;
  /** Magazines or items left. */
  count: number;
  staged: boolean;
  /** Why it cannot be used now, or null when it can. */
  blocked: string | null;
}

/** An enemy the weapon in hand can hit now. */
export interface Mark {
  enemyId: string;
  hitChance: HitChance;
  /** Filled pips out of four. */
  pips: number;
}

export interface PlayerOptions {
  weapons: WeaponOption[];
  actions: ActionOption[];
  canConfirm: boolean;
  marks: Mark[];
  /** What to do now, for the HUD. Independent of what the player has chosen. */
  objective: string;
  /** One line about the selection or the staged action. */
  detail: string;
}

const PIPS: Record<HitChance, number> = {
  certain: 4,
  probable: 3,
  risky: 2,
  unlikely: 1,
};

/** Why the weapon in hand cannot hit an enemy. Other refusals never show. */
const ATTACK_REFUSAL: Partial<
  Record<Extract<AttackResult, { ok: false }>["reason"], string>
> = {
  "insufficient-ap": "not enough AP",
  "no-ammo": "no rounds",
  "out-of-range": "not adjacent",
  "no-line-of-sight": "no line of sight",
};

const RELOAD_REFUSAL: Record<ReloadRefusal, string> = {
  "no-magazines": "No magazines",
  "already-full": "Pistol is full",
  "insufficient-ap": "Not enough AP",
};

const MEDKIT_REFUSAL: Record<MedkitRefusal, string> = {
  "trait-blocked": "Vigilant cannot heal",
  "no-item": "No medkits",
  "at-full-hp": "HP is full",
  "insufficient-ap": "Not enough AP",
};

const FLASHBANG_REFUSAL: Record<FlashbangRefusal, string> = {
  "no-item": "No flashbangs",
  "insufficient-ap": "Not enough AP",
};

const ITEM_NAME: Record<ItemKind, string> = {
  medkit: "Medkit",
  flashbang: "Flashbang",
};

const EXIT_NAME: Record<ExitType, string> = {
  stairwell: "Stairwell",
  "fire-escape": "Fire-escape",
};

export function playerOptions(
  state: RunState,
  view: PlayerChoice,
): PlayerOptions {
  const actions = actionOptions(state, view.staged);
  return {
    weapons: CARRIED_WEAPON_IDS.map((id) => weaponOption(state, id)),
    actions,
    canConfirm:
      view.staged !== null &&
      state.activeTurn === "player" &&
      state.runEnd === null,
    marks: marksFor(state, state.protagonist.weaponInHand),
    objective: objective(state),
    detail: detailLine(state, view, actions),
  };
}

function weaponOption(state: RunState, id: CarriedWeaponId): WeaponOption {
  const weapon = getWeapon(id);
  if (!weapon) throw new Error(`Carried weapon missing from data: ${id}`);
  return {
    id,
    cost: attackApCost(state, "player", weapon),
    rounds:
      id === "pistol"
        ? {
            left: state.protagonist.pistolAmmo,
            capacity: balance.PISTOL_MAG_SIZE,
          }
        : null,
    inHand: state.protagonist.weaponInHand === id,
    hasTarget: marksFor(state, id).length > 0,
  };
}

function playerAttack(
  state: RunState,
  weaponId: CarriedWeaponId,
  targetId: string,
): AttackResult {
  return attackResult(state, { attackerSide: "player", weaponId, targetId });
}

function marksFor(state: RunState, weaponId: CarriedWeaponId): Mark[] {
  if (state.activeTurn !== "player") return [];
  return state.enemies.flatMap((enemy) => {
    const attack = playerAttack(state, weaponId, enemy.id);
    if (!attack.ok) return [];
    return [
      {
        enemyId: enemy.id,
        hitChance: attack.level,
        pips: PIPS[attack.level],
      },
    ];
  });
}

// ----- Actions -----

function actionOptions(
  state: RunState,
  staged: StagedAction | null,
): ActionOption[] {
  const { inventory, pistolMagazines } = state.protagonist;
  const options: Omit<ActionOption, "staged">[] = [
    {
      id: "reload",
      cost: balance.RELOAD_AP_COST,
      count: pistolMagazines,
      blocked: refusalText(checkReload(state), RELOAD_REFUSAL),
    },
    {
      id: "medkit",
      cost: balance.USE_ITEM_AP_COST,
      count: inventory.medkit,
      blocked: refusalText(checkMedkit(state), MEDKIT_REFUSAL),
    },
    {
      id: "flashbang",
      cost: balance.USE_ITEM_AP_COST,
      count: inventory.flashbang,
      blocked: refusalText(checkFlashbang(state), FLASHBANG_REFUSAL),
    },
  ];
  return options.map((o) => ({ ...o, staged: staged?.kind === o.id }));
}

/** The words for the reason the rules give, or null when they allow it. */
function refusalText<Reason extends string>(
  check: ActionCheck<Reason>,
  words: Record<Reason, string>,
): string | null {
  return check.ok ? null : words[check.reason];
}

// ----- Objective -----
// No objective may exceed 23 characters: the HUD's top row fits 30 at 14 px,
// and the day and a two-digit turn take the first seven.

function objective(state: RunState): string {
  switch (state.day2MapKey) {
    case null:
      return "Reach an exit";
    case "lobby":
      return "Kill the commander";
    case "rooftop": {
      const goal = balance.ROOFTOP_SURVIVE_TURNS;
      return `Survive ${Math.min(state.turn, goal)}/${goal} turns`;
    }
  }
}

// ----- Detail line -----
// No line may exceed 41 characters: that is the panel's width at 14 px.

function detailLine(
  state: RunState,
  view: PlayerChoice,
  actions: ActionOption[],
): string {
  const refusal = actions.find((a) => a.id === view.refusedAction)?.blocked;
  if (refusal) return refusal;
  return (
    stagedEffect(state, view.staged) ?? selectionDetail(state, view.selection)
  );
}

/** What a staged reload or item will do. Moves and attacks show their target. */
function stagedEffect(
  state: RunState,
  staged: StagedAction | null,
): string | null {
  switch (staged?.kind) {
    case "reload":
      return reloadEffect(state.protagonist.pistolAmmo);
    case "medkit": {
      const { currentHP, maxHP } = state.protagonist;
      const healed = Math.min(balance.ITEM_MEDKIT_HEAL, maxHP - currentHP);
      return `Medkit · heals ${healed} HP`;
    }
    case "flashbang":
      return `Flashbang · stuns ${enemiesInFlashbangReach(state).length} adjacent`;
    default:
      return null;
  }
}

function reloadEffect(roundsLost: number): string {
  const effect = "Reload · uses 1 magazine";
  if (roundsLost === 0) return effect;
  return `${effect}, loses ${roundsLost} ${roundsLost === 1 ? "round" : "rounds"}`;
}

function selectionDetail(state: RunState, selection: Selection): string {
  switch (selection.kind) {
    case "protagonist":
      return protagonistDetail(state);
    case "enemy": {
      const enemy = state.enemies.find((e) => e.id === selection.id);
      return enemy ? enemyDetail(state, enemy) : protagonistDetail(state);
    }
    case "tile":
      return tileDetail(state, selection.pos);
  }
}

function protagonistDetail(state: RunState): string {
  if (state.protagonist.hypochondriacPenaltyThisTurn) {
    return `You · Hypochondriac: -${balance.HYPOCHONDRIAC_AP_PENALTY} AP`;
  }
  if (state.traits.length === 0) return "You";
  return `You · ${state.traits.map((id) => getTrait(id).name).join(", ")}`;
}

function enemyDetail(state: RunState, enemy: Enemy): string {
  const attack = playerAttack(state, state.protagonist.weaponInHand, enemy.id);
  const chance = attack.ok ? attack.level : ATTACK_REFUSAL[attack.reason];
  const hp = `HP ${Math.max(0, enemy.currentHP)}/${enemy.maxHP}`;
  return [enemyName(enemy), chance, hp].filter(Boolean).join(" · ");
}

function enemyName(enemy: Enemy): string {
  if (enemy.isCommander) return "Commander";
  return enemy.kind === "melee" ? "Melee alien" : "Ranged alien";
}

function tileDetail(state: RunState, pos: TilePos): string {
  const tile = state.map.tiles[pos.row]?.[pos.col];
  if (!tile || tile.kind === "wall") return "Wall";
  const cost = moveCost(state, pos);
  const reach = cost === null ? "out of range" : `cost ${cost} AP`;
  if (tile.kind === "exit") {
    const isGated =
      tile.traitGate === "athletic" && !state.traits.includes("athletic");
    return `Exit: ${EXIT_NAME[tile.exitType]} · ${isGated ? "needs Athletic" : reach}`;
  }
  const item = state.itemsOnMap.find(
    (i) => i.position.col === pos.col && i.position.row === pos.row,
  );
  return `${item ? `Item: ${ITEM_NAME[item.kind]}` : "Floor"} · ${reach}`;
}
