/**
 * Orientation rule (ADR-0008): portrait only on touch devices, while a
 * desktop browser is playable in landscape.
 *
 * Pure function. No Phaser. The scene supplies what the browser reports.
 */

export interface ScreenPosture {
  isPortrait: boolean;
  /**
   * Whether the primary pointer is a finger. Touch support alone is not
   * enough: a laptop with a touchscreen has it too, and cannot be rotated.
   */
  hasCoarsePointer: boolean;
}

/** Whether the player must rotate the device before the run accepts input. */
export function isRotationRequired(screen: ScreenPosture): boolean {
  return screen.hasCoarsePointer && !screen.isPortrait;
}
