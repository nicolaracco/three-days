import { describe, expect, test } from "bun:test";
import type { Enemy } from "../world/enemy";
import type { TilePos } from "../world/grid";
import { type Day1Map, loadDay1Map } from "../world/map";
import { mapFromDrawing } from "../world/map-drawing";
import type { TraitId } from "../world/trait";
import {
  type Action,
  type Consequence,
  carryOut,
  endTurn,
} from "./consequences";
import { type RunState, createRunStateFromMap } from "./run-state";

// The protagonist starts at (5, 7) on the static 11x15 all-floor map.
const START: TilePos = { col: 5, row: 7 };
const ABOVE: TilePos = { col: 5, row: 6 };
const TWO_ABOVE: TilePos = { col: 5, row: 5 };
const THREE_ABOVE: TilePos = { col: 5, row: 4 };

/** Everything the protagonist can do is possible, unless `protagonist` says otherwise. */
function run(
  options: {
    enemies?: Enemy[];
    protagonist?: Partial<RunState["protagonist"]>;
    items?: RunState["itemsOnMap"];
    traits?: TraitId[];
    /** The static map unless a test draws its own. */
    map?: Day1Map;
  } = {},
): RunState {
  const state = createRunStateFromMap({
    seed: 1,
    map: options.map ?? loadDay1Map(),
    enemies: options.enemies ?? [],
    itemsOnMap: options.items,
    traits: options.traits,
  });
  return {
    ...state,
    protagonist: {
      ...state.protagonist,
      currentHP: 1,
      pistolAmmo: 4,
      pistolMagazines: 1,
      inventory: { medkit: 1, flashbang: 1 },
      ...options.protagonist,
    },
  };
}

function alien(position: TilePos, overrides: Partial<Enemy> = {}): Enemy {
  return {
    id: "alien",
    kind: "melee",
    position,
    currentAP: 3,
    maxAP: 3,
    currentHP: 3,
    maxHP: 3,
    weaponId: "improvised-melee",
    stunnedTurns: 0,
    isCommander: false,
    ...overrides,
  };
}

function rangedAlien(position: TilePos, overrides: Partial<Enemy> = {}): Enemy {
  return alien(position, {
    kind: "ranged",
    weaponId: "alien-pistol",
    ...overrides,
  });
}

/** The consequences of an action that is not refused. */
function consequencesOf(state: RunState, action: Action): Consequence[] {
  const result = carryOut(state, action);
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result.consequences;
}

const kinds = (consequences: Consequence[]) => consequences.map((c) => c.kind);

describe("a move", () => {
  test("goes through each tile, with its position and AP", () => {
    const steps = consequencesOf(run(), { kind: "move", pos: THREE_ABOVE });
    expect(steps).toMatchObject([
      { kind: "step", actorId: "protagonist", from: START, to: ABOVE },
      { kind: "step", actorId: "protagonist", from: ABOVE, to: TWO_ABOVE },
      {
        kind: "step",
        actorId: "protagonist",
        from: TWO_ABOVE,
        to: THREE_ABOVE,
      },
    ]);
    expect(
      steps.map(({ state: { protagonist: p } }) => [p.position, p.currentAP]),
    ).toEqual([
      [ABOVE, 3],
      [TWO_ABOVE, 2],
      [THREE_ABOVE, 1],
    ]);
  });

  test("collects the item on its last tile, and only there", () => {
    const state = run({
      items: [
        { kind: "medkit", position: ABOVE },
        { kind: "flashbang", position: TWO_ABOVE },
      ],
    });
    const consequences = consequencesOf(state, {
      kind: "move",
      pos: TWO_ABOVE,
    });
    expect(kinds(consequences)).toEqual(["step", "step", "pickup"]);
    const [, lastStep, pickup] = consequences;
    expect(lastStep.state.protagonist.inventory).toEqual({
      medkit: 1,
      flashbang: 1,
    });
    expect(pickup).toMatchObject({ item: "flashbang" });
    expect(pickup.state.protagonist.inventory).toEqual({
      medkit: 1,
      flashbang: 2,
    });
    expect(pickup.state.itemsOnMap).toEqual([
      { kind: "medkit", position: ABOVE },
    ]);
  });

  test.each([
    ["stairwell", "lobby", "@.S"],
    ["fire-escape", "rooftop", "@.F"],
  ] as const)(
    "onto the %s ends on Day 2, in the %s",
    (exitType, mapKey, drawing) => {
      const state = run({ map: mapFromDrawing(drawing), traits: ["athletic"] });
      const consequences = consequencesOf(state, {
        kind: "move",
        pos: { col: 2, row: 0 },
      });
      expect(kinds(consequences)).toEqual(["step", "step", "exit"]);
      // The last tile is still seen on Day 1.
      expect(consequences[1].state).toMatchObject({ currentDay: 1 });
      expect(consequences[2]).toMatchObject({
        exitType,
        state: { currentDay: 2, day2MapKey: mapKey, turn: 1, runEnd: null },
      });
    },
  );

  test("collects an item on an exit first, and keeps it on Day 2", () => {
    const exit = { col: 1, row: 0 };
    const state = run({
      map: mapFromDrawing("@S"),
      items: [{ kind: "medkit", position: exit }],
    });
    const consequences = consequencesOf(state, { kind: "move", pos: exit });
    expect(kinds(consequences)).toEqual(["step", "pickup", "exit"]);
    expect(consequences[2].state).toMatchObject({
      currentDay: 2,
      protagonist: { inventory: { medkit: 2, flashbang: 1 } },
    });
  });

  test("that only crosses an exit continues on Day 1", () => {
    const beyond = { col: 2, row: 0 };
    const state = run({ map: mapFromDrawing("@S.") });
    const consequences = consequencesOf(state, { kind: "move", pos: beyond });
    expect(kinds(consequences)).toEqual(["step", "step"]);
    expect(consequences[1].state).toMatchObject({
      currentDay: 1,
      protagonist: { position: beyond },
    });
  });
});

