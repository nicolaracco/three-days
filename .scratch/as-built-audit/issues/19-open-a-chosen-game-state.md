# 19: Open a run from a chosen seed

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** anyone with the URL can open a run on a known seed, and a browser check can reach the running game.

Today the seed is always `Date.now()`. [Ticket 14](14-panel-text-runs-under-buttons.md) asked for an iPhone check of adjacent exits, about 1 map in 250, with no way to open one. Agents checking the game in a browser have each written their own workaround: patching Phaser prototypes, rewriting `main.ts` in transit, faking the clock.

- `?seed=196` in the URL makes every run started from that page use seed 196, on `bun run dev`, on previews and in production.
- A missing or invalid seed (empty, not a whole number, negative, or above `Number.MAX_SAFE_INTEGER`) falls back to the clock, as now.
- On the dev server only, `window.__game` is the Phaser game.

Acceptance criteria:

- [ ] Parsing the seed is a pure function with unit tests for a valid seed and each invalid case.
- [ ] The same seed and traits give the same Day 1 map after a reload, and two different seeds give different maps.
- [ ] `window.__game` is typed without `any`, and `__game` does not appear in the production build.
- [ ] The as-built amendment of ADR-0007 that says the seed is not accepted as input is updated.
- [ ] `CLAUDE.md` says how to open a seed and reach the game, in one line.
- [ ] Manual check: a preview URL with `?seed=196` shows the two adjacent exits on desktop and iPhone Safari portrait. Seeds change meaning when map generation does, so pick another seed if 196 no longer has them.

Out of scope: showing the seed in the game, choosing traits or a day from the URL, and what the future New Run button does with the seed.
