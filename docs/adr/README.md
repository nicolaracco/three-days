# Architecture Decision Records

ADRs record technical decisions and why they were made. Game design decisions live in the [GDD](../three-days-gdd.md).

| #    | Decision |
|------|----------|
| 0001 | [Stack](0001-stack.md) |
| 0002 | [No state framework](0002-no-state-framework.md) (amended by 0012) |
| 0003 | [Client-only architecture, with persistence model](0003-client-architecture.md) |
| 0004 | [Layered architecture](0004-layered-architecture.md) |
| 0005 | [Tile/pixel coordinates](0005-tile-pixel-coordinates.md) |
| 0006 | [Placeholder asset strategy](0006-placeholder-asset-strategy.md) |
| 0007 | [Seeded RNG](0007-seeded-rng.md) |
| 0008 | [UI architecture: platform, input, information design](0008-ui-architecture.md) |
| 0009 | [Testing discipline](0009-testing-discipline.md) |
| 0010 | [Preview pipeline](0010-preview-pipeline.md) |
| 0011 | [World camera with screen-space UI](0011-world-camera.md) |
| 0012 | [Immutable run state and pure reducers](0012-immutable-run-state.md) |
| 0013 | [Rules return consequences, the scene plays them back](0013-consequences-played-back.md) |

All are accepted. An **Amendments** section at the end of an ADR says where the code has moved on from the original text; it wins over the text above it.

## Adding one

Use `/domain-modeling`, which holds the format. Write an ADR only when the decision is all three:

1. **Hard to reverse.**
2. **Surprising without context.** A future reader would ask why it was done this way.
3. **A real trade-off.** There were genuine alternatives.

A few sentences are enough. ADRs 0001 to 0011 use an older, longer format and stay as they are.

Take the next free number. Numbers never change, because code comments, specs and commits cite them. Mark a replaced ADR as superseded instead of deleting it.

## Checking the code against them

ADRs 0001 to 0011 end with **Verification** checks. `/code-review` applies them on its Standards axis, through [`CODING_STANDARDS.md`](../../CODING_STANDARDS.md).
