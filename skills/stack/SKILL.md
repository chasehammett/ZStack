---
name: stack
description: Entry point for coding work across gstack, pstack, astack and mstack. Sizes the task and picks the one skill or chain to run for planning, building, reviewing, QA, shipping, pausing or learning. Use at the start of a non-trivial coding task, or for "which skill", "route this", "/stack".
---

# stack

One router over four skill packs. It replaces the separate entry skills (the gstack router, pstack's poteto-mode and poteto-help, the astack router, mstack's help). Those packs stay installed; this skill decides which of their skills runs.

## 1. Recover context first

Before sizing, look for work already in flight: a `RESUME.md` from `/safe-pause`, a gstack `/context-save` checkpoint, `CONTEXT-MAP.md` or `CONTEXT.md`, an open issue or branch for this task, the nearest `AGENTS.md` or `CLAUDE.md`. If the task is mid-flight, resume it (`/safe-resume` or `/context-restore`) instead of starting over.

## 2. Size it

| Size | Signals | Route |
|---|---|---|
| SMALL | One file or function, clear ask, ≤ 50 lines | Build directly. `/review` before commit. |
| MEDIUM | Several files, a small design choice, fuzzy edges | `astack-brainstorm` (short), build, `/review`, `/qa` if it has a UI or API |
| LARGE | New subsystem, schema or API change, multi-day, unclear scope | `/office-hours` or `astack-brainstorm`, then `/autoplan`, build in slices, `/review` + `interrogate`, `/qa`, `/ship` |

When signals disagree, pick the smaller size. No context at all: SMALL.

Announce in one block, then start. Do not wait for a reply:

```
Sizing: <SIZE>, <one concrete reason>.
Route: <skill or chain>.
Redirect: say "go bigger", "just do it", or name a skill.
```

## 3. Route by stage

One owner per stage. Use the alternates only for the case named.

| Stage | Owner | Alternates |
|---|---|---|
| Is this worth building | `/office-hours` (gstack) | `adhd` for divergent options, `next-idea` for "what should this project add", `sharpen` to make a thin ask deeper, `reframe` to find the field's words for it |
| Plan and architecture | `/autoplan` (CEO, design, eng, DX reviews) | `/plan-eng-review` alone for engineering only; `architect` to fix types and signatures before code; `statechart` to model-check a concurrent protocol (TLA+ or Lean); `/spec` for a ticket |
| Design docs | `design-review-iterative` | `/plan-design-review` for UX plans |
| Build | Do the work, guided by pstack principles | `swarm` to fan out independent pieces; `arena` for a parallel bakeoff; `tdd` for test-first; `/build-check` to get checks green |
| Debug | `astack-work` in debug mode, following pstack's bug-fix playbook (`../poteto-mode/playbooks/bug-fix.md` from this skill's folder) | `investigation.md` or `perf-issue.md` in the same folder; after two failed fixes, `principle-attack-the-premise` |
| Large or unattended change | `figure-it-out` | `/port` for capped migration slices |
| Code review | `/review` (gstack) | `interrogate` for a multi-model attack on a risky diff; `code-review-iterative` for repeated rounds with falling thresholds; `/codex` for a second model; `no-comments` and `unslop` to clean the diff |
| QA | `/qa` (test and fix) | `/qa-only` to report; `/browse` to drive a page; `astack-qa` to grade against a rubric; `create-verification-skill` to make a repeatable check |
| Ship | `/ship` then `/land-and-deploy` | `/canary` after deploy; `finish-work-on-local-worktree` for local worktree flows; `astack-ship` where gstack is not installed |
| Docs | `astack-docs` (repo knowledge contract) | `/document-release` after shipping; `technical-writing` for prose |
| Pause and resume | `/safe-pause` and `/safe-resume` | `/context-save` and `/context-restore` for a lighter checkpoint; `complete-status` for "where are we" |
| Learn from the work | `astack-compound` after a success, `astack-skills` after a mistake | `/retro` weekly; `surface-usage-patterns` and `make-repeatable` to turn repeated work into skills; `reflect` |
| Decisions for a human | `decision-card` | `blast-radius` before a risky change |
| Safety | `/careful` for destructive commands | `/freeze` to limit edits to one directory, `/guard` for both, `clean-permissions` for settings.json |

## 4. Principles

For design and code choices, read the matching `principle-*` skill in full before applying it. The ones that fire most: `principle-laziness-protocol` (smallest change), `principle-attack-the-premise` (two failed fixes share a premise), `principle-prove-it-works` (run it, don't assert it), `principle-subtract-before-you-add`, `principle-fix-root-causes`. Name the principle that changed a decision when you report it.

For the full pstack operating style, the user can run `/poteto-mode`.

## 5. When a pack is missing

Skills install from separate packs. If a routed skill is not available, use the next one in its row. If gstack is missing entirely: plan with `astack-brainstorm` and `architect`, review with `astack-review` and `interrogate`, QA with `astack-qa`, ship with `astack-ship`.
