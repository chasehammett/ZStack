import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INSTALL = path.join(ROOT, 'scripts', 'install.mjs');

function run(home, ...extra) {
  const env = { ...process.env, HOME: home };
  for (const k of Object.keys(env)) if (k.startsWith('HARNESS_SKILLS_') || k === 'CLAUDE_CONFIG_DIR') delete env[k];
  const r = spawnSync(process.execPath, [INSTALL, '--home', home, '--no-gstack', ...extra], { encoding: 'utf8', env });
  return { code: r.status, out: r.stdout + r.stderr };
}
const tmpHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zstack-test-'));
const countSkills = () => {
  let n = 1; // router
  for (const p of ['p', 'a', 'm']) n += fs.readdirSync(path.join(ROOT, 'skills', p)).length;
  return n;
};

test('installs every skill and both agents for Claude Code', () => {
  const home = tmpHome();
  const { code, out } = run(home);
  assert.equal(code, 0, out);
  const root = path.join(home, '.claude', 'skills');
  const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'SKILL.md')));
  assert.equal(dirs.length, countSkills());
  assert.ok(fs.existsSync(path.join(home, '.claude', 'agents', 'poteto-agent.md')));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, '.zstack-manifest.json'), 'utf8'));
  assert.equal(Object.keys(manifest.skills).length, countSkills());
});

test('install-time rewrites leave no plugin-only paths or cut-skill references behind', () => {
  const home = tmpHome();
  run(home);
  const root = path.join(home, '.claude', 'skills');
  const card = fs.readFileSync(path.join(root, 'decision-card', 'SKILL.md'), 'utf8');
  assert.ok(!card.includes('CLAUDE_PLUGIN_ROOT'));
  assert.ok(card.includes(path.join(root, 'decision-card', 'scripts', 'decision_card_check.py')));
  const docs = fs.readFileSync(path.join(root, 'astack-docs', 'SKILL.md'), 'utf8');
  assert.ok(docs.includes(`${root}/astack-docs/lint/lint.ts`));
  const cleanup = fs.readFileSync(path.join(root, 'astack-cleanup', 'SKILL.md'), 'utf8');
  assert.doesNotMatch(cleanup, /astack-(brainstorm|work|review)\b/);
  assert.match(cleanup, /`spec`/);
  const compound = fs.readFileSync(path.join(root, 'astack-compound', 'SKILL.md'), 'utf8');
  assert.match(compound, /use `correct` instead/);
  const agent = fs.readFileSync(path.join(home, '.claude', 'agents', 'poteto-agent.md'), 'utf8');
  assert.match(agent, /^model: inherit$/m);
  const mode = fs.readFileSync(path.join(root, 'poteto-mode', 'SKILL.md'), 'utf8');
  assert.ok(mode.includes('## zstack mapping'));
});

test('no skill cut as a duplicate gets installed', () => {
  const home = tmpHome();
  run(home);
  const root = path.join(home, '.claude', 'skills');
  const dedupe = JSON.parse(fs.readFileSync(path.join(ROOT, 'profiles', 'dedupe.json'), 'utf8'));
  for (const c of dedupe.clusters) {
    for (const entry of c.cut) {
      const name = entry.split(':')[1];
      assert.ok(!fs.existsSync(path.join(root, name)), `${name} should not be installed`);
    }
  }
});

