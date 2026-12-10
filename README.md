# zstack

One router over four agent skill packs, installed with one command:

| Pack | Author | What it brings | How it ships here |
| --- | --- | --- | --- |
| [gstack](https://github.com/garrytan/gstack) | Garry Tan | Role-based plan reviews, real-browser QA, ship, deploy, canary, design tools, safety modes | Cloned at a pinned commit and set up with its own `./setup` |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) | Lauren Tan | 24 engineering principles, `poteto-mode`, swarm / arena / interrogate, unslop, verification skills | Vendored in `skills/p/` (60 skills) and `agents/p/` |
| [astack](https://github.com/andthezhang/astack) | Andy Zhang | Task sizing, a repo docs contract, a learn-from-success / learn-from-mistakes loop | Vendored in `skills/a/` (9 skills) |
| [mstack](https://github.com/mayank-io/mstack) | Mayank Kumar | Iterative reviews, safe pause / resume, decision cards, mining sessions for new skills | 14 dev skills vendored in `skills/m/` |

On top of them, `skills/stack` is the single entry point. It sizes a task (SMALL / MEDIUM / LARGE) and picks one owner per stage: idea, plan, build, debug, review, QA, ship, docs, pause, learn, safety. The packs' own routers (`astack`, `poteto-help`, mstack's help) are left out or left manual so only one skill claims to go first.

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
| `--skill tdd,adhd` | Only these skills |
| `--no-gstack` | Skip gstack |
| `--gstack-latest` | gstack at upstream `main` instead of the pinned commit |
| `--gstack-args "--pack core"` | Extra flags for gstack's `./setup` |
| `--replace` | Replace same-named skill folders zstack did not install, after moving them to `.zstack-backups/<timestamp>/` |
| `--uninstall` | Remove what zstack installed. gstack stays; remove it with its own tooling. |
| `--dry-run` | Print the plan only |

The installer never overwrites a folder it did not create unless you pass `--replace`. It records what it owns in `<skills root>/.zstack-manifest.json`. Env overrides: `HARNESS_SKILLS_CLAUDE_DIR`, `HARNESS_SKILLS_CODEX_DIR` (and the same for each harness), `CLAUDE_CONFIG_DIR`.

gstack has no installer for pi or Grok, so those harnesses get the markdown packs only. gstack's update check and second-model reviews are on by default and telemetry is opt-in; see its [privacy doc](https://github.com/garrytan/gstack/blob/main/docs/privacy.md).

## How the merge works

- **Vendored files are untouched.** `skills/p`, `skills/a`, `skills/m` match their pinned upstream commits byte for byte, so syncs merge cleanly.
- **Fixes apply at install time** (`scripts/transform.mjs`, `overlays/`):
  - mstack skills ran as Claude Code plugin skills. `${CLAUDE_PLUGIN_ROOT}` becomes the skill's own folder, where its helper script is copied, and `/dev:safe-pause` style names become `/safe-pause`.
  - astack's hardcoded `~/.agents/skills/` becomes the real install folder.
  - pstack's subagents name Cursor models, so their `model:` becomes `inherit`.
  - `poteto-mode` gets a section mapping Cursor-only tools (`/deslop`, `control-ui`) to gstack's `/review`, `/browse` and `/qa`.
- **Skills install flat**, one folder per skill, which is how Claude Code and the other harnesses discover them. Folder prefixes in this repo (`p/`, `a/`, `m/`) only record the source. `validate.mjs` fails on any duplicate name, including a clash with gstack's skills.

Left out on purpose: pstack's Cursor-only `automations/benny`, the `astack` router, and mstack's personal plugins (notes, portfolio, social-media fetchers, vedic-chart, tabroom). 3metajun/mstack is not vendored because 59 of its 63 skills are pstack; its install-root layout is reused in `profiles/harnesses.json`.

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
