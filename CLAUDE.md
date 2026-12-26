# CLAUDE.md — Three Days

This file is loaded at the start of every Claude Code session. It is the **operational** layer: code style, commands, hard rules, and pointers. Design lives in the GDD; architecture lives in ADRs; per-feature contracts live in specs.

## What this project is

A two-day tactical roguelike vignette played in the browser. The player controls a single civilian who survives an alien invasion across a procgen apartment escape (Day 1) and a handcrafted final stand (Day 2). Run length: 15–25 minutes.

This project simultaneously serves a learning agenda and a commercial quality bar. Both goals are real. Scope stays small so quality stays high. **Shipping a smaller game at quality is the goal. Shipping a larger game below the quality bar is the failure mode.**

## Where to look

| Question | Document |
| --- | --- |
| What does this word mean here? | [`GLOSSARY.md`](GLOSSARY.md) |
| What should the game do, and why? | [`docs/three-days-gdd.md`](docs/three-days-gdd.md): quality bar §12, build plan and cut list §13 |
| Why is the architecture this way? | [`docs/adr/`](docs/adr/README.md) |
| What was feature X asked to do? | [`docs/specs/`](docs/specs/README.md) |
| What is broken or undecided? | [`.scratch/`](.scratch/), one folder per effort |
| What does review check? | [`CODING_STANDARDS.md`](CODING_STANDARDS.md) |
| What happened, day by day? | [`DEVLOG.md`](DEVLOG.md) |

## Workflow

Development uses the `mattpocock-skills` plugin. Non-trivial work starts from a spec the user has approved, even when the user asks for the code directly: say so, and write the spec first.

1. `/grill-with-docs` settles the idea, updating the glossary and ADRs.
2. `/to-spec` writes the spec as `needs-triage`. The user approves it by setting `ready-for-agent`. For work spanning several sessions, `/to-tickets` splits it.
3. `/implement` builds it test-first with `/tdd`, then runs `/code-review`. Commit before the review and give it the branch's base as the fixed point: it reads only committed changes. Stay inside the spec: when it is wrong or incomplete, stop and ask.
4. Add a dated entry at the top of `DEVLOG.md`: 2 to 6 sentences on what shipped, what surprised, and what is next.

For a hard bug, start at `/diagnosing-bugs`. `/ask-matt` picks a skill when the route is unclear. The user types `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/implement` and `/ask-matt`; agents cannot invoke them.

A decision that is hard to reverse, surprising, and a real trade-off gets an ADR through `/domain-modeling` before the code.

## Agent skills

### Issue tracker

