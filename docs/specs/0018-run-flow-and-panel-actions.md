# Spec 0018: Run flow and panel actions

**Status:** In progress
**Related ADRs:** ADR-0003, ADR-0007, ADR-0008, ADR-0009
**Origin:** Reconstructed from code on 2026-12-25 (commits `9b02f79`, `7b6d196`, `15852bd`, `f3274a0`, `f077aad`)

## Problem Statement

Several features each added a piece of the path into a run and of the panel's buttons. No spec described the result as a whole: how a run starts and restarts, what stays selected after an action, and which actions appear when there are more than the panel can hold.

## Solution

The game opens on the trait picker and starts a run from there. Refreshing the page starts over. During a run, the inspection panel offers at most two actions for the current selection, in a fixed order.

## User Stories

### Starting and restarting

1. As a player, I want the game to open on the trait picker, so that I reach my first choice immediately.
2. As a player, I want to start only once two traits are picked, so that I cannot begin with an incomplete protagonist.
3. As a player, I want a third trait tap to be ignored, so that my existing picks are never replaced without my say.
4. As a player, I want to deselect a trait by tapping it again, so that I can change my mind.
5. As a player, I want each new run to have a new map, so that runs differ.
6. As a player, I want the run end to tell me how to play again, so that I know what to do next.
7. As a player, I want a refresh to return me to the trait picker, so that every run starts with a fresh choice.

### Selection

8. As a player, I want the protagonist selected at the start of each of my turns, so that I see my own options first.
9. As a player, I want the protagonist selected after I move or end my turn, so that the panel shows my new situation.
10. As a player, I want an enemy that survives my attack to stay selected, so that I can attack again without finding it again.
11. As a player, I want selection to return to the protagonist when my target dies, so that the panel does not describe something that is gone.
12. As a player, I want to inspect enemies and tiles during the enemy turn, so that I can use the wait.

### Panel actions

13. As a player, I want melee and pistol offered side by side when both are possible, so that I can choose between them.
14. As a player, I want only the attacks I can carry out to be offered, so that a button never leads nowhere.
15. As a player, I want reload offered first when the pistol is empty, so that I can get back to shooting.
16. As a player, I want a medkit offered only when I can use one and am hurt, so that I do not waste it.
17. As a player, I want a staged action to show a single confirm button, so that the next step is clear.
18. As a player, I want button labels to name the action and, where they fit, its AP cost, so that I can read them at a glance.

## Implementation Decisions

- The game goes from boot to the trait picker to the run. There is no menu screen.
- The run seed is the clock time at which the run starts. It is stored with the run and not shown to the player.
- Moving from Day 1 to Day 2 restarts the run scene with the carried-over run state. It does not return to the trait picker.
- Buttons appear only during the player turn. A staged action replaces all other buttons with its confirm button.
- With an enemy selected, the panel offers melee when adjacent and pistol when there is line of sight, each only if it can be paid for.
- With the protagonist selected, the order is reload, medkit, flashbang, and only the first two that are available are shown. Reload is offered only when the pistol is empty and a magazine is left. A medkit is offered only below full HP and never to a Vigilant protagonist.
- One button uses the full slot. Two buttons split it.
- Hit chance is shown beside the enemy on the map, not on the button. Commit `f077aad` removed it from the labels because it did not fit.

## Testing Decisions

- The rules behind the buttons (whether an action is allowed, what it costs, what it changes) are tested through the pure rule functions. The scene's choice of buttons and selection has no automated tests.
- Manual play-test, on desktop and iPhone Safari portrait:
  - Open the page, pick two traits, tap a third, then start. The third tap changes nothing.
  - Attack an enemy that survives, then attack again without reselecting it.
  - Empty the pistol while hurt and carrying a medkit and a flashbang. Reload and medkit appear.
  - Reach a run end and refresh. The trait picker opens.
  - Check that every label fits inside its button, with one and with two buttons showing.

## Out of Scope

- A menu, settings or a restart button inside the game.
- Showing the seed or entering one.
- Scrolling or paging through more than two actions.

## Further Notes

- Status evidence: no manual check of this combined behaviour is recorded.
- When reload and medkit are both available, flashbang cannot be reached until one of them is no longer offered: [ticket 08](../../.scratch/as-built-audit/issues/08-targeting-hides-options.md).
- Until 2026-12-25, two buttons shared the width of one, and long labels in the first slot did not fit. Two buttons now stack, one above the other, instead of splitting the slot, and every label fits (measured in Chromium): [ticket 07](../../.scratch/as-built-audit/issues/07-touch-targets-too-small.md).
- Until 2026-12-25, map taps were not locked after a win: [ticket 04](../../.scratch/as-built-audit/issues/04-input-not-locked-after-win.md), now fixed.
- The GDD describes a New Run button. Whether to add one is a human decision: [ticket 10](../../.scratch/as-built-audit/issues/10-gdd-vs-game-decisions.md). Decided on 2026-12-26, not built yet: add one that returns to trait selection.
- This supersedes the menu step described in [spec 0013](0013-traits.md). The menu had already been removed in commit `9b02f79`.
- Panel actions (stories 13 to 18) were superseded on 2026-12-25 by [spec 0019](0019-weapon-in-hand-and-action-area.md): every action has a permanent button, and the first tap on an enemy stages the attack.
- Since 2026-12-27, Reload is available whenever the pistol is not full, not only when it is empty. Rounds still in the pistol are lost: [spec 0021](0021-rules-out-of-the-scene.md).
