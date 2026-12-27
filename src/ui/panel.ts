/**
 * Draws the inspection panel: the detail line and the action area (spec 0019).
 * `playerOptions` decides what it offers.
 */

import type Phaser from "phaser";
import viewport from "../data/viewport.json";
import { CARRIED_WEAPON_IDS, type CarriedWeaponId } from "../world/weapon";
import { PANEL_Y, type Rect, actionAreaRects } from "./button-layout";
import { pinToScreen } from "./pin-to-screen";
import type { Tap } from "./player-choice";
import {
  ACTION_IDS,
  type ActionId,
  type ActionOption,
  type PlayerOptions,
  type WeaponOption,
} from "./player-options";
import { COLOR, MIN_FONT_SIZE } from "./style";
import { onTap } from "./tap-area";

const WEAPON_LABEL: Record<CarriedWeaponId, string> = {
  "improvised-melee": "Melee",
  pistol: "Pistol",
};

const ACTION_LABEL: Record<ActionId, string> = {
  reload: "Reload",
  medkit: "Medkit",
  flashbang: "Flashbang",
};

const DIMMED_ALPHA = 0.45;

/** Which button was tapped. */
export type PanelButtonId = Extract<
  Tap,
  { kind: "weapon" | "action" | "confirm" }
>;

export interface PanelContent extends Pick<
  PlayerOptions,
  "weapons" | "actions" | "canConfirm" | "detail"
> {
  isAttackStaged: boolean;
  /** The whole action area dims while the player has to wait. */
  isWaiting: boolean;
}

export interface Panel {
  show(content: PanelContent): void;
}

/** A button never moves or hides. */
interface PanelButton {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  /** Says "this weapon has a target" without relying on colour. */
  dot: Phaser.GameObjects.Arc;
}

interface ButtonLook {
  text: string;
  fill: number;
  stroke: { width: number; color: number };
  dimmed: boolean;
  dot?: boolean;
}

/** `onButton` runs on every tap: the scene decides whether it counts. */
export function createPanel(
  scene: Phaser.Scene,
  onButton: (button: PanelButtonId) => void,
): Panel {
  const background = scene.add
    .rectangle(
      0,
      PANEL_Y,
      viewport.WORKING_WIDTH,
      viewport.PANEL_HEIGHT,
      COLOR.panelBg,
    )
    .setOrigin(0, 0)
    .setStrokeStyle(1, COLOR.tileBorder);
  const detail = scene.add.text(8, PANEL_Y + 3, "", {
    fontFamily: "monospace",
    fontSize: MIN_FONT_SIZE,
    color: COLOR.text,
  });

  const rects = actionAreaRects(CARRIED_WEAPON_IDS.length);
  const weapons = CARRIED_WEAPON_IDS.map((id, i) =>
    createButton(scene, rects.weapons[i], () =>
      onButton({ kind: "weapon", id }),
    ),
  );
  const actions = ACTION_IDS.map((id, i) =>
    createButton(scene, rects.actions[i], () =>
      onButton({ kind: "action", id }),
    ),
  );
  const confirm = createButton(scene, rects.confirm, () =>
    onButton({ kind: "confirm" }),
  );

  const buttons = [...weapons, ...actions, confirm];
  pinToScreen(scene, [
    background,
    detail,
    ...buttons.flatMap(({ rect, label, dot }) => [rect, label, dot]),
  ]);

  return {
    show(content) {
      const { isWaiting } = content;
      detail.setText(content.detail);
      content.weapons.forEach((weapon, i) =>
        drawButton(weapons[i], weaponLook(weapon, isWaiting), isWaiting),
      );
      for (const action of content.actions) {
        const button = actions[ACTION_IDS.indexOf(action.id)];
        drawButton(button, actionLook(action), isWaiting);
      }
      drawButton(confirm, confirmLook(content), isWaiting);
    },
  };
}

function createButton(
  scene: Phaser.Scene,
  at: Rect,
  handler: () => void,
): PanelButton {
  const rect = scene.add
    .rectangle(at.x, at.y, at.width, at.height)
    .setOrigin(0, 0);
  onTap(rect, at, handler);
  const label = scene.add
    .text(at.x + at.width / 2, at.y + at.height / 2, "", {
      fontFamily: "monospace",
      fontSize: MIN_FONT_SIZE,
      color: COLOR.text,
      align: "center",
    })
    .setOrigin(0.5, 0.5);
  const dot = scene.add
    .circle(at.x + at.width - 8, at.y + 8, 4, COLOR.enemyMelee)
    .setVisible(false);
  return { rect, label, dot };
}

function weaponLook(weapon: WeaponOption, isWaiting: boolean): ButtonLook {
  const isHighlighted = weapon.hasTarget && !weapon.inHand && !isWaiting;
  const rounds = weapon.rounds
    ? ` · ${weapon.rounds.left}/${weapon.rounds.capacity}`
    : "";
  let stroke: ButtonLook["stroke"] = { width: 1, color: COLOR.actionBorder };
  if (weapon.inHand) stroke = { width: 3, color: COLOR.protagonist };
  else if (isHighlighted) stroke = { width: 2, color: COLOR.enemyMelee };
  return {
    text: `${WEAPON_LABEL[weapon.id]}\n${weapon.cost} AP${rounds}`,
    fill: weapon.inHand ? COLOR.weaponInHandBg : COLOR.actionBg,
    stroke,
    dimmed: false,
    dot: isHighlighted,
  };
}

function actionLook(action: ActionOption): ButtonLook {
  return {
    text: `${ACTION_LABEL[action.id]}\n${action.cost} AP ×${action.count}`,
    fill: COLOR.actionBg,
    stroke: action.staged
      ? { width: 3, color: COLOR.stagedHaloStroke }
      : { width: 1, color: COLOR.actionBorder },
    dimmed: action.blocked !== null,
  };
}

function confirmLook(content: PanelContent): ButtonLook {
  return {
    text: "Confirm",
    fill: content.isAttackStaged ? COLOR.confirmAttackBg : COLOR.confirmBg,
    stroke: { width: 1, color: COLOR.actionBorder },
    dimmed: !content.canConfirm,
  };
}

function drawButton(
  button: PanelButton,
  look: ButtonLook,
  isWaiting: boolean,
): void {
  const alpha = look.dimmed || isWaiting ? DIMMED_ALPHA : 1;
  button.rect
    .setFillStyle(look.fill)
    .setStrokeStyle(look.stroke.width, look.stroke.color)
    .setAlpha(alpha);
  button.label.setText(look.text).setAlpha(alpha);
  button.dot.setVisible(look.dot ?? false);
}