describe("an attack", () => {
  const attack: Action = { kind: "attack", targetId: "alien" };
  const melee = { weaponInHand: "improvised-melee" } as const;

  test("says who attacked whom, with what, and the damage of a hit", () => {
    const state = run({ enemies: [alien(ABOVE)], protagonist: melee });
    const consequences = consequencesOf(state, attack);
    expect(consequences).toMatchObject([
      {
        kind: "attack",
        attackerId: "protagonist",
        targetId: "alien",
        weaponId: "improvised-melee",
        hit: true,
        damage: 1,
        killed: false,
        state: { protagonist: { currentAP: 2 }, enemies: [{ currentHP: 2 }] },
      },
    ]);
  });

  test("that misses says so, and still spends AP and a round", () => {
    const base = run({ enemies: [alien({ col: 5, row: 2 })] });
    const state: RunState = {
      ...base,
      map: { ...base.map, coverTiles: [THREE_ABOVE] },
      // The first roll from here is too high for an unlikely shot.
      rngState: 999,
    };
    const consequences = consequencesOf(state, attack);
    expect(consequences).toMatchObject([
      {
        kind: "attack",
        weaponId: "pistol",
        hit: false,
        damage: 0,
        killed: false,
        state: {
          protagonist: { currentAP: 2, pistolAmmo: 3 },
          enemies: [{ currentHP: 3 }],
        },
      },
    ]);
  });

  test("that kills says so, and the run goes on", () => {
    const state = run({
      enemies: [alien(ABOVE, { currentHP: 1 })],
      protagonist: melee,
    });
    const consequences = consequencesOf(state, attack);
    expect(consequences).toMatchObject([
      { kind: "attack", killed: true, state: { enemies: [], runEnd: null } },
    ]);
  });

  test("that kills the commander is followed by the run end, and nothing else", () => {
    const state: RunState = {
      ...run({
        enemies: [
          alien(ABOVE, { currentHP: 1, isCommander: true }),
          alien({ col: 0, row: 0 }, { id: "other" }),
        ],
        protagonist: melee,
      }),
      currentDay: 2,
      day2MapKey: "lobby",
    };
    const consequences = consequencesOf(state, attack);
    const won = { kind: "won", reason: "commander-dead" };
    expect(consequences).toMatchObject([
      { kind: "attack", killed: true, state: { runEnd: null } },
      { kind: "run-end", runEnd: won, state: { runEnd: won } },
    ]);
    expect(consequences).toHaveLength(2);
  });
});

