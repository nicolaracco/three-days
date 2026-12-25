# 06: A non-Athletic protagonist can stage a move to the fire escape

**Status:** ready-for-agent
**Blocked by:** None

**What to build:** without Athletic, the fire escape never offers a move, and the panel says why (spec 0013).

Found by reading the code. A tap in range shows the staged halo and a confirm button. Confirming then does nothing, because `commitMove` rejects the move and the scene drops the failure.

- [ ] The gated exit cannot be staged without the trait. (The map already leaves it unmarked.)
- [ ] Selecting it still explains the trait gate.
- [ ] With Athletic, behaviour is unchanged.
