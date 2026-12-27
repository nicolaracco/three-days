# 02: Moves go around a closed trait gate

**Status:** resolved
**Blocked by:** 01

**What to build:** without Athletic, a move goes around the closed fire escape when there is a way and enough AP. The tiles marked as reachable, their costs and the moves accepted come from one search.

[Spec 0022](../../../docs/specs/0022-map-questions-and-search.md), "One search" and "Moves", stories 1 to 3 and 5 to 8.

- [x] One breadth-first search in the `world` layer takes a start, the tiles closed besides walls, and what to look for. It gives a shortest path, or every tile reached with its distance. It tries neighbours in the order of today's path search.
- [x] For the protagonist, enemies and closed trait gates are closed tiles.
- [x] With a closed gate on the shortest path and a longer way around, the move takes the longer way at its real cost. With too little AP it is refused for lack of AP. With Athletic it takes the short way.
- [x] A move to the closed exit itself is refused because of the trait gate. A tile with no open path reads "out of range".
- [x] One query returns every reachable tile with its cost, without the protagonist's own tile, and the scene draws it as it is.
- [x] Over many generated maps, with and without Athletic, a tile is in that set exactly when a move to it is accepted, at the same cost.
- [x] Old and new give the same paths over many generated maps when no closed gate is on the way. The comparison is not kept.
- [x] The movement module and the helper that lists tiles within a distance are gone. Their tests that still matter use the new search or the new query.
- [x] Spec 0013 gets a dated note about moves near the gate.
- [x] Typecheck, lint and tests pass.
- [x] Manual check on desktop and iPhone Safari portrait: reachable tiles and costs look right next to walls, enemies and exits; without Athletic the fire escape stages nothing; with Athletic it leads to the Rooftop.

## Comments

**2026-12-27:** Built. The search is `shortestPath` and `reachedTiles` in `src/world/search.ts`, and the query is `reachableTiles` in `src/systems/run-state.ts`. A move with no open path is now refused as `unreachable`, which used to be called `off-map`. The old `bfs` stays until ticket 03, because the enemies still use it.

Old and new were compared on 6,200 maps: 3,000 seeds with and without Athletic, and 100 of each Day 2 map. Each had four placements of the protagonist and the enemies, about 3.1 million moves in all. Every path that crossed no closed gate was the same, and so were the reachable tiles and the melee aliens' paths. A way around the gate was affordable in 10 moves, which confirms that it is rare.

Checked in desktop Chromium at 1280x800 and 390x844, starting runs from prepared states:

- The marks and costs were right on a generated map and on a drawn one with a way around the gate. The move around it cost the 4 AP shown.
- Without Athletic, two taps on the fire escape said "needs Athletic" and staged nothing.
- With Athletic, the fire escape led to the Rooftop.

Left: the manual check on desktop and on iPhone Safari portrait.

2026-12-27: the maintainer did the manual check on desktop and iPhone, and found no issue.
