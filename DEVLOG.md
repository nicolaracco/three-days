# DEVLOG — Three Days

## 2026-12-27 — One place to ask about the map

Spec 0022 is built, apart from the manual check: the map now answers questions about its tiles, and one search serves the protagonist, the aliens and the map generator. Without Athletic, a move goes around the closed fire escape when there is a way and enough AP, instead of being refused. Old and new code were compared over thousands of generated maps, and nothing else changed for the protagonist or the melee aliens. The surprise was on the Rooftop: a ranged alien that has already shot now spends its spare step going up where it used to go right, so the shooters drift towards the top wall. The spec allows it, but it needs a look in play. **Next:** the manual check on desktop and iPhone, then the Day 1 generation spec.

## 2026-12-27 — The rules leave the scene

Spec 0021 is built: confirming an action or ending the turn now returns everything that follows, in order, and `RunScene` only plays it back. What a tap selects, stages or confirms is also decided outside the scene, so a test can play a whole run from Day 1 to its end with nothing but taps and End Turn. The one change for the player is that a pistol with rounds left can be reloaded, and the panel says how many will be lost. The surprise was how exactly play could be held still: 2,000 seeds played with the old and the new code gave the same states. The maintainer checked it on desktop and iPhone. **Next:** spec 0022, map questions and search.

## 2026-12-26 — The interface leaves RunScene

Ticket 18 is built: the HUD, inspection panel and overlays are now drawn by files in `ui/`, which are told what to show and report what was tapped. Nothing changes for the player: screenshots of the old and new builds are identical, and so is the result of tapping all over the HUD and panel with the map scrolled. The surprise was a Phaser option that is documented to pin a container's children to the screen and silently does not; only the tap comparison caught it, because the buttons still looked right. The maintainer checked it on desktop and iPhone. **Next:** the first tickets of spec 0021, moving the rules out of the scene.

## 2026-12-26 — Source folders that import one way

Ticket 17 is built: the code now sits in `scenes`, `ui`, `systems`, `procgen` and `world`, and each folder imports only from itself or the ones after it. A new test enforces that order, and also the ADR rules that reviewers used to search for by hand. Play is unchanged; only import paths moved. The surprise was a file nobody had placed, `build-info.ts`, which now follows the same rule as `data/`: anyone can import it, and it imports nothing. **Next:** ticket 18, moving the HUD, panel and overlays out of `RunScene`; the first two tickets of spec 0021 are now unblocked too.

## 2026-12-26 — A plan for getting the rules out of the scene

An architecture review found six places to improve, and the maintainer settled how to handle each. The main one: the rules will work out a whole action or enemy turn at once, and the scene will only play the result back (ADR-0013). The review also led to one change in play, reloading a pistol that still has rounds, which will lose them. The surprise was a setting that does nothing: the commander's HP in `balance.json` is read only by tests (ticket 20). Nothing is built yet. **Next:** a spec for the rules that leave the scene, then one for map questions and search, which comes before the Day 1 generation spec. Map drawing waits until ticket 18 is built.

## 2026-12-26 — A look back at how the agents work

A review of 17 agent sessions led to changes in the setup, not the game. The surprise was that the post-edit hook had never run in any of them: it watched the editing tools, and every edit had gone through the shell. A pre-commit hook now runs typecheck, lint and tests instead. Ticket states now cover work that is built but not yet checked by hand, and ticket 17 will also turn the ADR rules reviewers searched for by hand into a test. **Next:** ticket 19, opening a run from a chosen seed, so that tickets 16 and 18 are easier to check on a phone.

## 2026-12-26 — A plan for the source folders

Ticket 11 is closed: the code will be split into folders that import in one direction only, and the HUD, panel and overlays will leave `RunScene`. The surprise was that the current imports already fit that order without a single exception; the folders only looked tangled because `systems/` mixes basic pieces with the rules built on them. Checking Phaser also turned up a trap for the move: a container's scroll setting covers how its buttons are drawn, but not where they respond to taps. Nothing is built yet. **Next:** ticket 16, then 17 and 18, then the spec for Day 1 generation.

