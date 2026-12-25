import { describe, expect, test } from "bun:test";
import { isRotationRequired } from "./orientation";

describe("isRotationRequired", () => {
  test("a landscape desktop browser is playable", () => {
    expect(
      isRotationRequired({ isPortrait: false, hasCoarsePointer: false }),
    ).toBe(false);
  });

  test("a touch device held in landscape must be rotated", () => {
    expect(
      isRotationRequired({ isPortrait: false, hasCoarsePointer: true }),
    ).toBe(true);
  });

  test("a touch device back in portrait is playable", () => {
    expect(
      isRotationRequired({ isPortrait: true, hasCoarsePointer: true }),
    ).toBe(false);
  });
});
