import { describe, expect, test } from "bun:test";
import { type Consequence, carryOut, endTurn } from "../systems/consequences";
import {
  type RunState,
  advanceTurn,
  createRunStateFromMap,
} from "../systems/run-state";
import type { Enemy } from "../world/enemy";
import type { TilePos } from "../world/grid";
import { type Tile, loadDay1Map } from "../world/map";
import type { CarriedWeaponId } from "../world/weapon";
import {
  DEFAULT_CHOICE,
  type Tap,
  choiceAfterAction,
  choiceAfterConsequence,
  tapResult,
} from "./player-choice";
import {
  type ActionId,
  type PlayerChoice,
  playerOptions,
} from "./player-options";

// The protagonist starts at (5, 7) on the static 11x15 all-floor map.
const START: TilePos = { col: 5, row: 7 };
const ABOVE: TilePos = { col: 5, row: 6 };
const LEFT: TilePos = { col: 4, row: 7 };
const RIGHT: TilePos = { col: 6, row: 7 };
const FAR: TilePos = { col: 5, row: 2 };
const OUT_OF_REACH: TilePos = { col: 0, row: 0 };

const OUTSIDE: Tap = { kind: "outside-map" };
const CONFIRM: Tap = { kind: "confirm" };
const weapon = (id: CarriedWeaponId): Tap => ({ kind: "weapon", id });
const action = (id: ActionId): Tap => ({ kind: "action", id });
const on = (pos: TilePos): Tap => ({ kind: "tile", pos });

function alien(id: string, position: TilePos, currentHP = 3): Enemy {
  return {
    id,
    kind: "melee",
    position,
    currentAP: 3,
    maxAP: 3,
    currentHP,
    maxHP: 9,
    weaponId: "improvised-melee",
    stunnedTurns: 0,
    isCommander: false,
  };
}

/** Everything the protagonist can do is possible, unless `protagonist` says otherwise. */
function run(
  enemies: Enemy[] = [],
  protagonist: Partial<RunState["protagonist"]> = {},
): RunState {
  const state = createRunStateFromMap({ seed: 1, map: loadDay1Map(), enemies });
  return {
    ...state,
    protagonist: {
      ...state.protagonist,
      currentHP: 1,
      pistolAmmo: 4,
      pistolMagazines: 1,
      inventory: { medkit: 1, flashbang: 1 },
      ...protagonist,
    },
  };
}

/** The result of the last tap, when none of the earlier ones asks for anything. */
function tapAll(state: RunState, ...taps: Tap[]) {
  let choice: PlayerChoice = DEFAULT_CHOICE;
  for (const tap of taps.slice(0, -1)) {
    const result = tapResult(state, choice, tap);
    expect(result.request).toBeNull();
    choice = result.choice;
  }
  return tapResult(state, choice, taps[taps.length - 1]);
}

describe("taps on the map", () => {
  test("the first tap on a reachable tile stages a move, the second confirms", () => {
    const first = tapAll(run(), on(ABOVE));
    expect(first).toEqual({
      choice: {
        selection: { kind: "tile", pos: ABOVE },
        staged: { kind: "move", pos: ABOVE },
        refusedAction: null,
      },
      request: null,
    });
    expect(tapAll(run(), on(ABOVE), on(ABOVE)).request).toEqual({
      kind: "act",
      action: { kind: "move", pos: ABOVE },
    });
  });

  test("the first tap on an enemy in reach stages an attack, the second confirms", () => {
    const state = run([alien("a", FAR)]);
    const first = tapAll(state, on(FAR));
    expect(first).toEqual({
      choice: {
        selection: { kind: "enemy", id: "a" },
        staged: { kind: "attack", targetId: "a" },
        refusedAction: null,
      },
      request: null,
    });
    expect(tapAll(state, on(FAR), on(FAR)).request).toEqual({
      kind: "act",
      action: { kind: "attack", targetId: "a" },
    });
  });

  test("a tap on another valid target stages that one instead", () => {
    const state = run([alien("a", FAR), alien("b", RIGHT)]);
    const staged = (...taps: Tap[]) => {
      const { choice, request } = tapAll(state, ...taps);
      expect(request).toBeNull();
      return choice.staged;
    };
    expect(staged(on(ABOVE), on(LEFT))).toEqual({ kind: "move", pos: LEFT });
    expect(staged(on(LEFT), on(FAR))).toEqual({
      kind: "attack",
      targetId: "a",
    });
    expect(staged(on(FAR), on(RIGHT))).toEqual({
      kind: "attack",
      targetId: "b",
    });
    expect(staged(on(RIGHT), on(LEFT))).toEqual({ kind: "move", pos: LEFT });
  });

  test("a tap on something that cannot be acted on selects it and drops the stage", () => {
    const state = run([alien("a", FAR)], { weaponInHand: "improvised-melee" });
    expect(tapAll(state, on(ABOVE), on(OUT_OF_REACH))).toEqual({
      choice: {
        selection: { kind: "tile", pos: OUT_OF_REACH },
        staged: null,
        refusedAction: null,
      },
      request: null,
    });
    expect(tapAll(state, on(ABOVE), on(FAR))).toEqual({
      choice: {
        selection: { kind: "enemy", id: "a" },
        staged: null,
        refusedAction: null,
      },
      request: null,
    });
  });

  test("a tap outside the map or on the protagonist cancels", () => {
    for (const cancel of [OUTSIDE, on(START)]) {
      expect(tapAll(run(), on(ABOVE), cancel)).toEqual({
        choice: {
          selection: { kind: "protagonist" },
          staged: null,
          refusedAction: null,
        },
        request: null,
      });
    }
  });
});

