# 07: Buttons and text fall below the touch and legibility minimums

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** every button has a hit area of at least 44x44 logical px that lines up with what is drawn, and text meets ADR-0008's 14 px body minimum.

Found by reading the code:

- End Turn's hit area is shifted 22 px to the right, so the left quarter of the button is dead.
- The primary action button is 132x36 and Start is 200x40.
- HUD text is 13 px, trait descriptions 11 px, and hit-chance and exit labels 10 px.
- With two action buttons, "Medkit (1 AP)" and "Reload (2)" are probably too wide for the first slot.
- With two action buttons, the first keeps its full-width hit area, so a tap in the gap triggers it.

- [ ] Every hit area is at least 44x44 and covers the whole drawn button.
- [ ] Text is at least 14 px, or ADR-0008 is amended with the exceptions and why.
- [ ] Labels fit in one-button and two-button layouts.
- [ ] Manual check on iPhone Safari portrait.
