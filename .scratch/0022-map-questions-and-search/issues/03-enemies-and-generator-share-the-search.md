# 03: Enemies and the generator use the same search

**Status:** ready-for-agent
**Blocked by:** 02

**What to build:** aliens and the map generator use the search from ticket 02, and the old ones are deleted. Melee aliens step exactly as before. Ranged aliens still take a shortest way to a shot, but may choose a different one when several are equally short.

[Spec 0022](../../../docs/specs/0022-map-questions-and-search.md), "One search" and "Ranged aliens", stories 9 to 13 and 18.

- [ ] For an enemy, the other enemies are closed tiles, and trait gates do not apply. Enemies never share a tile.
- [ ] Melee aliens take the same steps as before over many generated maps.
- [ ] A ranged alien that does not shoot steps along a shortest path to the nearest tile with line of sight to the protagonist, never through the protagonist's tile. The distance is the same as before over many generated maps.
- [ ] The tile a ranged alien stands on does not count, so one with line of sight and AP left after shooting still moves.
- [ ] The generator's check that every walkable tile can be reached uses the search and ignores trait gates. Its tests pass, and the same seeds give the same maps.
- [ ] No other search of the map is left in the code. The comparisons with the old ones are not kept.
- [ ] Typecheck, lint and tests pass.
- [ ] Manual check on desktop and iPhone Safari portrait: on the Rooftop, ranged aliens move to get a shot and never overlap; a melee alien closes in as before.