describe("taps on the panel", () => {
  test("the first tap on an action stages it, the second confirms", () => {
    for (const id of ["reload", "medkit", "flashbang"] as const) {
      expect(tapAll(run(), action(id))).toEqual({
        choice: { ...DEFAULT_CHOICE, staged: { kind: id } },
        request: null,
      });
      expect(tapAll(run(), action(id), action(id)).request).toEqual({
        kind: "act",
        action: { kind: id },
      });
    }
  });

  test("staging an action keeps what is selected and replaces the stage", () => {
    expect(tapAll(run(), on(ABOVE), action("reload")).choice).toEqual({
      selection: { kind: "tile", pos: ABOVE },
      staged: { kind: "reload" },
      refusedAction: null,
    });
  });

  test("Confirm carries out whatever is staged", () => {
    const state = run([alien("a", FAR)]);
    const confirmed = (tap: Tap) => tapAll(state, tap, CONFIRM).request;
    expect(confirmed(on(ABOVE))).toEqual({
      kind: "act",
      action: { kind: "move", pos: ABOVE },
    });
    expect(confirmed(on(FAR))).toEqual({
      kind: "act",
      action: { kind: "attack", targetId: "a" },
    });
    expect(confirmed(action("medkit"))).toEqual({
      kind: "act",
      action: { kind: "medkit" },
    });
  });

  test("Confirm does nothing with nothing staged", () => {
    expect(tapAll(run(), CONFIRM)).toEqual({
      choice: DEFAULT_CHOICE,
      request: null,
    });
  });

  test("changing weapon drops the stage and keeps the selection", () => {
    const state = run([alien("a", FAR)]);
    expect(tapAll(state, on(FAR), weapon("improvised-melee"))).toEqual({
      choice: {
        selection: { kind: "enemy", id: "a" },
        staged: null,
        refusedAction: null,
      },
      request: { kind: "put-in-hand", weapon: "improvised-melee" },
    });
  });

  test("a tap on the weapon already in hand keeps the stage", () => {
    const state = run([alien("a", FAR)]);
    const staged = tapAll(state, on(FAR));
    expect(tapAll(state, on(FAR), weapon("pistol"))).toEqual(staged);
  });

  test("a tap on a dimmed action explains it and keeps the stage", () => {
    const state = run([], { pistolAmmo: 6 });
    expect(tapAll(state, on(ABOVE), action("reload"))).toEqual({
      choice: {
        selection: { kind: "tile", pos: ABOVE },
        staged: { kind: "move", pos: ABOVE },
        refusedAction: "reload",
      },
      request: null,
    });
  });

  test("the next tap clears the reason, whatever it is on", () => {
    const state = run([alien("a", FAR)], { pistolAmmo: 6 });
    const nextTaps: Tap[] = [
      on(ABOVE),
      on(FAR),
      on(OUT_OF_REACH),
      on(START),
      OUTSIDE,
      weapon("pistol"),
      weapon("improvised-melee"),
      action("medkit"),
      CONFIRM,
    ];
    for (const tap of nextTaps) {
      const { choice } = tapAll(state, action("reload"), tap);
      expect(choice.refusedAction).toBeNull();
    }
    const confirmed = tapAll(state, on(ABOVE), action("reload"), on(ABOVE));
    expect(confirmed.request).not.toBeNull();
    expect(confirmed.choice.refusedAction).toBeNull();
  });

  test("a tap on another dimmed action explains that one", () => {
    const state = run([], { pistolAmmo: 6, currentHP: 5, maxHP: 5 });
    const { choice } = tapAll(state, action("reload"), action("medkit"));
    expect(choice.refusedAction).toBe("medkit");
  });
});

