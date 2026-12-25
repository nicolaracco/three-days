/**
 * RunScene — the playable scene.
 *
 * Substrate from spec 0001/0002/0003: rendering, selection, action
 * targeting, confirm flow, orientation overlay, enemy pathfinding, turn
 * cycle, player tile-by-tile movement animation.
 *
 * Spec 0004 adds:
 * - HP bars above each unit (placeholder bg + fg rectangles).
 * - Player attack flow: tap an adjacent enemy → "Attack (2 AP)" button
 *   in the panel → stages the attack → tap again or "Confirm Attack" →
 *   commits via commitAttack. White flash on the damaged target.
 * - Single action-button slot in the panel (Move / Attack / Confirm).
 * - Enemy turn loop now uses enemyAct (attack-when-adjacent, else move).
 * - Death overlay when the protagonist's HP drops to 0.
 *
 * Per ADR-0008: tile interaction goes through a single scene-level
 * `pointerdown` handler that calls `pixelToTile`. Tiles are dumb
 * rectangles — no `setInteractive` per tile. Buttons (irregular UI) keep
 * their own ≥ 44×44 hit areas.
 *
 * Per ADR-0004: scene logic stays thin. State changes call into pure
 * reducers in `systems/run-state.ts`, `systems/combat.ts`, `systems/turn.ts`.
 */

import Phaser from "phaser";
import { BUILD_SHA } from "../build-info";
import balance from "../data/balance.json";
import viewport from "../data/viewport.json";
import type { Enemy } from "../systems/enemy";
import { commitAttack } from "../systems/combat";
import { type HitChance, coverBetween, hitChance } from "../systems/cover";
import {
  type GridConfig,
  type TilePos,
  isInMapArea,
  pixelToTile,
  tileToPixel,
} from "../systems/grid";
import { type ItemKind, pickupItemAt } from "../systems/item";
import { hasLoS } from "../systems/los";
import { getTrait, type TraitId } from "../systems/trait";
import type { ExitTile } from "../systems/map";
import { apCostToReach, reachableTiles } from "../systems/movement";
import { isRotationRequired } from "../systems/orientation";
import {
  type RunState,
  advanceTurn,
  checkRunEnd,
  commitMove,
  createRunState,
  enemyTiles,
  pistolApCost,
  reloadPistol,
  transitionToDay2,
  useFlashbang,
  useMedkit,
} from "../systems/run-state";
import { enemyAct } from "../systems/turn";

const TILE_SIZE = viewport.TILE_SIZE;
const MAP_AREA_TOP = viewport.MAP_AREA_TOP;
const HUD_HEIGHT = viewport.HUD_HEIGHT;
const PANEL_HEIGHT = viewport.PANEL_HEIGHT;
const PANEL_Y = viewport.WORKING_HEIGHT - PANEL_HEIGHT;
const MAP_AREA_HEIGHT = viewport.WORKING_HEIGHT - HUD_HEIGHT - PANEL_HEIGHT;

/** Per-step delay for both player and enemy tile-by-tile movement (ms). */
const MOVE_STEP_DELAY_MS = 200;
/** Duration of the white hit/hurt flash on a damaged unit (ms). */
const FLASH_MS = 200;
/** Duration the wasted-bang panel hint stays visible before refresh (ms). */
const TRANSIENT_HINT_MS = 1500;

