#!/usr/bin/env node
// Refresh vendored skills from their upstreams at the refs pinned in profiles/upstreams.json.
//
//   node scripts/sync-upstream.mjs                 re-copy every source at its pinned ref
//   node scripts/sync-upstream.mjs --latest        move each pin to the upstream default branch first
//   node scripts/sync-upstream.mjs --only pstack   one source
//
// Run it on the `upstream` branch, commit, then merge `upstream` into `main` (see README).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, readJson, copyDir, parseArgs } from './lib.mjs';

const args = parseArgs(process.argv.slice(2), { bool: ['latest', 'help'], value: ['only'] });
if (args.help) {
  console.log(fs.readFileSync(new URL(import.meta.url)).toString().split('\n').slice(1, 8).join('\n'));
  process.exit(0);
}

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const upstreams = readJson('profiles/upstreams.json');
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'zstack-sync-'));

function fetchAt(key, cfg, { blobless = false } = {}) {
  const dir = path.join(tmpRoot, key);
  fs.mkdirSync(dir);
  git(dir, 'init', '-q');
  git(dir, 'remote', 'add', 'origin', cfg.repo);
  if (args.latest) {
    cfg.ref = git(dir, 'ls-remote', 'origin', 'HEAD').split(/\s+/)[0];
  }
  const filter = blobless ? ['--filter=blob:none'] : [];
  git(dir, 'fetch', '-q', '--depth', '1', ...filter, 'origin', cfg.ref);
  if (!blobless) git(dir, 'checkout', '-q', 'FETCH_HEAD');
  return dir;
}

function vendor(key, cfg) {
  const src = fetchAt(key, cfg);
  const dest = path.join(ROOT, 'skills', cfg.prefix);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });

  const picks = cfg.skills.pick
    ?? fs.readdirSync(path.join(src, cfg.skills.from))
      .filter((n) => !(cfg.skills.exclude ?? []).includes(n))
      .filter((n) => fs.existsSync(path.join(src, cfg.skills.from, n, 'SKILL.md')))
      .map((n) => ({ from: `${cfg.skills.from}/${n}` }));

  for (const pick of picks) {
    const from = path.join(src, pick.from);
    if (!fs.existsSync(path.join(from, 'SKILL.md'))) throw new Error(`${key}: no SKILL.md at ${pick.from}`);
    const to = path.join(dest, path.basename(pick.from));
    copyDir(from, to);
    for (const script of pick.scripts ?? []) {
      fs.mkdirSync(path.join(to, 'scripts'), { recursive: true });
      fs.copyFileSync(path.join(src, script), path.join(to, 'scripts', path.basename(script)));
    }
  }

  if (cfg.agents) {
    const agentsDest = path.join(ROOT, 'agents', cfg.prefix);
    fs.rmSync(agentsDest, { recursive: true, force: true });
    copyDir(path.join(src, cfg.agents.from), agentsDest);
  }

  fs.copyFileSync(path.join(src, 'LICENSE'), path.join(ROOT, 'licenses', `${key}.LICENSE`));
  console.log(`${key}: ${picks.length} skills at ${cfg.ref.slice(0, 7)}`);
}

function snapshotGstack(key, cfg) {
  const src = fetchAt(key, cfg, { blobless: true });
  const files = git(src, 'ls-tree', '-r', '--name-only', 'FETCH_HEAD').split('\n');
  const names = new Set(['gstack']);
  for (const f of files) {
    const m = f.match(/^([^/]+)\/SKILL\.md(\.tmpl)?$/);
    if (m) names.add(m[1]);
  }
  const packs = JSON.parse(git(src, 'show', 'FETCH_HEAD:packs/skill-packs.json')).packs;
  const packMap = Object.fromEntries(Object.entries(packs).filter(([, p]) => p.skills).map(([k, p]) => [k, p.skills]));
  const license = git(src, 'show', 'FETCH_HEAD:LICENSE');
  fs.writeFileSync(path.join(ROOT, 'licenses', `${key}.LICENSE`), `${license}\n`);
  fs.writeFileSync(
    path.join(ROOT, 'profiles', 'gstack-skills.json'),
    `${JSON.stringify({ ref: cfg.ref, skills: [...names].sort(), packs: packMap }, null, 2)}\n`,
  );
  console.log(`${key}: ${names.size} skill names snapshotted at ${cfg.ref.slice(0, 7)}`);
}

function referenceLicense(key, cfg) {
  const src = fetchAt(key, cfg, { blobless: true });
  fs.writeFileSync(path.join(ROOT, 'licenses', `${key}.LICENSE`), `${git(src, 'show', 'FETCH_HEAD:LICENSE')}\n`);
  console.log(`${key}: license refreshed at ${cfg.ref.slice(0, 7)}`);
}

try {
  fs.mkdirSync(path.join(ROOT, 'licenses'), { recursive: true });
  for (const [key, cfg] of Object.entries(upstreams)) {
    if (args.only && args.only !== key) continue;
    if (cfg.mode === 'vendor') vendor(key, cfg);
    else if (cfg.mode === 'external') snapshotGstack(key, cfg);
    else if (cfg.mode === 'reference') referenceLicense(key, cfg);
  }
  if (args.latest) {
    fs.writeFileSync(path.join(ROOT, 'profiles', 'upstreams.json'), `${JSON.stringify(upstreams, null, 2)}\n`);
  }
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
