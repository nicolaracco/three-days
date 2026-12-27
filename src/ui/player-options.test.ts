import { describe, expect, test } from "bun:test";
import { attackResult } from "../systems/combat";
import { carryOut } from "../systems/consequences";
import type { Enemy } from "../world/enemy";
import type { TilePos } from "../world/grid";
import { type Day1Map, loadDay1Map, loadDay2Map } from "../world/map";
import { mapFromDrawing } from "../world/map-drawing";
import { openTilePairs } from "../world/open-tile-pairs";
import {
  type ActionId,
  type PlayerChoice,
  type StagedAction,
  playerOptions,
} from "./player-options";
import {
  type RunState,
  advanceTurn,
  createRunStateFromMap,
  transitionToDay2,
} from "../systems/run-state";
import { type TraitId, loadTraits } from "../world/trait";

// The protagonist starts at (5, 7) on the static 11x15 all-floor map.
const ABOVE: TilePos = { col: 5, row: 6 };
const FAR: TilePos = { col: 5, row: 2 };

const VIEW: PlayerChoice = {
  selection: { kind: "protagonist" },
  staged: null,
  refusedAction: null,
};

function alien(id: string, position: TilePos, over: Partial<Enemy> = {}) {
  return {
    id,
    kind: "melee",
    position,
    currentAP: 3,
    maxAP: 3,
    currentHP: 3,
    maxHP: 3,
    weaponId: "improvised-melee",
    stunnedTurns: 0,
    isCommander: false,
    ...over,
  } satisfies Enemy;
}

/**
 * The top of the static map, with other symbols in the column the
 * protagonist stands in: at `FAR`, on row 4, at `ABOVE`, and just below.
 */
function mapWith({ far = ".", row4 = ".", above = ".", below = "." }): Day1Map {
  return mapFromDrawing(`
    ...........
    ...........
    .....${far}.....
    ...........
    .....${row4}.....
    ...........
    .....${above}.....
    .....@.....
    .....${below}.....
    ...........
    ...........
    ...........
    ...........
  `);
}

function run(
  opts: {
    enemies?: Enemy[];
    map?: Day1Map;
    traits?: TraitId[];
    protagonist?: Partial<RunState["protagonist"]>;
  } = {},
): RunState {
  const state = createRunStateFromMap({
    seed: 1,
    map: opts.map ?? loadDay1Map(),
    enemies: opts.enemies ?? [],
    traits: opts.traits,
  });
  return {
    ...state,
    protagonist: { ...state.protagonist, ...opts.protagonist },
  };
}

const MELEE = { weaponInHand: "improvised-melee" } as const;

describe("weapons", () => {
  function weapon(state: RunState, id: string) {
    const found = playerOptions(state, VIEW).weapons.find((w) => w.id === id);
    if (!found) throw new Error(`no ${id} offered`);
    return found;
  }

  test("melee then pistol, with their cost and the pistol's rounds", () => {
    const state = run({ protagonist: { pistolAmmo: 4 } });
    expect(playerOptions(state, VIEW).weapons).toEqual([
      {
        id: "improvised-melee",
        cost: 2,
        rounds: null,
        inHand: false,
        hasTarget: false,
      },
      {
        id: "pistol",
        cost: 2,
        rounds: { left: 4, capacity: 6 },
        inHand: true,
        hasTarget: false,
      },
    ]);
  });

  test("Marksman lowers the pistol's cost only", () => {
    const state = run({ traits: ["marksman"] });
    expect(weapon(state, "pistol").cost).toBe(1);
    expect(weapon(state, "improvised-melee").cost).toBe(2);
  });

  test("the weapon in hand follows the run state", () => {
    const state = run({ protagonist: MELEE });
    expect(weapon(state, "improvised-melee").inHand).toBe(true);
    expect(weapon(state, "pistol").inHand).toBe(false);
  });

  test("a weapon has a target when it can hit any enemy now", () => {
    const adjacent = run({ enemies: [alien("a", ABOVE)] });
    expect(weapon(adjacent, "improvised-melee").hasTarget).toBe(true);
    expect(weapon(adjacent, "pistol").hasTarget).toBe(true);

    const distant = run({ enemies: [alien("a", FAR)] });
    expect(weapon(distant, "improvised-melee").hasTarget).toBe(false);
    expect(weapon(distant, "pistol").hasTarget).toBe(true);
  });

  test("an empty pistol has no target, and stays in hand", () => {
    const state = run({
      enemies: [alien("a", ABOVE)],
      protagonist: { pistolAmmo: 0 },
    });
    expect(weapon(state, "pistol")).toMatchObject({
      inHand: true,
      hasTarget: false,
    });
    expect(weapon(state, "improvised-melee").hasTarget).toBe(true);
  });
});