## 2026-12-26 — The open design questions are settled

Ticket 10 is closed: the maintainer decided every point where the game and its design documents disagreed, and the GDD now matches. Day 1 grows to 5 to 7 chunks with 2 or 3 melee aliens, the Rooftop gets a third shooter, and the run end will name what killed you and offer a New Run button. The surprise was the death text: the GDD's "shot you from cover" described a cover rule this game does not have. None of it is built yet. **Next:** ticket 16, exit captions and trait cards, then a spec for Day 1 generation.

## 2026-12-26 — Attack feedback passes on a real phone

Ticket 03 is closed: the maintainer checked hits, kills and misses on desktop and iPhone, and they read clearly. The scene had changed a lot since the fix, so the current build was measured again first, and nothing had regressed. The audio cue that GDD §12.1 also asks for is still missing, so that part of the quality bar is not met yet. **Next:** ticket 10, the design decisions only the maintainer can make.

## 2026-12-26 — Every exit caption is visible

Ticket 14 is fixed in code: an exit's caption moves below its tile when the HUD or the other exit's caption is in the way. The placement is now a pure function with tests, and 50,000 generated maps have no hidden caption. The surprise was scrolling: on the tallest maps an exit could be fully on screen while its caption had slid under the HUD, so the rule looks at every camera position and not just the first. The maintainer checked it on an iPhone and it works. **Next:** pick the next ticket.

## 2026-12-26 — The canvas fits again after a rotation

Ticket 13 is fixed: turning a phone to landscape and back now leaves the canvas at its full size, where it used to overflow and then come back at half size until a reload. Phaser rescaled from the old screen size and then recorded the new one, so it never noticed the difference; the page now tells it every new size directly. The surprise was how little the order of browser events matters with that approach: every order tried in an emulated phone gives the same result. The maintainer checked it on a real iPhone, which also closes ticket 01. **Next:** triage ticket 14.

## 2026-12-26 — If it can shoot you, you can shoot it

Ticket 12 is fixed: line of sight and cover now work the same in both directions, so a ranged alien can no longer shoot a protagonist who cannot shoot back. The line between two tiles used to depend on which end it was traced from; now each pair has a single line, and marks, enemy shots and the Vigilant overlay all read it. The surprise was that the choice of end matters: tracing from the upper end treats the lobby's left and right halves alike, while tracing from the left end does not. The maintainer play-tested it and it works. **Next:** triage tickets 13 and 14.

## 2026-12-26 — The audit's missing tests are written

Ticket 09 is done: every spec criterion the ticket lists now has a unit test, and each test was checked by breaking its rule on purpose. Play is unchanged; the only game code touched is `generateMap`, which now accepts a chunk library so a test can force its retries. The surprise was the overlap test: the shipped chunks never collide at three chunks, so checking every seed still proved nothing until a library built to collide was added. The review also found that a ranged alien's fallback, stepping toward the protagonist, could never run; ticket 15 removed it and corrected spec 0012. **Next:** ticket 12, line of sight and cover that work in one direction only.

## 2026-12-26 — The objective is always on screen

Spec 0020 is built: the top row of the HUD shows the day, the turn and the objective on both days, and nothing the player selects or stages hides it. The End Turn button now says when the enemy is acting, which freed the room, and the panel lists the protagonist's traits where the objective used to be. The surprise was how much space was left: the longest text stops 44 px short of the button. **Next:** the manual play-test on desktop and iPhone.

## 2026-12-26 — Marks, taps and hints no longer go stale

Ticket 08 is fixed in code: hit-chance marks clear when the player ends the turn, the Vigilant overlay follows ranged aliens step by step, a tap outside the map cancels what is staged, and any new selection replaces the wasted-flashbang hint. The surprise was a second bug in that hint: about one time in ten it never went away, because its timer compared itself with a different clock and sometimes lost by a hair. **Next:** a short check on desktop and iPhone, then spec 0020, the objective in the HUD.

## 2026-12-25 — One weapon in hand, and every action always on screen

