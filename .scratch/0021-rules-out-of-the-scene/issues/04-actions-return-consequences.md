# 04: Actions return their consequences

**Status:** ready-for-agent
**Blocked by:** 02 and 03

**What to build:** the rules carry out a move, an attack, a reload or an item to the end and return what happened, in order. The scene plays it back and looks as it does today.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 3, stories 6 to 10, 15, 16 and 35. The decision is [ADR-0013](../../../docs/adr/0013-consequences-played-back.md). The enemy turn keeps working as it does now until ticket 05.

- [ ] One entry point takes an action and returns a refusal, or the consequences in order, each with the run state right after it.
- [ ] A move returns each tile with its position and AP, then the pickup, then the exit. An item on an exit is collected first, and an exit that is only crossed does nothing.
- [ ] Reaching an exit returns a state already on Day 2, and the scene restarts with it.
- [ ] An attack says who attacked whom, with what, whether it hit, the damage and whether it killed. Killing the commander is followed by the run end.
- [ ] A flashbang says how many enemies it stunned, and the scene shows its hint when that is none.
- [ ] Nothing follows an exit or the run end.
- [ ] Every action is refused in the enemy turn and after the run end, and a move to the protagonist's own tile is refused. A refusal leaves the state unchanged.
- [ ] The scene no longer calls the functions for moving, attacking, reloading, using items, picking up or entering Day 2, and no longer makes up states between two tiles. Those functions keep their tests.
- [ ] Old and new give the same final state for the same actions over many seeds. The comparison is not kept.
- [ ] Typecheck, lint and tests pass.
- [ ] Manual check on desktop and iPhone Safari portrait: walk several tiles onto an item; hit, miss and kill an enemy; waste a flashbang; reach Day 2 through each exit; win in the Lobby.
