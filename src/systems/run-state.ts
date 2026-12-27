/**
 * RunState — the player's run-in-progress. Pure reducers; no Phaser.
 *
 * Spec 0003 adds `enemies` and `activeTurn`. The `endTurn` reducer from
 * spec 0002 is generalized into `advanceTurn`, which transitions the cycle
 * in either direction based on the current `activeTurn`.
 *
 * Spec 0010 adds `protagonist.inventory` and `itemsOnMap`, and exposes
 * `useMedkit` / `useFlashbang` reducers that mutate them along with AP
 * and HP.
 *
 * Spec 0011 adds the day chain: `currentDay`, `day2MapKey`, and `runEnd`,
 * plus the `transitionToDay2` and `checkRunEnd` reducers. Day-2 maps are
 * handcrafted and reuse the `Day1Map` shape — the slight name mismatch
 * is deliberate scope discipline.
 *
 * Spec 0013 adds `traits` (selected at run start) and the per-protagonist
 * trait state used by Hypochondriac (the once-per-map AP penalty after
 * damage).
 */

import balance from "../data/balance.json";
import { type Enemy, loadDay1Enemies } from "../world/enemy";
import type { TilePos } from "../world/grid";
import type { Inventory, Item } from "../world/item";
import {
  type Day1Map,
  type Day2MapKey,
  type ExitType,
  loadDay2Map,
} from "../world/map";
import { bfs } from "../world/pathfind";
import { generateMap } from "../procgen/procgen";
import { createRng, type Rng } from "../world/rng";
import type { TraitId } from "../world/trait";
import type { CarriedWeaponId } from "../world/weapon";

export type ActiveTurn = "player" | "enemy";

/**
 * Spec 0011 — terminal run state. `null` while the run is in progress;
 * non-null once a win or loss condition has fired. The scene reads this
 * to lock input and render the run-end overlay.
 */
export type RunEnd =
  | { kind: "won"; reason: "commander-dead" | "survived" }
  | { kind: "lost"; reason: "killed" };

export interface RunState {
  protagonist: {
    position: TilePos;
    currentAP: number;
    maxAP: number;
    currentHP: number;
    maxHP: number;
    /** Spec 0019 — the weapon the protagonist attacks with now. */
    weaponInHand: CarriedWeaponId;
    inventory: Inventory;
    /**
     * Spec 0013 — Hypochondriac penalty state. `pending` arms when
     * the protagonist takes damage in this map (and the trait is
     * active and not yet triggered this map); consumed by
     * `advanceTurn(enemy → player)` which deducts 1 AP from the
     * refilled value. `triggeredThisMap` ensures the penalty fires
     * exactly once per map. Both reset on map entry.
     */
    hypochondriacPenaltyPending: boolean;
    hypochondriacTriggeredThisMap: boolean;
    /** Spec 0019 — true on the turn the penalty was taken, to explain it. */
    hypochondriacPenaltyThisTurn: boolean;
    /**
     * Spec 0015 — pistol ammo state. `pistolAmmo` is the round count
     * currently in the chamber; `pistolMagazines` is the number of
     * spare magazines available to reload. Both carry forward across
     * the Day-2 transition (no auto-refill).
     */
    pistolAmmo: number;
    pistolMagazines: number;
  };
  enemies: Enemy[];
  itemsOnMap: Item[];
  activeTurn: ActiveTurn;
  map: Day1Map;
  seed: number;
  turn: number;
  /** Spec 0013 — traits selected at run start. Always length 2. */
  traits: TraitId[];
  /**
   * Spec 0014 — mulberry32 internal state used by `commitAttack` for
   * hit-chance rolls. Threaded through reducers so attack outcomes are
   * reproducible from the run's seed. A procgen run starts it where map
   * generation stopped (ADR-0007), so combat never repeats those draws.
   */
  rngState: number;
  /** Spec 0011 — `1` for procgen Day-1, `2` after `transitionToDay2`. */
  currentDay: 1 | 2;
  /** Spec 0011 — set when the day chain fires; `null` on Day 1. */
  day2MapKey: Day2MapKey | null;
  /** Spec 0011 — set by `checkRunEnd` once a win/loss bit is decided. */
  runEnd: RunEnd | null;
}

