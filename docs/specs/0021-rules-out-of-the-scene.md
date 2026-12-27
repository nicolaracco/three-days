# Spec 0021: Rules out of the scene

**Status:** In progress
**Related ADRs:** ADR-0004, ADR-0008, ADR-0009, ADR-0012, ADR-0013
**Blocked by:** [ticket 17](../../.scratch/as-built-audit/issues/17-one-way-source-folders.md). Best built after [ticket 18](../../.scratch/as-built-audit/issues/18-move-interface-out-of-run-scene.md), which edits the same scene.
**Origin:** The architecture review of 2026-12-26 and the decisions the maintainer made on it.

## Problem Statement

The scene that draws the run still decides things that belong to the rules, and scene code has no automated tests (ADR-0009). Bugs there are found by playing or by reading the code. Tickets 04, 05, 06 and 08 were all of this kind.

- **What follows an action.** The order pickup, then exit, then run end exists only in the scene. So does the order in which enemies act; the tests run a second copy of that loop.
- **Whose turn it is.** Only changing the weapon in hand is refused during the enemy turn. Moving, attacking, reloading and using items rely on the scene.
- **What a tap does.** "The first tap stages, the second confirms" has no test.
- **When an action is allowed.** The panel and the rules each check reloads and items, and the two copies differ.
- **What entering a map does.** Trait effects that apply on each map are written once for Day 1 and again for Day 2.

The player also cannot reload a pistol that still has rounds, although the rule allows it.

## Solution

The rules take an action, or the end of the player turn, and return every consequence in order. The scene plays them back. A separate module, also free of Phaser, decides what each tap selects, stages or confirms.

The game plays as before, with one change: the player can reload whenever the pistol is not full. Rounds still in the pistol are lost, and the panel says how many before the player confirms.

## User Stories

### Reloading early

1. As a player, I want to reload when the pistol is not full, so that I can prepare before a fight.
2. As a player, I want the staged reload to say how many rounds I will lose, so that I can decide before confirming.
3. As a player with an empty pistol, I want the staged reload to read as it does today, so that I am not warned about nothing.
4. As a player with a full pistol, I want Reload dimmed and "Pistol is full" when I tap it, so that I know why.
5. As a player, I want an early reload to cost the same AP and one magazine, so that there is one rule to learn.

### Actions and their consequences

6. As a player, I want a move to collect the item on its last tile, and only there, so that pickups work as today.
7. As a player, I want a move that ends on an exit to collect any item there first, so that I keep it on Day 2.
8. As a player, I want a move that only crosses an exit to continue, so that I leave Day 1 only when I choose to.
9. As a player, I want to see each tile of a move with its position and AP, so that the walk reads as it does today.
10. As a player, I want the run to be won as soon as the commander's death has been shown, so that the win follows the blow.
11. As a player on the Rooftop, I want the win when the last turn to survive has ended, so that the count is honest.
12. As a player, I want enemies to stop acting once the protagonist is dead, so that nothing happens after the end.
13. As a player, I want a stunned enemy to lose exactly one enemy turn, so that a flashbang is worth its AP.
14. As a player, I want to see each enemy step and shot in order, so that I can follow the enemy turn.
15. As a player, I want no action to work during the enemy turn or after the run end, so that a stray tap costs nothing.
16. As a player, I want a refused action to spend nothing, so that a mistake is free.

### Choosing

17. As a player, I want the first tap on a target to stage it and the second to confirm, so that nothing happens by accident.
18. As a player, I want a tap on another valid target to stage that one instead, so that I can change my mind.
19. As a player, I want a tap on something I cannot act on to select it and drop what was staged, so that I can cancel.
20. As a player, I want a tap outside the map to select the protagonist and drop what was staged, so that cancelling is easy.
21. As a player, I want changing weapon to drop a staged action, so that I never attack with the wrong one.
22. As a player, I want a tap on the weapon already in hand to keep what is staged, so that it is harmless.
23. As a player, I want a tap on a dimmed action to say why, and to keep what is staged, so that asking is free.
24. As a player, I want the reason to clear on my next tap, so that the panel answers the latest one.
25. As a player, I want an enemy that survives my attack to stay selected with nothing staged, so that I can judge the next one.
26. As a player, I want the protagonist selected after a move, a kill and at the start of each turn, so that I start from my own options.
27. As a player, I want to select enemies and tiles during the enemy turn, and still read hit chances and move costs, so that I can plan.
28. As a player, I want what I am inspecting to match the step on screen, so that the panel never runs ahead of the map.

