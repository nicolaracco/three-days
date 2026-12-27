import { test, expect, describe } from "bun:test";
import balance from "../data/balance.json";
import { type Enemy, loadDay1Enemies } from "../world/enemy";
import type { TilePos } from "../world/grid";
import { allTiles, isGateClosed, loadDay1Map, tileAt } from "../world/map";
import { mapFromDrawing } from "../world/map-drawing";
import { generateMap } from "../procgen/procgen";
import { createRng, nextRoll01 } from "../world/rng";
import { commitAttack } from "./combat";
import {
  advanceTurn,
  checkRunEnd,
  commitMove,
  planMove,
  putWeaponInHand,
  reachableTiles,
  createRunState,
  createRunStateFromMap,
  pistolApCost,
  reloadPistol,
  transitionToDay2,
  useFlashbang,
  useMedkit,
  type RunState,
} from "./run-state";
import type { TraitId } from "../world/trait";

/**
 * Fixture state — built against the static 11×15 all-floor map and the
 * static enemy spawn at (5, 11). Used by tests that assert specific
 * positions; insulates them from procgen output.
 */
function fixtureState() {
  return createRunStateFromMap({
    seed: 1,
    map: loadDay1Map(),
    enemies: loadDay1Enemies(),
  });
}

describe("createRunState (procgen runtime)", () => {
  test("seeds correctly and starts at the map's start position", () => {
    const state = createRunState({ seed: 12345 });
    expect(state.seed).toBe(12345);
    expect(state.protagonist.position).toEqual(state.map.start);
    expect(state.protagonist.currentAP).toBe(balance.MAX_AP);
    expect(state.protagonist.maxAP).toBe(balance.MAX_AP);
    expect(state.turn).toBe(1);
  });

  test("starts with activeTurn = 'player' and at least one enemy populated", () => {
    const state = createRunState({ seed: 12345 });
    expect(state.activeTurn).toBe("player");
    expect(state.enemies.length).toBeGreaterThan(0);
    expect(state.enemies[0].kind).toBe("melee");
  });

  test("protagonist starts at full HP with the pistol in hand", () => {
    const state = createRunState({ seed: 12345 });
    expect(state.protagonist.currentHP).toBe(balance.PROTAGONIST_HP);
    expect(state.protagonist.maxHP).toBe(balance.PROTAGONIST_HP);
    expect(state.protagonist.weaponInHand).toBe("pistol");
  });

  test("two states with the same seed are structurally equal", () => {
    const a = createRunState({ seed: 7 });
    const b = createRunState({ seed: 7 });
    expect(a).toEqual(b);
  });

  test("uses procgen — state.map equals generateMap(createRng(seed))", () => {
    const seed = 99;
    const expected = generateMap(createRng(seed));
    const state = createRunState({ seed });
    expect(state.map).toEqual(expected);
  });

  test("places the enemy on a floor tile in the procgen map (not a wall)", () => {
    for (let s = 1; s <= 20; s++) {
      const state = createRunState({ seed: s });
      const e = state.enemies[0];
      expect(tileAt(state.map, e.position)?.kind).toBe("floor");
    }
  });
});

describe("combat rolls of a new run (ADR-0007)", () => {
  function firstCombatRolls(state: RunState, count: number): number[] {
    const rolls: number[] = [];
    let rngState = state.rngState;
    for (let i = 0; i < count; i++) {
      const roll = nextRoll01(rngState);
      rolls.push(roll.value);
      rngState = roll.nextState;
    }
    return rolls;
  }

  test("do not repeat the first draws procgen made from the same seed", () => {
    for (let seed = 0; seed < 200; seed++) {
      const procgenRng = createRng(seed);
      const procgenDraws = Array.from({ length: 5 }, () => procgenRng.next());
      const combatRolls = firstCombatRolls(createRunState({ seed }), 5);
      expect(combatRolls.filter((r) => procgenDraws.includes(r))).toEqual([]);
    }
  });

  test("are reproduced, along with the map, by the same seed", () => {
    for (let seed = 0; seed < 20; seed++) {
      const a = createRunState({ seed });
      const b = createRunState({ seed });
      expect(a.map).toEqual(b.map);
      expect(firstCombatRolls(a, 20)).toEqual(firstCombatRolls(b, 20));
    }
  });
});

describe("createRunStateFromMap", () => {
  test("uses the supplied map and starts the protagonist at map.start", () => {
    const map = loadDay1Map();
    const state = createRunStateFromMap({
      seed: 42,
      map,
      enemies: loadDay1Enemies(),
    });
    expect(state.map).toBe(map);
    expect(state.protagonist.position).toEqual(map.start);
    expect(state.seed).toBe(42);
    expect(state.activeTurn).toBe("player");
  });

  test("falls back to loadDay1Enemies when enemies arg is omitted", () => {
    const map = loadDay1Map();
    const state = createRunStateFromMap({ seed: 1, map });
    expect(state.enemies).toEqual(loadDay1Enemies());
  });
});

