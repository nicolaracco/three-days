# Spec 0022: Map questions and search

**Status:** ready-for-agent
**Related ADRs:** ADR-0004, ADR-0005, ADR-0007, ADR-0009, ADR-0012
**Blocked by:** [ticket 17](../../.scratch/as-built-audit/issues/17-one-way-source-folders.md) and [spec 0021](0021-rules-out-of-the-scene.md). Build it before the Day 1 generation spec, which changes the same code.
**Origin:** The architecture review of 2026-12-26 and the decisions the maintainer made on it.

## Problem Statement

The map is plain data with no questions to ask it, so every part of the game works out the answers again.

- "Can this tile be walked on?" and "is this tile on the map?" are written by hand in the move rules, enemy behaviour, line of sight, the map generator and the scene. A new kind of tile would have to be added in each place.
- The map is searched by three separate pieces of code: one for paths, one for ranged aliens looking for a shot, one for the generator's check that everything connects.
- The reachable tiles are found by one search and then checked again with a new search for each tile.
- The Vigilant overlay decides which tiles aliens can see inside the scene, where no test reaches it (ADR-0004).

The player meets one consequence. The trait gate is checked after the path is chosen, so a move whose shortest path crosses a closed fire escape is refused even when there is a way around.

## Solution

One place answers questions about the map, and one search serves the protagonist, the enemies and the generator. The rules, the scene and the tests ask instead of reading tiles.

The game plays as before, with two exceptions:

- A closed trait gate acts as a wall for the protagonist, so a move goes around it and costs what that path costs.
- A ranged alien with several equally short ways to a shot may take a different one than today.

## User Stories

### Moving

1. As a player without Athletic, I want a move to go around the closed fire escape when I have the AP, so that the gate only stops me from passing it.
2. As a player, I want the AP cost shown to be the cost of the path the protagonist will walk, so that the number is honest.
3. As a player without Athletic, I want a tile I can only reach by crossing the gate to read "out of range", so that I am not offered it.
4. As a player without Athletic, I want the fire escape itself to still say "needs Athletic", so that I know what the gate asks for.
5. As an Athletic player, I want to walk onto and across the fire escape as today, so that the trait keeps its value.
6. As a player, I want every tile marked as reachable to accept a move at the cost shown, so that no mark is false.
7. As a player, I want every tile I can move to marked, so that no option is hidden.
8. As a player, I want enemies to block my path as today, so that position matters.

### Enemies

9. As a player, I want melee aliens to take the same steps as today, so that what I have learned about them holds.
10. As a player, I want ranged aliens to still take a shortest way to a tile with line of sight, so that they stay as dangerous.
11. As a player, I want ranged aliens that already have a shot to behave as today, so that their rhythm does not change.
12. As a player, I want enemies to cross exits as today, including a gated one, so that an exit is not a safe spot.
13. As a player, I want enemies never to share a tile, so that the map stays readable.

### Vigilant

14. As a Vigilant player, I want every tile a ranged alien can see to be marked, exits included, so that I can stay out of sight.
15. As a Vigilant player, I want the marks to follow the enemies and to go when the last ranged alien dies, so that they are never stale.
16. As a player without Vigilant, I want no such marks, so that the trait is worth picking.

### Building on it

17. As a developer, I want "can this be walked on" defined once, so that a new kind of tile is one change.
18. As a developer, I want one search with one set of tests, so that a fix reaches everyone who uses it.
19. As a developer, I want to change how tiles are stored without touching the rules, so that Day 1 generation can grow.
20. As a developer, I want to write a test map as a small drawing, so that a test shows the situation it is about.

## Implementation Decisions

### Map questions

- The map stays plain, immutable data. The questions are functions beside it, in the `world` layer, and not a class, as the coding standards ask.
- They answer: which tile is at a position, or none if it is off the map; whether a position can be walked on (floor or exit); and whether a trait gate is closed to a protagonist with given traits.
- Outside this module, only code that builds a map reads or writes the tile rows directly. Drawing the map goes through the same questions.
- Line of sight and cover stay separate modules and use these questions. Cover stays a list of positions on the map. Neither rule changes.

### One search

- One breadth-first search in the `world` layer replaces the three. The caller says where it starts, which tiles are closed to it besides walls, and what it is looking for. It gives a shortest path, or every tile reached with its distance.
- It tries neighbours in the order the path search uses today. The protagonist and melee aliens therefore keep their exact paths, and only ranged aliens can change on a tie.
- The generator's check that every walkable tile can be reached uses this search. It ignores trait gates, as today.

