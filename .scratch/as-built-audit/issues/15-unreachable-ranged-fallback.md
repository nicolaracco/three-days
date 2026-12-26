# 15: A ranged alien's fallback move can never run

**Status:** needs-triage
**Blocked by:** None

**What to build:** spec 0012 and the code agree on what a ranged alien does when it can reach no tile with line of sight.

Spec 0012 says it steps toward the protagonist, and `enemyAct` has a branch for that. Found while reviewing ticket 09: the branch has no effect. Any path to the protagonist ends on a tile next to them, which always has line of sight, so the first search already finds a tile whenever a path exists. With no path, neither search moves the alien and it stays idle.

Suggested: remove the branch and correct the criterion in spec 0012. Play would not change.

- [ ] The branch is gone, or a unit test proves a case where it runs.
- [ ] The criterion in spec 0012 matches the code.