describe("commitMove", () => {
  test("happy path: returns ok=true and a new state with updated position and AP", () => {
    const state = fixtureState();
    const target = {
      col: state.protagonist.position.col + 2,
      row: state.protagonist.position.row,
    };
    const result = commitMove(state, target);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.state.protagonist.position).toEqual(target);
    expect(result.state.protagonist.currentAP).toBe(balance.MAX_AP - 2);
  });

  test("happy path: returns the BFS path inclusive of both endpoints", () => {
    const state = fixtureState();
    const target = {
      col: state.protagonist.position.col + 2,
      row: state.protagonist.position.row,
    };
    const result = commitMove(state, target);
    if (!result.ok) throw new Error("unreachable");
    expect(result.path).toHaveLength(3);
    expect(result.path[0]).toEqual(state.protagonist.position);
    expect(result.path[result.path.length - 1]).toEqual(target);
  });

  test("happy path leaves the input state unchanged (immutable)", () => {
    const state = fixtureState();
    const before = state.protagonist.position;
    const beforeAP = state.protagonist.currentAP;
    const target = {
      col: state.protagonist.position.col + 1,
      row: state.protagonist.position.row,
    };
    commitMove(state, target);
    expect(state.protagonist.position).toEqual(before);
    expect(state.protagonist.currentAP).toBe(beforeAP);
  });

  test("insufficient AP: returns ok=false with reason 'insufficient-ap'", () => {
    const state = fixtureState();
    // Manhattan distance from (5, 7) to (0, 0) is 12, > MAX_AP (4). All
    // tiles in between are floor on the static fixture, so the BFS path
    // exists; the cost just exceeds AP.
    const target = { col: 0, row: 0 };
    const result = commitMove(state, target);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("insufficient-ap");
  });

  test("off-map target: returns ok=false with reason 'unreachable'", () => {
    const state = fixtureState();
    const target = { col: -1, row: 0 };
    const result = commitMove(state, target);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("unreachable");
  });

  test("rejects a move onto an enemy tile (treats enemy as blocked)", () => {
    const state = fixtureState();
    const enemy = state.enemies[0];
    const result = commitMove(state, enemy.position);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("unreachable");
  });
});

describe("reachableTiles", () => {
  /** The cost of each tile in the set, laid out like the map. */
  function costs(state: RunState): string[] {
    const rows = Array.from({ length: state.map.height }, () =>
      Array.from({ length: state.map.width }, () => "-"),
    );
    for (const { pos, cost } of reachableTiles(state)) {
      rows[pos.row][pos.col] = String(cost);
    }
    return rows.map((row) => row.join(""));
  }

  function stateOn(drawing: string, enemiesAt: TilePos[] = []): RunState {
    return createRunStateFromMap({
      seed: 1,
      map: mapFromDrawing(drawing),
      enemies: enemiesAt.map((position, i) => ({
        ...loadDay1Enemies()[0],
        id: `alien-${i}`,
        position,
      })),
    });
  }

  test("is every tile within the AP left, without the protagonist's own", () => {
    const open = `
      .......
      .......
      ..@....
      .......
    `;
    expect(costs(stateOn(open))).toEqual([
      "43234--",
      "321234-",
      "21-1234",
      "321234-",
    ]);
  });

  test("goes around walls, enemies and the closed fire-escape, and crosses the stairwell", () => {
    const state = stateOn(
      `
        ..#..
        ..@S.
        ..F..
        .....
      `,
      [{ col: 1, row: 1 }],
    );
    // The alien and the gate leave the stairwell as the only way out.
    expect(costs(state)).toEqual(["---23", "---12", "---23", "--434"]);
  });

  test("is empty without AP, and once the run has ended", () => {
    const state = stateOn("@..");
    const spent = {
      ...state,
      protagonist: { ...state.protagonist, currentAP: 0 },
    };
    expect(reachableTiles(spent)).toEqual([]);
    const runEnd = { kind: "won", reason: "survived" } as const;
    expect(reachableTiles({ ...state, runEnd })).toEqual([]);
  });

  test("holds exactly the tiles a move is accepted to, at the same cost, on generated maps", () => {
    let gateInReach = 0;
    for (let seed = 0; seed < 100; seed++) {
      for (const traits of [[], ["athletic"]] satisfies TraitId[][]) {
        const state = createRunState({ seed, traits });
        const tiles = allTiles(state.map);
        // From the start, and from beside the fire-escape, where the gate counts.
        const gate = tiles.find(({ pos }) =>
          isGateClosed(state.map, pos, []),
        )!.pos;
        const besideGate = tiles.filter(
          ({ pos, tile }) =>
            tile.kind === "floor" &&
            Math.abs(pos.col - gate.col) + Math.abs(pos.row - gate.row) === 1 &&
            !state.enemies.some(
              (e) => e.position.col === pos.col && e.position.row === pos.row,
            ),
        );
        for (const position of [
          state.map.start,
          ...besideGate.map((t) => t.pos),
        ]) {
          const placed = {
            ...state,
            protagonist: { ...state.protagonist, position },
          };
          const accepted = tiles.flatMap(({ pos }) => {
            const plan = planMove(placed, pos);
            const isOwn = pos.col === position.col && pos.row === position.row;
            return plan.ok && !isOwn ? [{ pos, cost: plan.cost }] : [];
          });
          const byPosition = (a: { pos: TilePos }, b: { pos: TilePos }) =>
            a.pos.row - b.pos.row || a.pos.col - b.pos.col;
          expect(reachableTiles(placed).sort(byPosition)).toEqual(accepted);
          const hasGate = accepted.some(
            ({ pos }) => pos.col === gate.col && pos.row === gate.row,
          );
          if (hasGate) gateInReach++;
          if (traits.length === 0) expect(hasGate).toBe(false);
        }
      }
    }
    // The gate was in reach often enough for the check to mean something.
    expect(gateInReach).toBeGreaterThan(50);
  });
});