### Entering a map

29. As an Athletic player, I want extra AP on the first turn of both maps, so that the trait works on both days.
30. As a Resourceful player, I want the extra medkit on the start tile of both maps, so that the trait works on both days.
31. As a Hypochondriac player, I want the penalty to be possible once on each map, so that Day 2 starts clean.
32. As a player, I want HP, inventory, rounds, magazines and the weapon in hand to carry into Day 2, so that Day 1 matters.

### Building on it

33. As a developer, I want a test to play a whole run without Phaser, so that rules are checked in the order players meet them.
34. As a developer, I want each condition written once, so that the panel cannot offer what the rules refuse.
35. As a developer, I want the consequences to say who did what, so that sounds and the cause of death can use them later.

## Implementation Decisions

Four parts, built in this order. Each leaves the game playable and can be its own ticket.

### 1. When an action is allowed

- For each action, one check in the rules says that it is allowed and what it costs, or gives one reason why not. Carrying out the action uses the same check. Moves already work this way.
- When several reasons apply, the first in this order is given. It is the order players see today:
  - Reload: no magazines, pistol is full, not enough AP.
  - Medkit: Vigilant, no medkits, HP is full, not enough AP.
  - Flashbang: no flashbangs, not enough AP.
  - Attacks and moves: unchanged.
- The player options module turns a reason into words and checks nothing itself. "Pistol is full" replaces "Pistol still has rounds".
- The staged reload reads `Reload · uses 1 magazine, loses 4 rounds`, or `loses 1 round` for one. With an empty pistol it stays `Reload · uses 1 magazine`. The longest form is 40 characters, within the limit of 41.
- **Whose turn it is and whether the run has ended are checked separately, before these conditions,** when an action is carried out. If they were part of the conditions, inspecting an enemy or a tile during the enemy turn would lose its hit chance or move cost.

### 2. The player's choice

- A new module in the interface layer, free of Phaser, holds the selection, the staged action and the refusal being explained. None of it is part of the run state.
- It takes the run state, the current choice and what was tapped: a tile, a place outside the map, a weapon, an action button or Confirm. It returns the new choice and, when the tap calls for one, an action to carry out or a weapon to put in hand.
- It also decides what is selected and staged after an action, and at the start and end of the player turn:

  | After | Selected | Staged |
  | --- | --- | --- |
  | A move, a kill, the player turn ending or starting | The protagonist | Nothing |
  | An attack the enemy survives | That enemy | Nothing |
  | A reload or an item | Unchanged | Nothing |

- The scene still rejects taps on the HUD and panel bands before converting coordinates (ADR-0011), and still decides whether taps are accepted while something animates.
- The scene keeps the timer of the "No enemies in range" hint. The rules tell it that the flashbang stunned nobody.

### 3. Consequences

- One entry point in the rules carries out an action, and one ends the player turn. Each returns a refusal, or the ordered consequences of ADR-0013, each with the run state right after it.
- An action is refused during the enemy turn with the reason the weapon change already gives, and after the run end with the reason used today. A move to the protagonist's own tile is refused.
- The consequences cover:
  - each tile of a move, by the protagonist or an enemy;
  - an attack: attacker, target, weapon, hit or miss, damage, and whether it killed;
  - a pickup, a reload, a medkit used, and a flashbang used with how many enemies it stunned;
  - an enemy losing its turn to stun;
  - the enemy turn starting and the player turn starting;
  - an exit reached, whose state is already on Day 2;
  - the run end.
- An enemy that does nothing adds no consequence.
- Order after a move: the tiles, the pickup, the exit. The run end is checked after every attack and at the start of each player turn. Nothing follows an exit or the run end.
- Ending the player turn returns the whole enemy turn and the start of the next player turn. Combat rolls are drawn in the same order as today, so a seed and the same choices give the same run.
- The scene adopts each consequence's state as it plays it, then animates it with today's timings. Taps that would act are ignored until the last one has played. During the enemy turn taps may still select; during the player's own animation they do nothing, as today.
- On an exit, the scene restarts with the Day 2 state, as today.
- The functions for moving, attacking, picking up, entering Day 2 and checking the run end stay as internal parts, and the scene stops calling them. The headless enemy-turn loop is deleted.