Spec 0019 is built: the map marks every enemy the weapon in hand can hit with four pips, and the panel holds two permanent rows of buttons that dim and explain themselves instead of vanishing. Attacking takes two taps instead of three. One pure function, `playerOptions`, now decides everything the player is offered, so the scene lost most of its panel logic and those rules have tests. The surprise was drawing order: the protagonist's HP bar would have clipped the pips of an enemy directly above, so pips are drawn over the units and rings under them. **Next:** the manual play-test on desktop and iPhone, then ticket 08, which touches the same code.

## 2026-12-25 — Buttons and text are big enough for a phone

Ticket 07 is fixed in code: every button responds over its whole area and at least 44x44 px, and all text a player needs is at least 14 px. Two panel buttons now stack instead of sitting side by side, because readable labels do not fit in half the width. The surprise was the map: at 14 px the exit captions ran off the screen and the hit-chance labels covered move costs, so both had to move. Hit-chance labels of neighbouring enemies still overlap, which ticket 08 now covers. **Next:** check it on a real iPhone, then answer the question in ticket 08.

## 2026-12-25 — The gated exit no longer offers a move it refuses

Ticket 06 is fixed: without Athletic, tapping the fire escape shows its trait gate and nothing else, where it used to offer a Confirm Move button that did nothing. The map, the panel and staging now ask one rule, `planMove`, which is also what `commitMove` enforces. The surprise was a second way into the same bug: on rare maps the shortest path to an ordinary tile crosses the gated exit, and that tile was offered too. **Next:** ticket 07, touch targets that are too small.

## 2026-12-25 — The stun rule moved out of the scene

Ticket 05 is fixed: skipping a stunned enemy's turn is now part of `enemyAct`, so the game and the headless enemy turn follow the same tested rule. Play is unchanged. The surprise was that "idle" could not stand in for a skipped turn: the loops drop the state of an idle enemy, which would have left it stunned forever, so a skip has its own result. **Next:** ticket 06, a gated exit that can still be staged.

## 2026-12-25 — A finished run stays finished

Ticket 04 is fixed: after a win, map taps no longer select, stage or move anything behind the overlay. The rules now refuse every player and enemy action once the run has ended, so the scene is no longer the only guard. The surprise was in the enemy rules: an enemy whose attack is refused walks instead, so `enemyAct` needed its own check. **Next:** ticket 05, the stun countdown that lives in the scene.

## 2026-12-25 — Player attacks now show whether they hit

Ticket 03 is fixed in code: a hit enemy flashes white for 200 ms, a killing blow is visible before the enemy disappears, and a missed pistol shot shows MISS at the target. The flash worked until spec 0010 added the stun tint, whose repaint ran right after the flash and erased it; kills had vanished at once since spec 0004. The surprise was the MISS label: it worked as asked and was still unreadable under the HP bar and shot line, so it moved and gained an outline, for enemy misses too. **Next:** judge the feel on a real iPhone, then ticket 04, input after a win.

## 2026-12-25 — Combat rolls no longer replay the map's random numbers

Ticket 02 is fixed: combat now continues the random stream from where map generation stopped, so the first hit roll no longer depends on the map's chunk count. The same seed still gives the same map and the same rolls. The cost of one shared stream is that any future change to procgen's draws also changes the combat rolls of every seed; ADR-0007 records it. **Next:** ticket 03, hit and miss feedback for player attacks.

## 2026-12-25 — The game is playable on a landscape desktop again

Ticket 01 is fixed: the "Rotate to portrait" overlay now appears only when the primary pointer is a finger, so desktop browsers and touchscreen laptops can play. The rule is a tested function in `systems/orientation.ts`. Checking it on an emulated phone turned up a separate bug: after a rotation the canvas keeps its old size, and comes back to portrait at about half size (ticket 13). **Next:** check the rotation on a real iPhone, then triage ticket 13.

## 2026-12-25 — Moved to Matt Pocock's skills; docs checked against the code