describe("advanceTurn", () => {
  test("player → enemy: switches active turn and refills each enemy's AP", () => {
    const state = fixtureState();
    const drained = {
      ...state,
      enemies: state.enemies.map((e) => ({ ...e, currentAP: 0 })),
    };
    const next = advanceTurn(drained);
    expect(next.activeTurn).toBe("enemy");
    for (const e of next.enemies) {
      expect(e.currentAP).toBe(e.maxAP);
    }
    expect(next.protagonist.currentAP).toBe(state.protagonist.currentAP);
    expect(next.turn).toBe(state.turn);
  });

  test("enemy → player: refills protagonist AP, increments turn, switches active turn", () => {
    const state = fixtureState();
    const onEnemyTurn = {
      ...state,
      activeTurn: "enemy" as const,
      protagonist: { ...state.protagonist, currentAP: 0 },
    };
    const next = advanceTurn(onEnemyTurn);
    expect(next.activeTurn).toBe("player");
    expect(next.protagonist.currentAP).toBe(state.protagonist.maxAP);
    expect(next.turn).toBe(state.turn + 1);
  });

  test("input state is left unchanged (immutable)", () => {
    const state = fixtureState();
    const beforeActiveTurn = state.activeTurn;
    advanceTurn(state);
    expect(state.activeTurn).toBe(beforeActiveTurn);
  });
});

describe("useMedkit (spec 0010)", () => {
  test("rejects with 'no-item' when inventory is empty", () => {
    // Spec 0013 raised the baseline starting medkit count to 1, so
    // we have to drop HP and clear inventory explicitly to reach the
    // no-item rejection path.
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        currentHP: 1,
        inventory: { medkit: 0, flashbang: 0 },
      },
    };
    const result = useMedkit(state);
    if (result.ok) throw new Error("expected rejection");
    expect(result.reason).toBe("no-item");
  });

  test("rejects with 'insufficient-ap' when below USE_ITEM_AP_COST", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        currentHP: 1,
        currentAP: 0,
        inventory: { medkit: 1, flashbang: 0 },
      },
    };
    const result = useMedkit(state);
    if (result.ok) throw new Error("expected rejection");
    expect(result.reason).toBe("insufficient-ap");
  });

  test("rejects with 'at-full-hp' when already at max HP (open question 1)", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        inventory: { medkit: 1, flashbang: 0 },
      },
    };
    expect(state.protagonist.currentHP).toBe(state.protagonist.maxHP);
    const result = useMedkit(state);
    if (result.ok) throw new Error("expected rejection");
    expect(result.reason).toBe("at-full-hp");
  });

  test("on success heals by ITEM_MEDKIT_HEAL, decrements inventory + AP", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        currentHP: 1,
        inventory: { medkit: 1, flashbang: 0 },
      },
    };
    const result = useMedkit(state);
    if (!result.ok) throw new Error("expected success");
    expect(result.state.protagonist.currentHP).toBe(
      Math.min(state.protagonist.maxHP, 1 + balance.ITEM_MEDKIT_HEAL),
    );
    expect(result.state.protagonist.currentAP).toBe(
      state.protagonist.currentAP - balance.USE_ITEM_AP_COST,
    );
    expect(result.state.protagonist.inventory.medkit).toBe(0);
  });

  test("heal is capped at maxHP", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        currentHP: base.protagonist.maxHP - 1,
        inventory: { medkit: 1, flashbang: 0 },
      },
    };
    const result = useMedkit(state);
    if (!result.ok) throw new Error("expected success");
    expect(result.state.protagonist.currentHP).toBe(state.protagonist.maxHP);
  });
});

describe("useFlashbang (spec 0010)", () => {
  test("rejects with 'no-item' when inventory is empty", () => {
    const state = fixtureState();
    const result = useFlashbang(state);
    if (result.ok) throw new Error("expected rejection");
    expect(result.reason).toBe("no-item");
  });

  test("rejects with 'insufficient-ap' when below USE_ITEM_AP_COST", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        currentAP: 0,
        inventory: { medkit: 0, flashbang: 1 },
      },
    };
    const result = useFlashbang(state);
    if (result.ok) throw new Error("expected rejection");
    expect(result.reason).toBe("insufficient-ap");
  });

  test("stuns only enemies in 4-neighbor positions; non-adjacent unchanged", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        position: { col: 5, row: 5 },
        inventory: { medkit: 0, flashbang: 1 },
      },
      enemies: [
        // Adjacent — stunned
        { ...base.enemies[0], id: "adj", position: { col: 5, row: 6 } },
        // Diagonal — NOT stunned (Manhattan 2)
        { ...base.enemies[0], id: "diag", position: { col: 6, row: 6 } },
        // Far — NOT stunned
        { ...base.enemies[0], id: "far", position: { col: 0, row: 0 } },
      ],
    };
    const result = useFlashbang(state);
    if (!result.ok) throw new Error("expected success");
    expect(result.stunned).toBe(1);
    const byId = (id: string) => result.state.enemies.find((e) => e.id === id)!;
    expect(byId("adj").stunnedTurns).toBe(1);
    expect(byId("diag").stunnedTurns).toBe(0);
    expect(byId("far").stunnedTurns).toBe(0);
    expect(result.state.protagonist.currentAP).toBe(
      state.protagonist.currentAP - balance.USE_ITEM_AP_COST,
    );
    expect(result.state.protagonist.inventory.flashbang).toBe(0);
  });

  test("wasted bang (no enemies adjacent) still decrements inventory and AP", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        position: { col: 5, row: 5 },
        inventory: { medkit: 0, flashbang: 1 },
      },
      enemies: [
        { ...base.enemies[0], id: "far", position: { col: 0, row: 0 } },
      ],
    };
    const result = useFlashbang(state);
    if (!result.ok) throw new Error("expected success");
    expect(result.stunned).toBe(0);
    expect(result.state.protagonist.inventory.flashbang).toBe(0);
    expect(result.state.protagonist.currentAP).toBe(
      state.protagonist.currentAP - balance.USE_ITEM_AP_COST,
    );
  });
});

