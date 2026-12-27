# Spec 0019: Weapon in hand and a permanent action area

**Status:** Done
**Related ADRs:** ADR-0004, ADR-0008, ADR-0009, ADR-0011, ADR-0012
**Origin:** Designed with the maintainer on 2026-12-25, starting from [ticket 08](../../.scratch/as-built-audit/issues/08-targeting-hides-options.md). The layout was chosen from a prototype tried on a phone.

## Problem Statement

The player cannot see all their options, and some they cannot reach at all.

- The map marks enemies for the pistol only. When the pistol cannot fire, an alien that melee could hit is not marked. An adjacent alien reads "probable" although melee is "certain".
- Hit chance is a word up to 67 px wide on a 32 px tile, so the words of neighbouring aliens run into each other.
- The panel offers at most two actions. With reload, medkit and flashbang all available, the flashbang has no button. Unavailable actions vanish without saying why.
- Attacking takes three taps: select the enemy, choose the attack, confirm.
- Panel text runs under the buttons.

## Solution

The protagonist has one **weapon in hand**. The map marks every enemy that weapon can hit, with its hit chance as a row of four pips. Switching weapons is free.

The bottom of the inspection panel becomes a permanent action area. One row holds the weapons. The row below holds Reload, Medkit, Flashbang and Confirm. Every action stays in the same place, dimmed when it cannot be used, and says why when tapped. One line above the buttons describes the selection.

Tapping an enemy stages the attack. Tapping it again, or Confirm, carries it out.

## User Stories

### Weapon in hand

1. As a player, I want one weapon in hand at a time, so that I always know what a tap on an enemy will do.
2. As a player, I want to change weapon with one tap on its button, so that switching takes no planning.
3. As a player, I want switching to cost no AP and have no limit during my turn, so that I can compare hit chances freely.
4. As a player, I want to start a run with the pistol in hand, so that distant aliens are marked from the first turn.
5. As a player, I want my weapon in hand to stay the same between turns and into Day 2, so that I do not have to choose it again.
6. As a player, I want the game never to switch weapon for me, even when the pistol is empty, so that I never attack with something I did not choose.
7. As a player, I want to put a weapon in hand even when I cannot attack with it now, so that I can prepare for the next turn.
8. As a player, I want switching weapon to drop a staged attack, so that I cannot confirm an attack I set up with the other weapon.

### Marks on the map

9. As a player, I want every enemy my weapon in hand can hit now to be marked, so that I see all my targets at once.
10. As a player, I want the hit chance shown as four pips, filled for certain (4), probable (3), risky (2) or unlikely (1), so that I can compare targets at a glance.
11. As a player, I want the pips readable without relying on colour, so that colour blindness does not hide them.
12. As a player, I want the marks of neighbouring enemies not to overlap, so that I can read each one in a crowd.
13. As a player, I want adjacent enemies marked "certain" with melee in hand, so that I can see when melee is the safer attack.
14. As a player, I want no mark on an enemy I cannot attack, whether the cause is distance, line of sight, AP or rounds, so that a mark always means "you can attack this now".

### The action area

15. As a player, I want every weapon and action always in the same place, so that I can find it without looking.
16. As a player, I want each weapon's button to show its AP cost, and the pistol's to show its rounds, so that I know the price before I attack.
17. As a Marksman player, I want the pistol's button to show my reduced cost, so that I can see my trait working.
18. As a player, I want the weapon in hand clearly distinguished from the others, so that I never wonder which one it is.
19. As a player, I want the button of a weapon I am not holding to be highlighted when it has a target now, so that I notice when switching would help.
20. As a player, I want Reload to show its cost and my magazines, and items to show their cost and count, so that I know what I have left.
21. As a player, I want an action I cannot use to be dimmed instead of hidden, so that I know it exists.
22. As a player, I want a tap on a dimmed action to tell me why, so that I learn the rule without a tutorial.
23. As a player, I want a Vigilant protagonist's Medkit to say that the trait prevents healing, so that it does not look like a bug.
24. As a player, I want the action area dimmed and unresponsive during the enemy turn and animations, so that I know it is not my moment.

### Staging and confirming

25. As a player, I want the first tap on an enemy I can attack to select it and stage the attack, so that attacking takes two taps instead of three.
26. As a player, I want a second tap on that enemy to carry out the attack, so that I can act without moving my thumb to the panel.
27. As a player, I want a tap on an enemy I cannot attack to select it and stage nothing, so that I can still inspect it.
28. As a player, I want the first tap on Reload, Medkit or Flashbang to stage it and a second tap to carry it out, so that every action that costs AP works the same way.
29. As a player, I want Confirm always in the same place, and dimmed when nothing is staged, so that it is where I expect it.
30. As a player, I want to see which enemy, tile or button is staged, so that I know what Confirm will do.
31. As a player, I want staging something else to replace what was staged, so that changing my mind takes one tap.
32. As a player, I want an enemy that survives my attack to stay selected with nothing staged, so that attacking again is still a deliberate two taps.

