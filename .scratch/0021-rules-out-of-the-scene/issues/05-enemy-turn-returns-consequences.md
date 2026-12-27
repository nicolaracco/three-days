# 05: The enemy turn returns its consequences

**Status:** resolved
**Blocked by:** 04

**What to build:** ending the turn returns the whole enemy turn and the start of the next player turn, and the scene plays it back one step at a time, as it looks today.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 3, stories 11 to 14, 28 and 33. The decision is [ADR-0013](../../../docs/adr/0013-consequences-played-back.md).

- [x] One entry point ends the player turn and returns, in order: the enemy turn starting, every enemy step, attack and turn lost to stun, and the player turn starting. An enemy that does nothing adds nothing.
- [x] Ending the turn is refused in the enemy turn and after the run end.
- [x] When the protagonist dies, the run end comes next and no other enemy acts.
- [x] Surviving the last turn on the Rooftop is followed by the run end, at the start of the next player turn.
- [x] While the enemy turn plays, the player can select enemies and tiles, and the panel shows the step on screen. Nothing that acts works until playback ends.
- [x] The scene no longer decides which enemy acts, when to stop or whether the run has ended.
- [x] The headless enemy-turn loop is gone, and its tests use the new entry point.
- [x] Combat rolls are drawn in the same order as before: old and new give the same final state over many seeds. The comparison is not kept.
- [x] One test plays a run from Day 1 to a run end using only taps and End Turn.
- [x] ADR-0013 no longer says "not built yet", and the file index in `CLAUDE.md` is right.
- [x] Typecheck, lint and tests pass.
- [x] Manual check on desktop and iPhone Safari portrait: end a turn with a melee and a ranged alien near, and compare the pace; inspect an enemy and a tile meanwhile; stun an alien; win on the Rooftop; lose once.

## Comments

**2026-12-27:** Built. The manual check is still to do.

- `endTurn` in `src/systems/consequences.ts` returns the enemy turn starting, each step, attack and turn lost to stun, then the player turn starting, and the run end when there is one. The scene plays the list with the same `play` as an action. `runEnemyTurn` is gone, and its tests are now at `endTurn`.
- `src/ui/whole-run.test.ts` plays 20 seeds from Day 1 to a run end with only taps and End Turn. Some are won in the Lobby and some are lost.
- Before the scene switched over, 2000 seeds were played with the old scene, run without a screen on a stand-in for Phaser, and with the new rules. The state matched after every action and turn, and so did the state and the time of every enemy step and attack, over 29304 enemy turns. 1998 runs reached a run end: 195 won on the Rooftop, 842 in the Lobby, 961 lost. The other 2 stopped at the limit of 400 choices. Half of the seeds had raised HP and magazines so that runs lasted.
- After the switch, the old and the new scene were compared over 500 seeds by what they had drawn at every moment something changed. They matched. At each moment of the enemy turn a tap on an enemy, a tile, outside the map, a weapon, Reload or Confirm was sent, and then End Turn: both scenes answered the same, and no tap changed the run state. The comparisons were not kept.
- Emulated check, not the manual one: the production build ran in Chromium at 1280x800 with a mouse and at 390x664 with touch, on edited run states. The same enemy turn, with two melee aliens and a ranged one near, took 1230 and 1255 ms, against 1244 and 1257 ms in the old build, with the same steps in the same order. Inspecting an enemy and a tile meanwhile, a stunned alien, the Rooftop win and a loss gave the expected states and drawings, with no console errors. How it looks and feels, and Safari itself, were not checked.
- As before, a turn lost to stun takes no time on screen. If every enemy is stunned, the next player turn starts at once and the grey is gone.

**2026-12-27, after the code review of the whole spec:** play is unchanged.

- `choiceAfterConsequence` in `src/ui/player-choice.ts` now decides what is selected and staged when the player turn ends or starts. The scene and the whole-run test both use it. ADR-0013 has an amendment: inspecting is allowed only while the enemy turn plays.
- The 2000-seed and 500-seed comparisons were run again and matched. A short emulated check in Chromium at both sizes, with no console errors, covered inspecting while an enemy walks, a staged move dropped by End Turn, the flashbang hint cleared by End Turn, and a loss.

**2026-12-27, manual check:** the maintainer did it on desktop and iPhone Safari portrait and found no issue.
