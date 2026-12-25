# Domain docs

This is a single-context repo.

| Read | For |
| --- | --- |
| `GLOSSARY.md` | The domain vocabulary. Use its terms in specs, tickets, test names and code. |
| `docs/adr/` | The decisions touching the area you are about to change. |
| `docs/three-days-gdd.md` | What the game should be: pillars (§3), quality bar (§12), build plan and cut list (§13). |
| `docs/specs/` | What each shipped feature was asked to do. |

A concept missing from the glossary is a signal: either you are inventing language the project does not use, or there is a real gap to resolve with `/domain-modeling`.

## When sources disagree

The code is the truth for what the game does today. A `Done` spec is a historical record of its feature. The GDD is the truth for intent, including parts not built yet.

When your work contradicts an ADR, say so explicitly:

> _Contradicts ADR-0007 (seeded RNG), but worth reopening because…_
