---
status: accepted
---

# ADR-0013: Rules return consequences, the scene plays them back

When the player confirms an action or ends the turn, the rules work out everything that follows at once: every tile of a move, a pickup, the exit reached, the whole enemy turn, the run end. They return the consequences in order, each with the `RunState` right after it. The scene plays the list back, showing each state in turn, and decides none of it. Reaching an exit is a consequence whose state is already on Day 2; the scene restarts when it plays it.

Decided 2026-12-26, built 2026-12-27 in [spec 0021](../specs/0021-rules-out-of-the-scene.md). Before that `RunScene` held the order of consequences, where no test reached it, and asked for enemy steps one at a time.

## Considered Options

- **Step by step.** The scene asks for one enemy step, animates it and asks for the next. Rejected: the scene has to know who acts next and when to stop, and the tests ran a second copy of that loop.
- **Return only the final state.** The scene would compare it with the old one to find out what happened. Rejected: the order is lost, and a miss leaves little to compare.

## Consequences

- The rules finish before the screen does. During playback the scene shows the state of the consequence on screen, never the final one.
- Player actions must be refused until playback ends, or they would act on a state the player has not seen. Inspecting is allowed.
- Sounds and the cause of death can read the same list.
- The list is a returned value, not an event bus, so [ADR-0002](0002-no-state-framework.md) and [ADR-0012](0012-immutable-run-state.md) still hold.

## Amendments

- 2026-12-27: inspecting is allowed only while the enemy turn plays. While the player's own action plays, every tap on the map or the panel is ignored, as before this decision ([spec 0021](../specs/0021-rules-out-of-the-scene.md), part 3).