describe("transitionToDay2 (spec 0011)", () => {
  test("stairwell transitions to lobby with the commander populated", () => {
    const before = fixtureState();
    const after = transitionToDay2(before, "stairwell");
    expect(after.currentDay).toBe(2);
    expect(after.day2MapKey).toBe("lobby");
    expect(after.turn).toBe(1);
    expect(after.runEnd).toBeNull();
    expect(after.activeTurn).toBe("player");
    expect(after.enemies.some((e) => e.isCommander)).toBe(true);
    const commander = after.enemies.find((e) => e.isCommander)!;
    expect(commander.currentHP).toBe(balance.COMMANDER_HP);
    expect(commander.maxHP).toBe(balance.COMMANDER_HP);
  });

  test("fire-escape transitions to rooftop with no commander", () => {
    const before = fixtureState();
    const after = transitionToDay2(before, "fire-escape");
    expect(after.currentDay).toBe(2);
    expect(after.day2MapKey).toBe("rooftop");
    expect(after.enemies.some((e) => e.isCommander)).toBe(false);
    expect(after.enemies.length).toBeGreaterThanOrEqual(3);
  });

  test("HP and inventory carry forward; AP refilled", () => {
    const base = fixtureState();
    const before = {
      ...base,
      protagonist: {
        ...base.protagonist,
        currentHP: 2,
        currentAP: 0,
        inventory: { medkit: 2, flashbang: 1 },
      },
    };
    const after = transitionToDay2(before, "stairwell");
    expect(after.protagonist.currentHP).toBe(2);
    expect(after.protagonist.inventory).toEqual({ medkit: 2, flashbang: 1 });
    expect(after.protagonist.currentAP).toBe(after.protagonist.maxAP);
  });

  test("protagonist relocates to the Day-2 map's start position", () => {
    const before = fixtureState();
    const after = transitionToDay2(before, "stairwell");
    expect(after.protagonist.position).toEqual(after.map.start);
  });
});

describe("checkRunEnd (spec 0011)", () => {
  test("Day-1 in progress with HP > 0 returns the input unchanged", () => {
    const state = fixtureState();
    const result = checkRunEnd(state);
    expect(result).toBe(state);
    expect(result.runEnd).toBeNull();
  });

  test("HP <= 0 sets runEnd to lost/killed on either day", () => {
    const base = fixtureState();
    const dead = {
      ...base,
      protagonist: { ...base.protagonist, currentHP: 0 },
    };
    const result = checkRunEnd(dead);
    expect(result.runEnd).toEqual({ kind: "lost", reason: "killed" });
  });

  test("lobby with no commander alive sets runEnd to won/commander-dead", () => {
    const day2 = transitionToDay2(fixtureState(), "stairwell");
    // Eliminate every enemy: spec interprets 'no commander alive' as the
    // commander being absent or at 0 HP, which both satisfy the check.
    const cleared = {
      ...day2,
      enemies: day2.enemies.map((e) => ({ ...e, currentHP: 0 })),
    };
    const result = checkRunEnd(cleared);
    expect(result.runEnd).toEqual({
      kind: "won",
      reason: "commander-dead",
    });
  });

  test("lobby with commander alive does not win even if other enemies die", () => {
    const day2 = transitionToDay2(fixtureState(), "stairwell");
    const partial = {
      ...day2,
      enemies: day2.enemies.map((e) =>
        e.isCommander ? e : { ...e, currentHP: 0 },
      ),
    };
    const result = checkRunEnd(partial);
    expect(result.runEnd).toBeNull();
  });

  test("rooftop wins when turn > ROOFTOP_SURVIVE_TURNS", () => {
    const day2 = transitionToDay2(fixtureState(), "fire-escape");
    const survived = {
      ...day2,
      turn: balance.ROOFTOP_SURVIVE_TURNS + 1,
    };
    const result = checkRunEnd(survived);
    expect(result.runEnd).toEqual({ kind: "won", reason: "survived" });
  });

  test("rooftop does not win at turn === ROOFTOP_SURVIVE_TURNS (still that turn)", () => {
    const day2 = transitionToDay2(fixtureState(), "fire-escape");
    const onLastTurn = { ...day2, turn: balance.ROOFTOP_SURVIVE_TURNS };
    const result = checkRunEnd(onLastTurn);
    expect(result.runEnd).toBeNull();
  });

  test("is idempotent — calling on a state with runEnd set returns it unchanged", () => {
    const lost = {
      ...fixtureState(),
      runEnd: { kind: "lost" as const, reason: "killed" as const },
    };
    const a = checkRunEnd(lost);
    const b = checkRunEnd(a);
    expect(a).toBe(lost);
    expect(b).toBe(a);
  });
});

