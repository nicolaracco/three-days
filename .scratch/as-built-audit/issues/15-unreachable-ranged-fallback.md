# 15: A ranged alien's fallback move can never run

**Status:** resolved
**Blocked by:** None

**What to build:** spec 0012 and the code agree on what a ranged alien does when it can reach no tile with line of sight.

Spec 0012 says it steps toward the protagonist, and `enemyAct` has a branch for that. Found while reviewing ticket 09: the branch has no effect. Any path to the protagonist ends on a tile next to them, which always has line of sight, so the first search already finds a tile whenever a path exists. With no path, neither search moves the alien and it stays idle.

Suggested: remove the branch and correct the criterion in spec 0012. Play would not change.

- [x] The branch is gone, or a unit test proves a case where it runs.
- [x] The criterion in spec 0012 matches the code.

## Comments

**2026-12-26:** Fixed as suggested, with the user's agreement. The branch is gone from `enemyAct` and spec 0012 now says the alien stays idle.

Play is unchanged: the old and new versions gave the same result for 80,000 alien actions over random states on Day 1 and Day 2 maps, 25,312 of them idle. That comparison was a one-off script and is not in the repo.
