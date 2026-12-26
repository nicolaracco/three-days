# 08: Marks, taps and hints go stale

**Status:** needs-triage
**Blocked by:** None

**What to build:** what the map and panel show always matches the current state, and a tap outside the map cancels a staged action.

Found by reading the code:

- Hit-chance marks stay on screen during the enemy turn, and the Vigilant overlay goes stale while ranged aliens move.
- A tap outside the map does not cancel a staged action (spec 0002).
- The wasted-flashbang hint stays up when the selection changes (spec 0010). If the protagonist reaches an exit within its 1.5 seconds, it also covers the objective at the start of Day 2, because the restart drops the timer that clears it.

- [ ] Hit-chance marks clear when the player turn ends, and the Vigilant overlay follows moving enemies.
- [ ] A tap outside the map cancels the staged action, and changing selection clears the hint.

## Moved to spec 0019

Decided with the maintainer on 2026-12-25. The full behaviour is in [spec 0019](../../../docs/specs/0019-weapon-in-hand-and-action-area.md); ADR-0008's amendments record the decision and why.

The protagonist has one weapon in hand and the panel has a permanent action area. That replaces the earlier plan to show both attacks per enemy. It covers these findings from this ticket:

- Hit-chance marks show the pistol tier but no AP cost.
- They disappear when the pistol cannot fire, so melee targets go unmarked.
- An adjacent enemy is rated for the pistol only, so melee's "certain" never appears.
- With reload, medkit and flashbang all available, flashbang gets no button.
- Hit-chance labels of enemies on neighbouring tiles in the same row overlap: a label is up to 67 px wide and a tile is 32.
- A single item button shows no count.

And these from ticket 14:

- With any protagonist button showing, "Medkits: 1 · Flashbangs: 1" loses the flashbang count behind it.
- On Day 2 the HP and AP line also lists the traits, and runs under the button or off the screen.
- "Stuns adjacent aliens for 1 turn" is long enough to reach Confirm Move. (Calculated, not seen.)
- "HP 3/3 · AP 3/3 · Stunned" reaches the buttons by a few pixels. (Calculated.)
