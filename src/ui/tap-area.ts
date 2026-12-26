import Phaser from "phaser";
import { type Size, touchTarget } from "./button-layout";

/** Make a button drawn from its top-left corner respond to taps (ADR-0008). */
export function onTap(
  button: Phaser.GameObjects.Rectangle,
  visual: Size,
  handler: () => void,
): void {
  const { x, y, width, height } = touchTarget(visual);
  button
    .setInteractive(
      new Phaser.Geom.Rectangle(x, y, width, height),
      Phaser.Geom.Rectangle.Contains,
    )
    .on("pointerdown", handler);
}