/** Why a move is refused. */
export type MoveRefusal = "insufficient-ap" | "off-map" | "gated" | "run-ended";

/**
 * Tagged-union result for `planMove`. `path` is as in `CommitMoveResult`;
 * `cost` is the AP the move spends.
 */
export type PlanMoveResult =
  | { ok: true; path: TilePos[]; cost: number }
  | { ok: false; reason: MoveRefusal };

/**
 * Tagged-union result for `commitMove`. Pure functional error handling.
 *
 * On success, `path` is the BFS-shortest tile sequence from the
 * protagonist's pre-move position to `target`, inclusive of both
 * endpoints. The scene uses it to animate the move tile-by-tile.
 */
export type CommitMoveResult =
  | { ok: true; state: RunState; path: TilePos[] }
  | { ok: false; reason: MoveRefusal };

/**
 * Build a fresh `RunState` from an explicit `map` and `enemies`.
 *
 * Used by tests (which want shape-stable assertions against a fixture map)
 * and by `createRunState` (which produces the runtime procgen map and
 * delegates here for the rest of the state shape).
 */
export function createRunStateFromMap(opts: {
  seed: number;
  map: Day1Map;
  enemies?: Enemy[];
  itemsOnMap?: Item[];
  /** Spec 0013 — selected traits. Defaults to empty (test fixtures). */
  traits?: TraitId[];
  /**
   * Where combat rolls start. Defaults to `seed`; a caller that already
   * drew from `seed` must pass its generator's `state()` instead.
   */
  rngState?: number;
}): RunState {
  const traits = opts.traits ?? [];
  const inventory = startingInventoryForTraits(traits);
  // Spec 0013: baseline starting medkits = 1 per GDD §6.2 (Hypochondriac
  // says "instead of 1"); resourceful adds an extra medkit at the start
  // tile rather than to inventory.
  const itemsOnMap = (opts.itemsOnMap ?? opts.map.itemsOnMap.slice()).slice();
  if (traits.includes("resourceful")) {
    itemsOnMap.push({ kind: "medkit", position: opts.map.start });
  }
  // Athletic — +1 AP on the first turn of each map.
  const startingAP = traits.includes("athletic")
    ? balance.MAX_AP + 1
    : balance.MAX_AP;
  return {
    protagonist: {
      position: opts.map.start,
      currentAP: startingAP,
      maxAP: balance.MAX_AP,
      currentHP: balance.PROTAGONIST_HP,
      maxHP: balance.PROTAGONIST_HP,
      weaponInHand: "pistol",
      inventory,
      hypochondriacPenaltyPending: false,
      hypochondriacTriggeredThisMap: false,
      hypochondriacPenaltyThisTurn: false,
      // Spec 0015: pistol starting state. Default 1 magazine; Resourceful
      // adds a second per GDD §6.2.
      pistolAmmo: balance.PISTOL_MAG_SIZE,
      pistolMagazines: traits.includes("resourceful") ? 2 : 1,
    },
    enemies: opts.enemies ?? loadDay1Enemies(),
    itemsOnMap,
    activeTurn: "player",
    map: opts.map,
    seed: opts.seed,
    turn: 1,
    currentDay: 1,
    day2MapKey: null,
    runEnd: null,
    traits,
    rngState: opts.rngState ?? opts.seed >>> 0,
  };
}

/**
 * Spec 0013 — derive the starting inventory from active traits.
 * Baseline: 1 medkit, 0 flashbang per GDD §6.2's implicit "instead of 1"
 * wording. Hypochondriac sets medkit = 2; Resourceful adds 1 flashbang.
 */
function startingInventoryForTraits(traits: TraitId[]): Inventory {
  return {
    medkit: traits.includes("hypochondriac") ? 2 : 1,
    flashbang: traits.includes("resourceful") ? 1 : 0,
  };
}

/**
 * Build a fresh `RunState` for a new run via procgen. Deterministic given
 * the seed: same seed produces the same map, enemy positions and combat
 * rolls. The runtime entry point — used by `RunScene.create`.
 */
