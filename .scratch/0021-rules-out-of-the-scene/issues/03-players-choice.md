# 03: The player's choice, decided outside the scene

**Status:** ready-for-agent
**Blocked by:** 01, and [ticket 18](../../as-built-audit/issues/18-move-interface-out-of-run-scene.md) of the as-built audit, which edits the same scene

**What to build:** selecting, staging, confirming and cancelling work as today, but a module free of Phaser decides them, with tests. The scene passes on taps and still carries out actions as it does now.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 2, stories 17 to 27.

- [ ] The module holds the selection, the staged action and the refusal being explained, outside the run state.
- [ ] Given the run state, the current choice and a tap on a tile, outside the map, on a weapon, on an action button or on Confirm, it returns the new choice and any action to carry out or weapon to put in hand.
- [ ] It decides what is selected and staged after an action and at the start and end of the player turn, as in the spec's table.
- [ ] A test covers each of stories 17 to 27, by sending taps.
- [ ] In the enemy turn, a tap selects but never stages, and an inspected enemy or tile still shows its hit chance, reason or move cost.
- [ ] The scene keeps the HUD and panel band check, the decision to ignore taps while something animates, and the timer of the flashbang hint. It decides nothing else about a tap.
- [ ] Typecheck, lint and tests pass.
- [ ] Manual check on desktop and iPhone Safari portrait: stage and confirm a move, an attack, a reload and an item; restage; cancel by tapping outside the map; switch weapon with an attack staged; tap a dimmed action; select an enemy and a tile during the enemy turn.
