# 03: Enemies and the generator use the same search

**Status:** resolved
**Blocked by:** 02

**What to build:** aliens and the map generator use the search from ticket 02, and the old ones are deleted. Melee aliens step exactly as before. Ranged aliens still take a shortest way to a shot, but may choose a different one when several are equally short.

[Spec 0022](../../../docs/specs/0022-map-questions-and-search.md), "One search" and "Ranged aliens", stories 9 to 13 and 18.

- [x] For an enemy, the other enemies are closed tiles, and trait gates do not apply. Enemies never share a tile.
- [x] Melee aliens take the same steps as before over many generated maps.
- [x] A ranged alien that does not shoot steps along a shortest path to the nearest tile with line of sight to the protagonist, never through the protagonist's tile. The distance is the same as before over many generated maps.
- [x] The tile a ranged alien stands on does not count, so one with line of sight and AP left after shooting still moves.
- [x] The generator's check that every walkable tile can be reached uses the search and ignores trait gates. Its tests pass, and the same seeds give the same maps.
- [x] No other search of the map is left in the code. The comparisons with the old ones are not kept.
- [x] Typecheck, lint and tests pass.
- [x] Manual check on desktop and iPhone Safari portrait: on the Rooftop, ranged aliens move to get a shot and never overlap; a melee alien closes in as before.

## Comments

**2026-12-27:** Built. The step of an enemy is `enemyStep` in `src/systems/turn.ts`, for melee and ranged aliens, and the generator's check is still `isFullyConnected` in `src/procgen/procgen.ts`. Both use `src/world/search.ts`. The old path search is deleted with its tests, which `search.test.ts` already covers.

Old and new were compared, and the comparison is not kept:

- 20,000 seeds gave the same maps.
- 19,200 placements of three to eight mixed enemies on 3,000 generated maps and both Day 2 maps, half of them with extra random walls and many with the enemies crowded around the protagonist. All 52,869 melee decisions were the same. So were all 53,053 ranged distances to a shot, 5,912 of them longer than one step. The generator's check agreed on all 19,200 maps, 8,935 of them not connected.
- Three enemy turns from each placement never put two units on one tile.
- A ranged alien took a different step, at the same distance, in 9,714 cases.

On the open Rooftop this shows after a shot: every neighbouring tile has line of sight, so the spare step goes up first, where it used to go right. The ranged aliens drift towards the top wall instead of along their row. The spec allows it, but look at it in the manual check.

Checked in desktop Chromium at 1280x800 and 390x844, three enemy turns each, from prepared states with a mouse: on the Rooftop, and on a copy of it with inner walls, the melee aliens closed in and attacked, the ranged aliens without a shot walked to one, no units overlapped, and there were no console errors.

Left: the manual check on desktop and on iPhone Safari portrait.

2026-12-27: the maintainer did the manual check on desktop and iPhone, and found no issue.
