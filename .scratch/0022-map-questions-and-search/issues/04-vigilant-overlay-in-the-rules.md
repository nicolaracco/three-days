# 04: The Vigilant overlay is worked out in the rules

**Status:** ready-for-agent
**Blocked by:** 01

**What to build:** a tested rule decides which tiles the Vigilant overlay covers, and the scene only draws them. The overlay looks as it does today.

[Spec 0022](../../../docs/specs/0022-map-questions-and-search.md), "Vigilant overlay", stories 14 to 16.

- [ ] The rule returns every walkable tile, exits included, in line of sight of a ranged alien.
- [ ] A ranged alien's own tile is left out unless another ranged alien sees it.
- [ ] Without Vigilant, or with no ranged alien left, it returns nothing.
- [ ] Each of these has a unit test.
- [ ] The scene asks again whenever it does today, so the overlay follows moving aliens, and it works out no line of sight itself.
- [ ] Typecheck, lint and tests pass.
- [ ] Manual check on desktop and iPhone Safari portrait: as Vigilant, the overlay follows ranged aliens during the enemy turn and shrinks as they die.