### 4. Entering a map

- One internal function puts the protagonist on a map: start tile, AP, items on the map, turn count, and the trait effects that apply on each map. Starting a run and reaching an exit both use it.
- What happens once per run stays with starting a run: HP, starting inventory, rounds, magazines and the weapon in hand.

### ADR-0008 checklist

- **Always visible on the map:** no change.
- **Panel:** Reload is available whenever the pistol is not full, and its staged line warns about lost rounds.
- **Targeting:** no change.
- **Stage, confirm, cancel:** no change, now under test.

## Testing Decisions

- A good test acts as the player does: it gives a run state and an action or a tap, and checks what comes back. It does not check which internal functions ran.
- **Two new seams, both free of Phaser:**
  1. **Carrying out an action or ending the turn.** Tests check the consequences, their order and their states: stories 5 to 16 and 29 to 32.
  2. **The player's choice.** Tests send taps and check the choice and the action that comes out: stories 17 to 27.
- **One existing seam:** the player options module covers the panel's words, stories 1 to 4 and 27, as in specs 0019 and 0020.
- One test joins all three and plays a run from Day 1 to a run end, using only taps and End Turn.
- Tests to include:
  - Each action is refused in the enemy turn and after the run end, and the state is unchanged.
  - For every action, the panel shows it as available exactly when carrying it out in the player turn succeeds. This replaces the test that compares the two reload checks.
  - A move that ends on an exit with an item on it.
  - The protagonist dies while other enemies still have AP.
  - An enemy inspected during the enemy turn still shows its hit chance or reason, and a tile its move cost.
  - Every reload line fits in 41 characters.
- The tests of the internal functions stay. Those of the deleted enemy-turn loop move to the first seam. Tests that expect a reload to be blocked while rounds remain change with the rule.
- Before the scene switches over, a set of seeds is played with the old and the new code using the same choices, and the final states must match. The comparison is not kept.
- Scene code has no automated tests (ADR-0009). Manual play-test, on desktop and iPhone Safari portrait:
  - [ ] Fire twice, then stage a reload. The line says 4 rounds will be lost, the ones still in the pistol. (Corrected 2026-12-27: this said 2.) Confirm: the pistol is full and one magazine is gone.
  - [ ] With a full pistol, tap Reload. The line says "Pistol is full".
  - [ ] Walk several tiles onto an item. The walk, the AP count and the pickup look as before.
  - [ ] Hit, miss and kill an enemy. The flash, the MISS label and the disappearance look as before.
  - [ ] End a turn with a melee and a ranged alien near. Their steps and shots play one at a time, at the same pace.
  - [ ] During the enemy turn, tap an enemy and a tile. The panel follows the step on screen. Tapping an action does nothing.
  - [ ] Stun an alien. It is grey for one enemy turn, then acts.
  - [ ] Waste a flashbang. The hint appears and clears.
  - [ ] Reach Day 2 through each exit, win in the Lobby and on the Rooftop, and lose once.

## Out of Scope

- Going around a closed trait gate, and one shared search for paths. They belong to the spec for map questions and search. Until then a move across the gate is refused, as today.
- The Vigilant overlay's calculation, which moves with that same spec.
- Which refreshes the scene runs when it draws the map. To be looked at again once ticket 18 is built.
- [Ticket 20](../../.scratch/as-built-audit/issues/20-commander-hp-and-two-traits.md): the commander's HP setting and the two-trait rule.
- Sounds, the cause of death, the New Run button and the Day 2 transition text. They can use the consequences later, each under its own spec.
- Any other change to AP costs, damage, hit chances, timings or layout.

## Further Notes

- Reloading early changes specs [0015](0015-player-ranged-weapons.md), [0018](0018-run-flow-and-panel-actions.md) and [0019](0019-weapon-in-hand-and-action-area.md), which offer Reload only with an empty pistol. Each gets a dated note when this is built.
- ADR-0013 says "not built yet". That changes when part 3 is built, and so does the file index in `CLAUDE.md`.
- Rejected: keeping the rounds left in the pistol. A magazine would no longer be one full load, and reloading early would cost nothing but AP.