describe("Traits — starting state (spec 0013)", () => {
  function withTraits(traits: TraitId[]): RunState {
    return createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits,
    });
  }

  test("baseline (no traits) starts with 1 medkit, 0 flashbang, maxAP", () => {
    const state = withTraits([]);
    expect(state.protagonist.inventory).toEqual({ medkit: 1, flashbang: 0 });
    expect(state.protagonist.currentAP).toBe(state.protagonist.maxAP);
    expect(state.traits).toEqual([]);
  });

  test("Athletic adds +1 AP on the first turn of each map", () => {
    const state = withTraits(["athletic"]);
    expect(state.protagonist.currentAP).toBe(state.protagonist.maxAP + 1);
  });

  test("Hypochondriac starts with 2 medkits", () => {
    const state = withTraits(["hypochondriac"]);
    expect(state.protagonist.inventory.medkit).toBe(2);
  });

  test("Resourceful starts with 1 flashbang and an extra medkit at the start tile", () => {
    const state = withTraits(["resourceful"]);
    expect(state.protagonist.inventory.flashbang).toBe(1);
    const itemsAtStart = state.itemsOnMap.filter(
      (i) =>
        i.position.col === state.map.start.col &&
        i.position.row === state.map.start.row,
    );
    expect(itemsAtStart.some((i) => i.kind === "medkit")).toBe(true);
  });

  test("without Resourceful no extra medkit appears on either day", () => {
    const state = withTraits(["athletic", "marksman"]);
    expect(state.itemsOnMap).toEqual(state.map.itemsOnMap);
    for (const exit of ["stairwell", "fire-escape"] as const) {
      const day2 = transitionToDay2(state, exit);
      expect(day2.itemsOnMap).toEqual(day2.map.itemsOnMap);
    }
  });

  test("Hypochondriac penalty flags reset on transitionToDay2", () => {
    let state = withTraits(["hypochondriac"]);
    state = {
      ...state,
      protagonist: {
        ...state.protagonist,
        hypochondriacPenaltyPending: true,
        hypochondriacTriggeredThisMap: true,
      },
    };
    const next = transitionToDay2(state, "stairwell");
    expect(next.protagonist.hypochondriacPenaltyPending).toBe(false);
    expect(next.protagonist.hypochondriacTriggeredThisMap).toBe(false);
  });
});

describe("Entering a map (spec 0021)", () => {
  /** A run that has just entered the named map, played from Day 1. */
  const entries: [string, (traits: TraitId[]) => RunState][] = [
    ["Day 1", startRun],
    ["the Lobby", (traits) => transitionToDay2(usedDay1(traits), "stairwell")],
    [
      "the Rooftop",
      (traits) => transitionToDay2(usedDay1(traits), "fire-escape"),
    ],
  ];

  function startRun(traits: TraitId[]): RunState {
    return createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits,
    });
  }

  /** Day 1 after the protagonist was hurt and lost a turn's AP to it. */
  function usedDay1(traits: TraitId[]): RunState {
    return hurtDuringEnemyTurn(startRun(traits));
  }

  /** One enemy turn in which an adjacent melee alien hits once. */
  function hurtDuringEnemyTurn(state: RunState): RunState {
    const { col, row } = state.protagonist.position;
    const attacker: Enemy = {
      ...loadDay1Enemies()[0],
      id: "attacker",
      position: { col: col + 1, row },
    };
    const enemyTurn = advanceTurn({ ...state, enemies: [attacker] });
    const attack = commitAttack(enemyTurn, {
      attackerSide: "enemy",
      attackerId: "attacker",
      weaponId: "improvised-melee",
      targetId: "protagonist",
    });
    if (!attack.ok || !attack.hit) throw new Error("expected a hit");
    return advanceTurn(attack.state);
  }

  for (const [name, enter] of entries) {
    test(`Athletic has 5 AP on the first turn of ${name}, then 4`, () => {
      const state = enter(["athletic"]);
      expect(state.protagonist.currentAP).toBe(5);
      const nextTurn = advanceTurn(advanceTurn(state));
      expect(nextTurn.protagonist.currentAP).toBe(4);
    });

    test(`Resourceful finds one extra medkit on the start tile of ${name}`, () => {
      const state = enter(["resourceful"]);
      expect(state.itemsOnMap).toEqual([
        ...state.map.itemsOnMap,
        { kind: "medkit", position: state.map.start },
      ]);
    });

    test(`Hypochondriac loses 1 AP once on ${name}, after first being hurt`, () => {
      const entered = enter(["hypochondriac"]);
      expect(entered.protagonist.currentAP).toBe(4);
      const hurtOnce = hurtDuringEnemyTurn(entered);
      expect(hurtOnce.protagonist.currentAP).toBe(3);
      const hurtTwice = hurtDuringEnemyTurn(hurtOnce);
      expect(hurtTwice.protagonist.currentAP).toBe(4);
    });
  }

  test("what is set when a run starts carries into Day 2 as Day 1 left it", () => {
    const start = startRun(["resourceful", "hypochondriac"]);
    expect(start.protagonist).toMatchObject({
      currentHP: 6,
      maxHP: 6,
      inventory: { medkit: 2, flashbang: 1 },
      pistolAmmo: 6,
      pistolMagazines: 2,
      weaponInHand: "pistol",
    });
    const carried = {
      currentHP: 3,
      maxHP: 6,
      inventory: { medkit: 1, flashbang: 0 },
      pistolAmmo: 2,
      pistolMagazines: 1,
      weaponInHand: "improvised-melee" as const,
    };
    const day1 = {
      ...start,
      protagonist: { ...start.protagonist, ...carried },
    };
    for (const exit of ["stairwell", "fire-escape"] as const) {
      expect(transitionToDay2(day1, exit).protagonist).toMatchObject(carried);
    }
  });
});

