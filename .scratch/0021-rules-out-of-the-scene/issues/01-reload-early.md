# 01: Reload early, with one check per action

**Status:** resolved
**Blocked by:** [ticket 17](../../as-built-audit/issues/17-one-way-source-folders.md) of the as-built audit

**What to build:** the player can reload whenever the pistol is not full, and is told how many rounds will be lost before confirming. The panel and the rules use the same check for reloads and items, so they can no longer disagree.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 1, stories 1 to 5 and 34.

- [x] A reload with rounds left costs the same AP and one magazine, fills the pistol, and loses those rounds.
- [x] The staged line reads `Reload · uses 1 magazine, loses 4 rounds`, `loses 1 round` for one, and `Reload · uses 1 magazine` with an empty pistol. Every form fits in 41 characters.
- [x] A full pistol dims Reload, and tapping it says "Pistol is full".
- [x] Reload, medkit and flashbang each have one check in the rules, which gives one reason in the spec's order. The panel only puts it into words.
- [x] For each of the three, the panel shows it as available in the player turn exactly when carrying it out succeeds. This replaces the test that compares the two reload checks.
- [x] Whose turn it is and the run end are not among these conditions, so nothing shown while inspecting in the enemy turn changes.
- [x] Specs 0015, 0018 and 0019 get a dated note about early reloads.
- [x] Typecheck, lint and tests pass.
- [x] Manual check on desktop and iPhone Safari portrait: fire twice, stage a reload, read the warning, confirm. Then tap Reload with a full pistol.

## Comments

**2026-12-27:** Built. The manual check is still to do.

- `checkReload`, `checkMedkit` and `checkFlashbang` in `run-state.ts` give the AP cost or the first reason. The actions and the panel both use them. The panel maps each reason to its words.
- Unit tests cover the cost and result of an early reload, the order of the reasons, the three staged lines and their width, and that the panel agrees with the rules across combinations of traits, items, magazines, rounds, HP and AP.
- A test also shows that the enemy turn and the run end leave the three actions as they were.
- The scene needed no change. It was not run in a browser.

**2026-12-27, manual check:** the maintainer did it on desktop and iPhone Safari portrait and found no issue. The line read "loses 4 rounds" after two shots, which is right: the pistol holds 6. Reload was refused with a full pistol.