const COLOR = {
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
  buttonBgAttack: 0x4a2a2a,
  buttonBgDisabled: 0x2a2a2a,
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

const EXIT_CAPTION: Record<ExitTile["exitType"], string> = {
  stairwell: "Stairwell — descent",
  "fire-escape": "Fire-escape · Athletic",
};

const EXIT_TITLE: Record<ExitTile["exitType"], string> = {
  stairwell: "Exit — Stairwell",
  "fire-escape": "Exit — Fire-escape",
};

/** Spec 0015 — tier-coded colors for the projected attack halos. */
const TIER_COLOR: Record<HitChance, number> = {
  certain: 0x6abf6a, // green (hpBarFg family)
  probable: 0xffffff, // white (text)
  risky: 0xffd166, // yellow (apLabel / stagedHaloStroke)
  unlikely: 0xe57373, // red (enemyMelee family)
};

/** Spec 0015 — tier-coded color strings for label text. */
const TIER_COLOR_TEXT: Record<HitChance, string> = {
  certain: "#6abf6a",
  probable: "#ffffff",
  risky: "#ffd166",
  unlikely: "#e57373",
};

function tileFillColor(tile: { kind: "floor" | "wall" } | ExitTile): number {
  switch (tile.kind) {
    case "floor":
      return COLOR.floor;
    case "wall":
      return COLOR.wall;
    case "exit":
      return tile.exitType === "stairwell"
        ? COLOR.exitStairwell
        : COLOR.exitFireEscape;
  }
}

type Selection =
  | { kind: "protagonist" }
  | { kind: "tile"; pos: TilePos }
  | { kind: "enemy"; id: string };

type Staged =
  | { kind: "move"; pos: TilePos }
  | { kind: "attack"; targetId: string }
  | { kind: "attack-pistol"; targetId: string }
  | { kind: "use-item"; itemKind: ItemKind }
  | { kind: "reload" };

type ActionMode =
  | "confirm-move"
  | "confirm-attack"
  | "stage-attack"
  | "stage-pistol"
  | "confirm-pistol"
  | "stage-medkit"
  | "stage-flashbang"
  | "confirm-medkit"
  | "confirm-flashbang"
  | "stage-reload"
  | "confirm-reload"
  | "hidden";

interface ActionSlot {
  mode: ActionMode;
  label: string;
  fill: number;
}

interface HpBar {
  bg: Phaser.GameObjects.Rectangle;
  fg: Phaser.GameObjects.Rectangle;
  baseColor: number;
}

const HP_BAR_WIDTH = TILE_SIZE - 8;
const HP_BAR_HEIGHT = 4;
const HP_BAR_OFFSET_Y = -8;

export class RunScene extends Phaser.Scene {
  private state!: RunState;
  private gridCfg!: GridConfig;
  private staged: Staged | null = null;
  private selection: Selection = { kind: "protagonist" };
  private isOrientationLocked = false;
  private isAnimating = false;

  private targetingLayer!: Phaser.GameObjects.Container;
  private stagedLayer!: Phaser.GameObjects.Container;
  private itemsLayer!: Phaser.GameObjects.Container;
  /**
   * Spec 0013 — Vigilant's persistent LoS overlay. Container holds a
   * tinted rectangle per tile in any ranged alien's line-of-sight.
   * Cleared and rebuilt on every state-affecting refresh so the cones
   * track enemy movement and death without bookkeeping.
   */
  private losConesLayer!: Phaser.GameObjects.Container;
  /**
   * Spec 0015 — projected hit-chance halos on every enemy the player
   * can shoot this turn. Container holds a ring + tier-label pair per
   * eligible target. Cleared and rebuilt on every state-affecting
   * refresh; skipped entirely when the pistol is unavailable.
   */
  private attackHalosLayer!: Phaser.GameObjects.Container;
  private protagonistSprite!: Phaser.GameObjects.Arc;
  private protagonistHpBar!: HpBar;
  /**
   * Spec 0012: ranged enemies render as rectangles, melees stay as
   * arcs (circles). The map's value type widens to the common Shape
   * base so both fit. `setPosition`, `setFillStyle`, and `setSize`
   * all live on `Shape`, so existing refresh code is unaffected.
   */
  private enemySprites: Map<string, Phaser.GameObjects.Shape> = new Map();
  private enemyHpBars: Map<string, HpBar> = new Map();

  private turnIndicatorText!: Phaser.GameObjects.Text;
  private turnText!: Phaser.GameObjects.Text;
  private apText!: Phaser.GameObjects.Text;
  private hpText!: Phaser.GameObjects.Text;
  private endTurnRect!: Phaser.GameObjects.Rectangle;
  private endTurnLabelText!: Phaser.GameObjects.Text;

  private panelTitle!: Phaser.GameObjects.Text;
  private panelLine1!: Phaser.GameObjects.Text;
  private panelLine2!: Phaser.GameObjects.Text;
  private actionRect!: Phaser.GameObjects.Rectangle;
  private actionLabel!: Phaser.GameObjects.Text;
  private actionRect2!: Phaser.GameObjects.Rectangle;
  private actionLabel2!: Phaser.GameObjects.Text;
  /** First action-area slot's mode. `hidden` collapses the slot. */
  private currentActionMode: ActionMode = "hidden";
  /** Second action-area slot's mode (only set when two item buttons fit). */
  private currentActionMode2: ActionMode = "hidden";
  /**
   * Spec 0010: when set to a non-zero scene-time value, `refreshPanel`
   * renders the transient hint string instead of the selection-derived
   * content. Cleared by a `delayedCall` after `TRANSIENT_HINT_MS`.
   */
  private transientPanelHintUntil = 0;
  private transientPanelHint = "";

  private orientationOverlay!: Phaser.GameObjects.Container;
  /**
   * Spec 0011 — unified run-end overlay (replaces the per-cause death
   * and escape overlays from earlier specs). Visibility tracks
   * `state.runEnd !== null`; copy is computed in `showRunEndOverlay`.
   */
  private runEndOverlay!: Phaser.GameObjects.Container;
  private runEndOverlayText!: Phaser.GameObjects.Text;
  /**
   * Spec 0011 — `init`-stage payload used to skip the procgen Day-1
   * setup and adopt a pre-built `RunState` (the post-`transitionToDay2`
   * state). The scene calls `this.scene.restart({ initialState })` to
   * flip into Day 2; `create` reads this on the next tick.
   */
  private initialState: RunState | null = null;
  /** Spec 0013 — trait payload from `TraitsScene` for a fresh Day-1 run. */
  private initialTraits: TraitId[] | null = null;

  constructor() {
    super({ key: "RunScene" });
  }

  /** Single source of truth for "is the player allowed to interact?" */
  private get isInputLocked(): boolean {
    return (
      this.isOrientationLocked ||
      this.state.activeTurn === "enemy" ||
      this.isAnimating ||
      this.state.runEnd !== null
    );
  }

  /**
   * Spec 0011 — receive the transition payload before `create` runs.
   * Phaser calls `init(data)` on every (re)start; `data.initialState`
   * carries the post-`transitionToDay2` state we want to adopt
   * verbatim instead of running procgen for a fresh Day-1 run.
   *
   * Spec 0013 — `data.traits` is the trait payload from `TraitsScene`
   * for a fresh run. Mutually exclusive with `initialState` (a Day-2
   * transition uses the existing state's traits and has no need to
   * pass them again).
   */
  init(data?: { initialState?: RunState; traits?: TraitId[] }): void {
    this.initialState = data?.initialState ?? null;
    this.initialTraits = data?.traits ?? null;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLOR.sceneBg);
    this.state =
      this.initialState ??
      createRunState({
        seed: Date.now(),
        traits: this.initialTraits ?? [],
      });
    this.initialState = null;
    this.initialTraits = null;

    // Map placement is per-axis: center within the viewport / map-area band
    // when the map is smaller, otherwise pin at the top-left of the band so
    // the camera can scroll across the rest. Camera bounds (set after the
    // protagonist sprite exists) match the chosen placement so scroll only
    // happens on axes that actually need it.
    const mapPxW = this.state.map.width * TILE_SIZE;
    const mapPxH = this.state.map.height * TILE_SIZE;
    const fitsX = mapPxW <= viewport.WORKING_WIDTH;
    const fitsY = mapPxH <= MAP_AREA_HEIGHT;
    const offsetX = fitsX
      ? Math.floor((viewport.WORKING_WIDTH - mapPxW) / 2)
      : 0;
    const offsetY =
      MAP_AREA_TOP + (fitsY ? Math.floor((MAP_AREA_HEIGHT - mapPxH) / 2) : 0);
    this.gridCfg = {
      offset: { x: offsetX, y: offsetY },
      tileSize: TILE_SIZE,
    };

    this.renderMap();
    this.losConesLayer = this.add.container(0, 0);
    this.attackHalosLayer = this.add.container(0, 0);
    this.targetingLayer = this.add.container(0, 0);
    this.stagedLayer = this.add.container(0, 0);
    this.itemsLayer = this.add.container(0, 0);
    this.renderEnemies();
    this.renderProtagonist();
    this.renderHUD();
    this.renderPanel();
    this.renderOrientationOverlay();
    this.renderRunEndOverlay();

    // Configure camera scroll. Bounds are exactly the viewport when the map
    // fits, so scroll is clamped to (0, 0); otherwise extended by the map's
    // overflow on the relevant axis. `startFollow` centers the protagonist
    // and Phaser clamps to bounds at the edges, so HUD and panel always
    // remain visible at the top/bottom of the screen.
    const boundsW = fitsX ? viewport.WORKING_WIDTH : mapPxW;
    const boundsH = fitsY
      ? viewport.WORKING_HEIGHT
      : MAP_AREA_TOP + mapPxH + PANEL_HEIGHT;
    this.cameras.main.setBounds(0, 0, boundsW, boundsH);
    this.cameras.main.startFollow(this.protagonistSprite, true);

    this.input.on("pointerdown", this.handlePointerDown, this);

    this.scale.on("orientationchange", this.checkOrientation, this);
    this.checkOrientation();

    this.refreshAll();
  }

  // ----- Static rendering -----

  private renderMap(): void {
    for (let row = 0; row < this.state.map.height; row++) {
      for (let col = 0; col < this.state.map.width; col++) {
        const tile = this.state.map.tiles[row][col];
        const px = tileToPixel({ col, row }, this.gridCfg);
        const fill = tileFillColor(tile);
        this.add
          .rectangle(px.x, px.y, TILE_SIZE, TILE_SIZE, fill)
          .setOrigin(0, 0)
          .setStrokeStyle(1, COLOR.tileBorder);
        if (tile.kind === "exit") {
          this.renderExitDecorations(tile, { col, row }, px);
        }
      }
    }
    // Spec 0014: a low stripe at the bottom of each cover tile reads
    // as "stand behind this." Static — cover positions don't change
    // during a run, so this lives in renderMap rather than refreshAll.
    for (const cover of this.state.map.coverTiles) {
      const px = tileToPixel(cover, this.gridCfg);
      this.add
        .rectangle(
          px.x + (TILE_SIZE - 24) / 2,
          px.y + TILE_SIZE - 5,
          24,
          3,
          COLOR.tileBorder,
        )
        .setOrigin(0, 0);
    }
  }

  /**
   * Per spec 0009 + ADR-0008: a trait-gate marker (small filled circle)
   * in the top-left of the tile when gated, and a one-line caption
   * rendered above the tile in world space (scrollFactor 1, so it
   * tracks the camera per ADR-0011).
   */
  private renderExitDecorations(
    tile: ExitTile,
    _pos: TilePos,
    px: { x: number; y: number },
  ): void {
    if (tile.traitGate === "athletic") {
      this.add.circle(px.x + 6, px.y + 6, 3, COLOR.exitGateMarker);
    }
    const caption = EXIT_CAPTION[tile.exitType];
    this.add
      .text(px.x + TILE_SIZE / 2, px.y - 2, caption, {
        fontFamily: "monospace",
        fontSize: "10px",
        color: COLOR.textDim,
      })
      .setOrigin(0.5, 1);
  }

  private renderEnemies(): void {
    for (const enemy of this.state.enemies) {
      const px = tileToPixel(enemy.position, this.gridCfg);
      // Spec 0012: melees as circles, ranged as squares (the kind glyph
      // per ADR-0008's always-visible rule). Same red fill — the shape
      // *is* the glyph.
      const cx = px.x + TILE_SIZE / 2;
      const cy = px.y + TILE_SIZE / 2;
      const sprite =
        enemy.kind === "ranged"
          ? this.add
              .rectangle(
                cx,
                cy,
                TILE_SIZE - 12,
                TILE_SIZE - 12,
                COLOR.enemyMelee,
              )
              .setOrigin(0.5, 0.5)
          : this.add.circle(cx, cy, TILE_SIZE / 2 - 6, COLOR.enemyMelee);
      this.enemySprites.set(enemy.id, sprite);
      const bar = this.makeHpBar(px, COLOR.hpBarFgEnemy);
      this.enemyHpBars.set(enemy.id, bar);
    }
  }

  private renderProtagonist(): void {
    const px = tileToPixel(this.state.protagonist.position, this.gridCfg);
    this.protagonistSprite = this.add.circle(
      px.x + TILE_SIZE / 2,
      px.y + TILE_SIZE / 2,
      TILE_SIZE / 2 - 4,
      COLOR.protagonist,
    );
    this.protagonistHpBar = this.makeHpBar(px, COLOR.hpBarFg);
  }

  private makeHpBar(tilePx: { x: number; y: number }, fgColor: number): HpBar {
    const x = tilePx.x + (TILE_SIZE - HP_BAR_WIDTH) / 2;
    const y = tilePx.y + HP_BAR_OFFSET_Y;
    const bg = this.add
      .rectangle(x, y, HP_BAR_WIDTH, HP_BAR_HEIGHT, COLOR.hpBarBg)
      .setOrigin(0, 0)
      .setStrokeStyle(1, COLOR.tileBorder);
    const fg = this.add
      .rectangle(x, y, HP_BAR_WIDTH, HP_BAR_HEIGHT, fgColor)
      .setOrigin(0, 0);
    return { bg, fg, baseColor: fgColor };
  }

  private renderHUD(): void {
    // HUD lives in screen space (scrollFactor 0), so it stays at the top of
    // the viewport even when the camera scrolls a larger map.
    this.add
      .rectangle(0, 0, viewport.WORKING_WIDTH, HUD_HEIGHT, COLOR.hudBg)
      .setOrigin(0, 0)
      .setScrollFactor(0);

    this.turnIndicatorText = this.add
      .text(8, 4, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.hpText = this.add
      .text(8, 22, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.turnText = this.add
      .text(120, 4, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.apText = this.add
      .text(120, 22, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        color: COLOR.text,
      })
      .setScrollFactor(0);

    // End Turn button — keep its own hit area ≥ 44×44 (visual is smaller)
    const btnW = 88;
    const btnH = 28;
    const btnX = viewport.WORKING_WIDTH - btnW - 8;
    const btnY = (HUD_HEIGHT - btnH) / 2;
    this.endTurnRect = this.add
      .rectangle(btnX, btnY, btnW, btnH, COLOR.buttonBg)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setInteractive(
        new Phaser.Geom.Rectangle(
          -((44 - btnW) / 2),
          -((44 - btnH) / 2),
          Math.max(44, btnW),
          Math.max(44, btnH),
        ),
        Phaser.Geom.Rectangle.Contains,
      );
    this.endTurnRect.on("pointerdown", () => this.endTurnAction());
    this.endTurnLabelText = this.add
      .text(btnX + btnW / 2, btnY + btnH / 2, "End Turn", {
        fontFamily: "monospace",
        fontSize: "14px",
        color: COLOR.text,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);
  }

  private renderPanel(): void {
    // Panel lives in screen space (scrollFactor 0), pinned to the bottom of
    // the viewport regardless of camera scroll.
    this.add
      .rectangle(
        0,
        PANEL_Y,
        viewport.WORKING_WIDTH,
        PANEL_HEIGHT,
        COLOR.panelBg,
      )
      .setOrigin(0, 0)
      .setStrokeStyle(1, COLOR.tileBorder)
      .setScrollFactor(0);

    this.panelTitle = this.add
      .text(12, PANEL_Y + 12, "", {
        fontFamily: "monospace",
        fontSize: "16px",
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.panelLine1 = this.add
      .text(12, PANEL_Y + 36, "", {
        fontFamily: "monospace",
        fontSize: "14px",
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.panelLine2 = this.add
      .text(12, PANEL_Y + 56, "", {
        fontFamily: "monospace",
        fontSize: "14px",
        color: COLOR.textDim,
      })
      .setScrollFactor(0);

    // Two action-area button slots. The primary slot (`actionRect`) is the
    // existing single 132×36 button; the secondary slot (`actionRect2`)
    // appears beside it only when two item buttons need to fit. Layout
    // and visibility are recomputed on every refresh — see
    // `refreshActionButton`.
    const btnW = 132;
    const btnH = 36;
    const btnX = viewport.WORKING_WIDTH - btnW - 12;
    const btnY = PANEL_Y + (PANEL_HEIGHT - btnH) / 2;
    this.actionRect = this.add
      .rectangle(btnX, btnY, btnW, btnH, COLOR.buttonBg)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setInteractive(
        new Phaser.Geom.Rectangle(0, 0, btnW, btnH),
        Phaser.Geom.Rectangle.Contains,
      )
      .setVisible(false);
    this.actionRect.on("pointerdown", () => this.handleActionButton(1));
    this.actionLabel = this.add
      .text(btnX + btnW / 2, btnY + btnH / 2, "", {
        fontFamily: "monospace",
        fontSize: "16px",
        color: COLOR.text,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setVisible(false);
    this.actionRect2 = this.add
      .rectangle(0, btnY, 62, btnH, COLOR.buttonBg)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setInteractive(
        // Padded hit area — visual is 62×36, hit is 62×44 (≥ ADR-0008 min).
        new Phaser.Geom.Rectangle(0, -4, 62, 44),
        Phaser.Geom.Rectangle.Contains,
      )
      .setVisible(false);
    this.actionRect2.on("pointerdown", () => this.handleActionButton(2));
    this.actionLabel2 = this.add
      .text(0, btnY + btnH / 2, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        color: COLOR.text,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setVisible(false);

    // Build SHA tag (spec 0008): bottom-right of the panel, anchored at
    // origin (1, 1), screen-fixed so it survives camera scroll under
    // ADR-0011. Placed below the action button's vertical band so it
    // never overlaps any of the button's modes.
    this.add
      .text(viewport.WORKING_WIDTH - 6, PANEL_Y + PANEL_HEIGHT - 4, BUILD_SHA, {
        fontFamily: "monospace",
        fontSize: "9px",
        color: COLOR.textDim,
      })
      .setOrigin(1, 1)
      .setScrollFactor(0);
  }

  private renderOrientationOverlay(): void {
    const bg = this.add
      .rectangle(
        0,
        0,
        viewport.WORKING_WIDTH,
        viewport.WORKING_HEIGHT,
        0x000000,
        0.92,
      )
      .setOrigin(0, 0);
    const text = this.add
      .text(
        viewport.WORKING_WIDTH / 2,
        viewport.WORKING_HEIGHT / 2,
        "Rotate to portrait",
        {
          fontFamily: "monospace",
          fontSize: "20px",
          color: COLOR.text,
        },
      )
      .setOrigin(0.5, 0.5);
    this.orientationOverlay = this.add.container(0, 0, [bg, text]);
    this.orientationOverlay.setDepth(1000).setScrollFactor(0).setVisible(false);
  }

  /**
   * Spec 0011 — unified run-end overlay covering both wins and losses.
   * Replaces the per-cause death/escape overlays from earlier specs.
   * Copy is computed in `showRunEndOverlay`.
   */
  private renderRunEndOverlay(): void {
    const bg = this.add
      .rectangle(
        0,
        0,
        viewport.WORKING_WIDTH,
        viewport.WORKING_HEIGHT,
        0x000000,
        0.94,
      )
      .setOrigin(0, 0);
    this.runEndOverlayText = this.add
      .text(viewport.WORKING_WIDTH / 2, viewport.WORKING_HEIGHT / 2, "", {
        fontFamily: "monospace",
        fontSize: "18px",
        color: COLOR.text,
        align: "center",
        wordWrap: { width: viewport.WORKING_WIDTH - 32 },
      })
      .setOrigin(0.5, 0.5);
    this.runEndOverlay = this.add.container(0, 0, [bg, this.runEndOverlayText]);
    this.runEndOverlay.setDepth(1001).setScrollFactor(0).setVisible(false);
  }

  // ----- Refresh routines -----

  private refreshAll(): void {
    this.refreshLosCones();
    this.refreshAttackHalos();
    this.refreshTargeting();
    this.refreshHpBars();
    this.refreshHUD();
    this.refreshTurnIndicator();
    this.refreshEndTurnVisual();
    this.refreshItems();
    this.refreshEnemySprites();
    this.refreshPanel();
  }

  /**
   * Spec 0013 — render the persistent LoS cones for the Vigilant
   * trait. Tinted rectangles cover every walkable tile that has LoS
   * to any ranged enemy. Skipped entirely when Vigilant isn't picked
   * so non-Vigilant runs stay visually quiet.
   */
  private refreshLosCones(): void {
    this.losConesLayer.removeAll(true);
    if (!this.state.traits.includes("vigilant")) return;
    const rangedEnemies = this.state.enemies.filter((e) => e.kind === "ranged");
    if (rangedEnemies.length === 0) return;
    const seen = new Set<string>();
    for (const enemy of rangedEnemies) {
      for (let row = 0; row < this.state.map.height; row++) {
        for (let col = 0; col < this.state.map.width; col++) {
          const tile = this.state.map.tiles[row][col];
          if (tile.kind !== "floor" && tile.kind !== "exit") continue;
          const key = `${col},${row}`;
          if (seen.has(key)) continue;
          if (col === enemy.position.col && row === enemy.position.row) {
            continue;
          }
          if (!hasLoS(enemy.position, { col, row }, this.state.map)) continue;
          seen.add(key);
          const px = tileToPixel({ col, row }, this.gridCfg);
          const overlay = this.add
            .rectangle(px.x, px.y, TILE_SIZE, TILE_SIZE, COLOR.enemyMelee, 0.15)
            .setOrigin(0, 0);
          this.losConesLayer.add(overlay);
        }
      }
    }
  }

  /**
   * Spec 0015 — render hit-chance halos + tier labels on every enemy
   * the player can shoot this turn. Skipped entirely when the pistol
   * isn't actionable (no AP, no ammo, enemy turn, animating, run
   * ended). Halos are rebuilt on every refresh so they track enemy
   * movement, ammo depletion, AP changes, and deaths.
   */
  private refreshAttackHalos(): void {
    this.attackHalosLayer.removeAll(true);
    const p = this.state.protagonist;
    if (this.state.activeTurn !== "player") return;
    if (this.state.runEnd !== null) return;
    if (p.currentHP <= 0) return;
    if (this.isAnimating) return;
    if (p.pistolAmmo <= 0) return;
    if (p.currentAP < pistolApCost(this.state.traits)) return;
    for (const enemy of this.state.enemies) {
      if (!hasLoS(p.position, enemy.position, this.state.map)) continue;
      const cover = coverBetween(p.position, enemy.position, this.state.map);
      const tier = hitChance({
        attacker: p.position,
        target: enemy.position,
        weaponRange: 99,
        cover,
      });
      const px = tileToPixel(enemy.position, this.gridCfg);
      const cx = px.x + TILE_SIZE / 2;
      const cy = px.y + TILE_SIZE / 2;
      const ring = this.add
        .circle(cx, cy, TILE_SIZE / 2 - 2)
        .setStrokeStyle(2, TIER_COLOR[tier])
        .setFillStyle(0x000000, 0);
      const label = this.add
        .text(cx, px.y + TILE_SIZE + 1, tier, {
          fontFamily: "monospace",
          fontSize: "10px",
          color: TIER_COLOR_TEXT[tier],
        })
        .setOrigin(0.5, 0);
      this.attackHalosLayer.add([ring, label]);
    }
  }

  /**
   * Spec 0010: re-render every item in `state.itemsOnMap`. Cheap to
   * tear down and rebuild — items are picked up rarely (a few per run)
   * and the layer's child count is at most ~5.
   */
  private refreshItems(): void {
    this.itemsLayer.removeAll(true);
    for (const item of this.state.itemsOnMap) {
      const px = tileToPixel(item.position, this.gridCfg);
      const cx = px.x + TILE_SIZE / 2;
      const cy = px.y + TILE_SIZE / 2;
      const glyph =
        item.kind === "medkit"
          ? this.add
              .rectangle(cx, cy, 12, 12, COLOR.itemMedkit)
              .setOrigin(0.5, 0.5)
          : this.add.circle(cx, cy, 6, COLOR.itemFlashbang);
      this.itemsLayer.add(glyph);
    }
  }

  private refreshTargeting(): void {
    this.targetingLayer.removeAll(true);
    if (this.state.activeTurn !== "player") return;
    if (this.state.protagonist.currentHP <= 0) return;
    const { position, currentAP } = this.state.protagonist;
    const blocked = enemyTiles(this.state);
    // Spec 0013: filter out Athletic-gated exits when the player lacks
    // the trait. The reachable overlay should match `commitMove`'s
    // success surface — gated tiles aren't really walkable for this
    // run.
    const hasAthletic = this.state.traits.includes("athletic");
    const reachable = reachableTiles(
      position,
      currentAP,
      this.state.map,
      blocked,
    )
      .filter((t) => !(t.col === position.col && t.row === position.row))
      .filter((t) => {
        if (hasAthletic) return true;
        const tile = this.state.map.tiles[t.row]?.[t.col];
        return !(tile && tile.kind === "exit" && tile.traitGate === "athletic");
      });
    for (const tile of reachable) {
      const px = tileToPixel(tile, this.gridCfg);
      const cost = apCostToReach(position, tile, this.state.map, blocked);
      const overlay = this.add
        .rectangle(px.x, px.y, TILE_SIZE, TILE_SIZE, COLOR.reachable, 0.18)
        .setOrigin(0, 0);
      const label = this.add
        .text(px.x + TILE_SIZE / 2, px.y + TILE_SIZE / 2, String(cost), {
          fontFamily: "monospace",
          fontSize: "16px",
          color: COLOR.apLabel,
        })
        .setOrigin(0.5, 0.5);
      this.targetingLayer.add([overlay, label]);
    }
  }

  private refreshStagedHalo(): void {
    this.stagedLayer.removeAll(true);
    if (!this.staged) return;
    const tile = this.getStagedTile();
    if (!tile) return;
    const px = tileToPixel(tile, this.gridCfg);
    const halo = this.add
      .rectangle(px.x, px.y, TILE_SIZE, TILE_SIZE)
      .setOrigin(0, 0)
      .setStrokeStyle(3, COLOR.stagedHaloStroke);
    this.stagedLayer.add(halo);
  }

  private getStagedTile(): TilePos | null {
    const staged = this.staged;
    if (!staged) return null;
    if (staged.kind === "move") return staged.pos;
    if (staged.kind === "attack" || staged.kind === "attack-pistol") {
      const e = this.state.enemies.find((x) => x.id === staged.targetId);
      return e?.position ?? null;
    }
    // "use-item" / "reload" — self-targeted, no halo tile.
    return null;
  }

  private refreshHUD(): void {
    this.turnText.setText(`T${this.state.turn}`);
    // Spec 0015: ammo readout colocated with AP. Compact form:
    // "AP 4/4 · P 6/6 M1" — shows current pistol ammo + magazines.
    const p = this.state.protagonist;
    this.apText.setText(
      `AP ${p.currentAP}/${p.maxAP} · P ${p.pistolAmmo}/${balance.PISTOL_MAG_SIZE} M${p.pistolMagazines}`,
    );
    this.hpText.setText(`HP ${Math.max(0, p.currentHP)}/${p.maxHP}`);
  }

  private refreshTurnIndicator(): void {
    // Spec 0011: prefix with "D2 · " when on Day 2 so the player can
    // tell which act they're in at a glance.
    const prefix = this.state.currentDay === 2 ? "D2 · " : "";
    if (this.state.activeTurn === "player") {
      this.turnIndicatorText.setText(`${prefix}Your turn`).setColor(COLOR.text);
    } else {
      this.turnIndicatorText
        .setText(`${prefix}Enemy`)
        .setColor(COLOR.enemyTurnLabel);
    }
  }

  private refreshEndTurnVisual(): void {
    const disabled =
      this.state.activeTurn === "enemy" ||
      this.state.protagonist.currentHP <= 0;
    this.endTurnRect.setFillStyle(
      disabled ? COLOR.buttonBgDisabled : COLOR.buttonBg,
    );
    this.endTurnLabelText.setColor(disabled ? COLOR.textDim : COLOR.text);
  }

  private refreshEnemySprites(): void {
    // Despawn destroyed enemies' sprites + bars.
    const liveIds = new Set(this.state.enemies.map((e) => e.id));
    for (const id of Array.from(this.enemySprites.keys())) {
      if (!liveIds.has(id)) {
        this.enemySprites.get(id)?.destroy();
        this.enemySprites.delete(id);
        const bar = this.enemyHpBars.get(id);
        bar?.bg.destroy();
        bar?.fg.destroy();
        this.enemyHpBars.delete(id);
      }
    }
    // Update positions and stun tint of surviving enemies.
    for (const enemy of this.state.enemies) {
      const sprite = this.enemySprites.get(enemy.id);
      if (!sprite) continue;
      const px = tileToPixel(enemy.position, this.gridCfg);
      sprite.setPosition(px.x + TILE_SIZE / 2, px.y + TILE_SIZE / 2);
      sprite.setFillStyle(this.enemyFillColor(enemy));
      const bar = this.enemyHpBars.get(enemy.id);
      if (bar) {
        const barX = px.x + (TILE_SIZE - HP_BAR_WIDTH) / 2;
        const barY = px.y + HP_BAR_OFFSET_Y;
        bar.bg.setPosition(barX, barY);
        bar.fg.setPosition(barX, barY);
      }
    }
  }

  /**
   * Spec 0010: stunned enemies render in a muted grey to read "out of
   * action" without introducing a third unit color. Used by both
   * `refreshEnemySprites` and post-flash restoration.
   */
  private enemyFillColor(enemy: Enemy): number {
    return enemy.stunnedTurns > 0 ? COLOR.enemyStunned : COLOR.enemyMelee;
  }

  private refreshHpBars(): void {
    // Protagonist
    const px = tileToPixel(this.state.protagonist.position, this.gridCfg);
    const protagonistBarX = px.x + (TILE_SIZE - HP_BAR_WIDTH) / 2;
    const protagonistBarY = px.y + HP_BAR_OFFSET_Y;
    this.protagonistHpBar.bg.setPosition(protagonistBarX, protagonistBarY);
    this.protagonistHpBar.fg.setPosition(protagonistBarX, protagonistBarY);
    const protRatio =
      this.state.protagonist.maxHP === 0
        ? 0
        : Math.max(0, this.state.protagonist.currentHP) /
          this.state.protagonist.maxHP;
    this.protagonistHpBar.fg.setSize(HP_BAR_WIDTH * protRatio, HP_BAR_HEIGHT);

    // Enemies
    for (const enemy of this.state.enemies) {
      const bar = this.enemyHpBars.get(enemy.id);
      if (!bar) continue;
      const ratio =
        enemy.maxHP === 0 ? 0 : Math.max(0, enemy.currentHP) / enemy.maxHP;
      bar.fg.setSize(HP_BAR_WIDTH * ratio, HP_BAR_HEIGHT);
    }
  }

  /**
   * A killed enemy has already left `state.enemies`, so `refreshHpBars`
   * skips it while its sprite is still on screen for the hit flash.
   */
  private emptyEnemyHpBar(enemyId: string): void {
    this.enemyHpBars.get(enemyId)?.fg.setSize(0, HP_BAR_HEIGHT);
  }

  private refreshPanel(): void {
    // Spec 0010: a live transient hint (from a wasted-bang feedback)
    // overrides the selection-derived content for its duration.
    if (
      this.transientPanelHintUntil > 0 &&
      this.time.now < this.transientPanelHintUntil
    ) {
      this.panelTitle.setText("");
      this.panelLine1.setText(this.transientPanelHint);
      this.panelLine2.setText("");
      this.refreshActionButton();
      this.refreshStagedHalo();
      return;
    }

    if (this.selection.kind === "protagonist") {
      const inv = this.state.protagonist.inventory;
      this.panelTitle.setText("Protagonist");
      // Spec 0013: on Day 2 the trait names suffix the HP/AP line so the
      // player keeps a reminder of what their run is about. Day 1's
      // panel already carries plenty (inventory line below); skipping
      // the suffix there keeps line widths in check.
      const traitSuffix =
        this.state.currentDay === 2 && this.state.traits.length > 0
          ? ` · [${this.state.traits.map((id) => getTrait(id).name).join(", ")}]`
          : "";
      this.panelLine1.setText(
        `HP ${Math.max(0, this.state.protagonist.currentHP)}/${this.state.protagonist.maxHP} · AP ${this.state.protagonist.currentAP}/${this.state.protagonist.maxAP}${traitSuffix}`,
      );
      // Spec 0011: on Day 2, panel line2 surfaces the objective instead
      // of the inventory line. Inventory is still readable via the
      // action-area item buttons.
      if (this.state.currentDay === 2 && this.state.day2MapKey === "lobby") {
        this.panelLine2.setText("Eliminate the commander");
      } else if (
        this.state.currentDay === 2 &&
        this.state.day2MapKey === "rooftop"
      ) {
        const survived = Math.min(
          this.state.turn,
          balance.ROOFTOP_SURVIVE_TURNS,
        );
        this.panelLine2.setText(
          `Survive — ${survived}/${balance.ROOFTOP_SURVIVE_TURNS} turns`,
        );
      } else {
        this.panelLine2.setText(
          `Medkits: ${inv.medkit} · Flashbangs: ${inv.flashbang}`,
        );
      }
    } else if (this.selection.kind === "enemy") {
      const enemyId = this.selection.id;
      const found = this.state.enemies.find((e) => e.id === enemyId);
      if (found) {
        const title = found.isCommander
          ? "Alien commander"
          : found.kind === "melee"
            ? "Melee alien"
            : "Ranged alien";
        this.panelTitle.setText(title);
        const stunSuffix = found.stunnedTurns > 0 ? " · Stunned" : "";
        this.panelLine1.setText(
          `HP ${Math.max(0, found.currentHP)}/${found.maxHP} · AP ${found.currentAP}/${found.maxAP}${stunSuffix}`,
        );
        this.panelLine2.setText(
          `Position (${found.position.col}, ${found.position.row})`,
        );
      } else {
        this.panelTitle.setText("Enemy");
        this.panelLine1.setText("(despawned)");
        this.panelLine2.setText("");
      }
    } else {
      const selPos = this.selection.pos;
      const tile = this.state.map.tiles[selPos.row]?.[selPos.col];
      const itemHere = this.state.itemsOnMap.find(
        (i) => i.position.col === selPos.col && i.position.row === selPos.row,
      );
      if (tile && tile.kind === "exit") {
        this.panelTitle.setText(EXIT_TITLE[tile.exitType]);
        this.panelLine1.setText(
          `Trait gate: ${tile.traitGate === "athletic" ? "Athletic" : "—"}`,
        );
        this.panelLine2.setText(EXIT_CAPTION[tile.exitType]);
      } else if (itemHere) {
        const cost = apCostToReach(
          this.state.protagonist.position,
          this.selection.pos,
          this.state.map,
          enemyTiles(this.state),
        );
        const reachable =
          Number.isFinite(cost) &&
          cost <= this.state.protagonist.currentAP &&
          cost > 0;
        this.panelTitle.setText(
          itemHere.kind === "medkit" ? "Item — Medkit" : "Item — Flashbang",
        );
        this.panelLine1.setText(
          reachable ? `Reachable · cost ${cost} AP` : "Out of range",
        );
        this.panelLine2.setText(
          itemHere.kind === "medkit"
            ? `Heals ${balance.ITEM_MEDKIT_HEAL} HP on use`
            : "Stuns adjacent aliens for 1 turn",
        );
      } else {
        const kind = tile?.kind ?? "—";
        const cost = apCostToReach(
          this.state.protagonist.position,
          this.selection.pos,
          this.state.map,
          enemyTiles(this.state),
        );
        const reachable =
          Number.isFinite(cost) &&
          cost <= this.state.protagonist.currentAP &&
          cost > 0;
        this.panelTitle.setText(
          `Tile (${this.selection.pos.col}, ${this.selection.pos.row})`,
        );
        this.panelLine1.setText(`Kind: ${kind}`);
        this.panelLine2.setText(
          reachable ? `Reachable · cost ${cost} AP` : "Out of range",
        );
      }
    }
    this.refreshActionButton();
    this.refreshStagedHalo();
  }

  private refreshActionButton(): void {
    const slots = this.computeActionSlots();
    this.currentActionMode = slots[0]?.mode ?? "hidden";
    this.currentActionMode2 = slots[1]?.mode ?? "hidden";
    const btnW = 132;
    const btnH = 36;
    const baseX = viewport.WORKING_WIDTH - btnW - 12;
    const btnY = PANEL_Y + (PANEL_HEIGHT - btnH) / 2;
    if (slots.length === 0) {
      this.actionRect.setVisible(false);
      this.actionLabel.setVisible(false);
      this.actionRect2.setVisible(false);
      this.actionLabel2.setVisible(false);
      return;
    }
    if (slots.length === 1) {
      const s = slots[0];
      this.actionRect
        .setVisible(true)
        .setPosition(baseX, btnY)
        .setSize(btnW, btnH)
        .setFillStyle(s.fill);
      this.actionLabel
        .setVisible(true)
        .setPosition(baseX + btnW / 2, btnY + btnH / 2)
        .setText(s.label)
        .setFontSize("16px")
        .setColor(COLOR.text);
      this.actionRect2.setVisible(false);
      this.actionLabel2.setVisible(false);
      return;
    }
    // Two slots — split the 132 px area into two 62 px buttons with an 8 px gap.
    const halfW = 62;
    const gap = 8;
    const x1 = baseX;
    const x2 = baseX + halfW + gap;
    const a = slots[0];
    const b = slots[1];
    this.actionRect
      .setVisible(true)
      .setPosition(x1, btnY)
      .setSize(halfW, btnH)
      .setFillStyle(a.fill);
    this.actionLabel
      .setVisible(true)
      .setPosition(x1 + halfW / 2, btnY + btnH / 2)
      .setText(a.label)
      .setFontSize("13px")
      .setColor(COLOR.text);
    this.actionRect2
      .setVisible(true)
      .setPosition(x2, btnY)
      .setSize(halfW, btnH)
      .setFillStyle(b.fill);
    this.actionLabel2
      .setVisible(true)
      .setPosition(x2 + halfW / 2, btnY + btnH / 2)
      .setText(b.label);
  }

  /**
   * Compute the 0–2 buttons that should be visible in the action area
   * for the current state. The first slot is the "primary" button at the
   * existing 132 px position; if a second slot is present, both shrink
   * to 62 px side-by-side (per spec 0010 layout rule).
   */
  private computeActionSlots(): ActionSlot[] {
    if (this.state.activeTurn !== "player") return [];
    if (this.state.protagonist.currentHP <= 0) return [];
    // Staged actions always collapse to a single confirm button.
    if (this.staged?.kind === "move") {
      if (
        this.selection.kind === "tile" &&
        this.selection.pos.col === this.staged.pos.col &&
        this.selection.pos.row === this.staged.pos.row
      ) {
        return [
          { mode: "confirm-move", label: "Confirm Move", fill: COLOR.buttonBg },
        ];
      }
      return [];
    }
    if (this.staged?.kind === "attack") {
      if (
        this.selection.kind === "enemy" &&
        this.selection.id === this.staged.targetId
      ) {
        return [
          {
            mode: "confirm-attack",
            label: "Confirm Attack",
            fill: COLOR.buttonBgAttack,
          },
        ];
      }
      return [];
    }
    if (this.staged?.kind === "attack-pistol") {
      if (
        this.selection.kind === "enemy" &&
        this.selection.id === this.staged.targetId
      ) {
        // Spec 0015: tier read from the halo + label-below-target.
        // Button label stays short to fit the 132 px slot.
        return [
          {
            mode: "confirm-pistol",
            label: "Confirm Pistol",
            fill: COLOR.buttonBgAttack,
          },
        ];
      }
      return [];
    }
    if (this.staged?.kind === "use-item") {
      const itemKind = this.staged.itemKind;
      const label = itemKind === "medkit" ? "Confirm Medkit" : "Confirm Flash";
      const mode: ActionMode =
        itemKind === "medkit" ? "confirm-medkit" : "confirm-flashbang";
      return [{ mode, label, fill: COLOR.buttonBg }];
    }
    if (this.staged?.kind === "reload") {
      return [
        {
          mode: "confirm-reload",
          label: "Confirm Reload",
          fill: COLOR.buttonBg,
        },
      ];
    }
    // No stage. Prefer enemy-targeted attack staging if applicable.
    // Spec 0015: an enemy can be a melee target (adjacent + AP) or a
    // pistol target (LoS + AP + ammo) or both — surface up to two
    // buttons in the existing two-button layout.
    if (this.selection.kind === "enemy") {
      const target = this.state.enemies.find(
        (e) => e.id === (this.selection as { id: string }).id,
      );
      if (target) {
        const slots: ActionSlot[] = [];
        const dist =
          Math.abs(target.position.col - this.state.protagonist.position.col) +
          Math.abs(target.position.row - this.state.protagonist.position.row);
        const canMelee =
          dist === 1 &&
          this.state.protagonist.currentAP >= balance.ATTACK_AP_COST;
        const pistolCost = pistolApCost(this.state.traits);
        const canPistol =
          this.state.protagonist.pistolAmmo > 0 &&
          this.state.protagonist.currentAP >= pistolCost &&
          hasLoS(
            this.state.protagonist.position,
            target.position,
            this.state.map,
          );
        if (canMelee && canPistol) {
          // Two-button mode: 62 px slots fit ~8 chars at the 13 px
          // font picked in `refreshActionButton`. AP cost goes in the
          // label as a single digit; tier is read from the halo.
          slots.push({
            mode: "stage-attack",
            label: `Melee ${balance.ATTACK_AP_COST}`,
            fill: COLOR.buttonBgAttack,
          });
          slots.push({
            mode: "stage-pistol",
            label: `Pistol ${pistolCost}`,
            fill: COLOR.buttonBgAttack,
          });
        } else if (canMelee) {
          slots.push({
            mode: "stage-attack",
            label: `Attack (${balance.ATTACK_AP_COST} AP)`,
            fill: COLOR.buttonBgAttack,
          });
        } else if (canPistol) {
          // Single-button slot at 132 px / 16 px: drop the tier word —
          // the projected halo + label-below-target carries it.
          slots.push({
            mode: "stage-pistol",
            label: `Pistol (${pistolCost} AP)`,
            fill: COLOR.buttonBgAttack,
          });
        }
        if (slots.length > 0) return slots;
      }
    }
    // Otherwise — protagonist selected and no stage — surface
    // reload/item-use buttons. Reload takes priority over the second
    // item slot when both compete, since shooting back is more
    // critical than throwing a flashbang.
    if (this.selection.kind === "protagonist") {
      const slots: ActionSlot[] = [];
      const inv = this.state.protagonist.inventory;
      const p = this.state.protagonist;
      const canReload =
        p.pistolAmmo === 0 &&
        p.pistolMagazines > 0 &&
        p.currentAP >= balance.RELOAD_AP_COST;
      const canMedkit =
        inv.medkit > 0 &&
        !this.state.traits.includes("vigilant") &&
        p.currentAP >= balance.USE_ITEM_AP_COST &&
        p.currentHP < p.maxHP;
      const canFlash =
        inv.flashbang > 0 && p.currentAP >= balance.USE_ITEM_AP_COST;
      if (canReload) {
        slots.push({
          mode: "stage-reload",
          label: `Reload (${balance.RELOAD_AP_COST})`,
          fill: COLOR.buttonBg,
        });
      }
      // Spec 0015: cap at 2 slots. Priority: reload > medkit > flashbang.
      if (canMedkit && slots.length < 2) {
        slots.push({
          mode: "stage-medkit",
          // Trimmed to fit: "Use Medkit (1 AP)" overflowed the 132 px
          // single-button slot at 16 px font.
          label:
            slots.length === 0
              ? `Medkit (${balance.USE_ITEM_AP_COST} AP)`
              : `Med ×${inv.medkit}`,
          fill: COLOR.buttonBg,
        });
      }
      if (canFlash && slots.length < 2) {
        slots.push({
          mode: "stage-flashbang",
          label:
            slots.length === 0
              ? `Flash (${balance.USE_ITEM_AP_COST} AP)`
              : `Flash ×${inv.flashbang}`,
          fill: COLOR.buttonBg,
        });
      }
      return slots;
    }
    return [];
  }

  // ----- Input handling -----

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isOrientationLocked) return;
    if (this.isAnimating) return;
    // Not `isInputLocked`: taps during the enemy turn may still inspect.
    if (this.state.runEnd !== null) return;
    if (this.state.protagonist.currentHP <= 0) return;
    // Reject taps that landed in the screen-space HUD or panel band: these
    // are scrollFactor(0) overlays that obscure whatever map tiles happen
    // to sit beneath them in world space, so pointer.worldY would point at
    // a tile the user couldn't actually see.
    if (pointer.y < HUD_HEIGHT || pointer.y >= PANEL_Y) return;
    const px = { x: pointer.worldX, y: pointer.worldY };
    if (
      !isInMapArea(
        px,
        { width: this.state.map.width, height: this.state.map.height },
        this.gridCfg,
      )
    ) {
      return;
    }
    const tile = pixelToTile(px, this.gridCfg);
    this.handleTileTap(tile);
  }

  private handleTileTap(tile: TilePos): void {
    const protagonist = this.state.protagonist.position;
    const onProtagonist =
      tile.col === protagonist.col && tile.row === protagonist.row;

    if (onProtagonist) {
      this.setSelection({ kind: "protagonist" });
      this.clearStaged();
      return;
    }

    // Enemy tap?
    const enemy = this.state.enemies.find(
      (e) => e.position.col === tile.col && e.position.row === tile.row,
    );
    if (enemy) {
      // If the enemy is already staged for attack and we tap them again → commit.
      if (
        this.staged?.kind === "attack" &&
        this.staged.targetId === enemy.id &&
        this.state.activeTurn === "player"
      ) {
        this.commitStagedAttack();
        return;
      }
      // Spec 0015: same second-tap-commit behavior for pistol.
      if (
        this.staged?.kind === "attack-pistol" &&
        this.staged.targetId === enemy.id &&
        this.state.activeTurn === "player"
      ) {
        this.commitStagedPistol();
        return;
      }
      this.setSelection({ kind: "enemy", id: enemy.id });
      this.clearStaged();
      return;
    }

    // During enemy turn, taps still update selection (read-only).
    if (this.state.activeTurn === "enemy") {
      this.setSelection({ kind: "tile", pos: tile });
      this.clearStaged();
      return;
    }

    const cost = apCostToReach(
      protagonist,
      tile,
      this.state.map,
      enemyTiles(this.state),
    );
    const reachable =
      Number.isFinite(cost) && cost <= this.state.protagonist.currentAP;

    if (!reachable) {
      this.setSelection({ kind: "tile", pos: tile });
      this.clearStaged();
      return;
    }

    if (
      this.staged?.kind === "move" &&
      this.staged.pos.col === tile.col &&
      this.staged.pos.row === tile.row
    ) {
      this.commitStagedMove();
    } else {
      this.staged = { kind: "move", pos: tile };
      this.setSelection({ kind: "tile", pos: tile });
      this.refreshStagedHalo();
      this.refreshActionButton();
    }
  }

  private setSelection(sel: Selection): void {
    this.selection = sel;
    this.refreshPanel();
  }

  private clearStaged(): void {
    this.staged = null;
    this.refreshStagedHalo();
    this.refreshActionButton();
  }

  /**
   * Click handler for the panel action buttons. Slot 1 is the primary
   * button (`actionRect`); slot 2 is the optional secondary button
   * (`actionRect2`) used by the two-item layout. Dispatch is by the
   * mode currently held in the corresponding `currentActionMode` /
   * `currentActionMode2` field, set by `refreshActionButton`.
   */
  private handleActionButton(slot: 1 | 2): void {
    if (this.isInputLocked) return;
    const mode = slot === 1 ? this.currentActionMode : this.currentActionMode2;
    switch (mode) {
      case "confirm-move":
        this.commitStagedMove();
        break;
      case "confirm-attack":
        this.commitStagedAttack();
        break;
      case "stage-attack":
        if (this.selection.kind === "enemy") {
          this.staged = { kind: "attack", targetId: this.selection.id };
          this.refreshStagedHalo();
          this.refreshActionButton();
        }
        break;
      case "stage-medkit":
        this.staged = { kind: "use-item", itemKind: "medkit" };
        this.refreshActionButton();
        break;
      case "stage-flashbang":
        this.staged = { kind: "use-item", itemKind: "flashbang" };
        this.refreshActionButton();
        break;
      case "confirm-medkit":
        this.commitUseMedkit();
        break;
      case "confirm-flashbang":
        this.commitUseFlashbang();
        break;
      case "stage-pistol":
        if (this.selection.kind === "enemy") {
          this.staged = {
            kind: "attack-pistol",
            targetId: this.selection.id,
          };
          this.refreshStagedHalo();
          this.refreshActionButton();
        }
        break;
      case "confirm-pistol":
        this.commitStagedPistol();
        break;
      case "stage-reload":
        this.staged = { kind: "reload" };
        this.refreshActionButton();
        break;
      case "confirm-reload":
        this.commitStagedReload();
        break;
      case "hidden":
        break;
    }
  }

  // ----- Item use commits (spec 0010) -----

  private commitUseMedkit(): void {
    if (this.staged?.kind !== "use-item" || this.staged.itemKind !== "medkit")
      return;
    if (this.state.activeTurn !== "player") return;
    const result = useMedkit(this.state);
    if (!result.ok) {
      // Preserve the staged item for "insufficient-ap" / "no-item" — the
      // player can still cancel by tapping elsewhere. `at-full-hp` clears
      // the stage so the user isn't stuck with a button that won't fire.
      if (result.reason === "at-full-hp") {
        this.staged = null;
        this.refreshAll();
      }
      return;
    }
    this.state = result.state;
    this.staged = null;
    this.refreshAll();
  }

  private commitUseFlashbang(): void {
    if (
      this.staged?.kind !== "use-item" ||
      this.staged.itemKind !== "flashbang"
    )
      return;
    if (this.state.activeTurn !== "player") return;
    const result = useFlashbang(this.state);
    if (!result.ok) return;
    this.state = result.state;
    this.staged = null;
    if (result.stunned === 0) {
      this.showTransientPanelHint("No enemies in range");
    }
    this.refreshAll();
  }

  /**
   * Spec 0010: render `text` in the panel for `TRANSIENT_HINT_MS` ms,
   * then refresh from the current selection. Selection changes during
   * the hint window override it (the user's most recent action wins).
   */
  private showTransientPanelHint(text: string): void {
    this.transientPanelHint = text;
    this.transientPanelHintUntil = this.time.now + TRANSIENT_HINT_MS;
    this.refreshPanel();
    this.time.delayedCall(TRANSIENT_HINT_MS, () => {
      // Only refresh if we haven't been overridden by another hint or a
      // selection change. The until-timestamp tells us whether we're
      // still the most recent hint.
      if (this.time.now >= this.transientPanelHintUntil) {
        this.transientPanelHintUntil = 0;
        this.transientPanelHint = "";
        this.refreshPanel();
      }
    });
  }

  // ----- Player move -----

  private commitStagedMove(): void {
    if (this.staged?.kind !== "move") return;
    if (this.state.activeTurn !== "player") return;
    if (this.isAnimating) return;
    const target = this.staged.pos;
    const result = commitMove(this.state, target);
    if (!result.ok) return;
    this.staged = null;
    this.setSelection({ kind: "protagonist" });
    this.startPlayerMoveAnimation(result.path, result.state);
  }

  private startPlayerMoveAnimation(
    path: TilePos[],
    finalState: RunState,
  ): void {
    if (path.length < 2) {
      this.state = finalState;
      this.afterPlayerMove();
      return;
    }
    this.isAnimating = true;
    this.targetingLayer.removeAll(true);
    this.refreshActionButton();
    this.advancePlayerStep(path, finalState, 1);
  }

  private advancePlayerStep(
    path: TilePos[],
    finalState: RunState,
    index: number,
  ): void {
    if (index >= path.length) {
      this.state = finalState;
      this.isAnimating = false;
      this.afterPlayerMove();
      return;
    }
    const totalCost = path.length - 1;
    this.state = {
      ...finalState,
      protagonist: {
        ...finalState.protagonist,
        position: path[index],
        currentAP: finalState.protagonist.currentAP + (totalCost - index),
      },
    };
    const px = tileToPixel(path[index], this.gridCfg);
    this.protagonistSprite.setPosition(
      px.x + TILE_SIZE / 2,
      px.y + TILE_SIZE / 2,
    );
    this.refreshHUD();
    this.refreshHpBars();
    this.refreshPanel();
    this.time.delayedCall(MOVE_STEP_DELAY_MS, () =>
      this.advancePlayerStep(path, finalState, index + 1),
    );
  }

  private afterPlayerMove(): void {
    // Spec 0010: pick up any item at the protagonist's destination tile
    // before refreshing or running the exit check, so a single move can
    // collect an item *and* end the run on a connector tile if those
    // happen to coincide.
    const pickup = pickupItemAt(this.state, this.state.protagonist.position);
    this.state = pickup.state;

    const px = tileToPixel(this.state.protagonist.position, this.gridCfg);
    this.protagonistSprite.setPosition(
      px.x + TILE_SIZE / 2,
      px.y + TILE_SIZE / 2,
    );
    this.refreshAll();
    // Spec 0011: stepping onto a Day-1 exit fires the day chain — the
    // scene restarts with the post-`transitionToDay2` state. On Day 2
    // there are no exit tiles (per GDD §9.3), so this branch is dead
    // code there; the runEnd check below covers Day-2 win/loss.
    const { col, row } = this.state.protagonist.position;
    const tile = this.state.map.tiles[row]?.[col];
    if (
      tile &&
      tile.kind === "exit" &&
      this.state.currentDay === 1 &&
      this.state.runEnd === null
    ) {
      this.handleExitWalkOnto(tile);
      return;
    }
    // Spec 0011: any state mutation that could change a win/loss bit
    // funnels through `checkAndApplyRunEnd` so the run-end overlay shows
    // within one frame of the trigger.
    this.checkAndApplyRunEnd();
  }

  // ----- Day chain (spec 0011) -----

  /**
   * Walked onto a Day-1 exit. Compute the post-transition state and
   * restart the scene with it as the init payload — Phaser tears down
   * every world game object on restart, so the next `create` boots a
   * fresh Day-2 scene with no leftover sprites or layers.
   */
  private handleExitWalkOnto(tile: ExitTile): void {
    const nextState = transitionToDay2(this.state, tile.exitType);
    this.scene.restart({ initialState: nextState });
  }

  /**
   * Idempotent helper around `checkRunEnd`: if the win/loss check fires
   * on the latest state, surface the run-end overlay. Safe to call from
   * any post-mutation point in the scene.
   */
  private checkAndApplyRunEnd(): void {
    const next = checkRunEnd(this.state);
    if (next.runEnd === null || this.state.runEnd !== null) {
      this.state = next;
      return;
    }
    this.state = next;
    this.showRunEndOverlay();
    this.refreshAll();
  }

  /** Spec 0011 — compose and show the run-end summary copy. */
  private showRunEndOverlay(): void {
    if (this.state.runEnd === null) return;
    const turn = this.state.turn;
    const day2Label =
      this.state.day2MapKey === "lobby"
        ? "Lobby"
        : this.state.day2MapKey === "rooftop"
          ? "Rooftop"
          : null;
    let body: string;
    if (this.state.runEnd.kind === "won") {
      body = `You survived\nDay 2 · ${day2Label} · Turn ${turn}`;
    } else if (this.state.currentDay === 2 && day2Label !== null) {
      body = `You died\nDay 2 · ${day2Label} · Turn ${turn}`;
    } else {
      body = `You died\nDay 1 · Turn ${turn}`;
    }
    this.runEndOverlayText.setText(`${body}\n\nRefresh to play another run`);
    this.runEndOverlay.setVisible(true);
  }

  // ----- Player attack -----

  private commitStagedAttack(): void {
    if (this.staged?.kind !== "attack") return;
    if (this.state.activeTurn !== "player") return;
    if (this.isAnimating) return;
    const targetId = this.staged.targetId;
    const result = commitAttack(this.state, {
      attackerSide: "player",
      weaponId: this.state.protagonist.weaponId,
      targetId,
    });
    if (!result.ok) return;
    this.state = result.state;
    this.staged = null;
    // If the target survived, keep them selected so the player can chain
    // hits without re-tapping; if killed, reset to protagonist.
    if (result.killed) {
      this.setSelection({ kind: "protagonist" });
    }
    this.isAnimating = true;
    const targetSprite = this.enemySprites.get(targetId);
    if (targetSprite) {
      // Spec 0010: a stunned-and-hit alien must restore to grey, not red,
      // so resolve the post-flash color from current state at flash-end.
      const targetEnemy = this.state.enemies.find((e) => e.id === targetId);
      const restoreColor = targetEnemy
        ? this.enemyFillColor(targetEnemy)
        : COLOR.enemyMelee;
      this.flashSprite(targetSprite, restoreColor);
    }
    this.finishPlayerAttack(targetId, result.killed);
  }

  /**
   * Shared tail of both attack commits. Enemy sprites are refreshed only
   * once the flash ends: doing it earlier would reset the flash and
   * despawn a killed enemy before the hit is seen.
   */
  private finishPlayerAttack(targetId: string, killed: boolean): void {
    if (killed) this.emptyEnemyHpBar(targetId);
    this.refreshHpBars();
    this.refreshHUD();
    this.refreshPanel();
    this.time.delayedCall(FLASH_MS, () => {
      this.isAnimating = false;
      this.refreshAll();
      // Spec 0011: lobby commander death = win. The check is idempotent
      // so it's safe even if the killed enemy wasn't the commander.
      this.checkAndApplyRunEnd();
    });
  }

  // ----- Pistol commits (spec 0015) -----

  private commitStagedPistol(): void {
    if (this.staged?.kind !== "attack-pistol") return;
    if (this.state.activeTurn !== "player") return;
    if (this.isAnimating) return;
    const targetId = this.staged.targetId;
    const targetBefore = this.state.enemies.find((e) => e.id === targetId);
    const result = commitAttack(this.state, {
      attackerSide: "player",
      weaponId: "pistol",
      targetId,
    });
    if (!result.ok) return;
    this.state = result.state;
    this.staged = null;
    if (result.killed) {
      this.setSelection({ kind: "protagonist" });
    }
    this.isAnimating = true;
    // Always draw the shot-line from the protagonist to the target,
    // regardless of hit/miss — same affordance as enemy ranged attacks
    // (spec 0012).
    if (targetBefore) {
      this.drawShotAnimationFrom(
        this.state.protagonist.position,
        targetBefore.position,
      );
    }
    if (result.hit) {
      const targetSprite = this.enemySprites.get(targetId);
      if (targetSprite) {
        const targetEnemy = this.state.enemies.find((e) => e.id === targetId);
        const restoreColor = targetEnemy
          ? this.enemyFillColor(targetEnemy)
          : COLOR.enemyMelee;
        this.flashSprite(targetSprite, restoreColor);
      }
    } else if (targetBefore) {
      this.drawMissFloater(targetBefore.position);
    }
    this.finishPlayerAttack(targetId, result.killed);
  }

  private commitStagedReload(): void {
    if (this.staged?.kind !== "reload") return;
    if (this.state.activeTurn !== "player") return;
    const result = reloadPistol(this.state);
    if (!result.ok) {
      // Defensive: the action button should only have surfaced when
      // reload was viable. If it isn't, just clear the stage.
      this.staged = null;
      this.refreshAll();
      return;
    }
    this.state = result.state;
    this.staged = null;
    this.refreshAll();
  }

  /**
   * Spec 0015 — like `drawShotAnimation` (spec 0012) but the source
   * tile is explicit. Used when the player fires the pistol so the
   * line goes protagonist → target instead of attacker → protagonist.
   */
  private drawShotAnimationFrom(from: TilePos, to: TilePos): void {
    const a = tileToPixel(from, this.gridCfg);
    const b = tileToPixel(to, this.gridCfg);
    const ax = a.x + TILE_SIZE / 2;
    const ay = a.y + TILE_SIZE / 2;
    const bx = b.x + TILE_SIZE / 2;
    const by = b.y + TILE_SIZE / 2;
    const line = this.add.line(0, 0, ax, ay, bx, by, COLOR.enemyMelee);
    line.setOrigin(0, 0).setLineWidth(2);
    this.tweens.add({
      targets: line,
      alpha: { from: 1, to: 0 },
      duration: FLASH_MS,
      onComplete: () => line.destroy(),
    });
  }

  private flashSprite(
    sprite: Phaser.GameObjects.Shape,
    baseColor: number,
  ): void {
    sprite.setFillStyle(COLOR.flash);
    this.time.delayedCall(FLASH_MS, () => {
      // Defensive: sprite may have been destroyed if the unit died.
      if (sprite.active) sprite.setFillStyle(baseColor);
    });
  }

  // ----- Turn cycle -----

  private endTurnAction(): void {
    if (this.isInputLocked) return;
    if (this.state.activeTurn !== "player") return;
    this.state = advanceTurn(this.state);
    this.staged = null;
    this.setSelection({ kind: "protagonist" });
    this.refreshTurnIndicator();
    this.refreshEndTurnVisual();
    this.refreshTargeting();
    this.refreshHUD();
    this.startEnemyTurnLoop();
  }

  private startEnemyTurnLoop(): void {
    this.runEnemiesSequentially(0);
  }

  private runEnemiesSequentially(enemyIndex: number): void {
    if (this.state.protagonist.currentHP <= 0) {
      this.checkAndApplyRunEnd();
      return;
    }
    if (enemyIndex >= this.state.enemies.length) {
      this.finishEnemyTurn();
      return;
    }
    const enemy = this.state.enemies[enemyIndex];
    // Spec 0010: stunned enemies skip their turn entirely. Decrement on
    // skip so the stun wears off after exactly one enemy phase.
    if (enemy.stunnedTurns > 0) {
      this.state = {
        ...this.state,
        enemies: this.state.enemies.map((e) =>
          e.id === enemy.id ? { ...e, stunnedTurns: e.stunnedTurns - 1 } : e,
        ),
      };
      this.refreshEnemySprites();
      if (this.selection.kind === "enemy" && this.selection.id === enemy.id) {
        this.refreshPanel();
      }
      this.runEnemiesSequentially(enemyIndex + 1);
      return;
    }
    this.tryEnemyAct(enemy.id, enemyIndex);
  }

  private tryEnemyAct(enemyId: string, enemyIndex: number): void {
    const result = enemyAct(this.state, enemyId);
    if (result.kind === "idle") {
      this.runEnemiesSequentially(enemyIndex + 1);
      return;
    }
    this.state = result.state;
    if (result.kind === "moved") {
      this.refreshEnemySprites();
      this.refreshHpBars();
      if (this.selection.kind === "enemy") this.refreshPanel();
      this.time.delayedCall(MOVE_STEP_DELAY_MS, () =>
        this.tryEnemyAct(enemyId, enemyIndex),
      );
    } else {
      // attacked
      const attacker = this.state.enemies.find((e) => e.id === enemyId);
      // Spec 0014: skip the protagonist hit-flash on a miss, and float
      // a MISS label up from the protagonist's tile so the absence of
      // damage reads as intentional rather than as a bug.
      if (result.hit) {
        this.flashSprite(this.protagonistSprite, COLOR.protagonist);
      } else {
        this.drawMissFloater(this.state.protagonist.position);
      }
      // Spec 0012: ranged attackers draw a brief shot-line from
      // shooter to player so it's clear which enemy fired.
      if (attacker && attacker.kind === "ranged") {
        this.drawShotAnimation(attacker.position);
      }
      this.refreshHpBars();
      this.refreshHUD();
      if (this.selection.kind === "protagonist") this.refreshPanel();
      this.time.delayedCall(FLASH_MS, () => {
        if (this.state.protagonist.currentHP <= 0) {
          this.checkAndApplyRunEnd();
          return;
        }
        this.tryEnemyAct(enemyId, enemyIndex);
      });
    }
  }

  /**
   * Float a "MISS" text up from the missed target's tile (spec 0014 for
   * enemy misses, reused for the player's pistol), fading and rising over
   * `FLASH_MS`. Drawn in world coordinates so it tracks the camera.
   */
  private drawMissFloater(target: TilePos): void {
    const px = tileToPixel(target, this.gridCfg);
    const cx = px.x + TILE_SIZE / 2;
    // Start clear of the HP bar, which would otherwise strike through it.
    const cy = px.y + HP_BAR_OFFSET_Y - 2;
    const text = this.add
      .text(cx, cy, "MISS", {
        fontFamily: "monospace",
        fontSize: "11px",
        color: COLOR.text,
        stroke: COLOR.sceneBg,
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1);
    this.tweens.add({
      targets: text,
      // Stay near full opacity for most of the short lifetime.
      alpha: { from: 1, to: 0, ease: "Expo.easeIn" },
      y: { from: cy, to: cy - 12 },
      duration: FLASH_MS,
      onComplete: () => text.destroy(),
    });
  }

  /**
   * Spec 0012: world-space line from `from` (a tile) to the
   * protagonist's tile center, fading alpha 1 → 0 over `FLASH_MS`,
   * then destroyed. Drawn in world coordinates so it scrolls with
   * the camera per ADR-0011.
   */
  private drawShotAnimation(from: TilePos): void {
    const a = tileToPixel(from, this.gridCfg);
    const b = tileToPixel(this.state.protagonist.position, this.gridCfg);
    const ax = a.x + TILE_SIZE / 2;
    const ay = a.y + TILE_SIZE / 2;
    const bx = b.x + TILE_SIZE / 2;
    const by = b.y + TILE_SIZE / 2;
    const line = this.add.line(0, 0, ax, ay, bx, by, COLOR.enemyMelee);
    line.setOrigin(0, 0).setLineWidth(2);
    this.tweens.add({
      targets: line,
      alpha: { from: 1, to: 0 },
      duration: FLASH_MS,
      onComplete: () => line.destroy(),
    });
  }

  private finishEnemyTurn(): void {
    if (this.state.protagonist.currentHP <= 0) {
      this.checkAndApplyRunEnd();
      return;
    }
    this.state = advanceTurn(this.state);
    this.setSelection({ kind: "protagonist" });
    this.refreshAll();
    // Spec 0011: rooftop "survive N turns" win check fires at the start
    // of a fresh player turn; that's right here. Lobby win is checked
    // after attacks (where the commander could die), not here, so this
    // covers only the rooftop case but the helper is idempotent so it's
    // safe to always call.
    this.checkAndApplyRunEnd();
  }

  // ----- Orientation -----

  private checkOrientation(): void {
    this.isOrientationLocked = isRotationRequired({
      isPortrait: this.scale.isPortrait,
      hasCoarsePointer: window.matchMedia("(pointer: coarse)").matches,
    });
    this.orientationOverlay.setVisible(this.isOrientationLocked);
  }
}
