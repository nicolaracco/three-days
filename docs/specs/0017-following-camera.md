# Spec 0017: Following camera

**Status:** In progress
**Related ADRs:** ADR-0005, ADR-0008, ADR-0009, ADR-0011
**Origin:** Reconstructed from code on 2026-12-25 (commit `2d471f0`)

## Problem Statement

Day 1 maps assembled from several chunks can be larger than the part of the screen that shows the map. Centring such a map, as [spec 0006](0006-live-procgen-integration.md) did, pushed some of its tiles off-screen where the player could neither see nor reach them.

## Solution

The view follows the protagonist across maps that do not fit. Maps that fit stay centred and still. The HUD and inspection panel stay fixed on screen, and tapping them never acts on a tile hidden beneath.

## User Stories

1. As a player, I want the view to follow the protagonist, so that I always see my surroundings.
2. As a player, I want a map that fits the screen to be centred, so that a small map looks deliberate.
3. As a player, I want a map that is too wide but not too tall to scroll only sideways, so that the view does not drift needlessly. The same applies the other way round.
4. As a player, I want the view to stop at the map edges, so that I am not shown empty space instead of the map.
5. As a player, I want the last rows of a tall map to clear the inspection panel, so that no tile is stuck behind it.
6. As a player, I want the HUD fixed in place, so that HP, AP and the turn count are always visible.
7. As a player, I want the inspection panel and its buttons fixed in place, so that my actions are always within reach.
8. As a player, I want full-screen messages to cover the screen wherever the view has scrolled, so that I cannot miss them.
9. As a player, I want a tap on the HUD or panel to affect only the HUD or panel, so that I never move by accident.
10. As a player, I want a tap on the map to hit the tile I see under my finger after scrolling, so that input stays accurate.
11. As a player, I want both days to behave the same way, so that I do not relearn the view for the final stand.

## Implementation Decisions

- The map is drawn in world coordinates. The HUD, panel, action buttons and full-screen overlays are fixed to the screen (ADR-0011).
- Each axis is decided separately. If the map fits, it is centred and that axis does not scroll. If not, it is pinned to the top or left of the map area and that axis scrolls.
- The camera follows the protagonist and is clamped to the map. When the map is too tall, the vertical bounds add the HUD and panel heights.
- A tap in the HUD or panel band is rejected before it is converted to a tile. Buttons in those bands handle their own taps.
- The player cannot pan the view by hand.

## Testing Decisions

- The camera belongs to the scene and has no automated tests. The conversion between tiles and pixels that it relies on is covered by unit tests.
- Manual play-test, on desktop and iPhone Safari portrait:
  - Walk between opposite edges of a map larger than the screen. The HUD and panel stay put, and every tile can be brought into view.
  - With the view scrolled, tap the HUD, the panel and each button. No tile is selected.
  - With the view scrolled, tap a tile. That tile is selected.
  - Open a map that is too large on one axis only. The other axis stays centred.

## Out of Scope

- Manual panning, zoom and a minimap.
- A separate camera for the interface (rejected in ADR-0011).
- A landscape layout.

## Further Notes

- Status evidence: commit `9272717` records a general end-to-end confirmation of specs 0007 to 0012, made after this change. Nothing records the scrolled-view checks above, so this stays In progress.
- In a sample of 5,000 seeds, 48% of Day 1 maps were too wide for the screen and 0.5% were too tall. Vertical scrolling is rare and needs a deliberately chosen map to test.
- The rotate message in landscape desktop browsers was a defect, fixed in [ticket 01](../../.scratch/as-built-audit/issues/01-desktop-landscape-locked.md).