describe("Traits — Athletic gate enforcement (spec 0013)", () => {
  /** The fire escape is one tile east of the protagonist, with floor beyond. */
  function withGatedExitMap(traits: TraitId[]): RunState {
    return createRunStateFromMap({
      seed: 1,
      map: mapFromDrawing(".@F."),
      enemies: [],
      traits,
    });
  }

  test("commitMove rejects with 'gated' when no Athletic and target is fire-escape", () => {
    const state = withGatedExitMap([]);
    const target = {
      col: state.protagonist.position.col + 1,
      row: state.protagonist.position.row,
    };
    const result = commitMove(state, target);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("gated");
  });

  test("commitMove succeeds onto the same fire-escape with Athletic", () => {
    const state = withGatedExitMap(["athletic"]);
    const target = {
      col: state.protagonist.position.col + 1,
      row: state.protagonist.position.row,
    };
    const result = commitMove(state, target);
    expect(result.ok).toBe(true);
  });

  // The scene asks `planMove` before it stages a move, so a refusal here
  // is what keeps the confirm button away (ticket 06).
  test("planMove refuses the fire-escape as 'gated' without Athletic", () => {
    const state = withGatedExitMap([]);
    const { col, row } = state.protagonist.position;
    expect(planMove(state, { col: col + 1, row })).toEqual({
      ok: false,
      reason: "gated",
    });
  });

  test("planMove refuses a tile that only the gate leads to as 'unreachable' without Athletic", () => {
    const state = withGatedExitMap([]);
    const { col, row } = state.protagonist.position;
    expect(planMove(state, { col: col + 2, row })).toEqual({
      ok: false,
      reason: "unreachable",
    });
  });

  test("planMove gives the gate as the reason however far the fire-escape is", () => {
    const state = createRunStateFromMap({
      seed: 1,
      map: mapFromDrawing("@........F"),
      enemies: [],
    });
    expect(planMove(state, { col: 9, row: 0 })).toEqual({
      ok: false,
      reason: "gated",
    });
  });

  test("planMove offers the fire-escape with Athletic", () => {
    const state = withGatedExitMap(["athletic"]);
    const { col, row } = state.protagonist.position;
    expect(planMove(state, { col: col + 1, row })).toEqual({
      ok: true,
      path: [
        { col, row },
        { col: col + 1, row },
      ],
      cost: 1,
    });
  });

  describe("with a longer way around the fire-escape", () => {
    const BEYOND = { col: 2, row: 0 };

    function withWayAround(traits: TraitId[], currentAP: number): RunState {
      const state = createRunStateFromMap({
        seed: 1,
        map: mapFromDrawing(`
          @F.
          ...
        `),
        enemies: [],
        traits,
      });
      return { ...state, protagonist: { ...state.protagonist, currentAP } };
    }

    test("a move takes it without Athletic, and costs what it costs", () => {
      const path = [
        { col: 0, row: 0 },
        { col: 0, row: 1 },
        { col: 1, row: 1 },
        { col: 2, row: 1 },
        { col: 2, row: 0 },
      ];
      const result = commitMove(withWayAround([], 4), BEYOND);
      if (!result.ok) throw new Error(result.reason);
      expect(result.path).toEqual(path);
      expect(result.state.protagonist.position).toEqual(BEYOND);
      expect(result.state.protagonist.currentAP).toBe(0);
    });

    test("a move is refused for lack of AP when only the short way is affordable", () => {
      expect(planMove(withWayAround([], 3), BEYOND)).toEqual({
        ok: false,
        reason: "insufficient-ap",
      });
    });

    test("a move crosses the fire-escape with Athletic", () => {
      expect(planMove(withWayAround(["athletic"], 4), BEYOND)).toEqual({
        ok: true,
        path: [{ col: 0, row: 0 }, { col: 1, row: 0 }, BEYOND],
        cost: 2,
      });
    });
  });
});

describe("Traits — Hypochondriac penalty cycle (spec 0013)", () => {
  test("damage arms pending; advanceTurn(enemy→player) consumes; second damage same map does not re-arm", () => {
    let state = createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits: ["hypochondriac"],
    });
    // Manually arm via direct field set — combat.ts arming is covered
    // separately in combat.test.ts; this test isolates the cycle.
    state = {
      ...state,
      protagonist: {
        ...state.protagonist,
        hypochondriacPenaltyPending: true,
      },
    };
    // Walk the state through the enemy/player cycle.
    const enemyPhase = advanceTurn(state); // player → enemy
    expect(enemyPhase.protagonist.hypochondriacPenaltyPending).toBe(true);
    const back = advanceTurn(enemyPhase); // enemy → player; consume
    expect(back.protagonist.hypochondriacPenaltyPending).toBe(false);
    expect(back.protagonist.hypochondriacTriggeredThisMap).toBe(true);
    expect(back.protagonist.currentAP).toBe(back.protagonist.maxAP - 1);
    // Re-arm attempt: the trait check in combat.ts gates on
    // `triggeredThisMap`. Setting pending here directly does not
    // simulate that gate, so we just confirm `triggeredThisMap`
    // stays sticky across another cycle.
    const again = advanceTurn(advanceTurn(back));
    expect(again.protagonist.hypochondriacTriggeredThisMap).toBe(true);
  });
});

describe("Traits — Vigilant medkit block (spec 0013)", () => {
  test("useMedkit rejects with 'trait-blocked' when Vigilant is active", () => {
    const base = createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits: ["vigilant"],
    });
    // Damage the protagonist so 'at-full-hp' isn't the rejection reason.
    const state = {
      ...base,
      protagonist: { ...base.protagonist, currentHP: 1 },
    };
    const result = useMedkit(state);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("trait-blocked");
  });

  test("useMedkit succeeds without Vigilant under the same conditions", () => {
    const base = createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits: ["athletic"],
    });
    const state = {
      ...base,
      protagonist: { ...base.protagonist, currentHP: 1 },
    };
    const result = useMedkit(state);
    expect(result.ok).toBe(true);
  });
});