### Moves

- For the protagonist, enemies and closed trait gates are closed tiles. For enemies, the other enemies are; trait gates do not apply to them.
- A move to the closed exit itself is still refused with the trait gate as the reason. Any other tile with no open path is refused as unreachable, and one that costs too much for lack of AP, as today.
- One query returns every reachable tile with its cost, from a single search, without the protagonist's own tile. The scene draws it as it is. It agrees with the check a move makes.
- The panel asks the same gate question as the rules and no longer has its own.
- The movement module goes, and so does the helper that lists tiles within a distance, which nothing else in the game uses.

### Ranged aliens

- A ranged alien that does not shoot takes one step along a shortest path to the nearest tile with line of sight to the protagonist. The tile it stands on does not count, as today, so after shooting it can still move with its last AP.
- It does not path through the protagonist's tile.

### Vigilant overlay

- A query in the rules returns the tiles the overlay covers: every walkable tile in line of sight of a ranged alien, not counting the alien's own tile unless another one sees it. Without Vigilant it returns none.
- The scene draws the result with today's look, and asks again whenever it does today.

### ADR-0008 checklist

- **Always visible on the map, panel, staging, confirming, cancelling:** no change.
- **Targeting:** a tile behind a closed gate is marked when there is an affordable way around.

## Testing Decisions

- A good test gives a map and asks a question a player or a rule would ask. It does not check the order in which tiles are visited, except where a path is meant to stay the same.
- **One new seam: the map questions with the search,** in the `world` layer. It takes over the tests of the path search, and those of the movement module that are not about moves.
- **Existing seams for the rest:**
  - Planning a move: stories 1 to 8, with the reachable tiles beside it.
  - Ending the player turn, from spec 0021: stories 9 to 13.
  - The player options module: the panel's words for the exit and for a tile behind it.
  - The map generator: its connection tests stay as they are.
- The Vigilant query is tested directly in the rules: stories 14 to 16.
- Tests to include:
  - A map with a closed gate on the shortest path and a longer way around: the move succeeds, and its path and cost are those of the longer way. With too little AP it is refused for lack of AP. With Athletic it takes the short way.
  - Over many generated maps, with and without Athletic: a tile is in the reachable set exactly when a move to it is accepted, at the same cost.
  - A walkable tile, a wall and an exit in the last row and column, and positions just off the map on every side.
  - A ranged alien with line of sight and AP left still moves.
- One shared test helper builds a map from a small text drawing. It replaces the hand-made maps and copied tile rows in every test this spec touches.
- Before the old searches are deleted, old and new are compared over many generated maps: the same paths for the protagonist and melee aliens when no closed gate is on the way, and the same distance to a shot for ranged aliens. The comparison is not kept.
- Scene code has no automated tests (ADR-0009). Manual play-test, on desktop and iPhone Safari portrait:
  - [ ] Start several runs. The reachable tiles and their costs look right, next to walls, enemies and exits.
  - [ ] Without Athletic, select the fire escape. It says "needs Athletic" and stages nothing.
  - [ ] With Athletic, walk onto the fire escape and reach the Rooftop.
  - [ ] On the Rooftop, ranged aliens move to get a shot and never overlap.
  - [ ] As Vigilant, the overlay follows ranged aliens and shrinks as they die.

## Out of Scope

- Everything in the Day 1 generation spec: more chunks, more enemies, item counts.
- Merging line of sight and cover, or changing either rule.
- Making cover a property of a tile, or renaming the map type used on both days.
- Merging the loaders of chunks and Day 2 maps, or checking Day 2 maps more strictly.
- Smarter enemies, or enemies that avoid danger.
- How the scene draws the map, apart from asking instead of calculating.

## Further Notes

- Measured on 2026-12-26 over 20,000 generated maps, without enemies: a closed gate never cuts off the stairwell or any other tile. The way around is therefore rare in play and is mainly proven by tests.
- The generator does not guarantee this. The Day 1 generation spec should require that the stairwell can be reached with the gate closed, because GDD §8.3 asks for reachable exits.
- This changes [spec 0013](0013-traits.md), where a move across the gate is refused. It gets a dated note when this is built. [Spec 0012](0012-ranged-enemies-los.md) says nothing about ties, so it still holds.
- The same seed can give a different fight than before, because a ranged alien may stand elsewhere. No runs are saved, so nothing breaks (ADR-0003).
- Rejected: keeping a separate neighbour order for ranged aliens. Nothing records it as a choice, and it would add an option to the search.
- When built, the file index in `CLAUDE.md` changes.