The local agents and slash commands are gone, replaced by the `mattpocock-skills` plugin. The review rules they carried now live in `CODING_STANDARDS.md`. Agents compared every ADR and spec with the code, which produced a glossary, ADR-0012, three specs for features that never had one (0016 to 0018), and as-built notes on older ones. The surprise was how much the documents had been hiding: the game locks itself on a landscape desktop, and combat rolls replay the random numbers that built the map. No game code changed. **Next:** ticket 01 in `.scratch/as-built-audit/`, then the design decisions in ticket 10.

## 2026-04-29 — Specs 0007–0012 shipped end-to-end; spec-driven workflow miss caught and corrected

Big session: full procgen (0007), build-version tag in the panel (0008), exits + escape stub (0009), items with medkit/flashbang and adjacent-flashbang stun (0010), the day chain with two handcrafted Day-2 maps and a unified run-end overlay (0011), and ranged enemies + line-of-sight with a square sprite + shot-line animation (0012). The build now runs an honest 20-minute end-to-end vignette: procgen Day-1 apartment → exit choice → handcrafted lobby (with a 6-HP commander) or rooftop (survive 8 turns, two ranged aliens flanking) → win or loss summary. 186 unit tests across 16 files; typecheck/lint/build clean each spec; ADR-0011 added for the camera/world overlay rule the camera fix introduced. **The lesson worth keeping:** mid-session the user pivoted ("camera scrolling instead of capping procgen") and I implemented immediately without first warning that this was architectural and needed an ADR. The user caught it twice — once on push, once on testing — and corrected: write the ADR retroactively, save the rule to memory, never bypass spec-driven workflow on a direct ask. The retroactive ADR-0011 is honest about the order; the memory entry now triggers a "this needs a spec/ADR before I write code" check before any non-trivial implementation. Two smaller corrections also worth flagging: (a) the post-edit hook spent the whole session firing "blocking error" with no stderr on every Edit; the edits landed fine but the noise is real friction — worth inspecting before the next session. (b) I shipped a one-character path typo (`/Users/gawaine/dep/...` instead of `/dev/...`) when creating `item.test.ts`, made worse by not reading the result; the file moved cleanly with `mv` but it's a reminder that absolute paths still need eyes on them. **Next:** Day-5 territory — either traits (4-of-5 wireable now that ranged + LoS exists; Marksman/Resourceful's ammo waits on player ranged weapons) or the cover system + qualitative hit-chance (closes GDD §7.1, deepens combat before traits).

## 2026-04-26 — Architectural foundation + Day 1 scaffold; Cloudflare reorg surprise

The architectural layer is locked: GDD v0.3, 10 ADRs (numbering stable from this point forward), three custom agents (spec-author, implementer, quality-reviewer), and spec 0001 Approved and implemented. The scaffold itself landed cleanly — Bun 1.3.13 + Vite 7 + Phaser 3.90 + strict TS + `bun test`, layered `src/` per ADR-0004, hello-world via `BootScene → MenuScene`, sanity test exercised the red-green-verify loop end to end. Three real corrections worth keeping. (1) **Bun's TypeScript story is half** — runtime runs TS natively, but Bun's docs are explicit that the bundler is not intended to replace `tsc` for typechecking, so `typescript` stays as a devDep; the easy "we don't need TypeScript" framing is wrong. (2) **Cloudflare reorganized Pages into Workers Builds mid-deploy** — the dashboard's "deploy command" field defaulting to `npx wrangler deploy` is the new flow, requiring a `wrangler.jsonc` at repo root and an ADR-0010 rewrite while the user was already mid-Save-and-Deploy; the *decision* (Cloudflare for previews) was unchanged but the *implementation* drifted under us. (3) **The post-edit hook fired typecheck on the first `.ts` write before `bun install` had run** and exit-2'd, blocking the workflow until I hardened it with a `node_modules` existence check; "bootstrap-friendly" is now the explicit contract, not a vague aspiration. Aside: `bun install` advertised Phaser `v4.0.0`, but per Phaser's own docs site that's rc.6 — stayed on 3.90 and recorded the choice in ADR-0001 Alternatives. **Next:** user does the CF Workers Builds dashboard click-through and confirms the iPhone preview, then spec 0002 (click-to-move with AP, GDD §13 Day 1's interactive deliverable).