describe("marks", () => {
  const marks = (state: RunState) => playerOptions(state, VIEW).marks;

  test("every enemy the weapon in hand can hit is marked at once", () => {
    const state = run({
      enemies: [
        alien("a", ABOVE),
        alien("b", FAR),
        alien("c", { col: 6, row: 2 }),
      ],
    });
    expect(marks(state).map((m) => m.enemyId)).toEqual(["a", "b", "c"]);
  });

  test("melee marks adjacent enemies only, as certain with four pips", () => {
    const state = run({
      enemies: [alien("a", ABOVE), alien("b", FAR)],
      protagonist: MELEE,
    });
    expect(marks(state)).toEqual([
      { enemyId: "a", hitChance: "certain", pips: 4 },
    ]);
  });

  test("an open pistol shot is probable, with three pips", () => {
    const state = run({ enemies: [alien("a", FAR)] });
    expect(marks(state)).toEqual([
      { enemyId: "a", hitChance: "probable", pips: 3 },
    ]);
  });

  test("a pistol shot through cover is risky up close, unlikely from afar", () => {
    const state = run({
      enemies: [
        alien("near", { col: 5, row: 4 }),
        alien("far", { col: 5, row: 12 }),
      ],
      map: mapWith({ above: "c", below: "c" }),
    });
    expect(marks(state)).toEqual([
      { enemyId: "near", hitChance: "risky", pips: 2 },
      { enemyId: "far", hitChance: "unlikely", pips: 1 },
    ]);
  });

  test("an enemy behind a wall is not marked", () => {
    const state = run({
      enemies: [alien("a", FAR)],
      map: mapWith({ above: "#" }),
    });
    expect(marks(state)).toEqual([]);
  });

  test("a ranged alien is marked with the hit chance it has on the protagonist", () => {
    const { map } = loadDay2Map("lobby");
    const pairs = openTilePairs(map);
    expect(pairs.length).toBeGreaterThan(1000);
    const mismatched = pairs.filter(([here, there]) => {
      const shooter = alien("r", there, {
        kind: "ranged",
        weaponId: "alien-pistol",
      });
      const state = run({
        map,
        enemies: [shooter],
        protagonist: { position: here },
      });
      const shotBack = attackResult(state, {
        attackerSide: "enemy",
        attackerId: "r",
        targetId: "protagonist",
        weaponId: "alien-pistol",
      });
      const mark = marks(state)[0]?.hitChance ?? null;
      return mark !== (shotBack.ok ? shotBack.level : null);
    });
    expect(mismatched).toEqual([]);
  });

  test("nothing is marked without rounds or without AP", () => {
    const enemies = [alien("a", FAR)];
    expect(marks(run({ enemies, protagonist: { pistolAmmo: 0 } }))).toEqual([]);
    expect(marks(run({ enemies, protagonist: { currentAP: 1 } }))).toEqual([]);
  });

  test("Marksman still marks enemies with 1 AP left", () => {
    const state = run({
      enemies: [alien("a", FAR)],
      traits: ["marksman"],
      protagonist: { currentAP: 1 },
    });
    expect(marks(state)).toHaveLength(1);
  });

  test("nothing is marked in the enemy turn or after the run end", () => {
    const state = run({ enemies: [alien("a", ABOVE)] });
    const ended: RunState = {
      ...state,
      runEnd: { kind: "lost", reason: "killed" },
    };
    for (const s of [advanceTurn(state), ended]) {
      const options = playerOptions(s, VIEW);
      expect(options.marks).toEqual([]);
      expect(options.weapons.some((w) => w.hasTarget)).toBe(false);
    }
  });
});

