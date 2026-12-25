# 14: Some exit captions are hidden

**Status:** needs-triage
**Blocked by:** None

**What to build:** every exit caption on screen is visible. The panel text that runs under the buttons is covered by [spec 0019](../../../docs/specs/0019-weapon-in-hand-and-action-area.md), which redesigns the panel.

Found while checking ticket 07. All of this was there before it, but its larger text made captions overlap more often.

- An exit on the top row of a tall map has its caption under the HUD. Calculated for 37 of 500 seeds.
- Two exits near each other on the same row have overlapping captions, which spec 0009 rules out. Calculated for 5 of 500 seeds, up from 2 before ticket 07: 180, 196, 231, 310 and 342.

- [ ] No exit caption is hidden by the HUD or by another caption.
