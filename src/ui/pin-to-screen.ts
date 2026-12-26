import type Phaser from "phaser";

type Pinnable = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.ScrollFactor;

/**
 * Group an interface part in one container that ignores the camera (ADR-0011).
 *
 * The children need it too: Phaser draws them with the container's scroll
 * factor but tests taps against their own. `setScrollFactor(0, 0, true)` does
 * not do it: Phaser 3.90 skips every child still at the default.
 */
export function pinToScreen(
  scene: Phaser.Scene,
  children: Pinnable[],
): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0, children);
  for (const object of [container, ...children]) object.setScrollFactor(0);
  return container;
}
