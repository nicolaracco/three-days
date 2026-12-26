# 05: The enemy turn returns its consequences

**Status:** ready-for-agent
**Blocked by:** 04

**What to build:** ending the turn returns the whole enemy turn and the start of the next player turn, and the scene plays it back one step at a time, as it looks today.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 3, stories 11 to 14, 28 and 33. The decision is [ADR-0013](../../../docs/adr/0013-consequences-played-back.md).

- [ ] One entry point ends the player turn and returns, in order: the enemy turn starting, every enemy step, attack and turn lost to stun, and the player turn starting. An enemy that does nothing adds nothing.
- [ ] Ending the turn is refused in the enemy turn and after the run end.
- [ ] When the protagonist dies, the run end comes next and no other enemy acts.
- [ ] Surviving the last turn on the Rooftop is followed by the run end, at the start of the next player turn.
- [ ] While the enemy turn plays, the player can select enemies and tiles, and the panel shows the step on screen. Nothing that acts works until playback ends.
- [ ] The scene no longer decides which enemy acts, when to stop or whether the run has ended.
- [ ] The headless enemy-turn loop is gone, and its tests use the new entry point.
- [ ] Combat rolls are drawn in the same order as before: old and new give the same final state over many seeds. The comparison is not kept.
- [ ] One test plays a run from Day 1 to a run end using only taps and End Turn.
- [ ] ADR-0013 no longer says "not built yet", and the file index in `CLAUDE.md` is right.
- [ ] Typecheck, lint and tests pass.
- [ ] Manual check on desktop and iPhone Safari portrait: end a turn with a melee and a ranged alien near, and compare the pace; inspect an enemy and a tile meanwhile; stun an alien; win on the Rooftop; lose once.
