/**
 * Colours and text size shared by the map and the interface. No Phaser.
 */

import viewport from "../data/viewport.json";

/** Smallest text the player has to read (ADR-0008). */
export const MIN_FONT_SIZE = `${viewport.MIN_TEXT_SIZE}px`;

export const COLOR = {
  sceneBg: "#0a0a0a",
  floor: 0x2a2a2a,
  wall: 0x000000,
  tileBorder: 0x333333,
  protagonist: 0x4ec1f7,
  enemyMelee: 0xe57373,
  reachable: 0x4ec1f7,
  stagedHaloStroke: 0xffd166,
  hudBg: 0x111111,
  panelBg: 0x111111,
  buttonBg: 0x2a4a3a,
  buttonBgDisabled: 0x2a2a2a,
  // Spec 0019: action area. A state is never told by its fill alone.
  actionBg: 0x3a3a3a,
  actionBorder: 0x666666,
  weaponInHandBg: 0x2f5f86,
  confirmBg: 0x3a6a4a,
  confirmAttackBg: 0x8a3a3a,
  pipStrip: 0x000000,
  pipEmpty: 0x4a4a4a,
  text: "#ffffff",
  textDim: "#888888",
  apLabel: "#ffd166",
  enemyTurnLabel: "#e57373",
  hpBarBg: 0x000000,
  hpBarFg: 0x6abf6a,
  hpBarFgEnemy: 0xc05050,
  flash: 0xffffff,
  // Spec 0009: reuse existing palette entries for exit tiles. Yellow
  // (apLabel/stagedHaloStroke family) for the stairwell, blue
  // (protagonist family) for the fire-escape — visually distinct, no
  // new color introduced.
  exitStairwell: 0xffd166,
  exitFireEscape: 0x4ec1f7,
  exitGateMarker: 0xffd166,
  // Spec 0010: item glyphs and the stunned-enemy tint. Reuse hpBarFg
  // green for medkits and stagedHaloStroke yellow for flashbangs.
  // `enemyStunned` is the muted-grey variant of `enemyMelee` — reads
  // "out of action" without introducing a third unit color.
  itemMedkit: 0x6abf6a,
  itemFlashbang: 0xffd166,
  enemyStunned: 0x707070,
} as const;
