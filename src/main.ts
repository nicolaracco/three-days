import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { RunScene } from "./scenes/RunScene";
import { TraitsScene } from "./scenes/TraitsScene";
import viewport from "./data/viewport.json";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game",
  width: viewport.WORKING_WIDTH,
  height: viewport.WORKING_HEIGHT,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  backgroundColor: "#1a1a1a",
  scene: [BootScene, TraitsScene, RunScene],
};

const game = new Phaser.Game(config);

// When a phone rotates, Phaser can rescale the canvas from the parent's old
// size, then record the new one and never rescale again. The observer reports
// every new size after layout, whatever order the browser's events come in.
game.events.once(Phaser.Core.Events.READY, () => {
  const { parent } = game.scale;
  if (!(parent instanceof Element)) return;
  new ResizeObserver(([{ contentRect }]) => {
    game.scale.setParentSize(contentRect.width, contentRect.height);
  }).observe(parent);
});
