import { describe, expect, test } from "bun:test";
import { actionAreaRects, touchTarget } from "./button-layout";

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

describe("actionAreaRects (spec 0019)", () => {
  const PANEL = { left: 0, top: 524, right: 360, bottom: 640 };
  /** Height of one line of 14 px text, which sits above the buttons. */
  const DETAIL_LINE = 18;

  test("two weapons share the full width, above four equal buttons", () => {
    expect(actionAreaRects(2)).toEqual({
      weapons: [
        { x: 6, y: 546, width: 172, height: 44 },
        { x: 182, y: 546, width: 172, height: 44 },
      ],
      actions: [
        { x: 6, y: 594, width: 84, height: 44 },
        { x: 94, y: 594, width: 84, height: 44 },
        { x: 182, y: 594, width: 84, height: 44 },
      ],
      confirm: { x: 270, y: 594, width: 84, height: 44 },
    });
  });

  for (const weaponCount of [2, 3]) {
    describe(`with ${weaponCount} weapons`, () => {
      const { weapons, actions, confirm } = actionAreaRects(weaponCount);
      const buttons = [...weapons, ...actions, confirm];
      const tapAreas = buttons.map((button) => {
        const target = touchTarget(button);
        return { ...target, x: button.x + target.x, y: button.y + target.y };
      });

      test("there is one button per weapon, three actions and Confirm", () => {
        expect(weapons).toHaveLength(weaponCount);
        expect(actions).toHaveLength(3);
      });

      test("every tap area is at least 44x44 and as large as its button", () => {
        tapAreas.forEach((area, i) => {
          expect(area).toEqual(buttons[i]);
          expect(area.width).toBeGreaterThanOrEqual(44);
          expect(area.height).toBeGreaterThanOrEqual(44);
        });
      });

      test("every tap area is inside the panel, below the detail line", () => {
        for (const area of tapAreas) {
          expect(area.x).toBeGreaterThanOrEqual(PANEL.left);
          expect(area.x + area.width).toBeLessThanOrEqual(PANEL.right);
          expect(area.y).toBeGreaterThanOrEqual(PANEL.top + DETAIL_LINE);
          expect(area.y + area.height).toBeLessThanOrEqual(PANEL.bottom);
        }
      });

      test("no two tap areas overlap", () => {
        tapAreas.forEach((a, i) => {
          for (const b of tapAreas.slice(i + 1)) {
            const apart =
              a.x + a.width <= b.x ||
              b.x + b.width <= a.x ||
              a.y + a.height <= b.y ||
              b.y + b.height <= a.y;
            expect(apart).toBe(true);
          }
        });
      });
    });
  }
});