### The detail line

33. As a player, I want an enemy's line to show its kind, its hit chance and its HP, so that I can judge the attack.
34. As a player, I want the reason instead of the hit chance when I cannot attack it, so that I know what to change.
35. As a player, I want the objective shown while the protagonist is selected, on both days, so that I know what I am trying to do.
36. As a Hypochondriac player, I want the line to say "Hypochondriac: -1 AP" on the turn I lose the AP, so that I understand why I have less.
37. As a player, I want the line to say what a staged item or reload will do, so that I can decide before confirming.
38. As a player, I want the line never to be cut off or covered, so that I can always read all of it.

### Testers

39. As a tester, I want the build tag on the trait picker and the run-end screen, so that I can still tell which build I played.

## Implementation Decisions

### State and rules

- The weapon in hand is part of the run state. The protagonist already has a weapon field that is always the improvised melee weapon; that field becomes the weapon in hand and starts as the pistol. Day 2 carries it over with the rest of the protagonist.
- A new rule puts a weapon in hand. It is a pure function that returns a new run state, or a refusal outside the player turn or after the run end. It spends nothing.
- The rules for attacking, reloading and using items do not change. That includes reload being offered only when the pistol is empty, which today lives in the scene and moves into the rules layer with the other conditions.
- Taking the Hypochondriac penalty is recorded in the run state for that turn only, so that the panel can explain it. The next turn and Day 2 clear it.
- A staged attack is one kind of staged action, made with the weapon in hand. The separate pistol kind goes away.

### What the panel and map show

- One new pure module in the rules layer decides everything the player is offered. From the run state, the selection and the staged action, it returns:
  - each weapon: its cost, rounds, whether it is in hand, and whether it has a target now;
  - Reload, Medkit and Flashbang: cost, count, whether it is staged, and the reason it is blocked, if any;
  - whether Confirm is available;
  - each enemy to mark, with its hit chance;
  - the detail line.
- The scene draws that result and sends taps back. It decides nothing itself (ADR-0004).
- When several reasons apply, the first in this order is shown:
  - Reload: no magazines, pistol still has rounds, not enough AP.
  - Medkit: Vigilant cannot heal, no medkits, HP is full, not enough AP.
  - Flashbang: no flashbangs, not enough AP.
  - An attack on the selected enemy: not enough AP, no rounds, not adjacent, no line of sight.
- The detail line, by what is selected or staged:

  | Case | Example |
  | --- | --- |
  | A dimmed action was tapped | `HP is full` |
  | Reload staged | `Reload · uses 1 magazine` |
  | Medkit staged | `Medkit · heals 2 HP` |
  | Flashbang staged | `Flashbang · stuns 2 adjacent` |
  | Enemy that can be attacked | `Ranged alien · probable · HP 3/3` |
  | Enemy that cannot | `Commander · no line of sight · HP 6/6` |
  | Protagonist, Day 1 | `You · Reach an exit` |
  | Protagonist, Day 2 | `You · Eliminate the commander`, `You · Survive 2/8 turns` |
  | Protagonist, penalty turn | `You · Hypochondriac: -1 AP` |
  | Item tile | `Item: Medkit · cost 3 AP` |
  | Exit tile | `Exit: Fire-escape · needs Athletic` |
  | Other tile | `Floor · cost 3 AP`, `Floor · out of range` |

- The reason for a dimmed action clears as soon as the player does something else.
- No line is longer than 41 characters. At 14 px, that is what the panel's width holds.
- The panel no longer shows an enemy's AP and position, a tile's coordinates, "Stunned", or the trait names. A stunned enemy is still grey on the map.

### Layout

- The panel and map area keep their size. From the top, the panel holds the detail line, the weapon row and the second row.
- Every button is 44 px tall. The weapons share the full width equally. The second row is four equal buttons.
- The weapon row must also work with three weapons, each at least 44 px wide, with the name above the cost. Nothing is built for the shotgun.
- Button positions come from the existing button layout module. The function that places today's one or two buttons is replaced.
- Pips sit on a dark strip along the foot of the enemy's tile, within its width. The coloured ring stays.
- When an enemy is directly above the protagonist, the protagonist's HP bar sits against the pips. All four pips must stay visible.
- The weapon in hand has its own fill and outline. A weapon with a target has an outline and a dot, so the signal does not depend on colour. A staged button has the same outline colour as a staged tile.
- The build tag leaves the panel. It appears on the trait picker and the run-end screen, still at 9 px (ADR-0008).

### ADR-0008 checklist

- **Always visible on the map:** the marks for the weapon in hand, and the move costs as today.
- **Panel:** the detail line for the selection, and all actions.
- **Targeting:** every enemy the weapon in hand can hit, all at once.
- **Stage, confirm, cancel:** first tap stages. A second tap on the same thing, or Confirm, carries it out. Staging or selecting something else, or switching weapon, drops it.

