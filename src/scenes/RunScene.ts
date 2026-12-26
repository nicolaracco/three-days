/**
 * RunScene — the playable scene.
 *
 * Substrate from spec 0001/0002/0003: rendering, selection, action
 * targeting, confirm flow, orientation overlay, enemy pathfinding, turn
 * cycle, player tile-by-tile movement animation.
 *
 * Spec 0004 adds HP bars, the player's attack, the enemy turn loop and the
 * white flash on a damaged unit.
 *
 * Spec 0019: `playerOptions` decides what the panel offers, which enemies are
 * marked and what the detail line says. This scene draws the result and sends
 * taps back.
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
import balance from "../data/balance.json";
import viewport from "../data/viewport.json";
import type { Enemy } from "../systems/enemy";
import {
  type Rect,
  actionAreaRects,
  touchTarget,
} from "../systems/button-layout";
import { commitAttack } from "../systems/combat";
import type { HitChance } from "../systems/cover";
import {
  type GridConfig,
  type PixelPos,
  type TilePos,
  isInMapArea,
  pixelToTile,
  tileToPixel,
} from "../systems/grid";
import { pickupItemAt } from "../systems/item";
import { hasLoS } from "../systems/los";
import type { TraitId } from "../systems/trait";
import type { ExitTile } from "../systems/map";
import { reachableTiles } from "../systems/movement";
import { isRotationRequired } from "../systems/orientation";
import {
  type ActionId,
  type ActionOption,
  type PlayerOptions,
  type Selection,
  type StagedAction,
  type WeaponOption,
  playerOptions,
} from "../systems/player-options";
import {
  type RunState,
  advanceTurn,
  checkRunEnd,
  commitMove,
  createRunState,
  enemyTiles,
  moveCost,
  putWeaponInHand,
  reloadPistol,
  transitionToDay2,
  useFlashbang,
  useMedkit,
} from "../systems/run-state";
import { enemyAct } from "../systems/turn";
import {
  CARRIED_WEAPON_IDS,
  type CarriedWeaponId,
  getWeapon,
} from "../systems/weapon";
import { addBuildTag } from "./build-tag";

const TILE_SIZE = viewport.TILE_SIZE;
const MAP_AREA_TOP = viewport.MAP_AREA_TOP;
const HUD_HEIGHT = viewport.HUD_HEIGHT;
const PANEL_HEIGHT = viewport.PANEL_HEIGHT;
const PANEL_Y = viewport.WORKING_HEIGHT - PANEL_HEIGHT;
const MAP_AREA_HEIGHT = viewport.WORKING_HEIGHT - HUD_HEIGHT - PANEL_HEIGHT;

/** Smallest text the player has to read (ADR-0008). */
const MIN_FONT_SIZE = `${viewport.MIN_TEXT_SIZE}px`;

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

const EXIT_CAPTION: Record<ExitTile["exitType"], string> = {
  stairwell: "Stairwell — descent",
  "fire-escape": "Fire-escape · Athletic",
};

/** ADR-0008 — tap area for a button drawn at `width` by `height`. */
function buttonHitArea(width: number, height: number): Phaser.Geom.Rectangle {
  const target = touchTarget({ width, height });
  return new Phaser.Geom.Rectangle(
    target.x,
    target.y,
    target.width,
    target.height,
  );
}

