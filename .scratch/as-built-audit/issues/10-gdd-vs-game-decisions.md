# 10: Design decisions only the maintainer can make

**Status:** ready-for-human
**Blocked by:** None

The game and its design documents disagree here, and nothing on record says which one is right. Settle them with `/grill-with-docs`, then update the GDD or write a spec.

- [ ] **Chunks per map.** GDD §8.3 says 5 to 7. The game uses 3 or 4.
- [ ] **Enemies on Day 1.** There is always exactly one melee alien, whatever the map size. No spec sets a number.
- [ ] **Items on Day 1.** Spec 0010 says every map has at least one. In the audit, 152 of 5,000 seeds had none.
- [ ] **Lobby versus rooftop.** GDD §9.2 gives the lobby more melee enemies. Both have 2, counting the commander.
- [ ] **Ranged aliens after firing.** They spend their last AP stepping to another tile with line of sight. No spec asks for it.
- [ ] **Cause of death.** GDD §12.5 wants the killer and the turn. Spec 0004 had "Killed by"; spec 0011's overlay dropped it.
- [x] **Objective, day and weapon.** GDD §12.2 wants them always visible. The objective showed only when the protagonist was selected, and Day 1 was never labelled. Settled by [spec 0019](../../../docs/specs/0019-weapon-in-hand-and-action-area.md) (weapon) and [spec 0020](../../../docs/specs/0020-objective-in-the-hud.md) (objective and day).
- [ ] **Exit captions.** GDD §9.2 wants a hint of what Day 2 holds. The captions say "descent" and "Athletic".
- [ ] **New Run button.** GDD §5.3 wants one. The game asks the player to refresh the page (spec 0011).
- [ ] **Entrance chunks.** Two of the three are now identical, so there are only two distinct starts.
- [ ] **Trait card text.** Resourceful omits its extra magazine, and Marksman mentions shotguns, which do not exist.
