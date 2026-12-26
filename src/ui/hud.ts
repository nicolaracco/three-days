/**
 * Draws the HUD: day, turn, objective, HP, AP and the End Turn button.
 * `hudContent` and `playerOptions` decide what it says.
 */

import type Phaser from "phaser";
import viewport from "../data/viewport.json";
import { pinToScreen } from "./pin-to-screen";
import type { HudContent } from "./status-text";
import { COLOR, MIN_FONT_SIZE } from "./style";
import { onTap } from "./tap-area";

const END_TURN_WIDTH = 88;
const END_TURN_HEIGHT = 28;

const END_TURN_LOOK: Record<
  HudContent["endTurn"],
  { text: string; color: string; fill: number }
> = {
  ready: { text: "End Turn", color: COLOR.text, fill: COLOR.buttonBg },
  unavailable: {
    text: "End Turn",
    color: COLOR.textDim,
    fill: COLOR.buttonBgDisabled,
  },
  "enemy-turn": {
    text: "Enemy",
    color: COLOR.enemyTurnLabel,
    fill: COLOR.buttonBgDisabled,
  },
};

export interface Hud {
  show(content: HudContent & { objective: string }): void;
}

/** `onEndTurn` runs on every tap: the scene decides whether it counts. */
export function createHud(scene: Phaser.Scene, onEndTurn: () => void): Hud {
  const addText = (x: number, y: number, color: string) =>
    scene.add.text(x, y, "", {
      fontFamily: "monospace",
      fontSize: MIN_FONT_SIZE,
      color,
    });

  const background = scene.add
    .rectangle(0, 0, viewport.WORKING_WIDTH, viewport.HUD_HEIGHT, COLOR.hudBg)
    .setOrigin(0, 0);
  const dayTurn = addText(8, 4, COLOR.textDim);
  const objective = addText(8, 4, COLOR.text);
  const hp = addText(8, 24, COLOR.text);
  const ap = addText(108, 24, COLOR.text);

  const endTurnX = viewport.WORKING_WIDTH - END_TURN_WIDTH - 8;
  const endTurnY = (viewport.HUD_HEIGHT - END_TURN_HEIGHT) / 2;
  const endTurn = scene.add
    .rectangle(endTurnX, endTurnY, END_TURN_WIDTH, END_TURN_HEIGHT)
    .setOrigin(0, 0);
  onTap(endTurn, { width: END_TURN_WIDTH, height: END_TURN_HEIGHT }, onEndTurn);
  const endTurnLabel = addText(
    endTurnX + END_TURN_WIDTH / 2,
    endTurnY + END_TURN_HEIGHT / 2,
    COLOR.text,
  ).setOrigin(0.5, 0.5);

  pinToScreen(scene, [
    background,
    dayTurn,
    objective,
    hp,
    ap,
    endTurn,
    endTurnLabel,
  ]);

  return {
    show(content) {
      // The trailing space separates the day and turn from the objective,
      // which moves because they get wider from turn 10.
      dayTurn.setText(`${content.dayTurn} `);
      objective.setText(content.objective).setX(dayTurn.x + dayTurn.width);
      hp.setText(content.hp);
      ap.setText(content.ap);
      const look = END_TURN_LOOK[content.endTurn];
      endTurn.setFillStyle(look.fill);
      endTurnLabel.setText(look.text).setColor(look.color);
    },
  };
}
