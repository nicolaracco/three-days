# 03: The player's choice, decided outside the scene

**Status:** resolved
**Blocked by:** 01, and [ticket 18](../../as-built-audit/issues/18-move-interface-out-of-run-scene.md) of the as-built audit, which edits the same scene

**What to build:** selecting, staging, confirming and cancelling work as today, but a module free of Phaser decides them, with tests. The scene passes on taps and still carries out actions as it does now.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 2, stories 17 to 27.

- [x] The module holds the selection, the staged action and the refusal being explained, outside the run state.
- [x] Given the run state, the current choice and a tap on a tile, outside the map, on a weapon, on an action button or on Confirm, it returns the new choice and any action to carry out or weapon to put in hand.
- [x] It decides what is selected and staged after an action and at the start and end of the player turn, as in the spec's table.
- [x] A test covers each of stories 17 to 27, by sending taps.
- [x] In the enemy turn, a tap selects but never stages, and an inspected enemy or tile still shows its hit chance, reason or move cost.
- [x] The scene keeps the HUD and panel band check, the decision to ignore taps while something animates, and the timer of the flashbang hint. It decides nothing else about a tap.
- [x] Typecheck, lint and tests pass.
- [x] Manual check on desktop and iPhone Safari portrait: stage and confirm a move, an attack, a reload and an item; restage; cancel by tapping outside the map; switch weapon with an attack staged; tap a dimmed action; select an enemy and a tile during the enemy turn.

## Comments

**2026-12-27:** Built. The manual check is still to do.

- `src/ui/player-choice.ts` decides it all: `tapResult` for a tap, `choiceAfterAction` for what stays selected after an action, and `DEFAULT_CHOICE` for the start and end of the player turn. The scene keeps the current choice, passes taps in and carries out what comes back. `PlayerView` is now `PlayerChoice`.
- Tests send taps for each of stories 17 to 27, and check that no tap does anything once the protagonist is dead or the run has ended.
- One difference from before: tapping Confirm with nothing staged now clears a reason or hint on the panel, as story 24 says. Before, it stayed.
- Emulated check, not the manual one: the production build ran in Chromium at 1280x800 with a mouse and at 390x664 with touch. The run state was edited to put an alien in reach and to refill AP and items. Every scenario of the manual check gave the expected panel line, selection, stage and run state. So did a kill, a wasted flashbang and a tap while walking. The only console error was the missing `favicon.ico`. How it looks and feels, and Safari itself, were not checked.

**2026-12-27, manual check:** the maintainer did it on desktop and iPhone Safari portrait and found no issue.
