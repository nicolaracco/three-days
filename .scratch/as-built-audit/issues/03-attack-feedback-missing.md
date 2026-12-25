# 03: Player attacks give almost no hit or miss feedback

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** every player attack reads as a hit or a miss within 250 ms (GDD §12.1).

Found by reading the code; confirm on screen first. The enemy sprite is flashed white, then `refreshEnemySprites` resets its fill in the same call, so the flash should never render. A killed enemy's sprite is destroyed at once. A missed pistol shot has no MISS label, though enemy misses do.

- [ ] A hit enemy flashes white for the full flash duration, and a stunned one returns to grey.
- [ ] A killing hit is visible before the enemy disappears.
- [ ] A missed pistol shot shows a MISS label at the target.
- [ ] Manual check on desktop and iPhone Safari portrait.
