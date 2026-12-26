# 02: Moves go around a closed trait gate

**Status:** ready-for-agent
**Blocked by:** 01

**What to build:** without Athletic, a move goes around the closed fire escape when there is a way and enough AP. The tiles marked as reachable, their costs and the moves accepted come from one search.

[Spec 0022](../../../docs/specs/0022-map-questions-and-search.md), "One search" and "Moves", stories 1 to 3 and 5 to 8.

- [ ] One breadth-first search in the `world` layer takes a start, the tiles closed besides walls, and what to look for. It gives a shortest path, or every tile reached with its distance. It tries neighbours in the order of today's path search.
- [ ] For the protagonist, enemies and closed trait gates are closed tiles.
- [ ] With a closed gate on the shortest path and a longer way around, the move takes the longer way at its real cost. With too little AP it is refused for lack of AP. With Athletic it takes the short way.
- [ ] A move to the closed exit itself is refused because of the trait gate. A tile with no open path reads "out of range".
- [ ] One query returns every reachable tile with its cost, without the protagonist's own tile, and the scene draws it as it is.
- [ ] Over many generated maps, with and without Athletic, a tile is in that set exactly when a move to it is accepted, at the same cost.
- [ ] Old and new give the same paths over many generated maps when no closed gate is on the way. The comparison is not kept.
- [ ] The movement module and the helper that lists tiles within a distance are gone. Their tests that still matter use the new search or the new query.
- [ ] Spec 0013 gets a dated note about moves near the gate.
- [ ] Typecheck, lint and tests pass.
- [ ] Manual check on desktop and iPhone Safari portrait: reachable tiles and costs look right next to walls, enemies and exits; without Athletic the fire escape stages nothing; with Athletic it leads to the Rooftop.
