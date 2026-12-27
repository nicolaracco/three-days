/**
 * A run played from Day 1 to a run end with nothing but taps and End Turn
 * (spec 0021). It joins what the player is offered, what a tap asks for and
 * what the rules return, as the scene does.
 */

import { expect, test } from "bun:test";
import { type Consequence, carryOut, endTurn } from "../systems/consequences";
import { type RunState, createRunState, moveCost } from "../systems/run-state";
import type { TilePos } from "../world/grid";
import { allTiles } from "../world/map";
import { shortestPath } from "../world/search";
import {
  DEFAULT_CHOICE,
  type Tap,
  choiceAfterAction,
  choiceAfterConsequence,
  tapResult,
} from "./player-choice";
import { playerOptions } from "./player-options";

/** A run and what happened in it, driven only by taps and End Turn. */
function startRun(seed: number) {
  let state = createRunState({ seed, traits: ["marksman", "resourceful"] });
  let choice = DEFAULT_CHOICE;
  const log: Consequence[] = [];

  function adopt(consequences: Consequence[]) {
    log.push(...consequences);
    choice = consequences.reduce(choiceAfterConsequence, choice);
    state = consequences[consequences.length - 1].state;
  }

  return {
    log,
    state: () => state,
    options: () => playerOptions(state, choice),
    tap(tap: Tap) {
      const result = tapResult(state, choice, tap);
      choice = result.choice;
      if (result.request?.kind !== "act") return;
      const { action } = result.request;
      const outcome = carryOut(state, action);
      if (!outcome.ok) throw new Error(`refused: ${outcome.reason}`);
      choice = choiceAfterAction(outcome.consequences[0].state, choice, action);
      adopt(outcome.consequences);
    },
    endTurn() {
      const outcome = endTurn(state);
      if (!outcome.ok) throw new Error(`refused: ${outcome.reason}`);
      adopt(outcome.consequences);
    },
  };
}

/** Shoot what can be hit, else reload, else walk to the objective. */
function nextTap(state: RunState, options: ReturnType<typeof playerOptions>) {
  const [mark] = options.marks;
  const target = state.enemies.find((e) => e.id === mark?.enemyId);
  if (target) return { kind: "tile", pos: target.position } as const;
  const reload = options.actions.find((a) => a.id === "reload");
  if (state.protagonist.pistolAmmo === 0 && reload?.blocked === null) {
    return { kind: "action", id: "reload" } as const;
  }
  const pos = tileTowards(state, objectiveTile(state));
  return pos && ({ kind: "tile", pos } as const);
}

/** The stairwell on Day 1, the commander in the Lobby. */
function objectiveTile(state: RunState): TilePos {
  const commander = state.enemies.find((e) => e.isCommander);
  if (commander) return commander.position;
  const stairwell = allTiles(state.map).find(
    ({ tile }) => tile.kind === "exit" && tile.exitType === "stairwell",
  );
  if (stairwell) return stairwell.pos;
  throw new Error("no objective");
}

/** The furthest tile on the way to `goal` that can be reached now. */
function tileTowards(state: RunState, goal: TilePos): TilePos | undefined {
  const isGoal = (p: TilePos) => p.col === goal.col && p.row === goal.row;
  const isClosed = (p: TilePos) =>
    !isGoal(p) &&
    state.enemies.some(
      (e) => e.position.col === p.col && e.position.row === p.row,
    );
  const start = state.protagonist.position;
  const path = shortestPath(state.map, start, isClosed, isGoal) ?? [];
  return path.filter((pos) => moveCost(state, pos) !== null).pop();
}

function play(seed: number) {
  const run = startRun(seed);
  for (let i = 0; i < 200 && run.state().runEnd === null; i++) {
    const tap = nextTap(run.state(), run.options());
    if (tap) {
      // The first tap stages, the second confirms.
      run.tap(tap);
      run.tap(tap);
    } else {
      run.endTurn();
    }
  }
  return run;
}

test("taps and End Turn alone play a run from Day 1 to a win or a loss", () => {
  const outcomes = new Set<string>();
  for (let seed = 1; seed <= 20; seed++) {
    const { log, state } = play(seed);
    const kinds = log.map((c) => c.kind);
    // One way out of Day 1, one run end, and nothing after it.
    const exit = kinds.indexOf("exit");
    expect(exit).toBeGreaterThan(0);
    expect(log.map((c) => c.state.currentDay)).toEqual(
      log.map((_, i) => (i < exit ? 1 : 2)),
    );
    expect(kinds.indexOf("run-end")).toBe(kinds.length - 1);
    outcomes.add(state().runEnd?.reason ?? "unfinished");
  }
  expect([...outcomes].sort()).toEqual(["commander-dead", "killed"]);
});