export function createRunState(opts: {
  seed: number;
  traits?: TraitId[];
}): RunState {
  const rng = createRng(opts.seed);
  const map = generateMap(rng);
  const enemies = assignSpawnSlots(loadDay1Enemies(), map, rng);
  return createRunStateFromMap({
    seed: opts.seed,
    map,
    enemies,
    traits: opts.traits,
    rngState: rng.state(),
  });
}

/**
 * Assign each base enemy to a chunk-authored spawn slot, picking without
 * replacement via the same RNG that produced the map. The number of base
 * enemies must not exceed `map.spawnSlots.length`.
 */
function assignSpawnSlots(
  baseEnemies: readonly Enemy[],
  map: Day1Map,
  rng: Rng,
): Enemy[] {
  if (map.spawnSlots.length < baseEnemies.length) {
    throw new Error(
      `assignSpawnSlots: map has ${map.spawnSlots.length} spawn slots but ${baseEnemies.length} enemies need placement`,
    );
  }
  const available = [...map.spawnSlots];
  return baseEnemies.map((e) => {
    const idx = rng.intInRange(0, available.length);
    const pos = available[idx];
    available.splice(idx, 1);
    return { ...e, position: pos };
  });
}

/**
 * The set of tiles currently occupied by enemies — used as `blocked` input
 * to movement / pathfinding. Convenience helper to keep callers from
 * recomputing this everywhere.
 */
export function enemyTiles(state: RunState): TilePos[] {
  return state.enemies.map((e) => e.position);
}

/**
 * Decide whether the protagonist can move to `target`, and by which path,
 * without moving them. The scene uses it to mark, describe and stage only
 * the moves `commitMove` will accept.
 *
 * Enemy tiles are treated as blocked. Cost is BFS path length, so a
 * detour around an enemy correctly bills more AP than the Manhattan
 * straight line would suggest.
 */
export function planMove(state: RunState, target: TilePos): PlanMoveResult {
  if (state.runEnd !== null) return { ok: false, reason: "run-ended" };
  const blocked = enemyTiles(state);
  // Off-map?
  if (
    target.col < 0 ||
    target.col >= state.map.width ||
    target.row < 0 ||
    target.row >= state.map.height
  ) {
    return { ok: false, reason: "off-map" };
  }
  // Target on an enemy or otherwise blocked?
  if (blocked.some((b) => b.col === target.col && b.row === target.row)) {
    return { ok: false, reason: "off-map" };
  }
  // Path exists?
  const path = bfs(state.protagonist.position, target, state.map, blocked);
  if (path === null) {
    return { ok: false, reason: "off-map" };
  }
  const cost = (path.length - 1) * balance.MOVE_COST_PER_TILE;
  if (cost > state.protagonist.currentAP) {
    return { ok: false, reason: "insufficient-ap" };
  }
  // Spec 0013: Athletic-gated exits reject moves whose path crosses
  // (or ends on) a fire-escape tile when the trait isn't active.
  // Walls have already filtered the BFS; only exit tiles can carry a
  // gate. Check every tile along the path, not just the destination,
  // so the player can't sneak through a gate by overshooting.
  if (!state.traits.includes("athletic")) {
    for (const t of path) {
      const tile = state.map.tiles[t.row]?.[t.col];
      if (tile && tile.kind === "exit" && tile.traitGate === "athletic") {
        return { ok: false, reason: "gated" };
      }
    }
  }
  return { ok: true, path, cost };
}

/** AP cost of moving to `target`, or null when it is not reachable. */
export function moveCost(state: RunState, target: TilePos): number | null {
  const plan = planMove(state, target);
  // A zero-cost move is the protagonist's own tile: nowhere to go.
  return plan.ok && plan.cost > 0 ? plan.cost : null;
}

/**
 * Move the protagonist to `target`, deducting AP. Returns a new state on
 * success along with the BFS path the protagonist traversed; the input
 * state is left unchanged. Returns `planMove`'s refusal on failure.
 */
export function commitMove(state: RunState, target: TilePos): CommitMoveResult {
  const plan = planMove(state, target);
  if (!plan.ok) return plan;
  const { path, cost } = plan;
  return {
    ok: true,
    state: {
      ...state,
      protagonist: {
        ...state.protagonist,
        position: target,
        currentAP: state.protagonist.currentAP - cost,
      },
    },
    path,
  };
}

