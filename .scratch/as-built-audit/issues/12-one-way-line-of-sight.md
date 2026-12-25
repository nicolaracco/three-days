# 12: Line of sight and cover can work in one direction only

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** if A can see B, B can see A, and cover between them applies to both.

The traced line depends on which end it starts from. In the audit's check of all 1,540 pairs of open tiles in the lobby, 92 had sight one way only, for example (1,1) to (5,4) but not back. Another 22 had mutual sight but cover one way only. A ranged alien can therefore shoot a protagonist who cannot shoot back.

- [ ] A property test over the lobby and rooftop proves sight is the same in both directions.
- [ ] The same test covers cover.
- [ ] The hit-chance halos and the Vigilant overlay use the same rule.
