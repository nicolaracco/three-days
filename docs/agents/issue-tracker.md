# Issue tracker: local Markdown

Specs and tickets for this repo are Markdown files in the repo, so a spec is reviewed in the same diff as the code it describes.

## Specs

- A spec is `docs/specs/NNNN-slug.md`, using the next free number. Numbers never shift: code comments cite them (`Spec 0011`).
- `docs/specs/README.md` is the index. Adding a spec or changing its status updates the index in the same change.
- New specs follow the `/to-spec` template, with this header under the title:

  ```
  **Status:** needs-triage
  **Related ADRs:** ADR-0004, ADR-0009
  ```

- **Approval gate:** publish a new spec as `needs-triage`, even where a skill says to apply `ready-for-agent`. Only the user moves it to `ready-for-agent`, and that is what approves it. Building starts after that.
- Status then goes to `In progress`, and to `Done` once every criterion is met. A spec with unverified manual criteria stays `In progress`.
- For a feature with UI, two sections carry more (ADR-0008, ADR-0009):
  - Implementation Decisions says what is always visible on the map, what the inspection panel shows for each new selectable thing, what targeting shows, and how an action is staged, confirmed and cancelled.
  - Testing Decisions lists the manual play-test scenarios for desktop and iPhone Safari portrait.

## Tickets

- A ticket is `.scratch/NNNN-slug/issues/<NN>-<slug>.md`, where `NNNN-slug` matches its spec. Number from `01`, one ticket per file, blockers first.
- Bugs and requests that have no spec go in `.scratch/<slug>/issues/`.
- `Status:` and `Blocked by:` lines sit near the top. Status is a triage label, then `claimed` while someone works on it, then `resolved`. A `resolved` ticket is closed and no longer blocks others.
- Tickets split from an approved spec start as `ready-for-agent`.
- The user typing `/implement NN` on a `needs-triage` ticket approves it. Specs still need `ready-for-agent`.
- A built ticket with an unrecorded manual check is `ready-for-human`. It becomes `resolved` when the user reports the result, and a comment records which devices they used.
- Comments append under a `## Comments` heading.

## When a skill says "publish to the issue tracker"

Create the spec or ticket file at the path above.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. A bare four-digit number is a spec.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`.
