/**
 * Where buttons sit and where they respond to a tap (ADR-0008).
 *
 * Pure functions. No Phaser. All values are logical px.
 */

import viewport from "../data/viewport.json";

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

/** Top of the inspection panel, which reaches the bottom of the screen. */
export const PANEL_Y = viewport.WORKING_HEIGHT - viewport.PANEL_HEIGHT;

/**
 * Tap area for a button drawn at `visual` size, relative to its top-left
 * corner. Covers the whole button, padded evenly up to the touch minimum.
 */
export function touchTarget(visual: Size): Rect {
  const width = Math.max(viewport.MIN_TOUCH_TARGET, visual.width);
  const height = Math.max(viewport.MIN_TOUCH_TARGET, visual.height);
  return {
    x: (visual.width - width) / 2,
    y: (visual.height - height) / 2,
    width,
    height,
  };
}

export interface ActionAreaRects {
  weapons: Rect[];
  /** Reload, Medkit and Flashbang, in that order. */
  actions: Rect[];
  confirm: Rect;
}

const ACTION_COUNT = 3;

/**
 * Screen positions of the action area's buttons: a row of weapons, then a row
 * of actions that ends with Confirm. The space above the rows holds the panel's detail line.
 */
export function actionAreaRects(weaponCount: number): ActionAreaRects {
  const weaponsY = PANEL_Y + viewport.ACTION_AREA_MARGIN_TOP;
  const actionsY =
    weaponsY + viewport.ACTION_BUTTON_HEIGHT + viewport.ACTION_BUTTON_GAP;
  const secondRow = equalRow(ACTION_COUNT + 1, actionsY);
  return {
    weapons: equalRow(weaponCount, weaponsY),
    actions: secondRow.slice(0, ACTION_COUNT),
    confirm: secondRow[ACTION_COUNT],
  };
}

/** `count` buttons that share the panel's width equally. */
function equalRow(count: number, y: number): Rect[] {
  const gap = viewport.ACTION_BUTTON_GAP;
  const left = viewport.ACTION_AREA_MARGIN_X;
  const width = (viewport.WORKING_WIDTH - 2 * left - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({
    x: left + i * (width + gap),
    y,
    width,
    height: viewport.ACTION_BUTTON_HEIGHT,
  }));
}
