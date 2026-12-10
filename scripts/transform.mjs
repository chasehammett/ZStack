// Install-time rewrites. Vendored files stay byte-identical to upstream so syncs merge cleanly;
// everything zstack changes about them lives here or in overlays/.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJson } from './lib.mjs';

// Skills cut as duplicates (profiles/dedupe.json) -> the skill that now does their job.
const REDIRECTS = readJson('profiles/dedupe.json').redirects;
const REDIRECT_RE = new RegExp(`(?<![\\w-])(${Object.keys(REDIRECTS).join('|')})(?![\\w-])`, 'g');

const MAYANK_PLUGINS = ['dev', 'ccimprove', 'think'];

// skillDir: absolute install path of this skill. root: the skills root it sits in.
// localNames: every skill name zstack installs (used to rewrite namespaced refs only when they resolve).
export function transformText(text, { source, skillDir, root, localNames }) {
  let out = text;

  if (source === 'm') {
    // mayank-io/mstack skills ran as plugin skills; their helper scripts now live in the skill's own folder.
    out = out
      .replace(/\$\{CLAUDE_PLUGIN_ROOT:\?[^}]*\}/g, skillDir)
      .replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, skillDir);
    // `/dev:safe-pause` -> `/safe-pause`, only for skills that zstack installs.
    const ns = new RegExp(`(^|[^\\w-])(\\/?)(?:${MAYANK_PLUGINS.join('|')}):([a-z0-9-]+)`, 'g');
    out = out.replace(ns, (m, pre, slash, name) => (localNames.has(name) ? `${pre}${slash}${name}` : m));
  }

  if (source === 'a') {
    // astack hardcodes the shared ~/.agents/skills root.
    const target = `${root.replace(/\/$/, '')}/`;
    out = out.replace(/~\/\.agents\/skills\//g, target);
  }

  // Point references at cut duplicates to the skill that replaced them.
  out = out.replace(REDIRECT_RE, (m, name) => REDIRECTS[name]);

  return out;
}

export function overlayFor(name) {
  const p = path.join(ROOT, 'overlays', `${name}.md`);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
}

// Claude Code subagent files: pstack pins Cursor model names that Claude Code cannot resolve.
export function transformAgent(text) {
  return text.replace(/^model:.*$/m, 'model: inherit');
}

export const TEXT_EXT = new Set(['.md', '.txt', '.json', '.yaml', '.yml', '.sh', '.py', '.ts', '.mjs', '.js']);