describe("createRunState passes traits through (spec 0013)", () => {
  test("createRunState({ seed, traits }) carries traits onto the resulting RunState", () => {
    const state = createRunState({
      seed: 999,
      traits: ["athletic", "vigilant"],
    });
    expect(state.traits).toEqual(["athletic", "vigilant"]);
  });
});

describe("Pistol starting state (spec 0015)", () => {
  function withTraits(traits: TraitId[]): RunState {
    return createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits,
    });
  }

  test("default run starts with 1 magazine and a full chamber", () => {
    const state = withTraits([]);
    expect(state.protagonist.pistolAmmo).toBe(balance.PISTOL_MAG_SIZE);
    expect(state.protagonist.pistolMagazines).toBe(1);
  });

  test("Resourceful adds an extra starting magazine", () => {
    const state = withTraits(["resourceful"]);
    expect(state.protagonist.pistolMagazines).toBe(2);
  });

  test("Day-2 transition does NOT refill ammo (carry-forward)", () => {
    let state = withTraits(["resourceful"]);
    state = {
      ...state,
      protagonist: {
        ...state.protagonist,
        pistolAmmo: 2,
        pistolMagazines: 1,
      },
    };
    const next = transitionToDay2(state, "stairwell");
    expect(next.protagonist.pistolAmmo).toBe(2);
    expect(next.protagonist.pistolMagazines).toBe(1);
  });
});

describe("pistolApCost (spec 0015)", () => {
  test("default = 2 (matches ATTACK_AP_COST baseline)", () => {
    expect(pistolApCost([])).toBe(balance.ATTACK_AP_COST);
  });

  test("Marksman discounts to 1", () => {
    expect(pistolApCost(["marksman"])).toBe(1);
  });
});

describe("reloadPistol (spec 0015)", () => {
  function emptyChamber(): RunState {
    const base = createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits: [],
    });
    return {
      ...base,
      protagonist: { ...base.protagonist, pistolAmmo: 0 },
    };
  }

  test("happy path: refills, decrements magazines, deducts AP", () => {
    const state = emptyChamber();
    const result = reloadPistol(state);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.state.protagonist.pistolAmmo).toBe(balance.PISTOL_MAG_SIZE);
    expect(result.state.protagonist.pistolMagazines).toBe(
      state.protagonist.pistolMagazines - 1,
    );
    expect(result.state.protagonist.currentAP).toBe(
      state.protagonist.currentAP - balance.RELOAD_AP_COST,
    );
  });

  test("rejects 'no-magazines' when magazines is 0", () => {
    const base = emptyChamber();
    const state = {
      ...base,
      protagonist: { ...base.protagonist, pistolMagazines: 0 },
    };
    const result = reloadPistol(state);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("no-magazines");
  });

  test("rejects 'insufficient-ap' when AP < RELOAD_AP_COST", () => {
    const base = emptyChamber();
    const state = {
      ...base,
      protagonist: { ...base.protagonist, currentAP: 0 },
    };
    const result = reloadPistol(state);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("insufficient-ap");
  });

  test("rejects 'already-full' when chamber is at max", () => {
    const base = createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      enemies: loadDay1Enemies(),
      traits: [],
    });
    // Default starts at PISTOL_MAG_SIZE — already full.
    const result = reloadPistol(base);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("already-full");
  });

  test("with rounds left it costs the same, and those rounds are lost (spec 0021)", () => {
    const base = emptyChamber();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        pistolAmmo: 4,
        pistolMagazines: 2,
        currentAP: 3,
      },
    };
    const result = reloadPistol(state);
    if (!result.ok) throw new Error(result.reason);
    expect(result.state).toEqual({
      ...state,
      protagonist: {
        ...state.protagonist,
        pistolAmmo: 6,
        pistolMagazines: 1,
        currentAP: 1,
      },
    });
  });
});

describe("the first reason an action is refused (spec 0021)", () => {
  const refusal = (
    act: typeof reloadPistol | typeof useMedkit | typeof useFlashbang,
    protagonist: Partial<RunState["protagonist"]>,
    traits: RunState["traits"] = [],
  ) => {
    const state = fixtureState();
    const result = act({
      ...state,
      traits,
      protagonist: { ...state.protagonist, ...protagonist },
    });
    return result.ok ? null : result.reason;
  };

  test("reload: no magazines, then a full pistol, then AP", () => {
    const full = { pistolAmmo: 6, currentAP: 0 };
    expect(refusal(reloadPistol, { ...full, pistolMagazines: 0 })).toBe(
      "no-magazines",
    );
    expect(refusal(reloadPistol, full)).toBe("already-full");
    expect(refusal(reloadPistol, { ...full, pistolAmmo: 5 })).toBe(
      "insufficient-ap",
    );
  });

  test("medkit: Vigilant, then none carried, then full HP, then AP", () => {
    const one = { inventory: { medkit: 1, flashbang: 0 }, currentAP: 0 };
    const none = { inventory: { medkit: 0, flashbang: 0 }, currentAP: 0 };
    expect(refusal(useMedkit, none, ["vigilant"])).toBe("trait-blocked");
    expect(refusal(useMedkit, none)).toBe("no-item");
    expect(refusal(useMedkit, one)).toBe("at-full-hp");
    expect(refusal(useMedkit, { ...one, currentHP: 1 })).toBe(
      "insufficient-ap",
    );
  });

  test("flashbang: none carried, then AP", () => {
    const none = { inventory: { medkit: 0, flashbang: 0 }, currentAP: 0 };
    const one = { inventory: { medkit: 0, flashbang: 1 }, currentAP: 0 };
    expect(refusal(useFlashbang, none)).toBe("no-item");
    expect(refusal(useFlashbang, one)).toBe("insufficient-ap");
  });
});

