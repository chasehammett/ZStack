---
name: stack
description: Entry point for coding work across gstack, pstack, astack and mstack. Sizes the task and picks the one skill or chain to run for scoping, planning, building, debugging, reviewing, QA, shipping, pausing or learning. Use at the start of a non-trivial coding task, or for "which skill", "route this", "/stack".
---

# stack

One router over four skill packs, with one skill per job. Where two packs had the same job, zstack kept the stronger skill and folded the other's best rules into section 4. `profiles/dedupe.json` in the zstack repo records every cut and why.

## 1. Recover context first

Look for work already in flight before sizing: a `/context-save` checkpoint, an open issue or branch for this task. If one exists, run `/context-restore`. With no checkpoint, `recall` rebuilds recent context from chat history.

Then check repo reality, reading only what exists: the nearest `AGENTS.md` or `CLAUDE.md`, `CONTEXT.md` and `CONTEXT-MAP.md`, `ARCHITECTURE.md` or `docs/architecture/`, decision records, and the code paths the task touches (search with ripgrep, read recent commits and tests).

## 2. Size it

| Size | Signals | Route |
|---|---|---|
| SMALL | One file or function, clear ask, ≤ 50 lines | Build directly. `/review` before commit. |
| MEDIUM | Several files, a small design choice, fuzzy edges | `/spec` (short), build, `/review`, `/qa` if it has a UI or API |
| LARGE | New subsystem, schema or API change, multi-day, unclear scope | `/office-hours`, `/spec`, `/autoplan`, build in verifiable slices, `/review` + `interrogate`, `/qa`, `/ship` |

When signals disagree, pick the smaller size. No context at all: SMALL.

Announce in one block, then start. Do not wait for a reply:

```
Sizing: <SIZE>, <one concrete reason>.
Route: <skill or chain>.
Redirect: say "go bigger", "just do it", or name a skill.
```

## 3. Route by stage

| Stage | Owner | Use instead when |
|---|---|---|
| Is this worth building | `/office-hours` | `/plan-ceo-review` to push scope bigger; `sharpen` to deepen a thin ask; `reframe` to find the field's words for it; `in-your-own-words` to confirm the goal |
| Spec the work | `/spec` (issue with acceptance criteria, file table, rollback) | `architect` to fix types and signatures before code |
| Review a plan | `/autoplan` (CEO, design, eng, DX in order) | `/plan-eng-review`, `/plan-design-review` or `/plan-devex-review` for one lens |
| Build | Do the work under pstack principles | `tdd` for test-first; `swarm` to fan out independent pieces; `arena` for a parallel bakeoff; `/build-check` to get checks green; `/port` for capped migration slices; `figure-it-out` for large non-migration work that a human audits later |
| Debug | pstack's bug-fix playbook: `../poteto-mode/playbooks/bug-fix.md` from this skill's folder | `investigation.md` or `perf-issue.md` in the same folder; after two failed fixes, `principle-attack-the-premise` |
| Performance | `/benchmark` for web pages | `benchmark-checklist` to vet any number before reporting it |
| Review a diff | `/review` | `interrogate` for a risky diff (findings proven by a run); `no-comments` and `unslop` to clean it |
| QA | `/qa` (test and fix) | `/qa-only` to report without fixing; `/browse` to drive a page; `/digital-twin` for external APIs without live keys; `create-verification-skill` for a repeatable check |
| Ship | `/ship`, then `/land-and-deploy` | `/canary` after deploy; `/setup-deploy` the first time; `/modernize` for an old PR |
| Docs | `astack-docs` for the repo knowledge contract | `/document-release` after shipping; `/document-generate` for missing docs; `technical-writing` for prose; `explain-flows` or `/diagram` to show how parts connect |
| Pause and resume | `/context-save` and `/context-restore` | `ketchup` to catch the user up on this chat |
| Learn from the work | `astack-compound` after a success | `correct` after a repeated mistake; `reflect` to fix skills from this transcript; `/retro` weekly; `surface-usage-patterns` to find work worth a skill, `/write-skill` to write it |
| A decision for the user | `decision-card` | `blast-radius` before a risky change |
| Clean up | `astack-cleanup` for structure drift | `/deslop-shared-libs` for shared code; `/test-audit` for low-value tests; `/health` for a quality dashboard |
| Safety | `/careful` for destructive commands | `/freeze` and `/unfreeze` to scope edits; `clean-permissions` for settings.json |

## 4. Rules carried over from cut skills

- **Converging review rounds.** For a full review of a diff or a plan, run up to 4 rounds. Round 1 fixes every finding; round 2 fixes Medium and above; round 3 High and above; round 4 Blocker only. Stop early when a round finds nothing at its floor.
- **QA rubric first.** Before `/qa`, write the pass criteria for the flow under test, then grade the result against them.
- **Ship claims need fresh proof.** Any "ready to ship" or "done" cites verification output from this session, not an earlier run.
- **Pausing running work.** Take no new work, let each subagent finish its current unit, commit unfinished work as `wip(pause): <built> / <owed>`, push nothing, then `/context-save`.
- **Divergent ideas.** For wide exploration, `swarm` with one frame per worker: regulator, biologist, speedrunner, 10-year-old, $0 budget. Score, drop the traps, deepen the top two.

## 5. Principles

For design and code choices, read the matching `principle-*` skill in full before applying it. The ones that fire most: `principle-laziness-protocol` (smallest change), `principle-attack-the-premise` (two failed fixes share a premise), `principle-prove-it-works` (run it, don't assert it), `principle-subtract-before-you-add`, `principle-fix-root-causes`. Name the principle that changed a decision when you report it.

For the full pstack operating style, the user can run `/poteto-mode`.
