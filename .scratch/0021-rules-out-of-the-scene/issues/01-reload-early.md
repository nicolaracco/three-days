# 01: Reload early, with one check per action

**Status:** ready-for-agent
**Blocked by:** [ticket 17](../../as-built-audit/issues/17-one-way-source-folders.md) of the as-built audit

**What to build:** the player can reload whenever the pistol is not full, and is told how many rounds will be lost before confirming. The panel and the rules use the same check for reloads and items, so they can no longer disagree.

[Spec 0021](../../../docs/specs/0021-rules-out-of-the-scene.md), part 1, stories 1 to 5 and 34.

- [ ] A reload with rounds left costs the same AP and one magazine, fills the pistol, and loses those rounds.
- [ ] The staged line reads `Reload · uses 1 magazine, loses 4 rounds`, `loses 1 round` for one, and `Reload · uses 1 magazine` with an empty pistol. Every form fits in 41 characters.
- [ ] A full pistol dims Reload, and tapping it says "Pistol is full".
- [ ] Reload, medkit and flashbang each have one check in the rules, which gives one reason in the spec's order. The panel only puts it into words.
- [ ] For each of the three, the panel shows it as available in the player turn exactly when carrying it out succeeds. This replaces the test that compares the two reload checks.
- [ ] Whose turn it is and the run end are not among these conditions, so nothing shown while inspecting in the enemy turn changes.
- [ ] Specs 0015, 0018 and 0019 get a dated note about early reloads.
- [ ] Typecheck, lint and tests pass.
- [ ] Manual check on desktop and iPhone Safari portrait: fire twice, stage a reload, read the warning, confirm. Then tap Reload with a full pistol.