describe("actions after the run has ended (spec 0011)", () => {
  const won = { kind: "won", reason: "commander-dead" } as const;
  const lost = { kind: "lost", reason: "killed" } as const;

  test.each([won, lost])("the protagonist cannot move once %o", (runEnd) => {
    const state = fixtureState();
    const { col, row } = state.protagonist.position;
    const target = { col, row: row - 1 };
    expect(commitMove(state, target).ok).toBe(true);
    expect(commitMove({ ...state, runEnd }, target)).toEqual({
      ok: false,
      reason: "run-ended",
    });
  });

  test("a medkit cannot be used", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: { ...base.protagonist, currentHP: 1 },
    };
    expect(useMedkit(state).ok).toBe(true);
    expect(useMedkit({ ...state, runEnd: won })).toEqual({
      ok: false,
      reason: "run-ended",
    });
  });

  test("a flashbang cannot be used", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: {
        ...base.protagonist,
        inventory: { medkit: 0, flashbang: 1 },
      },
    };
    expect(useFlashbang(state).ok).toBe(true);
    expect(useFlashbang({ ...state, runEnd: won })).toEqual({
      ok: false,
      reason: "run-ended",
    });
  });

  test("the pistol cannot be reloaded", () => {
    const base = fixtureState();
    const state = {
      ...base,
      protagonist: { ...base.protagonist, pistolAmmo: 0 },
    };
    expect(reloadPistol(state).ok).toBe(true);
    expect(reloadPistol({ ...state, runEnd: won })).toEqual({
      ok: false,
      reason: "run-ended",
    });
  });

  test("the turn cannot be advanced", () => {
    const state: RunState = { ...fixtureState(), runEnd: won };
    expect(advanceTurn(state)).toBe(state);
  });
});

describe("putWeaponInHand (spec 0019)", () => {
  test("changes the weapon in hand and spends nothing else", () => {
    const state = fixtureState();
    const result = putWeaponInHand(state, "improvised-melee");
    if (!result.ok) throw new Error("expected the switch to be allowed");
    expect(result.state).toEqual({
      ...state,
      protagonist: { ...state.protagonist, weaponInHand: "improvised-melee" },
    });
    expect(state.protagonist.weaponInHand).toBe("pistol");
  });

  test("is allowed with no AP and with an empty pistol", () => {
    const base = fixtureState();
    const state: RunState = {
      ...base,
      protagonist: {
        ...base.protagonist,
        weaponInHand: "improvised-melee",
        currentAP: 0,
        pistolAmmo: 0,
      },
    };
    const result = putWeaponInHand(state, "pistol");
    if (!result.ok) throw new Error("expected the switch to be allowed");
    expect(result.state.protagonist.weaponInHand).toBe("pistol");
  });

  test("is refused during the enemy turn", () => {
    const state = advanceTurn(fixtureState());
    expect(putWeaponInHand(state, "improvised-melee")).toEqual({
      ok: false,
      reason: "not-player-turn",
    });
  });

  test("is refused once the run has ended", () => {
    const state: RunState = {
      ...fixtureState(),
      runEnd: { kind: "lost", reason: "killed" },
    };
    expect(putWeaponInHand(state, "improvised-melee")).toEqual({
      ok: false,
      reason: "run-ended",
    });
  });

  test("the choice lasts between turns and into Day 2", () => {
    const result = putWeaponInHand(fixtureState(), "improvised-melee");
    if (!result.ok) throw new Error("expected the switch to be allowed");
    const nextTurn = advanceTurn(advanceTurn(result.state));
    expect(nextTurn.protagonist.weaponInHand).toBe("improvised-melee");
    const day2 = transitionToDay2(nextTurn, "stairwell");
    expect(day2.protagonist.weaponInHand).toBe("improvised-melee");
  });
});

describe("Hypochondriac penalty record (spec 0019)", () => {
  function penaltyTurn(): RunState {
    const base = createRunStateFromMap({
      seed: 1,
      map: loadDay1Map(),
      traits: ["hypochondriac"],
    });
    return advanceTurn(
      advanceTurn({
        ...base,
        protagonist: { ...base.protagonist, hypochondriacPenaltyPending: true },
      }),
    );
  }

  test("is set on the turn the AP is lost, and not before", () => {
    expect(fixtureState().protagonist.hypochondriacPenaltyThisTurn).toBe(false);
    const state = penaltyTurn();
    expect(state.protagonist.currentAP).toBe(balance.MAX_AP - 1);
    expect(state.protagonist.hypochondriacPenaltyThisTurn).toBe(true);
  });

  test("is cleared by the next turn", () => {
    const next = advanceTurn(advanceTurn(penaltyTurn()));
    expect(next.protagonist.hypochondriacPenaltyThisTurn).toBe(false);
  });

  test("is cleared by Day 2", () => {
    const day2 = transitionToDay2(penaltyTurn(), "stairwell");
    expect(day2.protagonist.hypochondriacPenaltyThisTurn).toBe(false);
  });
});