/**
 * Advance the turn cycle one step. Direction is determined by
 * `state.activeTurn`:
 *
 * - **player → enemy**: switches active turn; refills each enemy's
 *   `currentAP` to `maxAP` so the AI has a budget to spend.
 * - **enemy → player**: switches active turn; refills the protagonist's
 *   `currentAP` to `maxAP`; increments `state.turn` (one full cycle = one
 *   turn).
 *
 * The scene calls this once when the player presses End Turn, then runs the
 * enemy turn (e.g. via `runEnemyTurn` from `turn.ts`), then calls this
 * again to hand control back. Once the run has ended it returns the input
 * unchanged.
 */
export function advanceTurn(state: RunState): RunState {
  if (state.runEnd !== null) return state;
  if (state.activeTurn === "player") {
    return {
      ...state,
      activeTurn: "enemy",
      enemies: state.enemies.map((e) => ({ ...e, currentAP: e.maxAP })),
    };
  }
  // Enemy → player. Spec 0013: if the Hypochondriac penalty was armed
  // by damage taken this map, consume it now (refill AP to maxAP - 1
  // instead of maxAP). Mark `triggeredThisMap` so further damage in
  // the same map doesn't re-arm.
  const consumePenalty = state.protagonist.hypochondriacPenaltyPending;
  const refilledAP = consumePenalty
    ? Math.max(0, state.protagonist.maxAP - balance.HYPOCHONDRIAC_AP_PENALTY)
    : state.protagonist.maxAP;
  return {
    ...state,
    activeTurn: "player",
    turn: state.turn + 1,
    protagonist: {
      ...state.protagonist,
      currentAP: refilledAP,
      hypochondriacPenaltyPending: false,
      hypochondriacTriggeredThisMap:
        state.protagonist.hypochondriacTriggeredThisMap || consumePenalty,
      hypochondriacPenaltyThisTurn: consumePenalty,
    },
  };
}

// ----- Items (spec 0010) -----

/**
 * Whether the protagonist's situation allows an action, and its AP cost, or
 * the first reason why not (spec 0021). Whose turn it is and the run end are
 * left out: the panel also asks during the enemy turn, and must read the same.
 */
export type ActionCheck<Reason extends string> =
  | { ok: true; cost: number }
  | { ok: false; reason: Reason };

export type MedkitRefusal =
  | "trait-blocked"
  | "no-item"
  | "at-full-hp"
  | "insufficient-ap";

export type FlashbangRefusal = "no-item" | "insufficient-ap";

/** Tagged result for `useMedkit` / `useFlashbang`. */
export type UseItemResult =
  | { ok: true; state: RunState; stunned: number }
  | { ok: false; reason: MedkitRefusal | FlashbangRefusal | "run-ended" };

export function checkMedkit(state: RunState): ActionCheck<MedkitRefusal> {
  const p = state.protagonist;
  // Spec 0013: Vigilant can never heal, so that reason comes before any other.
  if (state.traits.includes("vigilant")) {
    return { ok: false, reason: "trait-blocked" };
  }
  if (p.inventory.medkit <= 0) return { ok: false, reason: "no-item" };
  if (p.currentHP >= p.maxHP) return { ok: false, reason: "at-full-hp" };
  return checkAp(state, balance.USE_ITEM_AP_COST);
}

export function checkFlashbang(state: RunState): ActionCheck<FlashbangRefusal> {
  if (state.protagonist.inventory.flashbang <= 0) {
    return { ok: false, reason: "no-item" };
  }
  return checkAp(state, balance.USE_ITEM_AP_COST);
}

function checkAp(
  state: RunState,
  cost: number,
): ActionCheck<"insufficient-ap"> {
  return state.protagonist.currentAP < cost
    ? { ok: false, reason: "insufficient-ap" }
    : { ok: true, cost };
}

/**
 * Heal the protagonist by `ITEM_MEDKIT_HEAL` (capped at `maxHP`),
 * decrement `inventory.medkit`, decrement `currentAP`. Refused when
 * `checkMedkit` refuses it (per spec 0010 open-question resolution:
 * at-full-hp use is a no-op rejection, not a wasted item).
 */