test('gstack gets core plus every non-duplicate skill, and its router alias is removed', () => {
  const home = tmpHome();
  const env = { ...process.env, HOME: home };
  const r = spawnSync(process.execPath, [INSTALL, '--home', home, '--dry-run'], { encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const line = r.stdout.split('\n').find((l) => l.startsWith('gstack: ./setup'));
  assert.ok(line, r.stdout);
  assert.match(line, /--pack core --include \S+/);
  const include = line.match(/--include (\S+)/)[1].split(',');
  for (const cut of ['codex', 'claude-code', 'guard', 'learn']) assert.ok(!include.includes(cut), `${cut} must not be included`);
  for (const want of ['context-save', 'spec', 'land-and-deploy', 'qa-only', 'browse']) assert.ok(include.includes(want), `${want} missing`);
  assert.match(r.stdout, /would remove duplicate .*_gstack-command/);
});

test('copied helper script runs', () => {
  const home = tmpHome();
  run(home);
  const script = path.join(home, '.claude', 'skills', 'decision-card', 'scripts', 'decision_card_check.py');
  const r = spawnSync('python3', [script, '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('never overwrites a folder it did not install, unless --replace', () => {
  const home = tmpHome();
  const mine = path.join(home, '.claude', 'skills', 'tdd');
  fs.mkdirSync(mine, { recursive: true });
  fs.writeFileSync(path.join(mine, 'SKILL.md'), 'my own tdd');
  let r = run(home);
  assert.equal(r.code, 0);
  assert.match(r.out, /tdd \(exists, not installed by zstack/);
  assert.equal(fs.readFileSync(path.join(mine, 'SKILL.md'), 'utf8'), 'my own tdd');
  r = run(home, '--replace');
  assert.equal(r.code, 0);
  assert.notEqual(fs.readFileSync(path.join(mine, 'SKILL.md'), 'utf8'), 'my own tdd');
  const backups = path.join(home, '.claude', '.zstack-backups');
  const [stamp] = fs.readdirSync(backups);
  assert.equal(fs.readFileSync(path.join(backups, stamp, 'skills', 'tdd', 'SKILL.md'), 'utf8'), 'my own tdd');
});

test('re-running updates its own folders without --replace', () => {
  const home = tmpHome();
  run(home);
  const r = run(home);
  assert.equal(r.code, 0);
  assert.doesNotMatch(r.out, /skipped/);
});

test('--source and --skill narrow the install; router always comes along', () => {
  const home = tmpHome();
  run(home, '--source', 'a');
  const root = path.join(home, '.claude', 'skills');
  const dirs = fs.readdirSync(root).filter((d) => !d.startsWith('.'));
  assert.ok(dirs.includes('stack'));
  assert.ok(dirs.every((d) => d === 'stack' || d.startsWith('astack-')));
  const home2 = tmpHome();
  run(home2, '--skill', 'decision-card,tdd');
  assert.deepEqual(fs.readdirSync(path.join(home2, '.claude', 'skills')).filter((d) => !d.startsWith('.')).sort(), ['decision-card', 'stack', 'tdd']);
});

test('shared .agents root is written once for codex, opencode, pi and grok', () => {
  const home = tmpHome();
  const { code, out } = run(home, '--harness', 'codex,opencode,pi,grok');
  assert.equal(code, 0, out);
  assert.equal((out.match(/Installing into/g) || []).length, 1);
  assert.ok(fs.existsSync(path.join(home, '.agents', 'skills', 'stack', 'SKILL.md')));
  assert.ok(!fs.existsSync(path.join(home, '.claude')));
});

test('--project installs into the project folder', () => {
  const home = tmpHome();
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'zstack-proj-'));
  const { code } = run(home, '--project', proj, '--skill', 'decision-card');
  assert.equal(code, 0);
  assert.ok(fs.existsSync(path.join(proj, '.claude', 'skills', 'decision-card', 'SKILL.md')));
  assert.ok(!fs.existsSync(path.join(home, '.claude', 'skills')));
});

test('--uninstall removes only what zstack installed', () => {
  const home = tmpHome();
  const root = path.join(home, '.claude', 'skills');
  fs.mkdirSync(path.join(root, 'keep-me'), { recursive: true });
  fs.writeFileSync(path.join(root, 'keep-me', 'SKILL.md'), 'x');
  run(home);
  const r = run(home, '--uninstall');
  assert.equal(r.code, 0);
  assert.deepEqual(fs.readdirSync(root), ['keep-me']);
  assert.ok(!fs.existsSync(path.join(home, '.claude', 'agents', 'poteto-agent.md')));
});

test('--dry-run writes nothing', () => {
  const home = tmpHome();
  const { code } = run(home, '--dry-run');
  assert.equal(code, 0);
  assert.ok(!fs.existsSync(path.join(home, '.claude')));
});

test('unknown harness, source or skill fails fast', () => {
  const home = tmpHome();
  assert.equal(run(home, '--harness', 'nope').code, 2);
  assert.equal(run(home, '--source', 'z').code, 2);
  assert.equal(run(home, '--skill', 'nope').code, 2);
});

test('validate passes', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'validate.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});
