# 05: The stun rule lives in the scene and has no test

**Status:** resolved
**Blocked by:** None

**What to build:** skipping a stunned enemy's turn is a tested rule in `systems/`, and play is unchanged (ADR-0004, spec 0010).

The skip and the decrement of `stunnedTurns` exist only in `RunScene.runEnemiesSequentially`. `runEnemyTurn`, documented as the headless equivalent, ignores stun.

- [x] A stunned enemy skips exactly one enemy turn, proven by a unit test.
- [x] The scene and `runEnemyTurn` share that rule.

## Comments

**2026-12-25:** Fixed. `enemyAct` skips a stunned enemy's turn, counts the stun down and returns `stunned`. `runEnemyTurn` and the scene both move on to the next enemy on that result, and the scene only repaints.

Checked in Chromium at 1280x800 and 390x844 with a flashbang used beside a melee alien: grey and idle for one enemy turn, then red again and attacking on the next.

The check ran on the local dev server, with one melee alien. Not checked: iPhone Safari on the preview URL, and stunning a ranged alien.