describe("a reload or an item", () => {
  test("a reload fills the pistol and uses a magazine", () => {
    expect(consequencesOf(run(), { kind: "reload" })).toMatchObject([
      {
        kind: "reload",
        state: {
          protagonist: { pistolAmmo: 6, pistolMagazines: 0, currentAP: 2 },
        },
      },
    ]);
  });

  test("a medkit heals", () => {
    expect(consequencesOf(run(), { kind: "medkit" })).toMatchObject([
      {
        kind: "medkit",
        state: {
          protagonist: { currentHP: 3, currentAP: 3, inventory: { medkit: 0 } },
        },
      },
    ]);
  });

  test.each([
    ["none", 0, [THREE_ABOVE]],
    ["two", 2, [ABOVE, THREE_ABOVE, { col: 4, row: 7 }]],
  ] as const)(
    "a flashbang says how many enemies it stunned: %s",
    (_, stunned, positions) => {
      const enemies = positions.map((pos, i) => alien(pos, { id: `a${i}` }));
      const consequences = consequencesOf(run({ enemies }), {
        kind: "flashbang",
      });
      expect(consequences).toMatchObject([
        {
          kind: "flashbang",
          stunned,
          state: { protagonist: { currentAP: 3, inventory: { flashbang: 0 } } },
        },
      ]);
    },
  );
});

describe("a refused action", () => {
  const ACTIONS: Action[] = [
    { kind: "move", pos: TWO_ABOVE },
    { kind: "attack", targetId: "alien" },
    { kind: "reload" },
    { kind: "medkit" },
    { kind: "flashbang" },
  ];
  const able = () => run({ enemies: [alien(ABOVE)] });

  /** Refused for `reason`, with the state left as it was. */
  function expectRefusal(state: RunState, action: Action, reason: string) {
    const before = structuredClone(state);
    expect(carryOut(state, action)).toEqual({ ok: false, reason } as never);
    expect(state).toEqual(before);
  }

  describe.each(ACTIONS)("$kind", (action) => {
    test("works in the player turn", () => {
      expect(carryOut(able(), action).ok).toBe(true);
    });

    test("is refused in the enemy turn", () => {
      const state: RunState = { ...able(), activeTurn: "enemy" };
      expectRefusal(state, action, "not-player-turn");
    });

    test("is refused after the run end, whoever's turn it is", () => {
      const runEnd = { kind: "lost", reason: "killed" } as const;
      for (const activeTurn of ["player", "enemy"] as const) {
        expectRefusal({ ...able(), activeTurn, runEnd }, action, "run-ended");
      }
    });
  });

  test("a move to the protagonist's own tile", () => {
    const state = run({ items: [{ kind: "medkit", position: START }] });
    expectRefusal(state, { kind: "move", pos: START }, "own-tile");
  });

  test("an action its own conditions do not allow", () => {
    const state = run({
      enemies: [alien(ABOVE)],
      protagonist: {
        currentAP: 0,
        currentHP: 6,
        pistolAmmo: 6,
        inventory: { medkit: 1, flashbang: 0 },
      },
    });
    const reasons = [
      "insufficient-ap",
      "insufficient-ap",
      "already-full",
      "at-full-hp",
      "no-item",
    ];
    ACTIONS.forEach((action, i) => expectRefusal(state, action, reasons[i]));
  });
});

/** The consequences of ending a turn that can be ended. */
function endOf(state: RunState): Consequence[] {
  const result = endTurn(state);
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result.consequences;
}