describe("a tap on the map stages an action exactly when it can be carried out", () => {
  const GATED: Tile = {
    kind: "exit",
    exitType: "fire-escape",
    traitGate: "athletic",
  };

  /** Two aliens in reach, one behind a wall, and a gated exit. */
  function crowded(protagonist: Partial<RunState["protagonist"]>): RunState {
    const state = run(
      [
        alien("near", ABOVE),
        alien("far", FAR),
        alien("hidden", { col: 9, row: 7 }),
      ],
      protagonist,
    );
    const tiles = state.map.tiles.map((row) => row.slice());
    tiles[7][8] = { kind: "wall" };
    tiles[7][3] = GATED;
    return { ...state, map: { ...state.map, tiles } };
  }

  test.each([
    { weaponInHand: "pistol", currentAP: 4 },
    { weaponInHand: "pistol", currentAP: 1 },
    { weaponInHand: "pistol", currentAP: 4, pistolAmmo: 0 },
    { weaponInHand: "improvised-melee", currentAP: 2 },
    { weaponInHand: "improvised-melee", currentAP: 0 },
  ] as const)("%j", (protagonist) => {
    const state = crowded(protagonist);
    for (let row = 0; row < state.map.height; row++) {
      for (let col = 0; col < state.map.width; col++) {
        const pos = { col, row };
        const enemy = state.enemies.find(
          (e) => e.position.col === col && e.position.row === row,
        );
        const { ok } = carryOut(
          state,
          enemy
            ? { kind: "attack", targetId: enemy.id }
            : { kind: "move", pos },
        );
        const { staged } = tapAll(state, on(pos)).choice;
        expect({ pos, staged: staged !== null }).toEqual({ pos, staged: ok });
      }
    }
  });
});

describe("after an action", () => {
  /** The choice left once the action the last tap confirms is carried out. */
  function choiceAfter(state: RunState, ...taps: Tap[]): PlayerChoice {
    const { choice, request } = tapAll(state, ...taps);
    if (request?.kind !== "act") throw new Error("nothing was confirmed");
    const { action } = request;
    const result = carryOut(state, action);
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return choiceAfterAction(result.consequences[0].state, choice, action);
  }

  const MELEE = { weaponInHand: "improvised-melee" } as const;

  test("a move selects the protagonist, with nothing staged", () => {
    expect(choiceAfter(run(), on(ABOVE), on(ABOVE))).toEqual(DEFAULT_CHOICE);
  });

  test("an enemy that survives stays selected, with nothing staged", () => {
    const state = run([alien("a", ABOVE, 9)], MELEE);
    expect(choiceAfter(state, on(ABOVE), CONFIRM)).toEqual({
      selection: { kind: "enemy", id: "a" },
      staged: null,
      refusedAction: null,
    });
  });

  test("a kill selects the protagonist, with nothing staged", () => {
    const state = run([alien("a", ABOVE, 1), alien("b", FAR)], MELEE);
    expect(choiceAfter(state, on(ABOVE), on(ABOVE))).toEqual(DEFAULT_CHOICE);
  });

  test("a reload or an item keeps the selection, with nothing staged", () => {
    const state = run([alien("a", FAR)]);
    for (const id of ["reload", "medkit", "flashbang"] as const) {
      expect(choiceAfter(state, on(FAR), action(id), CONFIRM)).toEqual({
        selection: { kind: "enemy", id: "a" },
        staged: null,
        refusedAction: null,
      });
    }
  });
});