/** Spec 0015 — tier-coded colors for the rings and pips on marked enemies. */
const TIER_COLOR: Record<HitChance, number> = {
  certain: 0x6abf6a, // green (hpBarFg family)
  probable: 0xffffff, // white (text)
  risky: 0xffd166, // yellow (apLabel / stagedHaloStroke)
  unlikely: 0xe57373, // red (enemyMelee family)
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

const WEAPON_LABEL: Record<CarriedWeaponId, string> = {
  "improvised-melee": "Melee",
  pistol: "Pistol",
};

const ACTION_LABEL: Record<ActionId, string> = {
  reload: "Reload",
  medkit: "Medkit",
  flashbang: "Flashbang",
};

/** A button in the panel's action area (spec 0019). It never moves or hides. */
interface PanelButton {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  /** Says "this weapon has a target" without relying on colour. */
  dot: Phaser.GameObjects.Arc;
}

interface PanelButtonLook {
  text: string;
  fill: number;
  stroke: { width: number; color: number };
  dimmed: boolean;
  dot?: boolean;
}

const DIMMED_ALPHA = 0.45;

interface HpBar {
  bg: Phaser.GameObjects.Rectangle;
  fg: Phaser.GameObjects.Rectangle;
  baseColor: number;
}

const HP_BAR_WIDTH = TILE_SIZE - 8;
const HP_BAR_HEIGHT = 4;
const HP_BAR_OFFSET_Y = -8;
/**
 * How far an exit caption reaches into its own tile (px), so it stays clear of
 * the move cost above without covering the trait-gate marker.
 */
const EXIT_CAPTION_OVERLAP = 4;

/** Spec 0019 — hit-chance pips along the foot of a marked enemy's tile (px). */
const PIP_COUNT = 4;
const PIP_WIDTH = 6;
const PIP_HEIGHT = 4;
const PIP_GAP = 1;
const PIP_STRIP_PADDING = 1;

export class RunScene extends Phaser.Scene {
  private state!: RunState;
  private gridCfg!: GridConfig;
  private staged: StagedAction | null = null;
  private selection: Selection = { kind: "protagonist" };
  /** Spec 0019 — dimmed action just tapped; the detail line says why. */
  private refusedAction: ActionId | null = null;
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
   * Marks on every enemy the weapon in hand can hit now (spec 0019), rebuilt
   * on refresh. Rings sit under the units; pips sit over them, or the HP bar
   * of a unit on the tile below would cover them.
   */
  private markRingsLayer!: Phaser.GameObjects.Container;
  private markPipsLayer!: Phaser.GameObjects.Container;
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

  private detailText!: Phaser.GameObjects.Text;
  private weaponButtons: PanelButton[] = [];
  /** Reload, medkit and flashbang, in the order `playerOptions` gives them. */
  private actionButtons: PanelButton[] = [];
  private confirmButton!: PanelButton;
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
    return this.isOrientationLocked || !this.isPlayersMoment;
  }

  /** False while enemies act, something animates, or the run has ended. */
  private get isPlayersMoment(): boolean {
    return (
      this.state.activeTurn === "player" &&
      !this.isAnimating &&
      this.state.runEnd === null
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
    this.markRingsLayer = this.add.container(0, 0);
    this.targetingLayer = this.add.container(0, 0);
    this.stagedLayer = this.add.container(0, 0);
    this.itemsLayer = this.add.container(0, 0);
    this.renderEnemies();
    this.renderProtagonist();
    this.markPipsLayer = this.add.container(0, 0);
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
    const exits: { tile: ExitTile; pos: TilePos }[] = [];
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
          exits.push({ tile, pos: { col, row } });
        }
      }
    }
    // After every tile, or the exit's neighbours would paint over its caption.
    for (const { tile, pos } of exits) {
      this.renderExitDecorations(tile, tileToPixel(pos, this.gridCfg));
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
   * rendered at its top edge in world space (scrollFactor 1, so it
   * tracks the camera per ADR-0011).
   */
  private renderExitDecorations(
    tile: ExitTile,
    px: { x: number; y: number },
  ): void {
    if (tile.traitGate === "athletic") {
      this.add.circle(px.x + 6, px.y + 6, 3, COLOR.exitGateMarker);
    }
    const caption = EXIT_CAPTION[tile.exitType];
    const label = this.add
      .text(px.x + TILE_SIZE / 2, px.y + EXIT_CAPTION_OVERLAP, caption, {
        fontFamily: "monospace",
        fontSize: MIN_FONT_SIZE,
        color: COLOR.textDim,
        stroke: COLOR.sceneBg,
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1);
    this.keepLabelOnMap(label);
  }

  /** Shift a centred map label sideways until the camera can show all of it. */
  private keepLabelOnMap(label: Phaser.GameObjects.Text): void {
    const { width } = this.state.map;
    const mapRight = tileToPixel({ col: width, row: 0 }, this.gridCfg).x;
    // A small map is centred, so the same margin is visible on both sides.
    const worldRight = mapRight + this.gridCfg.offset.x;
    const half = label.width / 2;
    label.setX(Phaser.Math.Clamp(label.x, half, worldRight - half));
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
        fontSize: MIN_FONT_SIZE,
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.hpText = this.add
      .text(8, 24, "", {
        fontFamily: "monospace",
        fontSize: MIN_FONT_SIZE,
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.turnText = this.add
      .text(136, 4, "", {
        fontFamily: "monospace",
        fontSize: MIN_FONT_SIZE,
        color: COLOR.text,
      })
      .setScrollFactor(0);
    this.apText = this.add
      .text(108, 24, "", {
        fontFamily: "monospace",
        fontSize: MIN_FONT_SIZE,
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
        buttonHitArea(btnW, btnH),
        Phaser.Geom.Rectangle.Contains,
      );
    this.endTurnRect.on("pointerdown", () => this.endTurnAction());
    this.endTurnLabelText = this.add
      .text(btnX + btnW / 2, btnY + btnH / 2, "End Turn", {
        fontFamily: "monospace",
        fontSize: MIN_FONT_SIZE,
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

    this.detailText = this.add
      .text(8, PANEL_Y + 3, "", {
        fontFamily: "monospace",
        fontSize: MIN_FONT_SIZE,
        color: COLOR.text,
      })
      .setScrollFactor(0);

    const rects = actionAreaRects(CARRIED_WEAPON_IDS.length);
    this.weaponButtons = rects.weapons.map((at, i) =>
      this.makePanelButton(at, () => this.tapWeapon(CARRIED_WEAPON_IDS[i])),
    );
    this.actionButtons = rects.actions.map((at, i) =>
      this.makePanelButton(at, () => this.tapAction(i)),
    );
    this.confirmButton = this.makePanelButton(rects.confirm, () =>
      this.confirmStaged(),
    );
  }

  /** `onTap` runs only while the player may act. */
  private makePanelButton(at: Rect, onTap: () => void): PanelButton {
    const rect = this.add
      .rectangle(at.x, at.y, at.width, at.height, COLOR.actionBg)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setInteractive(
        buttonHitArea(at.width, at.height),
        Phaser.Geom.Rectangle.Contains,
      );
    rect.on("pointerdown", () => {
      if (!this.isInputLocked) onTap();
    });
    const label = this.add
      .text(at.x + at.width / 2, at.y + at.height / 2, "", {
        fontFamily: "monospace",
        fontSize: MIN_FONT_SIZE,
        color: COLOR.text,
        align: "center",
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);
    const dot = this.add
      .circle(at.x + at.width - 8, at.y + 8, 4, COLOR.enemyMelee)
      .setScrollFactor(0)
      .setVisible(false);
    return { rect, label, dot };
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
    this.runEndOverlay = this.add.container(0, 0, [
      bg,
      this.runEndOverlayText,
      addBuildTag(this),
    ]);
    this.runEndOverlay.setDepth(1001).setScrollFactor(0).setVisible(false);
  }

  // ----- Refresh routines -----

  private refreshAll(): void {
    this.refreshLosCones();
    this.refreshMarks();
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

  /** What `playerOptions` offers for the current selection and stage. */
  private options(): PlayerOptions {
    return playerOptions(this.state, {
      selection: this.selection,
      staged: this.staged,
      refusedAction: this.refusedAction,
    });
  }

  /** Spec 0019 — ring and hit-chance pips on every enemy that can be hit. */
  private refreshMarks(): void {
    this.markRingsLayer.removeAll(true);
    this.markPipsLayer.removeAll(true);
    if (this.isAnimating) return;
    for (const mark of this.options().marks) {
      const enemy = this.state.enemies.find((e) => e.id === mark.enemyId);
      if (!enemy) continue;
      const px = tileToPixel(enemy.position, this.gridCfg);
      const color = TIER_COLOR[mark.hitChance];
      this.markRingsLayer.add(
        this.add
          .circle(px.x + TILE_SIZE / 2, px.y + TILE_SIZE / 2, TILE_SIZE / 2 - 2)
          .setStrokeStyle(2, color)
          .setFillStyle(0x000000, 0),
      );
      this.drawPips(px, mark.pips, color);
    }
  }

  private drawPips(tilePx: PixelPos, filled: number, color: number): void {
    const pipsWidth = PIP_COUNT * PIP_WIDTH + (PIP_COUNT - 1) * PIP_GAP;
    const x = tilePx.x + (TILE_SIZE - pipsWidth) / 2;
    const y = tilePx.y + TILE_SIZE - PIP_HEIGHT;
    const strip = this.add
      .rectangle(
        x - PIP_STRIP_PADDING,
        y - PIP_STRIP_PADDING,
        pipsWidth + 2 * PIP_STRIP_PADDING,
        PIP_HEIGHT + PIP_STRIP_PADDING,
        COLOR.pipStrip,
      )
      .setOrigin(0, 0);
    this.markPipsLayer.add(strip);
    for (let i = 0; i < PIP_COUNT; i++) {
      const pip = this.add
        .rectangle(
          x + i * (PIP_WIDTH + PIP_GAP),
          y,
          PIP_WIDTH,
          PIP_HEIGHT,
          i < filled ? color : COLOR.pipEmpty,
        )
        .setOrigin(0, 0);
      this.markPipsLayer.add(pip);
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
    const candidates = reachableTiles(
      position,
      currentAP,
      this.state.map,
      enemyTiles(this.state),
    );
    for (const tile of candidates) {
      const cost = moveCost(this.state, tile);
      if (cost === null) continue;
      const px = tileToPixel(tile, this.gridCfg);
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
    if (staged.kind === "attack") {
      const e = this.state.enemies.find((x) => x.id === staged.targetId);
      return e?.position ?? null;
    }
    // Reload and items have no tile: their button is outlined instead.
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

  /** Redraw the detail line, the action area and the staged outline. */
  private refreshPanel(): void {
    const options = this.options();
    // Spec 0010: a live transient hint (a wasted flashbang) comes first.
    const hasHint = this.time.now < this.transientPanelHintUntil;
    this.detailText.setText(hasHint ? this.transientPanelHint : options.detail);
    options.weapons.forEach((weapon, i) =>
      this.drawWeaponButton(this.weaponButtons[i], weapon),
    );
    options.actions.forEach((action, i) =>
      this.drawActionButton(this.actionButtons[i], action),
    );
    this.drawPanelButton(this.confirmButton, {
      text: "Confirm",
      fill:
        this.staged?.kind === "attack"
          ? COLOR.confirmAttackBg
          : COLOR.confirmBg,
      stroke: { width: 1, color: COLOR.actionBorder },
      dimmed: !options.canConfirm,
    });
    this.refreshStagedHalo();
  }

  private drawWeaponButton(button: PanelButton, weapon: WeaponOption): void {
    const isHighlighted =
      weapon.hasTarget && !weapon.inHand && this.isPlayersMoment;
    const rounds = weapon.rounds
      ? ` · ${weapon.rounds.left}/${weapon.rounds.capacity}`
      : "";
    let stroke = { width: 1, color: COLOR.actionBorder as number };
    if (weapon.inHand) stroke = { width: 3, color: COLOR.protagonist };
    else if (isHighlighted) stroke = { width: 2, color: COLOR.enemyMelee };
    this.drawPanelButton(button, {
      text: `${WEAPON_LABEL[weapon.id]}\n${weapon.cost} AP${rounds}`,
      fill: weapon.inHand ? COLOR.weaponInHandBg : COLOR.actionBg,
      stroke,
      dimmed: false,
      dot: isHighlighted,
    });
  }

  private drawActionButton(button: PanelButton, action: ActionOption): void {
    this.drawPanelButton(button, {
      text: `${ACTION_LABEL[action.id]}\n${action.cost} AP ×${action.count}`,
      fill: COLOR.actionBg,
      stroke: action.staged
        ? { width: 3, color: COLOR.stagedHaloStroke }
        : { width: 1, color: COLOR.actionBorder },
      dimmed: action.blocked !== null,
    });
  }

  private drawPanelButton(button: PanelButton, look: PanelButtonLook): void {
    // The whole area dims while the player has to wait.
    const alpha = look.dimmed || !this.isPlayersMoment ? DIMMED_ALPHA : 1;
    button.rect
      .setFillStyle(look.fill)
      .setStrokeStyle(look.stroke.width, look.stroke.color)
      .setAlpha(alpha);
    button.label.setText(look.text).setAlpha(alpha);
    button.dot.setVisible(look.dot ?? false);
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
      this.select({ kind: "protagonist" });
      return;
    }

    const enemy = this.state.enemies.find(
      (e) => e.position.col === tile.col && e.position.row === tile.row,
    );
    if (enemy) {
      const isStaged =
        this.staged?.kind === "attack" && this.staged.targetId === enemy.id;
      if (isStaged && this.state.activeTurn === "player") {
        this.commitStagedAttack();
        return;
      }
      // A marked enemy is one the weapon in hand can hit now.
      const canHit = this.options().marks.some((m) => m.enemyId === enemy.id);
      this.select(
        { kind: "enemy", id: enemy.id },
        canHit ? { kind: "attack", targetId: enemy.id } : null,
      );
      return;
    }

    // During the enemy turn, taps still update the selection (read-only).
    const canMove =
      this.state.activeTurn === "player" && moveCost(this.state, tile) !== null;
    if (
      canMove &&
      this.staged?.kind === "move" &&
      this.staged.pos.col === tile.col &&
      this.staged.pos.row === tile.row
    ) {
      this.commitStagedMove();
      return;
    }
    this.select(
      { kind: "tile", pos: tile },
      canMove ? { kind: "move", pos: tile } : null,
    );
  }

  /** Select something and replace whatever was staged. */
  private select(
    selection: Selection,
    staged: StagedAction | null = null,
  ): void {
    this.selection = selection;
    this.staged = staged;
    this.refusedAction = null;
    this.refreshPanel();
  }

  private tapWeapon(id: CarriedWeaponId): void {
    this.clearPanelMessages();
    if (id !== this.state.protagonist.weaponInHand) {
      const result = putWeaponInHand(this.state, id);
      if (!result.ok) return;
      this.state = result.state;
      this.staged = null;
      this.refreshMarks();
    }
    this.refreshPanel();
  }

  /** Tap on an action button: explain, stage, or carry out what is staged. */
  private tapAction(index: number): void {
    const action = this.options().actions[index];
    if (!action) return;
    this.clearPanelMessages();
    if (action.blocked !== null) {
      this.refusedAction = action.id;
    } else if (action.staged) {
      this.confirmStaged();
      return;
    } else {
      this.staged = { kind: action.id };
    }
    this.refreshPanel();
  }

  /** Drop the refusal and any hint, so the line answers the latest tap. */
  private clearPanelMessages(): void {
    this.refusedAction = null;
    this.transientPanelHintUntil = 0;
  }

  private confirmStaged(): void {
    if (!this.staged) return;
    this.clearPanelMessages();
    switch (this.staged.kind) {
      case "move":
        this.commitStagedMove();
        break;
      case "attack":
        this.commitStagedAttack();
        break;
      case "reload":
        this.applyAction(reloadPistol(this.state));
        break;
      case "medkit":
        this.applyAction(useMedkit(this.state));
        break;
      case "flashbang":
        this.commitUseFlashbang();
        break;
    }
  }

  /** Adopt the result of a reload or item, and drop the stage either way. */
  private applyAction(
    result: { ok: true; state: RunState } | { ok: false },
  ): void {
    if (result.ok) this.state = result.state;
    this.staged = null;
    this.refreshAll();
  }

  private commitUseFlashbang(): void {
    const result = useFlashbang(this.state);
    if (result.ok && result.stunned === 0) {
      this.showTransientPanelHint("No enemies in range");
    }
    this.applyAction(result);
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
    this.select({ kind: "protagonist" });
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
    this.refreshMarks();
    this.refreshPanel();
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
    const targetBefore = this.state.enemies.find((e) => e.id === targetId);
    const weaponId = this.state.protagonist.weaponInHand;
    const result = commitAttack(this.state, {
      attackerSide: "player",
      weaponId,
      targetId,
    });
    if (!result.ok || !targetBefore) return;
    this.state = result.state;
    this.isAnimating = true;
    // A surviving target stays selected with nothing staged.
    this.select(
      result.killed ? { kind: "protagonist" } : { kind: "enemy", id: targetId },
    );
    // A shot always draws its line, hit or miss, like enemy shots (spec 0012).
    if ((getWeapon(weaponId)?.range ?? 1) > 1) {
      this.drawShotAnimationFrom(
        this.state.protagonist.position,
        targetBefore.position,
      );
    }
    const targetSprite = this.enemySprites.get(targetId);
    if (!result.hit) {
      this.drawMissFloater(targetBefore.position);
    } else if (targetSprite) {
      // Spec 0010: a stunned-and-hit alien must restore to grey, not red.
      this.flashSprite(targetSprite, this.enemyFillColor(targetBefore));
    }
    this.finishPlayerAttack(targetId, result.killed);
  }

  /**
   * End of a player attack. Enemy sprites are refreshed only once the
   * flash ends: doing it earlier would reset the flash and
   * despawn a killed enemy before the hit is seen.
   */
  private finishPlayerAttack(targetId: string, killed: boolean): void {
    if (killed) this.emptyEnemyHpBar(targetId);
    this.refreshMarks();
    this.refreshHpBars();
    this.refreshHUD();
    this.time.delayedCall(FLASH_MS, () => {
      this.isAnimating = false;
      this.refreshAll();
      // Spec 0011: lobby commander death = win. The check is idempotent
      // so it's safe even if the killed enemy wasn't the commander.
      this.checkAndApplyRunEnd();
    });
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
    this.select({ kind: "protagonist" });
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
    this.tryEnemyAct(this.state.enemies[enemyIndex].id, enemyIndex);
  }

  private tryEnemyAct(enemyId: string, enemyIndex: number): void {
    const result = enemyAct(this.state, enemyId);
    if (result.kind === "idle") {
      this.runEnemiesSequentially(enemyIndex + 1);
      return;
    }
    this.state = result.state;
    if (result.kind === "stunned") {
      this.refreshEnemySprites();
      if (this.selection.kind === "enemy" && this.selection.id === enemyId) {
        this.refreshPanel();
      }
      this.runEnemiesSequentially(enemyIndex + 1);
      return;
    }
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
        fontSize: MIN_FONT_SIZE,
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
    this.select({ kind: "protagonist" });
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
