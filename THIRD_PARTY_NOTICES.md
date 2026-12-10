# Third-party notices

zstack bundles or installs work from the projects below. Each is MIT licensed; the full license text for each is in `licenses/`. Vendored files are kept byte-identical to the pinned commit. zstack's changes are applied at install time by `scripts/transform.mjs` and `overlays/`.

| Source | Upstream | Pinned commit | Copyright | Used as | License file |
| --- | --- | --- | --- | --- | --- |
| gstack | https://github.com/garrytan/gstack | 521f99f4be3844fab312ca2ddd343261cfd746de | Copyright (c) 2026 Garry Tan | Not vendored. Cloned and set up by `scripts/install.mjs` with `codex`, `claude-code`, `guard` and `learn` left out as duplicates. | `licenses/gstack.LICENSE` |
| pstack | https://github.com/backnotprop/pstack (mirror of https://github.com/cursor/plugins/tree/main/pstack) | d2a8892eeb504f95287f25de77deb521706b704c | Copyright (c) 2026 Lauren Tan | `skills/p/` (58 skills; `poteto-help` and `ketchup-video` cut as duplicates), `agents/p/` | `licenses/pstack.LICENSE` |
| astack | https://github.com/andthezhang/astack | e41ff41fe923edb1291e1b85a74a7ab5a01a29b5 | Copyright (c) 2026 Andy Zhang | `skills/a/` (3 skills; the rest are cut as duplicates, see `profiles/dedupe.json`) | `licenses/astack.LICENSE` |
| mstack | https://github.com/mayank-io/mstack | f1031ac54662e70934b66400c08138b67cc41daf | Copyright (c) 2026 Mayank Kumar | `skills/m/` (4 skills, plus `decision_card_check.py` copied into `decision-card`) | `licenses/mstack.LICENSE` |
| mstack installer | https://github.com/3metajun/mstack | 15fbf8c04ab5c9a0cd23896374d7311f3095b7b2 | Copyright (c) 2026 3metaJun | Install-root layout in `profiles/harnesses.json`; no files copied | `licenses/mstack-installer.LICENSE` |

## Changes zstack makes at install time

- **mstack skills:** `${CLAUDE_PLUGIN_ROOT}` becomes the skill's own install folder.
- **astack skills:** the hardcoded `~/.agents/skills/` path becomes the folder the skills were installed into, and references to cut astack skills name their replacements.
- **pstack agents:** the Cursor model name in `model:` becomes `inherit` for Claude Code.
- **pstack poteto-mode:** `overlays/poteto-mode.md` is appended, mapping Cursor-only tools to gstack skills.