describe("actions", () => {
  function action(state: RunState, id: ActionId, staged?: StagedAction) {
    const view = { ...VIEW, staged: staged ?? null };
    const found = playerOptions(state, view).actions.find((a) => a.id === id);
    if (!found) throw new Error(`no ${id} offered`);
    return found;
  }
  const hurt = { currentHP: 3 };

  test("reload, medkit and flashbang are always offered, in that order", () => {
    const state = run({
      protagonist: {
        pistolMagazines: 2,
        inventory: { medkit: 3, flashbang: 0 },
      },
    });
    expect(
      playerOptions(state, VIEW).actions.map(({ id, cost, count }) => ({
        id,
        cost,
        count,
      })),
    ).toEqual([
      { id: "reload", cost: 2, count: 2 },
      { id: "medkit", cost: 1, count: 3 },
      { id: "flashbang", cost: 1, count: 0 },
    ]);
  });

  test("all three can be usable at once", () => {
    const state = run({
      protagonist: {
        ...hurt,
        pistolAmmo: 0,
        inventory: { medkit: 1, flashbang: 1 },
      },
    });
    const { actions } = playerOptions(state, VIEW);
    expect(actions.map((a) => a.blocked)).toEqual([null, null, null]);
  });

  test("reload: no magazines, then a full pistol, then AP", () => {
    const blocked = (protagonist: Partial<RunState["protagonist"]>) =>
      action(run({ protagonist }), "reload").blocked;
    expect(blocked({ pistolMagazines: 0, currentAP: 0 })).toBe("No magazines");
    expect(blocked({ pistolAmmo: 6, currentAP: 0 })).toBe("Pistol is full");
    expect(blocked({ pistolAmmo: 5, currentAP: 1 })).toBe("Not enough AP");
    expect(blocked({ pistolAmmo: 5, currentAP: 2 })).toBeNull();
    expect(blocked({ pistolAmmo: 0, currentAP: 2 })).toBeNull();
  });

  test("medkit: Vigilant, then no medkits, then full HP, then AP", () => {
    const none = { inventory: { medkit: 0, flashbang: 0 } };
    const blocked = (
      protagonist: Partial<RunState["protagonist"]>,
      traits?: TraitId[],
    ) => action(run({ protagonist, traits }), "medkit").blocked;
    expect(blocked(none, ["vigilant"])).toBe("Vigilant cannot heal");
    expect(blocked(none)).toBe("No medkits");
    expect(blocked({ currentAP: 0 })).toBe("HP is full");
    expect(blocked({ ...hurt, currentAP: 0 })).toBe("Not enough AP");
    expect(blocked(hurt)).toBeNull();
  });

  test("flashbang: none carried, then AP", () => {
    const one = { inventory: { medkit: 0, flashbang: 1 } };
    const blocked = (protagonist: Partial<RunState["protagonist"]>) =>
      action(run({ protagonist }), "flashbang").blocked;
    expect(blocked({ currentAP: 0 })).toBe("No flashbangs");
    expect(blocked({ ...one, currentAP: 0 })).toBe("Not enough AP");
    expect(blocked(one)).toBeNull();
  });

  test("an action is available exactly when carrying it out succeeds", () => {
    const seen = new Set<string>();
    for (const traits of [[], ["vigilant"]] satisfies TraitId[][]) {
      for (const count of [0, 1]) {
        for (const currentHP of [3, 6]) {
          for (const currentAP of [0, 1, 2]) {
            for (const pistolAmmo of [0, 1, 5, 6]) {
              const state = run({
                traits,
                protagonist: {
                  currentHP,
                  currentAP,
                  pistolAmmo,
                  pistolMagazines: count,
                  inventory: { medkit: count, flashbang: count },
                },
              });
              for (const { id, blocked } of playerOptions(state, VIEW)
                .actions) {
                const { ok } = carryOut(state, { kind: id });
                expect(blocked === null).toBe(ok);
                seen.add(`${id} ${ok}`);
              }
            }
          }
        }
      }
    }
    // Both outcomes came up for all three, so the comparison means something.
    expect(seen.size).toBe(6);
  });

  test("the enemy turn and the run end do not change what is shown", () => {
    const states = [
      run({ protagonist: { ...hurt, pistolAmmo: 4 } }),
      run({ protagonist: { pistolMagazines: 0 } }),
    ];
    for (const state of states) {
      const shown = playerOptions(state, VIEW).actions;
      const others: RunState[] = [
        { ...state, activeTurn: "enemy" },
        { ...state, runEnd: { kind: "lost", reason: "killed" } },
      ];
      for (const other of others) {
        expect(playerOptions(other, VIEW).actions).toEqual(shown);
      }
    }
  });

  test("only the staged action is marked as staged", () => {
    const state = run({ protagonist: hurt });
    expect(action(state, "medkit").staged).toBe(false);
    expect(action(state, "medkit", { kind: "medkit" }).staged).toBe(true);
    expect(action(state, "reload", { kind: "medkit" }).staged).toBe(false);
  });
});