## Testing Decisions

- A good test gives the module a run state, a selection and a staged action, and checks what the player would be offered. It does not check how the scene draws it.
- **The main seam is the new module.** Every story about availability, reasons, marks, highlights and the detail line is tested there. Prior art: the tests for planning a move and for hit chance.
- Existing seams cover the rest:
  - Run state: the starting weapon, putting a weapon in hand and its refusals, carrying it into Day 2, and recording and clearing the penalty.
  - Button layout: both rows inside the panel, no overlap, every tap area at least 44x44, with two and with three weapons.
- A test runs through every combination of enemy kind, reason and hit chance, and every objective and tile kind, and checks that no line exceeds 41 characters.
- Scene code has no automated tests (ADR-0009). Manual play-test, on desktop and iPhone Safari portrait:
  - [x] Start a run. The pistol is in hand and every alien in line of sight is marked.
  - [x] Stand next to an alien with the pistol in hand. Melee is highlighted. Switch to it, and the alien shows four pips.
  - [x] Attack with two taps on the enemy, then with one tap and Confirm.
  - [x] Stage an attack, then switch weapon. Nothing is staged.
  - [x] Empty the pistol. No enemy is marked, the pistol stays in hand, and Reload can be used.
  - [x] Tap each action while it is dimmed. The line gives the reason.
  - [x] Hold Reload, a medkit and a flashbang at once, all usable. Each can be staged and confirmed.
  - [x] Four aliens in view on the rooftop, some side by side: every set of pips is readable at arm's length.
  - [x] An alien directly above the protagonist: all four pips are visible.
  - [x] Take damage as Hypochondriac. The next turn explains the lost AP.
  - [x] Reach Day 2 with melee in hand. It is still in hand.
  - [x] The build tag shows on the trait picker and at the run end, and not during a run.

## Out of Scope

- The shotgun, or any new weapon, item or trait.
- Any change to damage, hit chances, AP costs or when an action is allowed.
- [Ticket 08](../../.scratch/as-built-audit/issues/08-targeting-hides-options.md): marks and the Vigilant overlay going stale in the enemy turn, taps outside the map, and the flashbang hint.
- [Ticket 14](../../.scratch/as-built-audit/issues/14-panel-text-runs-under-buttons.md): hidden exit captions.
- The HUD. It still shows AP, rounds and magazines, which repeats part of the action area.
- Sound (GDD §12.4) and final art (ADR-0006).

## Further Notes

- The decision and its rejected alternatives are in ADR-0008's amendments of 2026-12-25.
- The prototype is on the local branch `prototype/action-bar`. It is a reference for the look and feel, not code to copy: it patches the scene at runtime and has no tests. The maintainer chose layout B, "Two rows", with pips, and reported no trouble with the second tap.
- Measured in the prototype at 14 px: `Commander · no line of sight · HP 6/6` ends at 320 of 360 px, and a 40-character line at 346.
- This changes behaviour described in specs [0008](0008-build-version-tag.md) (build tag), [0010](0010-items.md) (item buttons), [0013](0013-traits.md) (trait names on Day 2), [0015](0015-player-ranged-weapons.md) (hit-chance labels, no weapon switching) and [0018](0018-run-flow-and-panel-actions.md) (panel actions, stories 13 to 18). Each gets a dated note when this is built.
- Ticket 08 touches the same scene code. Doing it right after this spec avoids fixing marks that are about to be replaced.

## As-built notes (2026-12-25)

- Status: implemented, with every rule covered by unit tests. The flows were driven in Chromium at 360 by 640 px. The maintainer confirmed the manual play-test above on desktop and iPhone on 2026-12-26.
- Cases the spec leaves open:
  - A medkit's line gives the HP it will really restore, so it says `heals 1 HP` at 5 of 6 HP.
  - The fire escape's line says `needs Athletic` only to a protagonist without it. Otherwise an exit shows its move cost, or `out of range`.
  - A wall's line is `Wall`.
  - Weapon buttons are not dimmed when the weapon cannot attack, because it can still be put in hand (story 7).
  - A tap on a dimmed action explains it and keeps what was staged.
  - Confirm is red while an attack is staged, as the old Confirm Attack button was.
- Left to [ticket 08](../../.scratch/as-built-audit/issues/08-targeting-hides-options.md), as agreed: marks stay on the map during the enemy turn. A tap on the panel now clears the flashbang hint, but a tap on the map does not. Both were fixed on 2026-12-26.
- Objective: moved from the protagonist's detail line to the HUD on 2026-12-26, and the line lists the traits instead: [spec 0020](0020-objective-in-the-hud.md).
- Early reloads: since 2026-12-27, Reload is available whenever the pistol is not full. "Pistol is full" replaces "pistol still has rounds", and the staged line says how many rounds will be lost: [spec 0021](0021-rules-out-of-the-scene.md).
