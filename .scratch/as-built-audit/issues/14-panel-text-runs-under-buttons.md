# 14: Panel text runs under the action buttons, and some exit captions are hidden

**Status:** needs-triage
**Blocked by:** None

**What to build:** every line in the inspection panel can be read in full while buttons are showing, and every exit caption on screen is visible.

Found while checking ticket 07. All of this was there before it, but its larger text made captions overlap more often.

- With any protagonist button showing, "Medkits: 1 · Flashbangs: 1" loses the flashbang count behind it.
- On Day 2 the HP and AP line also lists the traits, and runs under the button or off the screen.
- "Stuns adjacent aliens for 1 turn" is long enough to reach Confirm Move. (Calculated, not seen.)
- "HP 3/3 · AP 3/3 · Stunned" reaches the buttons by a few pixels. (Calculated.)
- An exit on the top row of a tall map has its caption under the HUD. Calculated for 37 of 500 seeds.
- Two exits near each other on the same row have overlapping captions, which spec 0009 rules out. Calculated for 5 of 500 seeds, up from 2 before ticket 07: 180, 196, 231, 310 and 342.

- [ ] Every panel line fits beside the buttons, for every selection on both days.
- [ ] No exit caption is hidden by the HUD or by another caption.
