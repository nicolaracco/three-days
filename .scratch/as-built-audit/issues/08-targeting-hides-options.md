# 08: Targeting and the panel hide options from the player

**Status:** needs-info
**Blocked by:** None

**Question for the maintainer:** should targeting show both attacks per enemy, or only the best one? Settle this before implementing.

**What to build:** during the player turn, every enemy that can be attacked shows its options, AP cost and hit chance, without being selected first (ADR-0008, GDD §12.2).

Found by reading the code:

- Halos show the pistol tier but no AP cost.
- They disappear when the pistol cannot fire, so melee targets go unmarked.
- An adjacent enemy is rated for the pistol only, so melee's "certain" never appears.
- Halos stay on screen during the enemy turn, and the Vigilant overlay goes stale while ranged aliens move.
- With reload, medkit and flashbang all available, flashbang gets no button.
- Hit-chance labels of enemies on neighbouring tiles in the same row overlap: a label is up to 67 px wide and a tile is 32. The ring colour still shows the tier.
- A single item button shows no count.
- A tap outside the map does not cancel a staged action (spec 0002).
- The wasted-flashbang hint stays up when the selection changes (spec 0010).

- [ ] Every attackable enemy is marked, including melee-only targets.
- [ ] AP cost and hit chance are both visible.
- [ ] Halos clear when the player turn ends, and the Vigilant overlay follows moving enemies.
- [ ] Every available item action is reachable, and its count is visible.
- [ ] A tap outside the map cancels the staged action, and changing selection clears the hint.
