# 03: Player attacks give almost no hit or miss feedback

**Status:** ready-for-human
**Blocked by:** None

**What to build:** every player attack reads as a hit or a miss within 250 ms (GDD §12.1).

Found by reading the code; confirm on screen first. The enemy sprite is flashed white, then `refreshEnemySprites` resets its fill in the same call, so the flash should never render. A killed enemy's sprite is destroyed at once. A missed pistol shot has no MISS label, though enemy misses do.

- [x] A hit enemy flashes white for the full flash duration, and a stunned one returns to grey.
- [x] A killing hit is visible before the enemy disappears.
- [x] A missed pistol shot shows a MISS label at the target.
- [ ] Manual check on desktop and iPhone Safari portrait.

## Comments

**2026-12-25:** Fixed. Confirmed on screen first: the flash never drew, and killed enemies vanished on the first frame. Both attack commits now leave enemy sprites alone until the 200 ms flash ends, and a killed enemy's HP bar empties during it. The MISS label is shared with enemy misses. At its old position the HP bar and shot line ran through it, so it now starts above the bar, has a dark outline and fades late.

Checked in Chromium at 1280x800 and 390x844 by sampling the target every frame: melee hit, stunned hit, kill, pistol hit, pistol kill, pistol miss, and an enemy's miss. Left for a human: judge the feel on a desktop and in iPhone Safari portrait on the preview URL, then set this to `resolved`. The audio cue §12.1 also asks for is not part of this ticket.