export function useMedkit(state: RunState): UseItemResult {
  if (state.runEnd !== null) return { ok: false, reason: "run-ended" };
  const check = checkMedkit(state);
  if (!check.ok) return check;
  const p = state.protagonist;
  const nextHP = Math.min(p.maxHP, p.currentHP + balance.ITEM_MEDKIT_HEAL);
  return {
    ok: true,
    stunned: 0,
    state: {
      ...state,
      protagonist: {
        ...p,
        currentHP: nextHP,
        currentAP: p.currentAP - check.cost,
        inventory: { ...p.inventory, medkit: p.inventory.medkit - 1 },
      },
    },
  };
}

/** The enemies a flashbang used now would stun: the adjacent ones. */
export function enemiesInFlashbangReach(state: RunState): Enemy[] {
  const { col, row } = state.protagonist.position;
  return state.enemies.filter(
    (e) =>
      Math.abs(e.position.col - col) + Math.abs(e.position.row - row) === 1,
  );
}

/**
 * Stun every enemy in the protagonist's 4-neighborhood for one enemy
 * turn (`stunnedTurns = 1`). Decrement `inventory.flashbang` and
 * `currentAP` even if no enemies were adjacent — the player chose to
 * spend; the wasted-bang feedback is the scene's concern (spec 0010).
 */
export function useFlashbang(state: RunState): UseItemResult {
  if (state.runEnd !== null) return { ok: false, reason: "run-ended" };
  const check = checkFlashbang(state);
  if (!check.ok) return check;
  const p = state.protagonist;
  const stunned = enemiesInFlashbangReach(state);
  const nextEnemies = state.enemies.map((e) =>
    stunned.includes(e) ? { ...e, stunnedTurns: 1 } : e,
  );
  return {
    ok: true,
    stunned: stunned.length,
    state: {
      ...state,
      enemies: nextEnemies,
      protagonist: {
        ...p,
        currentAP: p.currentAP - check.cost,
        inventory: { ...p.inventory, flashbang: p.inventory.flashbang - 1 },
      },
    },
  };
}

// ----- Day chain (spec 0011) -----

/**
 * Transition the run from Day 1 to Day 2. The protagonist's HP and
 * inventory carry forward; the map, enemies, items, and turn counter
 * reset to the Day-2 authored data. Pure: returns a fresh `RunState`.
 *
 * Caller guarantees `state.currentDay === 1` and the player has just
 * stepped onto an exit tile of `exitType`. Defensive checks live in
 * the scene, not here — the reducer trusts its input shape.
 */
export function transitionToDay2(
  state: RunState,
  exitType: ExitType,
): RunState {
  const key: Day2MapKey = exitType === "stairwell" ? "lobby" : "rooftop";
  const bundle = loadDay2Map(key);
  // Spec 0013: trait-derived map-entry effects fire again on Day 2 —
  // Athletic's +1 AP applies to the first turn of THIS map; Resourceful
  // adds another medkit at the Day-2 start tile; Hypochondriac flags
  // reset so the penalty can fire once on this map too.
  const athletic = state.traits.includes("athletic");
  const resourceful = state.traits.includes("resourceful");
  const itemsOnMap = bundle.map.itemsOnMap.slice();
  if (resourceful) {
    itemsOnMap.push({ kind: "medkit", position: bundle.map.start });
  }
  return {
    ...state,
    map: bundle.map,
    enemies: bundle.enemies,
    itemsOnMap,
    activeTurn: "player",
    turn: 1,
    currentDay: 2,
    day2MapKey: key,
    runEnd: null,
    protagonist: {
      ...state.protagonist,
      position: bundle.map.start,
      currentAP: athletic
        ? state.protagonist.maxAP + 1
        : state.protagonist.maxAP,
      hypochondriacPenaltyPending: false,
      hypochondriacTriggeredThisMap: false,
      hypochondriacPenaltyThisTurn: false,
      // currentHP, inventory and the weapon in hand carry forward — players
      // keep what they earned and chose.
    },
  };
}

