# 04: The Vigilant overlay is worked out in the rules

**Status:** resolved
**Blocked by:** 01

**What to build:** a tested rule decides which tiles the Vigilant overlay covers, and the scene only draws them. The overlay looks as it does today.

[Spec 0022](../../../docs/specs/0022-map-questions-and-search.md), "Vigilant overlay", stories 14 to 16.

- [x] The rule returns every walkable tile, exits included, in line of sight of a ranged alien.
- [x] A ranged alien's own tile is left out unless another ranged alien sees it.
- [x] Without Vigilant, or with no ranged alien left, it returns nothing.
- [x] Each of these has a unit test.
- [x] The scene asks again whenever it does today, so the overlay follows moving aliens, and it works out no line of sight itself.
- [x] Typecheck, lint and tests pass.
- [x] Manual check on desktop and iPhone Safari portrait: as Vigilant, the overlay follows ranged aliens during the enemy turn and shrinks as they die.

## Comments

**2026-12-27:** Built. The manual check is still to do.

- The rule is `vigilantTiles` in `src/systems/vigilant.ts`. The scene asks it on every full refresh and after each enemy step, as before.
- Before and after the change, the covered tiles were the same on 2000 generated maps, each also with one to three ranged aliens put on it, and on both Day 2 maps. The comparison is not kept.
- Emulated check, not the manual one: the dev server ran in Chromium at 1280x800 with a mouse and at 390x664 with touch, on edited run states, on the Rooftop and on a Day 1 map with two ranged aliens. Over three enemy turns the tiles drawn matched the old logic after every enemy step. They shrank when a ranged alien was shot and went with the last one. Without Vigilant nothing was drawn. There were no console errors. How it looks and feels in play, and Safari itself, were not checked.
- On the Rooftop there are no walls between the units, so the overlay covers the whole floor while both ranged aliens live. It is easier to see it move on a map with rooms.

2026-12-27: the maintainer did the manual check on desktop and iPhone, and found no issue.
