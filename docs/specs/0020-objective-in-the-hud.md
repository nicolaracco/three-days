# Spec 0020: The objective in the HUD

**Status:** Done
**Related ADRs:** ADR-0004, ADR-0008, ADR-0009, ADR-0011
**Origin:** The maintainer's decision of 2026-12-26, after [spec 0019](0019-weapon-in-hand-and-action-area.md). It settles "Objective, day and weapon" in [ticket 10](../../.scratch/as-built-audit/issues/10-gdd-vs-game-decisions.md).

## Problem Statement

GDD §12.2 says the player always sees the current objective and the day number. Neither is true.

- The objective shares the panel's detail line. Selecting an enemy or a tile, staging an item, tapping a dimmed action or losing AP as a Hypochondriac hides it.
- The HUD labels Day 2, but never Day 1.

## Solution

The top row of the HUD shows the day, the turn and the objective, on both days and in both sides' turns. Nothing replaces it.

The row has room because the words "Your turn" leave it. The End Turn button says whose turn it is instead: `End Turn` in the player's turn, `Enemy` in the enemy's.

## User Stories

1. As a player, I want the objective on screen whatever I select, stage or tap, so that I never have to look for it.
2. As a player on Day 1, I want the HUD to tell me to reach an exit, so that I know what to do without a tutorial.
3. As a player in the Lobby, I want the HUD to tell me to kill the commander, so that I know which alien matters.
4. As a player on the Rooftop, I want the HUD to count the turns survived, so that I can plan how long to hold.
5. As a player, I want the objective to stay visible during the enemy turn, so that the HUD does not jump.
6. As a player, I want the day and turn beside the objective on both days, so that I know where I am in the run.
7. As a player, I want the End Turn button to show that the enemy is acting, so that I know why my taps do nothing.
8. As a player, I want the panel to show my traits when the protagonist is selected, so that the line does not repeat the HUD.
9. As a Hypochondriac player, I want the panel to still explain the lost AP on the turn I lose it, now without hiding the objective.
10. As a player on a phone, I want all of this at 14 px or more and not cut off, so that I can read it at arm's length.

## Implementation Decisions

### HUD

- The HUD stays 44 px tall, so the map area and the camera do not change.
- Top row, left of the End Turn button:

  | Where | Text |
  | --- | --- |
  | Day 1 | `D1 T3 Reach an exit` |
  | Day 2, Lobby | `D2 T12 Kill the commander` |
  | Day 2, Rooftop | `D2 T3 Survive 3/8 turns` |

- The day and turn are dimmer than the objective, so that the objective stands out.
- The row holds 30 characters at 14 px before it reaches the button. The longest text above has 25.
- "Kill the commander" replaces "Eliminate the commander". It is shorter and is the glossary's wording.
- The Rooftop count behaves as today: it follows the turn number and stops at 8/8.
- The second row (HP, AP, rounds and magazines) does not change.
- The End Turn button keeps its size, place and tap area. In the enemy turn it is dimmed as today, and reads `Enemy` in the colour the turn label uses now.

### Panel

- With the protagonist selected, the detail line lists the traits: `You · Vigilant, Marksman`. With no traits it is `You`.
- On the penalty turn it is `You · Hypochondriac: -1 AP`, as today.
- Every other line is unchanged. The 41-character limit still applies.

### Code

- The player options module returns the objective as its own field, separate from the detail line. The scene draws it and decides nothing (ADR-0004).
- The new text is in screen space (ADR-0011).

### ADR-0008 checklist

- **Always visible on the map:** no change.
- **Panel:** traits replace the objective on the protagonist's line.
- **Targeting, staging, confirming, cancelling:** no change.

## Testing Decisions

- The seam is the player options module, as in spec 0019. A test gives it a run state and a view, and checks the text.
- Tests cover:
  - The objective on Day 1, in the Lobby and on the Rooftop, including the count stopping at 8/8.
  - The objective is the same for every selection, staged action and refused action, on the penalty turn, and in the enemy turn.
  - The protagonist's line with two traits, with none, and on the penalty turn.
  - No objective is longer than 23 characters, which leaves room for the day and a two-digit turn.
  - The existing 41-character check includes every pair of traits.
- Scene code has no automated tests (ADR-0009). Manual play-test, on desktop and iPhone Safari portrait:
  - [x] Day 1 shows `D1`, the turn and "Reach an exit" from the first moment.
  - [x] Select an enemy, a tile and an exit, stage an item and tap a dimmed action. The objective stays.
  - [x] End the turn. The button reads `Enemy`, then `End Turn` again, and the objective never disappears.
  - [x] In the Lobby and on the Rooftop, the objective is right and does not touch the End Turn button.
  - [x] The Rooftop count goes up each turn.
  - [x] Select the protagonist. The panel lists both traits.
  - [x] Take damage as Hypochondriac. The next turn shows the penalty and the objective together.

## Out of Scope

- A marker on the commander or on exits.
- Any change to what wins a run, or to the run-end screen.
- The rounds and magazines shown in both the HUD and the panel.
- [Ticket 08](../../.scratch/as-built-audit/issues/08-targeting-hides-options.md). A stale flashbang hint can still cover the detail line, but no longer the objective.

## Further Notes

- Rejected: a third HUD row. It would take 18 px from the map. Maps 15 rows tall now fit exactly and would start to scroll: 1,179 of 5,000 generated Day 1 maps, or 24%.
- Rejected: leaving the turn label where it is. That leaves room for about 11 characters.
- Text widths are calculated at 8.43 px per character. They have not been checked on a phone.
- When built, spec 0019 gets a dated note, and the item in ticket 10 is ticked.

## As-built notes (2026-12-26)

- Status: implemented, with the rules covered by unit tests. The flows were driven in Chromium at 360 by 640 px. The maintainer confirmed the manual play-test above on desktop and iPhone on 2026-12-26.
- Measured in Chromium: the longest text, `D2 T12 Kill the commander`, ends at 220 px. The End Turn button starts at 264.