describe("confirm", () => {
  const canConfirm = (state: RunState, staged: StagedAction | null) =>
    playerOptions(state, { ...VIEW, staged }).canConfirm;

  test("is available only while something is staged", () => {
    expect(canConfirm(run(), null)).toBe(false);
    expect(canConfirm(run(), { kind: "move", pos: ABOVE })).toBe(true);
  });

  test("is not available in the enemy turn or after the run end", () => {
    const staged: StagedAction = { kind: "move", pos: ABOVE };
    expect(canConfirm(advanceTurn(run()), staged)).toBe(false);
    const ended: RunState = {
      ...run(),
      runEnd: { kind: "lost", reason: "killed" },
    };
    expect(canConfirm(ended, staged)).toBe(false);
  });
});

describe("objective", () => {
  const objective = (state: RunState, view: Partial<PlayerChoice> = {}) =>
    playerOptions(state, { ...VIEW, ...view }).objective;
  const lobby = () => transitionToDay2(run(), "stairwell");
  const rooftop = (turn: number): RunState => ({
    ...transitionToDay2(run(), "fire-escape"),
    turn,
  });

  test("reach an exit on Day 1, kill the commander in the Lobby", () => {
    expect(objective(run())).toBe("Reach an exit");
    expect(objective(lobby())).toBe("Kill the commander");
  });

  test("the Rooftop counts turns and stops at the goal", () => {
    expect(objective(rooftop(1))).toBe("Survive 1/8 turns");
    expect(objective(rooftop(3))).toBe("Survive 3/8 turns");
    expect(objective(rooftop(8))).toBe("Survive 8/8 turns");
    expect(objective(rooftop(9))).toBe("Survive 8/8 turns");
  });

  test("nothing the player selects, stages or taps changes it", () => {
    const views: Partial<PlayerChoice>[] = [
      { selection: { kind: "enemy", id: "a" } },
      { selection: { kind: "tile", pos: ABOVE } },
      { staged: { kind: "move", pos: ABOVE } },
      { staged: { kind: "attack", targetId: "a" } },
      { staged: { kind: "reload" } },
      { staged: { kind: "medkit" } },
      { staged: { kind: "flashbang" } },
      { refusedAction: "reload" },
      { refusedAction: "medkit" },
      { refusedAction: "flashbang" },
    ];
    const days: [RunState, string][] = [
      [run(), "Reach an exit"],
      [lobby(), "Kill the commander"],
      [rooftop(3), "Survive 3/8 turns"],
    ];
    for (const [day, text] of days) {
      const state = { ...day, enemies: [alien("a", FAR)] };
      const penalised: RunState = {
        ...state,
        protagonist: {
          ...state.protagonist,
          hypochondriacPenaltyThisTurn: true,
        },
      };
      for (const s of [state, penalised, advanceTurn(state)]) {
        for (const view of [{}, ...views]) {
          expect(objective(s, view)).toBe(text);
        }
      }
    }
  });

  test("it leaves room in the HUD for the day and a two-digit turn", () => {
    for (const state of [run(), lobby(), rooftop(8), rooftop(99)]) {
      expect(objective(state).length).toBeLessThanOrEqual(23);
    }
  });
});

