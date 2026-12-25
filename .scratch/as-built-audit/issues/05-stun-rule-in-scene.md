# 05: The stun rule lives in the scene and has no test

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** skipping a stunned enemy's turn is a tested rule in `systems/`, and play is unchanged (ADR-0004, spec 0010).

The skip and the decrement of `stunnedTurns` exist only in `RunScene.runEnemiesSequentially`. `runEnemyTurn`, documented as the headless equivalent, ignores stun.

- [ ] A stunned enemy skips exactly one enemy turn, proven by a unit test.
- [ ] The scene and `runEnemyTurn` share that rule.
