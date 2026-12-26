# 20: The commander's HP setting does nothing, and the trait rule lives in a scene

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** changing `COMMANDER_HP` changes the commander, and a run cannot start without two different traits. Play is unchanged.

- `COMMANDER_HP` in `balance.json` is read only by tests. The game uses `maxHP` on the commander in `day2/lobby.json`. Both are 6 today, so nothing looks wrong until someone tunes one of them.
- Only `TraitsScene` makes sure the player has two different traits (ADR-0004). `createRunState` accepts any list, and `RunScene` falls back to no traits at all.

Acceptance criteria:

- [ ] The commander's HP comes from `COMMANDER_HP` only. Map files no longer carry `maxHP`, for the commander or for any other enemy.
- [ ] `createRunState` throws unless it is given exactly two different traits, with unit tests for none, one, three and the same trait twice. It throws, rather than returning a refusal, because no player action can cause it.
- [ ] The number of traits is defined once, and `TraitsScene` uses it.
- [ ] `RunScene` has no fallback to an empty list of traits.
- [ ] `createRunStateFromMap` still accepts any traits, so tests can build the state they need.
- [ ] Typecheck, lint and tests pass, and a run can be started and played into the Lobby.

Out of scope: changing any HP value or the trait screen.
