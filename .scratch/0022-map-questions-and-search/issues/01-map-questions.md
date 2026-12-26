# 01: The map answers questions about its tiles

**Status:** ready-for-agent
**Blocked by:** [ticket 05 of spec 0021](../../0021-rules-out-of-the-scene/issues/05-enemy-turn-returns-consequences.md)

**What to build:** one place says which tile is at a position, whether it can be walked on, and whether a trait gate is closed to the protagonist. Everything that reads tiles asks it. Play is unchanged.

[Spec 0022](../../../docs/specs/0022-map-questions-and-search.md), "Map questions", stories 4, 17, 19 and 20. These tickets were written before spec 0021 was built: reread all four against the code before starting.

- [ ] The questions are functions beside the map data, in the `world` layer. The map stays plain, immutable data.
- [ ] A position off the map has no tile and cannot be walked on. Tests cover every side, and a floor, a wall and an exit in the last row and column.
- [ ] Outside this module, only code that builds a map reads or writes the tile rows. The rules, enemy behaviour, line of sight, the panel, the generator's connection check and the scene ask the questions.
- [ ] The rules and the panel ask the same question about the trait gate. Selecting the fire escape without Athletic still says "needs Athletic".
- [ ] A shared test helper builds a map from a small text drawing, and the tests this ticket touches use it instead of hand-made maps and copied tile rows.
- [ ] Line of sight, cover and the way cover is stored do not change.
- [ ] Typecheck, lint and tests pass.
