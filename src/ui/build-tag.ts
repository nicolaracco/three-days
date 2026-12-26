import type Phaser from "phaser";
import { BUILD_SHA } from "../build-info";
import viewport from "../data/viewport.json";

/**
 * The build's short SHA in the bottom-right corner (specs 0008 and 0019).
 * Below the minimum text size on purpose: players never need it (ADR-0008).
 * Where the camera scrolls, the caller pins it (ADR-0011).
 */
export function addBuildTag(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(viewport.WORKING_WIDTH - 6, viewport.WORKING_HEIGHT - 4, BUILD_SHA, {
      fontFamily: "monospace",
      fontSize: "9px",
      color: "#888888",
    })
    .setOrigin(1, 1);
}
