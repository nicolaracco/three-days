/**
 * Draws the full-screen overlays: "rotate to portrait" (ADR-0008) and the run
 * end (spec 0011). They sit over the map, the HUD and the panel.
 */

import type Phaser from "phaser";
import viewport from "../data/viewport.json";
import { addBuildTag } from "./build-tag";
import { pinToScreen } from "./pin-to-screen";
import { COLOR } from "./style";

export interface RotateOverlay {
  setVisible(isVisible: boolean): void;
}

export interface RunEndOverlay {
  show(text: string): void;
}

export function createRotateOverlay(scene: Phaser.Scene): RotateOverlay {
  const text = addCentredText(scene, "20px").setText("Rotate to portrait");
  const overlay = pinToScreen(scene, [addShade(scene, 0.92), text])
    .setDepth(1000)
    .setVisible(false);
  return {
    setVisible(isVisible) {
      overlay.setVisible(isVisible);
    },
  };
}

/** One overlay for wins and losses. `runEndText` gives the words. */
export function createRunEndOverlay(scene: Phaser.Scene): RunEndOverlay {
  const summary = addCentredText(scene, "18px");
  const overlay = pinToScreen(scene, [
    addShade(scene, 0.94),
    summary,
    addBuildTag(scene),
  ])
    .setDepth(1001)
    .setVisible(false);
  return {
    show(text) {
      summary.setText(text);
      overlay.setVisible(true);
    },
  };
}

function addShade(scene: Phaser.Scene, alpha: number) {
  return scene.add
    .rectangle(
      0,
      0,
      viewport.WORKING_WIDTH,
      viewport.WORKING_HEIGHT,
      0x000000,
      alpha,
    )
    .setOrigin(0, 0);
}

function addCentredText(scene: Phaser.Scene, fontSize: string) {
  return scene.add
    .text(viewport.WORKING_WIDTH / 2, viewport.WORKING_HEIGHT / 2, "", {
      fontFamily: "monospace",
      fontSize,
      color: COLOR.text,
      align: "center",
      wordWrap: { width: viewport.WORKING_WIDTH - 32 },
    })
    .setOrigin(0.5, 0.5);
}