describe("while the end of the turn plays", () => {
  const INSPECTING: PlayerChoice = {
    selection: { kind: "enemy", id: "a" },
    staged: null,
    refusedAction: null,
  };

  /** What is played when the turn ends with an alien three steps away. */
  function played(enemy: Partial<Enemy> = {}): Consequence[] {
    const result = endTurn(run([{ ...alien("a", FAR), ...enemy }]));
    if (!result.ok) throw new Error(`refused: ${result.reason}`);
    return result.consequences;
  }

  test("the enemy turn starting selects the protagonist and drops the stage", () => {
    const choice: PlayerChoice = {
      selection: { kind: "tile", pos: LEFT },
      staged: { kind: "move", pos: LEFT },
      refusedAction: "medkit",
    };
    const [enemyTurn] = played();
    expect(enemyTurn.kind).toBe("enemy-turn");
    expect(choiceAfterConsequence(choice, enemyTurn)).toEqual(DEFAULT_CHOICE);
  });

  test("what the player inspects survives the enemies' steps, until the player turn starts", () => {
    const [, ...rest] = played();
    const selected = rest.map((consequence) => [
      consequence.kind,
      choiceAfterConsequence(INSPECTING, consequence).selection.kind,
    ]);
    expect(selected).toEqual([
      ["step", "enemy"],
      ["step", "enemy"],
      ["step", "enemy"],
      ["player-turn", "protagonist"],
    ]);
  });

  test("it survives an enemy's attack, a turn lost to stun and the run end", () => {
    const consequences = [
      ...played({ position: ABOVE }),
      ...played({ stunnedTurns: 1 }),
    ].filter((c) => c.kind !== "enemy-turn" && c.kind !== "player-turn");
    expect(consequences.map((c) => c.kind)).toEqual([
      "attack",
      "run-end",
      "turn-lost",
    ]);
    for (const consequence of consequences) {
      expect(choiceAfterConsequence(INSPECTING, consequence)).toEqual(
        INSPECTING,
      );
    }
  });
});

describe("when the player cannot act", () => {
  const PANEL_TAPS = [
    weapon("improvised-melee"),
    action("reload"),
    action("medkit"),
    CONFIRM,
  ];

  test("in the enemy turn a tap selects but never stages", () => {
    const state = advanceTurn(run([alien("a", FAR)]));
    expect(tapAll(state, on(FAR), on(FAR))).toEqual({
      choice: { ...DEFAULT_CHOICE, selection: { kind: "enemy", id: "a" } },
      request: null,
    });
    expect(tapAll(state, on(ABOVE), on(ABOVE))).toEqual({
      choice: { ...DEFAULT_CHOICE, selection: { kind: "tile", pos: ABOVE } },
      request: null,
    });
    expect(tapAll(state, on(ABOVE), OUTSIDE).choice).toEqual(DEFAULT_CHOICE);
  });

  test("in the enemy turn an inspected enemy or tile keeps its details", () => {
    const state = advanceTurn(
      run([alien("a", FAR), alien("b", ABOVE)], { currentAP: 2 }),
    );
    const detail = (current: RunState, pos: TilePos) =>
      playerOptions(current, tapAll(current, on(pos)).choice).detail;
    expect(detail(state, FAR)).toBe("Melee alien · probable · HP 3/9");
    expect(detail(state, LEFT)).toBe("Floor · cost 1 AP");
    expect(detail(state, OUT_OF_REACH)).toBe("Floor · out of range");
    const melee = advanceTurn(
      run([alien("a", FAR)], { weaponInHand: "improvised-melee" }),
    );
    expect(detail(melee, FAR)).toBe("Melee alien · not adjacent · HP 3/9");
  });

  test("in the enemy turn the panel's buttons do nothing", () => {
    const state = advanceTurn(run([alien("a", FAR)], { pistolAmmo: 6 }));
    const inspecting = tapAll(state, on(FAR));
    for (const tap of PANEL_TAPS) {
      expect(tapAll(state, on(FAR), tap)).toEqual(inspecting);
    }
  });

  test("once the protagonist is dead or the run has ended no tap does anything", () => {
    const over: RunState[] = [
      run([alien("a", FAR)], { currentHP: 0 }),
      {
        ...run([alien("a", FAR)]),
        runEnd: { kind: "won", reason: "survived" },
      },
    ];
    const choice: PlayerChoice = {
      ...DEFAULT_CHOICE,
      selection: { kind: "tile", pos: LEFT },
    };
    for (const state of over) {
      for (const tap of [on(FAR), on(ABOVE), OUTSIDE, ...PANEL_TAPS]) {
        expect(tapResult(state, choice, tap)).toEqual({
          choice,
          request: null,
        });
      }
    }
  });
});
