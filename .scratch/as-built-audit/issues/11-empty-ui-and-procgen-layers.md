# 11: `ui/` and `procgen/` are empty, and RunScene holds the UI

**Status:** ready-for-human
**Blocked by:** None

ADR-0004 gives the HUD and map generation their own layers. Both folders hold only a `.gitkeep`: generation lives in `systems/`, and `RunScene` is about 2,000 lines, including all HUD, panel and overlay code.

**Decide:** move the code to match the ADR, or amend the ADR to match the code. ADR-0011 also asks for multi-camera to be reconsidered past about 15 `setScrollFactor(0)` calls in a scene, and `RunScene` is past that. `/improve-codebase-architecture` is the natural starting point.
