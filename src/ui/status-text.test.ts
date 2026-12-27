import { describe, expect, test } from "bun:test";
import {
  type RunState,
  advanceTurn,
  createRunStateFromMap,
  transitionToDay2,
} from "../systems/run-state";
import { loadDay1Map } from "../world/map";
import { hudContent, runEndText } from "./status-text";

const DAY_1 = createRunStateFromMap({
  seed: 1,
  map: loadDay1Map(),
  enemies: [],
});

function withProtagonist(over: Partial<RunState["protagonist"]>): RunState {
  return { ...DAY_1, protagonist: { ...DAY_1.protagonist, ...over } };
}

describe("hudContent", () => {
  test("shows the day, turn, AP, pistol rounds, magazines and HP", () => {
    const state = {
      ...withProtagonist({
        currentAP: 1,
        maxAP: 4,
        pistolAmmo: 2,
        pistolMagazines: 3,
        currentHP: 5,
        maxHP: 6,
      }),
      turn: 12,
    };
    expect(hudContent(state)).toEqual({
      dayTurn: "D1 T12",
      ap: "AP 1/4 · P 2/6 M3",
      hp: "HP 5/6",
      endTurn: "ready",
    });
  });

  test("HP never reads below zero", () => {
    const state = withProtagonist({ currentHP: -2, maxHP: 6 });
    expect(hudContent(state).hp).toBe("HP 0/6");
  });

  test("a dead protagonist cannot end the turn", () => {
    const state = withProtagonist({ currentHP: 0 });
    expect(hudContent(state).endTurn).toBe("unavailable");
  });

  test("the enemy turn is named, even once the protagonist is dead", () => {
    const enemyTurn = advanceTurn(DAY_1);
    expect(hudContent(enemyTurn).endTurn).toBe("enemy-turn");
    const dead = advanceTurn(withProtagonist({ currentHP: 0 }));
    expect(hudContent(dead).endTurn).toBe("enemy-turn");
  });
});

describe("runEndText", () => {
  const killed = { kind: "lost", reason: "killed" } as const;

  test("a death on Day 1 names the day and turn", () => {
    expect(runEndText({ ...DAY_1, turn: 3, runEnd: killed })).toBe(
      "You died\nDay 1 · Turn 3\n\nRefresh to play another run",
    );
  });

  test("a death on Day 2 also names the map", () => {
    const rooftop = transitionToDay2(DAY_1, "fire-escape");
    expect(runEndText({ ...rooftop, turn: 4, runEnd: killed })).toBe(
      "You died\nDay 2 · Rooftop · Turn 4\n\nRefresh to play another run",
    );
  });

  test("a win names the map and turn", () => {
    const lobby = transitionToDay2(DAY_1, "stairwell");
    const won = { kind: "won", reason: "commander-dead" } as const;
    expect(runEndText({ ...lobby, turn: 7, runEnd: won })).toBe(
      "You survived\nDay 2 · Lobby · Turn 7\n\nRefresh to play another run",
    );
  });
});