/**
 * Compute the run's terminal state. Idempotent — once `state.runEnd`
 * is set, subsequent calls return the input unchanged. The scene calls
 * this after every state mutation that could change a win/loss bit
 * (post-attack, post-enemy-turn, post-transition, post-medkit, etc.).
 *
 * Win conditions:
 *   - Day 2 lobby: `commander-dead` once no enemy with `isCommander`
 *     remains.
 *   - Day 2 rooftop: `survived` once `turn >= ROOFTOP_SURVIVE_TURNS`
 *     and the protagonist is alive.
 *
 * Loss condition (any day): `killed` once `currentHP <= 0`.
 *
 * Day 1 has no win condition — reaching an exit fires `transitionToDay2`,
 * not a win. So Day-1 returns either `lost` (HP <= 0) or unchanged.
 */
export function checkRunEnd(state: RunState): RunState {
  if (state.runEnd !== null) return state;
  if (state.protagonist.currentHP <= 0) {
    return { ...state, runEnd: { kind: "lost", reason: "killed" } };
  }
  if (state.currentDay === 2 && state.day2MapKey === "lobby") {
    const commanderAlive = state.enemies.some(
      (e) => e.isCommander && e.currentHP > 0,
    );
    if (!commanderAlive) {
      return { ...state, runEnd: { kind: "won", reason: "commander-dead" } };
    }
  }
  if (state.currentDay === 2 && state.day2MapKey === "rooftop") {
    // turn=1 at start of turn 1; advanceTurn (enemy→player) increments
    // turn, so turn=N+1 means N full cycles completed. The win fires at
    // start of turn (ROOFTOP_SURVIVE_TURNS + 1) — i.e. the player has
    // survived the full N-th turn.
    if (state.turn > balance.ROOFTOP_SURVIVE_TURNS) {
      return { ...state, runEnd: { kind: "won", reason: "survived" } };
    }
  }
  return state;
}

// ----- Weapon in hand (spec 0019) -----

export type PutWeaponInHandResult =
  | { ok: true; state: RunState }
  | { ok: false; reason: "not-player-turn" | "run-ended" };

/**
 * Change the weapon in hand. Free, and allowed even when the weapon cannot
 * attack now, so the player can prepare for the next turn.
 */
export function putWeaponInHand(
  state: RunState,
  weaponInHand: CarriedWeaponId,
): PutWeaponInHandResult {
  if (state.runEnd !== null) return { ok: false, reason: "run-ended" };
  if (state.activeTurn !== "player") {
    return { ok: false, reason: "not-player-turn" };
  }
  return {
    ok: true,
    state: { ...state, protagonist: { ...state.protagonist, weaponInHand } },
  };
}

// ----- Pistol (spec 0015) -----

/**
 * Spec 0015 — return the pistol's effective AP cost for this run.
 * Marksman (per GDD §6.2) discounts shots by 1 AP — but not reloads.
 */
export function pistolApCost(traits: TraitId[]): number {
  return traits.includes("marksman") ? 1 : balance.ATTACK_AP_COST;
}

export type ReloadRefusal = "no-magazines" | "already-full" | "insufficient-ap";

export type ReloadResult =
  | { ok: true; state: RunState }
  | { ok: false; reason: ReloadRefusal | "run-ended" };

export function checkReload(state: RunState): ActionCheck<ReloadRefusal> {
  const p = state.protagonist;
  if (p.pistolMagazines <= 0) return { ok: false, reason: "no-magazines" };
  if (p.pistolAmmo >= balance.PISTOL_MAG_SIZE) {
    return { ok: false, reason: "already-full" };
  }
  return checkAp(state, balance.RELOAD_AP_COST);
}

/**
 * Spec 0015 — refill the pistol from a spare magazine. Costs
 * `RELOAD_AP_COST` AP regardless of trait (Marksman discounts
 * shots, not reloads). Rounds still in the pistol are lost (spec 0021).
 * Refused when `checkReload` refuses it.
 */
export function reloadPistol(state: RunState): ReloadResult {
  if (state.runEnd !== null) return { ok: false, reason: "run-ended" };
  const check = checkReload(state);
  if (!check.ok) return check;
  const p = state.protagonist;
  return {
    ok: true,
    state: {
      ...state,
      protagonist: {
        ...p,
        pistolAmmo: balance.PISTOL_MAG_SIZE,
        pistolMagazines: p.pistolMagazines - 1,
        currentAP: p.currentAP - check.cost,
      },
    },
  };
}
