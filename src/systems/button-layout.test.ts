import { describe, expect, test } from "bun:test";
import { actionButtonRects, touchTarget } from "./button-layout";

describe("touchTarget", () => {
  test("a button shorter than a fingertip is padded evenly above and below", () => {
    expect(touchTarget({ width: 88, height: 28 })).toEqual({
      x: 0,
      y: -8,
      width: 88,
      height: 44,
    });
  });

  test("a button narrower than a fingertip is padded evenly on both sides", () => {
    expect(touchTarget({ width: 20, height: 50 })).toEqual({
      x: -12,
      y: 0,
      width: 44,
      height: 50,
    });
  });

  test("a large button responds exactly where it is drawn", () => {
    expect(touchTarget({ width: 200, height: 64 })).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 64,
    });
  });
});

describe("actionButtonRects", () => {
  const PANEL = { left: 0, top: 524, right: 360, bottom: 640 };

  test("no actions need no buttons", () => {
    expect(actionButtonRects(0)).toEqual([]);
  });

  test("a single button is centred in the panel's height", () => {
    expect(actionButtonRects(1)).toEqual([
      { x: 216, y: 560, width: 132, height: 44 },
    ]);
  });

  test("two buttons stack, so each keeps the full width for its label", () => {
    expect(actionButtonRects(2)).toEqual([
      { x: 216, y: 528, width: 132, height: 44 },
      { x: 216, y: 580, width: 132, height: 44 },
    ]);
  });

  test("the tap areas of two buttons never overlap or leave the panel", () => {
    const [first, second] = actionButtonRects(2).map((button) => {
      const target = touchTarget(button);
      return { ...target, x: button.x + target.x, y: button.y + target.y };
    });
    expect(first.y).toBeGreaterThanOrEqual(PANEL.top);
    expect(first.y + first.height).toBeLessThan(second.y);
    expect(second.y + second.height).toBeLessThanOrEqual(PANEL.bottom);
  });
});
