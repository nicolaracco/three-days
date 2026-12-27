# 04: Actions return their consequences

**Status:** resolved
**Blocked by:** 02 and 03

**What to build:** the rules carry out a move, an attack, a reload or an item to the end and return what happened, in order. The scene plays it back and looks as it does today.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 3, stories 6 to 10, 15, 16 and 35. The decision is [ADR-0013](../../../docs/adr/0013-consequences-played-back.md). The enemy turn keeps working as it does now until ticket 05.

- [x] One entry point takes an action and returns a refusal, or the consequences in order, each with the run state right after it.
- [x] A move returns each tile with its position and AP, then the pickup, then the exit. An item on an exit is collected first, and an exit that is only crossed does nothing.
- [x] Reaching an exit returns a state already on Day 2, and the scene restarts with it.
- [x] An attack says who attacked whom, with what, whether it hit, the damage and whether it killed. Killing the commander is followed by the run end.
- [x] A flashbang says how many enemies it stunned, and the scene shows its hint when that is none.
- [x] Nothing follows an exit or the run end.
- [x] Every action is refused in the enemy turn and after the run end, and a move to the protagonist's own tile is refused. A refusal leaves the state unchanged.
- [x] The scene no longer calls the functions for moving, attacking, reloading, using items, picking up or entering Day 2, and no longer makes up states between two tiles. Those functions keep their tests.
- [x] Old and new give the same final state for the same actions over many seeds. The comparison is not kept.
- [x] Typecheck, lint and tests pass.
- [x] Manual check on desktop and iPhone Safari portrait: walk several tiles onto an item; hit, miss and kill an enemy; waste a flashbang; reach Day 2 through each exit; win in the Lobby.

## Comments

**2026-12-27:** Built. The manual check is still to do.

- `carryOut` in `src/systems/consequences.ts` takes an action and returns a refusal or the consequences in order. The scene's `act` calls it, `play` goes through the list and `show` draws one consequence.
- Tests at that entry point cover each criterion on the rules. Others check that the panel and the map offer an action exactly when `carryOut` accepts it, for all five kinds.
- Before the scene switched over, 2000 seeds were played with the pre-ticket scene, run without a screen on a stand-in for Phaser, and with the new rules. The state matched after every action and turn, and so did the position and AP on each tile of a move. Half of the seeds had raised HP and magazines so that runs lasted. 1998 runs reached a run end, by a win on either map or a loss; 2 stopped at the limit of 400 choices.
- After the switch, the old and the new scene were compared the same way over 500 seeds, by what they had drawn at every moment something changed. They matched, except for the frame before Day 2 loads: the panel now stays dimmed there, and a tap is ignored. The comparisons were not kept.
- Emulated check, not the manual one: the production build ran in Chromium at 1280x800 with a mouse and at 390x664 with touch, on edited run states. Walking onto an item, a hit, a miss, a kill, a wasted flashbang, a stun, crossing an exit, both exits and the Lobby win gave the expected states and drawings, with no console errors. How it looks and feels, and Safari itself, were not checked.

**2026-12-27, manual check:** the maintainer did it on desktop and iPhone Safari portrait and found no issue.