describe("detail line", () => {
  const detail = (state: RunState, view: Partial<PlayerChoice> = {}) =>
    playerOptions(state, { ...VIEW, ...view }).detail;
  const onTile = (pos: TilePos): Partial<PlayerChoice> => ({
    selection: { kind: "tile", pos },
  });
  const onEnemy = (id: string): Partial<PlayerChoice> => ({
    selection: { kind: "enemy", id },
  });
  test("the traits, with the protagonist selected", () => {
    expect(detail(run({ traits: ["vigilant", "marksman"] }))).toBe(
      "You · Vigilant, Marksman",
    );
    expect(detail(run())).toBe("You");
  });

  test("the Hypochondriac penalty, on the turn it is taken", () => {
    const state = run({
      traits: ["hypochondriac", "marksman"],
      protagonist: { hypochondriacPenaltyThisTurn: true },
    });
    expect(detail(state)).toBe("You · Hypochondriac: -1 AP");
  });

  test("an enemy that can be attacked", () => {
    const state = run({
      enemies: [
        alien("r", FAR, { kind: "ranged" }),
        alien("m", ABOVE, { currentHP: 1 }),
      ],
    });
    expect(detail(state, onEnemy("r"))).toBe(
      "Ranged alien · probable · HP 3/3",
    );
    expect(detail(state, onEnemy("m"))).toBe("Melee alien · probable · HP 1/3");
  });

  test("an enemy that cannot be attacked says why, first reason first", () => {
    const wall = mapWith({ above: "#" });
    const reason = (protagonist: Partial<RunState["protagonist"]>) =>
      detail(
        run({
          enemies: [
            alien("c", FAR, { isCommander: true, currentHP: 6, maxHP: 6 }),
          ],
          map: wall,
          protagonist,
        }),
        onEnemy("c"),
      );
    expect(reason({ currentAP: 0, pistolAmmo: 0 })).toBe(
      "Commander · not enough AP · HP 6/6",
    );
    expect(reason({ pistolAmmo: 0 })).toBe("Commander · no rounds · HP 6/6");
    expect(reason(MELEE)).toBe("Commander · not adjacent · HP 6/6");
    expect(reason({})).toBe("Commander · no line of sight · HP 6/6");
  });

  test("a staged reload says how many rounds will be lost, if any", () => {
    const line = (pistolAmmo: number) =>
      detail(run({ protagonist: { pistolAmmo } }), {
        staged: { kind: "reload" },
      });
    expect(line(4)).toBe("Reload · uses 1 magazine, loses 4 rounds");
    expect(line(1)).toBe("Reload · uses 1 magazine, loses 1 round");
    expect(line(0)).toBe("Reload · uses 1 magazine");
  });

  test("a staged item says what it will do", () => {
    const state = run({
      enemies: [
        alien("a", ABOVE),
        alien("b", { col: 6, row: 7 }),
        alien("diagonal", { col: 6, row: 6 }),
      ],
      protagonist: { currentHP: 3, inventory: { medkit: 1, flashbang: 1 } },
    });
    expect(detail(state, { staged: { kind: "medkit" } })).toBe(
      "Medkit · heals 2 HP",
    );
    expect(detail(state, { staged: { kind: "flashbang" } })).toBe(
      "Flashbang · stuns 2 adjacent",
    );
  });

  test("a medkit never promises more HP than is missing", () => {
    const state = run({ protagonist: { currentHP: 5 } });
    expect(detail(state, { staged: { kind: "medkit" } })).toBe(
      "Medkit · heals 1 HP",
    );
  });

  test("a tapped unavailable action gives its reason over everything else", () => {
    expect(
      detail(run(), {
        refusedAction: "medkit",
        staged: { kind: "move", pos: ABOVE },
        ...onTile(ABOVE),
      }),
    ).toBe("HP is full");
  });

  test("a tile shows its move cost, or that it is out of range", () => {
    expect(detail(run(), onTile({ col: 5, row: 4 }))).toBe("Floor · cost 3 AP");
    expect(detail(run(), onTile(FAR))).toBe("Floor · out of range");
    const walled = run({
      map: mapWith({ above: "#" }),
    });
    expect(detail(walled, onTile(ABOVE))).toBe("Wall");
  });

  test("a tile that only a closed gate leads to is out of range", () => {
    const beyond = onTile({ col: 2, row: 0 });
    const map = mapFromDrawing("@F.");
    expect(detail(run({ map }), beyond)).toBe("Floor · out of range");
    expect(detail(run({ map, traits: ["athletic"] }), beyond)).toBe(
      "Floor · cost 2 AP",
    );
  });

  test("a tile past a closed gate shows the cost of the way around", () => {
    const map = mapFromDrawing(`
      @F.
      ...
    `);
    expect(detail(run({ map }), onTile({ col: 2, row: 0 }))).toBe(
      "Floor · cost 4 AP",
    );
  });

  test("an item on a tile is named, with the cost to reach it", () => {
    const state: RunState = {
      ...run(),
      itemsOnMap: [
        { kind: "medkit", position: { col: 5, row: 4 } },
        { kind: "flashbang", position: FAR },
      ],
    };
    expect(detail(state, onTile({ col: 5, row: 4 }))).toBe(
      "Item: Medkit · cost 3 AP",
    );
    expect(detail(state, onTile(FAR))).toBe("Item: Flashbang · out of range");
  });

  test("an exit shows the trait it needs, or its move cost", () => {
    expect(detail(run({ map: mapWith({ above: "F" }) }), onTile(ABOVE))).toBe(
      "Exit: Fire-escape · needs Athletic",
    );
    const athletic = run({
      map: mapWith({ above: "F" }),
      traits: ["athletic"],
    });
    expect(detail(athletic, onTile(ABOVE))).toBe(
      "Exit: Fire-escape · cost 1 AP",
    );
    expect(detail(run({ map: mapWith({ above: "S" }) }), onTile(ABOVE))).toBe(
      "Exit: Stairwell · cost 1 AP",
    );
    expect(detail(run({ map: mapWith({ far: "S" }) }), onTile(FAR))).toBe(
      "Exit: Stairwell · out of range",
    );
  });

  test("no line is longer than the panel is wide", () => {
    const lines: string[] = [];

    // Every enemy kind, with every hit chance and every reason.
    const kinds: Partial<Enemy>[] = [
      { kind: "melee" },
      { kind: "ranged" },
      { isCommander: true, currentHP: 6, maxHP: 6 },
    ];
    const situations: Parameters<typeof run>[0][] = [
      {},
      { map: mapWith({ row4: "c" }) },
      { map: mapWith({ above: "#" }) },
      { protagonist: MELEE },
      { protagonist: { currentAP: 0 } },
      { protagonist: { pistolAmmo: 0 } },
    ];
    for (const kind of kinds) {
      for (const position of [ABOVE, { col: 5, row: 3 }, FAR]) {
        for (const situation of situations) {
          const state = run({
            ...situation,
            enemies: [alien("e", position, kind)],
          });
          lines.push(detail(state, onEnemy("e")));
        }
      }
    }
    for (const word of [
      "certain",
      "probable",
      "risky",
      "unlikely",
      "not enough AP",
      "no rounds",
      "not adjacent",
      "no line of sight",
    ]) {
      expect(lines.some((line) => line.includes(` · ${word} · `))).toBe(true);
    }

    // No traits, every pair of traits, and the penalty that replaces them.
    const traitIds = loadTraits().map((t) => t.id);
    for (const a of traitIds) {
      for (const b of traitIds) {
        if (a !== b) lines.push(detail(run({ traits: [a, b] })));
      }
    }
    lines.push(
      detail(run()),
      detail(run({ protagonist: { hypochondriacPenaltyThisTurn: true } })),
    );

    // Every tile kind, near and far.
    for (const [at, name] of [
      [ABOVE, "above"],
      [FAR, "far"],
    ] as const) {
      const states = [
        run(),
        run({ map: mapWith({ [name]: "#" }) }),
        run({ map: mapWith({ [name]: "S" }) }),
        run({ map: mapWith({ [name]: "F" }) }),
        run({ map: mapWith({ [name]: "F" }), traits: ["athletic"] }),
        { ...run(), itemsOnMap: [{ kind: "medkit" as const, position: at }] },
        {
          ...run(),
          itemsOnMap: [{ kind: "flashbang" as const, position: at }],
        },
      ];
      for (const state of states) lines.push(detail(state, onTile(at)));
    }

    // Every staged effect and every reason for a dimmed action.
    const ids: ActionId[] = ["reload", "medkit", "flashbang"];
    const blockedStates = [
      run(),
      run({ traits: ["vigilant"] }),
      run({ protagonist: { pistolMagazines: 0 } }),
      run({ protagonist: { inventory: { medkit: 0, flashbang: 0 } } }),
      run({
        protagonist: {
          currentAP: 0,
          currentHP: 1,
          pistolAmmo: 0,
          inventory: { medkit: 1, flashbang: 1 },
        },
      }),
    ];
    for (const id of ids) {
      lines.push(detail(run(), { staged: { kind: id } }));
      for (const state of blockedStates) {
        lines.push(detail(state, { refusedAction: id }));
      }
    }

    for (const pistolAmmo of [0, 1, 2, 3, 4, 5]) {
      const state = run({ protagonist: { pistolAmmo } });
      lines.push(detail(state, { staged: { kind: "reload" } }));
    }

    expect(lines.filter((line) => line.length > 41)).toEqual([]);
    expect(lines.filter((line) => line.length === 0)).toEqual([]);
  });
});
