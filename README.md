# zstack

One router over four agent skill packs, with one skill per job, installed with one command.

| Pack | Author | What zstack takes from it | How it ships |
| --- | --- | --- | --- |
| [gstack](https://github.com/garrytan/gstack) | Garry Tan | 62 of its 66 skills: plan reviews, spec, real-browser QA, ship, deploy, canary, design, iOS, checkpoints, safety modes | Cloned at a pinned commit, set up with its own `./setup --pack core --include ...` |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) | Lauren Tan | 58 skills: 24 engineering principles, `poteto-mode` and its playbooks, swarm / arena / interrogate, unslop, verification, `tdd` | Vendored in `skills/p/` and `agents/p/` |
| [astack](https://github.com/andthezhang/astack) | Andy Zhang | 3 skills: the repo docs contract (`astack-docs`), post-success knowledge capture (`astack-compound`), structure cleanup (`astack-cleanup`); its task sizing lives on in the router | Vendored in `skills/a/` |
| [mstack](https://github.com/mayank-io/mstack) | Mayank Kumar | 4 skills: `decision-card`, `explain-flows`, `clean-permissions`, `surface-usage-patterns` | Vendored in `skills/m/` |

`skills/stack` is the single entry point. It sizes a task (SMALL / MEDIUM / LARGE) and names one owner per stage: idea, spec, plan review, build, debug, performance, diff review, QA, ship, docs, pause, learn, decisions, cleanup, safety.

## No duplicates

Every skill from every pack was compared by the job it does. When two did the same job, the stronger one stays and the other is not installed (24 cut). What the cut skill did better is folded into the router's "Rules carried over" section: the converging 4-round review loop from mstack, astack's QA rubric and fresh-proof ship rule, safe-pause's stop rules, and adhd's divergent frames.

| Job | Kept | Cut |
| --- | --- | --- |
| Entry router | `stack` | pstack `poteto-help`, astack `astack`, gstack `_gstack-command` |
| Scope an idea | gstack `office-hours`, `spec` | astack `astack-brainstorm` |
| Implement and debug | `stack` + pstack playbooks | astack `astack-work` |
| Review a diff | gstack `review`, pstack `interrogate` | astack `astack-review`, mstack `code-review-iterative`, gstack `codex`, `claude-code` |
| Review a plan | gstack `autoplan` and `plan-*-review` | mstack `design-review-iterative` |
| QA | gstack `qa`, `qa-only` | astack `astack-qa` |
| Ship | gstack `ship`, `land-and-deploy` | astack `astack-ship`, mstack `finish-work-on-local-worktree` |
| Checkpoint and resume | gstack `context-save`, `context-restore`, pstack `recall` | mstack `safe-pause`, `safe-resume` |
| Catch the user up | pstack `ketchup` | pstack `ketchup-video`, mstack `complete-status`, `summarize-this-session` |
| Capture lessons | astack `astack-compound`, pstack `reflect`, `correct` | astack `astack-skills`, gstack `learn` |
| Turn repeats into skills | mstack `surface-usage-patterns`, pstack `automate-me`, gstack `write-skill`, `skillify` | mstack `make-repeatable` |
| Divergent ideas | gstack `office-hours`, `plan-ceo-review`, pstack `swarm`, `arena` | mstack `adhd`, `next-idea` |
| Safety | gstack `careful`, `freeze`, `unfreeze` | gstack `guard` |

`profiles/dedupe.json` holds each decision and its reason. `validate.mjs` fails if a cut skill comes back, if two packs install the same job's skill under one name, if a redirect points at nothing, or if any kept skill still names a cut one. Kept astack skills that mentioned cut ones are pointed at their replacements at install time (`astack-brainstorm` → `spec`, `astack-work` → `stack`, `astack-review` → `review`, `astack-qa` → `qa`, `astack-ship` → `ship`, `astack-skills` → `correct`).

pstack's `principle-*` skills sit beside procedure skills on purpose: the principle is the rule, the skill is the procedure it points to (for example `principle-explain-the-number` sends performance numbers to `benchmark-checklist`). Those pairs are layers, not repeats.

## Install

Needs Node 18+, git, and [Bun](https://bun.sh) 1.0+ for gstack.

```bash
git clone https://github.com/chasehammett/zstack.git && cd zstack
node scripts/install.mjs                  # Claude Code: ~/.claude/skills + ~/.claude/agents + gstack
```

Then in Claude Code, start a task with `/stack`, or just describe the work.

| Option | Effect |
| --- | --- |
| `--harness claude,codex` or `--harness all` | Also install for Codex, OpenCode, pi, Grok, Antigravity. Codex, OpenCode, pi and Grok share `~/.agents/skills`. |
| `--project <dir>` | Install into `<dir>/.claude/skills` (or `.agents/skills`) instead of your home folder |
| `--source p,a,m` | Only these packs (the router always installs) |
| `--skill tdd,decision-card` | Only these skills |
| `--no-gstack` | Skip gstack |
| `--gstack-latest` | gstack at upstream `main` instead of the pinned commit |
| `--gstack-args "..."` | Extra flags for gstack's `./setup` |
| `--replace` | Replace same-named skill folders zstack did not install, after moving them to `.zstack-backups/<timestamp>/` |
| `--uninstall` | Remove what zstack installed. gstack stays; remove it with its own tooling. |
| `--dry-run` | Print the plan only |

The installer never overwrites a folder it did not create unless you pass `--replace`. It records what it owns in `<skills root>/.zstack-manifest.json`. Env overrides: `HARNESS_SKILLS_CLAUDE_DIR`, `HARNESS_SKILLS_CODEX_DIR` (and the same for each harness), `CLAUDE_CONFIG_DIR`.

gstack has no installer for pi or Grok, so those harnesses get the markdown packs only. gstack's update check and second-model reviews are on by default and telemetry is opt-in; see its [privacy doc](https://github.com/garrytan/gstack/blob/main/docs/privacy.md).

## How the merge works

- **Vendored files are untouched.** `skills/p`, `skills/a`, `skills/m` match their pinned upstream commits byte for byte, so syncs merge cleanly.
- **Fixes apply at install time** (`scripts/transform.mjs`, `overlays/`):
  - mstack skills ran as Claude Code plugin skills. `${CLAUDE_PLUGIN_ROOT}` becomes the skill's own folder, where its helper script is copied.
  - astack's hardcoded `~/.agents/skills/` becomes the real install folder.
  - pstack's subagents name Cursor models, so their `model:` becomes `inherit`.
  - `poteto-mode` gets a section mapping Cursor-only tools (`/deslop`, `control-ui`) to gstack's `/review`, `/browse` and `/qa`.
  - References to cut skills are pointed at their replacements (see No duplicates).
  - After gstack's setup, its `_gstack-command` router alias is removed. `/gstack-upgrade` relinks it; re-run the zstack installer afterward.
- **Skills install flat**, one folder per skill, which is how Claude Code and the other harnesses discover them. Folder prefixes in this repo (`p/`, `a/`, `m/`) only record the source. `validate.mjs` fails on any duplicate name, including a clash with gstack's skills.

Also left out: pstack's Cursor-only `automations/benny` and mstack's personal plugins (notes, portfolio, social-media fetchers, vedic-chart, tabroom). 3metajun/mstack is not vendored because 59 of its 63 skills are pstack; its install-root layout is reused in `profiles/harnesses.json`.

## Updating from upstream

Pins live in `profiles/upstreams.json`. Keep pristine upstream copies on an `upstream` branch and your edits on `main`:

```bash
git switch upstream
node scripts/sync-upstream.mjs --latest      # move every pin to upstream HEAD and re-copy
node scripts/validate.mjs                    # catches new name clashes or stale notices
git commit -am "upstream: sync"
git switch main && git merge upstream
```

`--only pstack` limits a sync to one source. After moving a pin, update its commit in `THIRD_PARTY_NOTICES.md`; validate fails until you do. Do not edit files under `skills/p`, `skills/a` or `skills/m` on `main`. Put changes in `overlays/<skill>.md` or `scripts/transform.mjs` so the next sync does not undo them.

## Checks

```bash
npm test        # installer tests against throwaway home folders
npm run validate
```

CI runs both on every push.

## License

zstack's own files are MIT (see `LICENSE`). Each vendored pack keeps its MIT license and copyright; see `THIRD_PARTY_NOTICES.md` and `licenses/`.
