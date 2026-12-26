# Specs

A spec says what one feature must do, in enough detail to judge whether the work is finished. File format, numbering and status values are defined in [`../agents/issue-tracker.md`](../agents/issue-tracker.md).

## Rules

- **Just in time.** Write a spec when work on its feature is about to start, one or two ahead at most.
- **One per feature.** Split a spec that covers more than one.
- **A `Done` spec is a historical record.** From then on the code says what the game does. Where the two differ, the spec carries dated as-built notes.
- **`Done` needs evidence.** A spec with unverified manual criteria stays `In progress`.

## Workflow

1. `/grill-with-docs` settles the idea and records terms in `GLOSSARY.md` and decisions in `docs/adr/`.
2. `/to-spec` writes the spec here. The user approves it.
3. For work spanning several sessions, `/to-tickets` splits it into tickets under `.scratch/`.
4. `/implement` builds the spec, or each ticket. It runs `/tdd` while coding and `/code-review` at the end.

## Index

| # | Spec | Status |
| --- | --- | --- |
| 0001 | [Project scaffold and Cloudflare preview pipeline](0001-project-scaffold-and-preview.md) | Done |
| 0002 | [Click-to-move with AP on a static map](0002-click-to-move-with-ap.md) | Done |
| 0003 | [One enemy pathfinds](0003-one-enemy-pathfinds.md) | Done |
| 0004 | [Combat skeleton (melee, HP, damage, death)](0004-combat-skeleton.md) | Done |
| 0005 | [Procgen foundation: chunks, RNG, stitcher, validator](0005-procgen-foundation.md) | Done |
| 0006 | [Live procgen integration (2-chunk maps in `createRunState`)](0006-live-procgen-integration.md) | Done |
| 0007 | [Full procgen: connectors, multi-chunk, spawn slots, larger maps](0007-full-procgen.md) | Done |
| 0008 | [Build version tag](0008-build-version-tag.md) | Done |
| 0009 | [Exits: `ExitTile`, two-exit guarantee, escape stub](0009-exits.md) | Done |
| 0010 | [Items: medkit and flashbang](0010-items.md) | Done |
| 0011 | [Day chain: Day-2 handcrafted maps, transition, objectives, run-end summary](0011-day-chain.md) | Done |
| 0012 | [Ranged enemies + line-of-sight](0012-ranged-enemies-los.md) | Done |
| 0013 | [Traits: character generation, pre-run picker, 4-of-5 wired](0013-traits.md) | In progress |
| 0014 | [Cover system + qualitative hit chance](0014-cover-and-hit-chance.md) | In progress |
| 0015 | [Player ranged weapons (pistol) + projected hit-chance UI](0015-player-ranged-weapons.md) | In progress |
| 0016 | [Path-based movement](0016-path-based-movement.md) | In progress |
| 0017 | [Following camera](0017-following-camera.md) | In progress |
| 0018 | [Run flow and panel actions](0018-run-flow-and-panel-actions.md) | In progress |
| 0019 | [Weapon in hand and a permanent action area](0019-weapon-in-hand-and-action-area.md) | Done |
| 0020 | [The objective in the HUD](0020-objective-in-the-hud.md) | Done |
| 0021 | [Rules out of the scene](0021-rules-out-of-the-scene.md) | ready-for-agent |
| 0022 | [Map questions and search](0022-map-questions-and-search.md) | ready-for-agent |

Specs 0016 to 0018 were reconstructed from code on 2026-12-25 to cover behaviour that had none.
