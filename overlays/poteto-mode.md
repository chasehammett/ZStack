## zstack mapping

Installed through zstack, so the Cursor-only tools named above resolve to skills that are installed next to this one:

- **`/deslop` before commit** → run **no-comments**, then gstack's `/review` on the diff. Cut slop it flags before committing.
- **`control-ui`** → gstack's `/browse` to drive the page, `/qa` to test and fix, `/qa-only` to report.
- **`control-cli`** → tmux or a PTY, as the Harness section says.
- **Shipping playbook** → gstack's `/ship` opens the PR, `/land-and-deploy` merges and deploys, `/canary` watches production.
- **Pause safely playbook** → follow the pausing rule in the `stack` skill, then `/context-save`; `/context-restore` picks it up.
- If gstack is not installed, fall back to the Harness section.
