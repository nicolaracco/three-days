/**
 * What the HUD and the run-end screen say (specs 0011, 0015 and 0020).
 *
 * Pure functions. No Phaser: `hud.ts` and `overlays.ts` draw the result.
 */

import balance from "../data/balance.json";
import type { RunState } from "../systems/run-state";

export interface HudContent {
  dayTurn: string;
  ap: string;
  hp: string;
  /** The End Turn button, which also says whose turn it is. */
  endTurn: "ready" | "unavailable" | "enemy-turn";
}

/** The HUD without its objective, which `playerOptions` gives. */
export function hudContent(state: RunState): HudContent {
  const p = state.protagonist;
  return {
    dayTurn: `D${state.currentDay} T${state.turn}`,
    ap: `AP ${p.currentAP}/${p.maxAP} · P ${p.pistolAmmo}/${balance.PISTOL_MAG_SIZE} M${p.pistolMagazines}`,
    hp: `HP ${Math.max(0, p.currentHP)}/${p.maxHP}`,
    endTurn: endTurnStatus(state),
  };
}

function endTurnStatus(state: RunState): HudContent["endTurn"] {
  if (state.activeTurn === "enemy") return "enemy-turn";
  return state.protagonist.currentHP <= 0 ? "unavailable" : "ready";
}

const DAY_2_MAP_NAME: Record<NonNullable<RunState["day2MapKey"]>, string> = {
  lobby: "Lobby",
  rooftop: "Rooftop",
};

/** The summary of a run that has ended. */
export function runEndText(state: RunState): string {
  const outcome = state.runEnd?.kind === "won" ? "You survived" : "You died";
  const place =
    state.day2MapKey === null
      ? "Day 1"
      : `Day 2 · ${DAY_2_MAP_NAME[state.day2MapKey]}`;
  return `${outcome}\n${place} · Turn ${state.turn}\n\nRefresh to play another run`;
}
