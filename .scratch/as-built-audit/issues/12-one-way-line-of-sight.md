# 12: Line of sight and cover can work in one direction only

**Status:** resolved
**Blocked by:** None

**What to build:** if A can see B, B can see A, and cover between them applies to both.

The traced line depends on which end it starts from. In the audit's check of all 1,540 pairs of open tiles in the lobby, 92 had sight one way only, for example (1,1) to (5,4) but not back. Another 22 had mutual sight but cover one way only. A ranged alien can therefore shoot a protagonist who cannot shoot back.

- [x] A property test over the lobby and rooftop proves sight is the same in both directions.
- [x] The same test covers cover.
- [x] The hit-chance halos and the Vigilant overlay use the same rule.

## Comments

**2026-12-26:** Fixed in `tilesAlongLine`, which sight and cover both read: a pair of tiles now has one line between them, always traced from its upper end.

- In the lobby, 758 of 1,540 pairs have sight. Before, 710 had it both ways and 92 one way only, so overall exposure barely moves.
- Upper end rather than left end: the lobby's left and right halves then give the same sight. Tracing from the left gave 92 pairs that differed from their mirror image.
- The rooftop has no walls or cover between its open tiles, so its tests passed before the fix too. They guard against later map edits.
- The hit-chance marks (the halos, since spec 0019) come from `attackResult`, which enemy shots use as well. A unit test checks over every lobby pair that a ranged alien's mark equals its own hit chance on the protagonist. The Vigilant overlay calls the same `hasLoS`; that was checked by reading `RunScene`, which has no automated tests (ADR-0009).

Left for a human, in the lobby on desktop and iPhone Safari portrait on the preview URL, then set this to `resolved`:

- [x] A ranged alien never shoots from a tile where it had no mark, with the pistol in hand, loaded and affordable.
- [x] As Vigilant, the red overlay covers the protagonist's tile exactly when the ranged alien can be marked.

**2026-12-26:** The maintainer play-tested it and reported that it works.
