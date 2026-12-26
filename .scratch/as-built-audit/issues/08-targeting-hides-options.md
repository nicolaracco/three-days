# 08: Marks, taps and hints go stale

**Status:** resolved
**Blocked by:** None

**What to build:** what the map and panel show always matches the current state, and a tap outside the map cancels a staged action.

Found by reading the code:

- Hit-chance marks stay on screen during the enemy turn, and the Vigilant overlay goes stale while ranged aliens move.
- A tap outside the map does not cancel a staged action (spec 0002).
- The wasted-flashbang hint stays up when the selection changes (spec 0010). If the protagonist reaches an exit within its 1.5 seconds, it also covers the objective at the start of Day 2, because the restart drops the timer that clears it.

- [x] Hit-chance marks clear when the player turn ends, and the Vigilant overlay follows moving enemies.
- [x] A tap outside the map cancels the staged action, and changing selection clears the hint.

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

## Comments

**2026-12-26:** Fixed in `RunScene`.

- Marks clear when the player ends the turn and return with the next player turn. The Vigilant overlay is redrawn on every enemy step.
- A tap in the map area but outside the map drops what is staged and selects the protagonist, as ADR-0008 says. Taps on the HUD, or on the panel outside its buttons, still do nothing (ADR-0011). Where the map fills the whole area there is nothing outside it to tap; tapping the protagonist cancels there.
- A tile or enemy inspected during the enemy turn is redrawn on every enemy step, so its move cost stays right.
- Any new selection clears the flashbang hint, so it can no longer reach Day 2.
- Also found: an untouched hint sometimes never cleared, in 1 of 10 tries. Its timer could fire just before the deadline it compared itself with. The timer alone now decides, and the hint cleared in 30 of 30 tries.

Checked in Chromium at 360x640 by a script that failed before the fix: marks and overlay sampled through an enemy turn, an outside tap with a move, attack, medkit and flashbang staged, and the hint followed by a tile tap and by the exit to Day 2. Scene code has no automated tests (ADR-0009).

Left for a human, on desktop and iPhone Safari portrait on the preview URL, then set this to `resolved`:

- [x] End a turn with enemies marked. The marks go, and come back on your turn.
- [x] As Vigilant, the red overlay moves with a ranged alien.
- [x] On Day 2, stage a move and tap above the map. The stage is dropped.
- [x] Waste a flashbang, then tap a tile. The hint is replaced at once.

**2026-12-26:** The maintainer tested it and reported no issues. Taps on the HUD and on the panel outside its buttons keep doing nothing: a tap on a wall or on floor out of reach also drops the stage, so there is somewhere to cancel even when the map fills its area.