Specs are files in `docs/specs/`, tickets are files in `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels, written as `Status:` values. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.

## Stack (one line each — see ADRs for rationale)

- **TypeScript strict + Bun + Phaser 3 + Vite (no Node, no pnpm; `typescript` devDep stays for `tsc --noEmit`)** — ADR-0001
- **No state framework: `RunState` is an immutable value advanced by pure functions** — ADR-0002, ADR-0012
- **Client-only architecture: no backend / LLM / telemetry; LocalStorage for run history only, no mid-run save** — ADR-0003
- **Layered architecture: rules in `systems/`, Phaser in `scenes/`, constants in `data/`** — ADR-0004
- **Tile vs pixel coordinates, conversion in `systems/grid.ts`** — ADR-0005
- **Placeholder art (currently Phaser shapes), real art on Day 7** — ADR-0006
- **Seeded RNG everywhere, no `Math.random()` in game logic** — ADR-0007
- **Playable on desktop landscape AND iPhone portrait; pointer events; no hover dependency — always-visible glyphs + sticky inspection panel + targeting projects all costs at once** — ADR-0008
- **`bun test` + red-green-verify; manual play-test for §12 sub-bars on desktop and iPhone** — ADR-0009
- **Cloudflare Workers Builds preview per branch (`<branch>-three-days.<account>.workers.dev`, deployed via `wrangler deploy`); itch.io is the Day-7 ship target only** — ADR-0010
- **World camera follows the protagonist; HUD / panel / overlays use `setScrollFactor(0)`; pointer handlers gate on the screen-space HUD/panel band before resolving world coordinates** — ADR-0011

Don't add dependencies casually. Each new dep is build-time and bug-surface tax. If "we could write this in 30 lines," write the 30 lines.

### Library docs

Phaser 3, Vite, and TypeScript APIs evolve. Before writing non-trivial code against them, fetch current docs via Context7 (`resolve-library-id` → `query-docs`). Training data is often behind the current API.

## Commands

- `bun run dev` — local dev server (Vite via `bunx --bun vite`)
- `bun run build` — production build
- `bun run typecheck` — `bunx tsc --noEmit`
- `bun test` — run unit tests (Bun's built-in runner)
- `bun run lint` — lint and format check

## Code style

- Strict TypeScript. No `any` without a justifying comment. Prefer `unknown` + narrowing.
- Plain functions and data over classes when classes don't earn their weight.
- Phaser scenes are classes (Phaser requires it). Game logic is functions where possible. Composition over Scene inheritance.
- Tagged unions for variant data (`type Tile = FloorTile | WallTile | ExitTile`). Avoid class hierarchies for plain data.
- Constants live in `data/*.json`, not inline. If you're typing a number into systems code, ask whether it should be JSON.
- Vocabulary follows `GLOSSARY.md`.
- Tests live next to systems: `systems/foo.ts` ↔ `systems/foo.test.ts`.

## What NOT to build

- No backend, no runtime LLM, no telemetry, no multiplayer scaffolding, no account systems.
- No procedural narrative, no dialogue tree, no quest engine.
- No tutorial pop-ups. Onboarding is implicit through level design (GDD §12.5).
- No mid-run save (ADR-0003).
- No third enemy type, no fourth weapon, no half-cover, no procgen on Day 2 — without explicit human approval and a corresponding GDD edit.

## Decision rules

When choosing between approaches:

1. If both meet the quality bar, pick the faster one to implement.
2. If only one meets the quality bar, pick that one even if it's slower.
3. If neither meets the quality bar, stop and flag it back to the user before continuing. Don't lower the bar to make the change land.
4. If you're tempted to add "just one more thing," don't. Open a follow-up spec for v2 instead.

## Per-task done checklist

For any change that touches game logic:

- `bun run typecheck` passes.
- `bun run lint` passes.
- `bun test` passes — every red-green pair is now green (ADR-0009).
- No `any` introduced (or commented if unavoidable).
- Constants live in `data/`, not inline.
- Vocabulary follows `GLOSSARY.md`.
- If combat / info design / audio / visuals are touched: the relevant §12 sub-bar still holds, **verified manually on desktop and on iPhone Safari portrait** via the preview URL (ADR-0008 + ADR-0010).
- The change can be described in one sentence. If not, split it.

## Daily end-to-end playtest

Per-change manual play-tests (under ADR-0009) cover the §12 sub-bars touched by that change. They do not catch **integration drift** — the slow accretion of cross-system breakage where each change passes its own check but the run as a whole degrades.

Once per build day, **play the entire run end-to-end at least once** on the latest preview URL — desktop and iPhone portrait. Note any feel, legibility, or pacing surprises in the devlog. On the same pass, grade the build against each part of GDD §12 as pass, fail or not built yet, with evidence. This is process, not architecture; it lives here because it's the cheapest insurance against a Day-6 surprise.

## File index

- `src/main.ts` — Phaser bootstrap. Scenes run `BootScene` → `TraitsScene` → `RunScene`.
- `src/scenes/RunScene.ts` — all in-run rendering, HUD, panel, overlays and input.
- `src/systems/run-state.ts` — `RunState` and most of its rules. `turn.ts` has enemy behaviour, `combat.ts` attacks, `cover.ts` hit chance.
- `src/systems/player-options.ts` — what the player is offered now: weapons, actions and why they are blocked, marked enemies, the panel's detail line. `button-layout.ts` places the buttons.
- `src/systems/procgen.ts`, `chunk.ts` — Day 1 map generation. Chunks are JSON in `src/data/chunks/`.
- `src/systems/map-view.ts` — where the map, the camera bounds and the exit captions sit on screen.
- `src/systems/map.ts`, `src/data/day2/` — map types and the handcrafted Day 2 maps, which reuse the `Day1Map` type.
- `src/data/balance.json` — AP costs, HP and other tunables. `viewport.json` has the working resolution and tile size.
- `src/procgen/`, `src/ui/` — empty until `.scratch/as-built-audit/issues/17-one-way-source-folders.md` is built.
- `.claude/hooks/post-edit.sh` — formats edited files (except Markdown), and typechecks after TypeScript edits.

## What "done" looks like

The game is on itch.io. A stranger could play it. A 20-minute run is completable. The §12 quality bar is met for every system in the build. Three runs feel meaningfully different. The repo has CLAUDE.md, a README, and a short devlog.

That is done. Shipping with a known §12 violation is not done.
