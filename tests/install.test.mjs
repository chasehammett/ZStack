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

test('install-time rewrites leave no plugin-only paths behind', () => {
  const home = tmpHome();
  run(home);
  const root = path.join(home, '.claude', 'skills');
  const pause = fs.readFileSync(path.join(root, 'safe-pause', 'SKILL.md'), 'utf8');
  assert.ok(!pause.includes('CLAUDE_PLUGIN_ROOT'));
  assert.ok(pause.includes(path.join(root, 'safe-pause', 'scripts', 'pause_state.py')));
  assert.ok(!/\/dev:safe-resume/.test(pause));
  const card = fs.readFileSync(path.join(root, 'decision-card', 'SKILL.md'), 'utf8');
  assert.ok(!card.includes('CLAUDE_PLUGIN_ROOT'));
  const docs = fs.readFileSync(path.join(root, 'astack-docs', 'SKILL.md'), 'utf8');
  assert.ok(docs.includes(`${root}/astack-docs/lint/lint.ts`));
  const agent = fs.readFileSync(path.join(home, '.claude', 'agents', 'poteto-agent.md'), 'utf8');
  assert.match(agent, /^model: inherit$/m);
  const mode = fs.readFileSync(path.join(root, 'poteto-mode', 'SKILL.md'), 'utf8');
  assert.ok(mode.includes('## zstack mapping'));
});

test('copied helper scripts run', () => {
  const home = tmpHome();
  run(home);
  const root = path.join(home, '.claude', 'skills');
  for (const s of ['safe-pause/scripts/pause_state.py', 'decision-card/scripts/decision_card_check.py']) {
    const r = spawnSync('python3', [path.join(root, s), '--help'], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${s}: ${r.stderr}`);
  }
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
  run(home2, '--skill', 'adhd,tdd');
  assert.deepEqual(fs.readdirSync(path.join(home2, '.claude', 'skills')).filter((d) => !d.startsWith('.')).sort(), ['adhd', 'stack', 'tdd']);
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
  const { code } = run(home, '--project', proj, '--skill', 'adhd');
  assert.equal(code, 0);
  assert.ok(fs.existsSync(path.join(proj, '.claude', 'skills', 'adhd', 'SKILL.md')));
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
