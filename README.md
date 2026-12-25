# Three Days

A short tactical roguelike for the browser. You are one civilian in an apartment building during an alien invasion: get out on the first day, survive a last stand on the second. A full run is designed to take 15–25 minutes.

**Work in progress.** A run is playable from start to finish on a phone held in portrait, with placeholder graphics and no sound yet.

> **Known problem:** on a landscape desktop screen, the game currently asks you to rotate to portrait and won't let you play. Use a phone, or your browser's device emulation set to portrait. ([Details](.scratch/as-built-audit/issues/01-desktop-landscape-locked.md))

## How a run works

1. **Pick two traits** out of five. They change what you start with and what you can do.
2. **Day 1: escape the apartment.** The map is assembled from hand-made rooms and is different every run. Find an exit and choose it carefully, because it decides where Day 2 happens.
3. **Day 2: the final stand.** The stairwell leads to the lobby, where you must eliminate the alien commander. The fire escape leads to the rooftop, where you must survive 8 turns. Only Athletic characters can use the fire escape.

If you die, the run is over.

### Traits

| Trait | Effect |
| --- | --- |
| Athletic | Can use the fire escape. +1 AP on the first turn of each map. |
| Hypochondriac | Starts with 2 medkits instead of 1. Loses 1 AP on the first turn after taking damage in each map. |
| Vigilant | Sees every tile in a ranged alien's line of sight. Cannot use medkits. |
| Resourceful | Starts with a flashbang and 2 spare pistol magazines instead of 1, with an extra medkit on the starting tile of each map. |
| Marksman | Pistol shots cost 1 less AP. |

## Controls

Everything works by click or tap. On a phone, hold it in portrait.

- **Move:** select a tile in range, then confirm.
- **Attack:** select an enemy, choose an attack, then confirm. Pistol targets show how likely you are to hit.
- **Use an item or reload:** select your character, then use the buttons in the bottom panel. You can reload once the pistol is empty.
- **End your turn:** press **End Turn**.

You have 4 action points (AP) per turn. Moving costs 1 per tile, attacking 2, reloading 2 and using an item 1. Cover between shooter and target makes a shot less likely to hit. Standing on it does not protect you.

## Run it locally

You need [Bun](https://bun.sh) (the version is pinned in `.bun-version`).

```bash
bun install
bun run dev
```

Then open the URL Vite prints.

| Command | What it does |
| --- | --- |
| `bun test` | Runs the unit tests |
| `bun run typecheck` | Checks types with `tsc` |
| `bun run lint` | Runs ESLint and checks formatting |
| `bun run build` | Builds the game into `dist/` |

## How it's built

TypeScript, [Phaser 3](https://phaser.io) and Vite. The game rules in `src/systems/` are kept apart from Phaser, so they can be tested without a browser. The scenes in `src/scenes/` draw the state and handle input, and balance values, rooms and maps are JSON files in `src/data/`.

The project is also an experiment in spec-driven development with coding agents. The documents behind it are in the repo:

- [Game design document](docs/three-days-gdd.md): the full vision, including parts not built yet
- [Glossary](GLOSSARY.md): what the game's terms mean
- [Specs](docs/specs/README.md): one per feature
- [Architecture decisions](docs/adr/README.md)
- [Coding standards](CODING_STANDARDS.md): what reviews check
- [Known issues and open decisions](.scratch/as-built-audit/issues/)
- [Devlog](DEVLOG.md)

### Working on it with Claude Code

The workflow uses [Matt Pocock's skills](https://github.com/mattpocock/skills). Install the `mattpocock-skills` plugin, then go from idea to code with:

1. `/grill-with-docs` to settle the idea
2. `/to-spec` to write the spec, and `/to-tickets` to split it if it is large
3. `/implement` to build it test-first and review it

[`CLAUDE.md`](CLAUDE.md) has the project rules, and [`docs/agents/`](docs/agents/) tells the skills where specs, tickets and domain docs live.

## License

[MIT](LICENSE)