describe("the end of the player turn", () => {
  test("with no enemies hands the turn over and back", () => {
    const consequences = endOf(run({ protagonist: { currentAP: 0 } }));
    expect(consequences).toMatchObject([
      { kind: "enemy-turn", state: { activeTurn: "enemy", turn: 1 } },
      {
        kind: "player-turn",
        state: { activeTurn: "player", turn: 2, protagonist: { currentAP: 4 } },
      },
    ]);
  });

  test("shows every step and attack of each enemy, one enemy after another", () => {
    const state = run({
      enemies: [
        alien({ col: 5, row: 4 }, { id: "melee" }),
        // Nothing in the way: a probable shot, and this roll hits.
        rangedAlien({ col: 0, row: 7 }, { id: "ranged" }),
      ],
      protagonist: { currentHP: 6 },
    });
    const consequences = endOf(state);
    expect(consequences).toMatchObject([
      { kind: "enemy-turn" },
      { kind: "step", actorId: "melee", from: THREE_ABOVE, to: TWO_ABOVE },
      { kind: "step", actorId: "melee", from: TWO_ABOVE, to: ABOVE },
      {
        kind: "attack",
        attackerId: "ranged",
        targetId: "protagonist",
        weaponId: "alien-pistol",
        hit: true,
        damage: 1,
        killed: false,
        state: { activeTurn: "enemy", protagonist: { currentHP: 5 } },
      },
      // Too little AP is left for another shot, but enough for a step.
      { kind: "step", actorId: "ranged", from: { col: 0, row: 7 } },
      { kind: "player-turn", state: { protagonist: { currentHP: 5 } } },
    ]);
    expect(consequences).toHaveLength(6);
    // Each state is the one right after its step.
    expect(consequences[1].state.enemies[0].position).toEqual(TWO_ABOVE);
    expect(consequences[2].state.enemies[0].position).toEqual(ABOVE);
  });

  test("an enemy walks no further than its AP allows", () => {
    const start = { col: 5, row: 0 };
    const consequences = endOf(run({ enemies: [alien(start)] }));
    expect(kinds(consequences)).toEqual([
      "enemy-turn",
      "step",
      "step",
      "step",
      "player-turn",
    ]);
    expect(consequences[3].state.enemies[0]).toMatchObject({
      position: { col: 5, row: 3 },
      currentAP: 0,
    });
  });

  test("an enemy that starts adjacent attacks from where it stands", () => {
    const state = run({
      enemies: [alien(ABOVE)],
      protagonist: { currentHP: 6 },
    });
    const consequences = endOf(state);
    expect(kinds(consequences)).toEqual([
      "enemy-turn",
      "attack",
      "player-turn",
    ]);
    expect(consequences[1].state).toMatchObject({
      protagonist: { currentHP: 5 },
      enemies: [{ position: ABOVE, currentAP: 1 }],
    });
  });

  test("an enemy that can do nothing adds nothing", () => {
    const state = run({
      enemies: [alien({ col: 0, row: 0 })],
      map: mapFromDrawing(`
        .#.
        #..
        ..@
      `),
    });
    expect(kinds(endOf(state))).toEqual(["enemy-turn", "player-turn"]);
  });

  // The short way to the protagonist, and to a shot, is on the right.
  const AROUND_A_WALL = mapFromDrawing(`
    ...@.
    .###.
    .....
  `);
  const BELOW_THE_WALL: TilePos = { col: 3, row: 2 };

  /** Where each step of the enemy turn leads. */
  const stepsIn = (consequences: Consequence[]) =>
    consequences.flatMap((c) => (c.kind === "step" ? [c.to] : []));

  test("a ranged alien without a shot takes the shortest way to one", () => {
    const enemy = rangedAlien(BELOW_THE_WALL, { maxAP: 2 });
    const state = run({ enemies: [enemy], map: AROUND_A_WALL });
    expect(stepsIn(endOf(state))).toEqual([
      { col: 4, row: 2 },
      { col: 4, row: 1 },
    ]);
  });

  test("a ranged alien goes for a shot even away from the protagonist", () => {
    const state = run({
      enemies: [rangedAlien({ col: 3, row: 1 }, { maxAP: 1 })],
      map: mapFromDrawing(`
        @##.
        ....
        ....
      `),
    });
    expect(stepsIn(endOf(state))).toEqual([{ col: 3, row: 2 }]);
  });

  test("a ranged alien next to the protagonist still moves after its shot", () => {
    const state = run({
      enemies: [rangedAlien({ col: 0, row: 1 })],
      map: mapFromDrawing(`
        @
        .
        .
      `),
      protagonist: { currentHP: 6 },
    });
    expect(kinds(endOf(state))).toEqual([
      "enemy-turn",
      "attack",
      "step",
      "player-turn",
    ]);
  });

  test("a ranged alien does not walk through the protagonist", () => {
    const state = run({
      enemies: [rangedAlien({ col: 0, row: 0 })],
      map: mapFromDrawing(".@..."),
      protagonist: { currentHP: 6 },
    });
    // The AP left after the shot would be enough for a step.
    expect(kinds(endOf(state))).toEqual([
      "enemy-turn",
      "attack",
      "player-turn",
    ]);
  });

  describe.each([
    ["melee", alien],
    ["ranged", rangedAlien],
  ])("a %s alien", (_, enemyAt) => {
    test("goes around another enemy", () => {
      const state = run({
        enemies: [
          enemyAt(BELOW_THE_WALL, { maxAP: 2 }),
          alien({ col: 4, row: 2 }, { id: "in the way", stunnedTurns: 1 }),
        ],
        map: AROUND_A_WALL,
      });
      expect(stepsIn(endOf(state))).toEqual([
        { col: 2, row: 2 },
        { col: 1, row: 2 },
      ]);
    });

    test("stays where it is when another enemy closes the only way", () => {
      const state = run({
        enemies: [
          enemyAt({ col: 2, row: 0 }),
          alien({ col: 2, row: 1 }, { id: "in the way", stunnedTurns: 1 }),
        ],
        map: mapFromDrawing(`
          @#.
          .#.
          ...
        `),
      });
      expect(stepsIn(endOf(state))).toEqual([]);
    });

    test("crosses a fire escape that is closed to the protagonist", () => {
      const state = run({
        enemies: [enemyAt({ col: 2, row: 0 })],
        map: mapFromDrawing(`
          @#.
          .#F
          ...
        `),
      });
      expect(stepsIn(endOf(state))).toEqual([
        { col: 2, row: 1 },
        { col: 2, row: 2 },
        { col: 1, row: 2 },
      ]);
    });
  });

  // Adjacent: would attack. Three tiles away: would move.
  test.each([
    ["adjacent", ABOVE, "attack"],
    ["three tiles away", THREE_ABOVE, "step"],
  ] as const)(
    "an enemy stunned %s loses exactly one enemy turn",
    (_, position, acts) => {
      const state = run({
        enemies: [alien(position, { stunnedTurns: 1 })],
        protagonist: { currentHP: 6 },
      });
      const first = endOf(state);
      expect(first).toMatchObject([
        { kind: "enemy-turn", state: { enemies: [{ stunnedTurns: 1 }] } },
        {
          kind: "turn-lost",
          actorId: "alien",
          state: { enemies: [{ stunnedTurns: 0, position }] },
        },
        { kind: "player-turn", state: { protagonist: { currentHP: 6 } } },
      ]);
      expect(first).toHaveLength(3);
      expect(endOf(first[2].state)[1].kind).toBe(acts);
    },
  );

  test("the protagonist's death is followed by the run end, and no other enemy acts", () => {
    const state = run({
      enemies: [
        alien(ABOVE, { id: "first" }),
        alien({ col: 4, row: 7 }, { id: "second" }),
      ],
      protagonist: { currentHP: 1 },
    });
    const consequences = endOf(state);
    const lost = { kind: "lost", reason: "killed" };
    expect(consequences).toMatchObject([
      { kind: "enemy-turn" },
      {
        kind: "attack",
        attackerId: "first",
        killed: true,
        state: { runEnd: null, protagonist: { currentHP: 0 } },
      },
      {
        kind: "run-end",
        runEnd: lost,
        state: { runEnd: lost, activeTurn: "enemy", turn: 1 },
      },
    ]);
    expect(consequences).toHaveLength(3);
  });

  test("the last turn to survive on the Rooftop wins once the next one starts", () => {
    const onRooftop = (turn: number): RunState => ({
      ...run(),
      currentDay: 2,
      day2MapKey: "rooftop",
      turn,
    });
    expect(kinds(endOf(onRooftop(7)))).toEqual(["enemy-turn", "player-turn"]);
    const won = { kind: "won", reason: "survived" };
    const consequences = endOf(onRooftop(8));
    expect(consequences).toMatchObject([
      { kind: "enemy-turn" },
      { kind: "player-turn", state: { turn: 9, runEnd: null } },
      { kind: "run-end", runEnd: won, state: { turn: 9, runEnd: won } },
    ]);
    expect(consequences).toHaveLength(3);
  });

  test("is refused in the enemy turn and after the run end", () => {
    const runEnd = { kind: "lost", reason: "killed" } as const;
    const state = run({ enemies: [alien(ABOVE)] });
    const refused: [RunState, string][] = [
      [{ ...state, activeTurn: "enemy" }, "not-player-turn"],
      [{ ...state, runEnd }, "run-ended"],
      [{ ...state, activeTurn: "enemy", runEnd }, "run-ended"],
    ];
    for (const [current, reason] of refused) {
      const before = structuredClone(current);
      expect(endTurn(current)).toEqual({ ok: false, reason } as never);
      expect(current).toEqual(before);
    }
  });
});
