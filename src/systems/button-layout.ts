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

/**
 * Screen positions of the panel's action buttons, first action on top. The
 * panel has room for at most two. They stack because two side by side are too narrow for labels at the minimum
 * text size.
 */
export function actionButtonRects(count: number): Rect[] {
  const width = viewport.ACTION_BUTTON_WIDTH;
  const height = viewport.ACTION_BUTTON_HEIGHT;
  const x =
    viewport.WORKING_WIDTH - width - viewport.ACTION_BUTTON_MARGIN_RIGHT;
  const panelY = viewport.WORKING_HEIGHT - viewport.PANEL_HEIGHT;
  if (count === 0) return [];
  if (count === 1) {
    const y = panelY + (viewport.PANEL_HEIGHT - height) / 2;
    return [{ x, y, width, height }];
  }
  // Two buttons start near the panel's top edge, which leaves the bottom
  // corner to the build tag.
  const y = panelY + viewport.ACTION_BUTTON_MARGIN_TOP;
  return [
    { x, y, width, height },
    { x, y: y + height + viewport.ACTION_BUTTON_GAP, width, height },
  ];
}
