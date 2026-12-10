#!/usr/bin/env node
// zstack installer.
//
//   node scripts/install.mjs                         Claude Code, user scope, plus gstack
//   node scripts/install.mjs --harness claude,codex  several harnesses (or --harness all)
//   node scripts/install.mjs --project .             into ./.claude/skills (or ./.agents/skills)
//   node scripts/install.mjs --source p,a            only pstack and astack skills (stack router always included)
//   node scripts/install.mjs --skill tdd,decision-card  only these skills (plus the stack router)
//   node scripts/install.mjs --no-gstack             skip gstack
//   node scripts/install.mjs --gstack-latest         gstack at upstream main instead of the pinned ref
//   node scripts/install.mjs --gstack-args "--pack core"   extra flags for gstack ./setup
//   node scripts/install.mjs --replace               back up and replace skill folders zstack does not own
//   node scripts/install.mjs --uninstall             remove what zstack installed (gstack is left alone)
//   node scripts/install.mjs --dry-run               print the plan, change nothing
//
// Folders that zstack did not install are never overwritten without --replace;
// --replace moves them to <root>/../.zstack-backups/<timestamp>/ first.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, readJson, listSkills, copyDir, walkFiles, parseArgs } from './lib.mjs';
import { transformText, transformAgent, overlayFor, TEXT_EXT } from './transform.mjs';

const MANIFEST = '.zstack-manifest.json';

let args;
try {
  args = parseArgs(process.argv.slice(2), {
    bool: ['no-gstack', 'gstack-latest', 'replace', 'uninstall', 'dry-run', 'help'],
    value: ['harness', 'project', 'source', 'skill', 'gstack-args', 'home'],
  });
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
if (args.help) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 17).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

const HOME = args.home ? path.resolve(args.home) : os.homedir();
const DRY = args['dry-run'];
const harnesses = readJson('profiles/harnesses.json');
delete harnesses._source;
const upstreams = readJson('profiles/upstreams.json');
const dedupe = readJson('profiles/dedupe.json');
const prefixToKey = Object.fromEntries(Object.entries(upstreams).filter(([, c]) => c.prefix).map(([k, c]) => [c.prefix, k]));
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const log = (...m) => console.log(...m);

// ---------- what to install ----------
const harnessNames = !args.harness ? ['claude']
  : args.harness === 'all' ? Object.keys(harnesses)
  : args.harness.split(',').map((s) => s.trim()).filter(Boolean);
for (const h of harnessNames) {
  if (!harnesses[h]) { console.error(`Unknown harness "${h}". Known: ${Object.keys(harnesses).join(', ')}, all`); process.exit(2); }
}

let skills = listSkills();
if (args.source) {
  const keep = new Set(args.source.split(','));
  for (const k of keep) if (!prefixToKey[k]) { console.error(`Unknown source "${k}". Known: ${Object.keys(prefixToKey).join(', ')}`); process.exit(2); }
  skills = skills.filter((s) => s.source === 'zstack' || keep.has(s.source));
}
if (args.skill) {
  const keep = new Set(args.skill.split(','));
  const known = new Set(skills.map((s) => s.name));
  for (const k of keep) if (!known.has(k)) { console.error(`Unknown skill "${k}"`); process.exit(2); }
  skills = skills.filter((s) => s.source === 'zstack' || keep.has(s.name));
}
const localNames = new Set(listSkills().map((s) => s.name));

// ---------- where ----------
function rootFor(h) {
  const cfg = harnesses[h];
  if (args.project) return path.join(path.resolve(args.project), ...cfg.project);
  if (process.env[cfg.envDir]) return path.resolve(process.env[cfg.envDir]);
  if (cfg.configEnv && process.env[cfg.configEnv]) return path.join(path.resolve(process.env[cfg.configEnv]), 'skills');
  return path.join(HOME, ...cfg.user);
}
const targets = new Map(); // root -> [harness...]
for (const h of harnessNames) {
  const r = rootFor(h);
  if (!targets.has(r)) targets.set(r, []);
  targets.get(r).push(h);
}

// ---------- helpers ----------
function readManifest(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, MANIFEST), 'utf8')); }
  catch { return { skills: {}, agents: {} }; }
}
function writeManifest(root, m) {
  if (DRY) return;
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, MANIFEST), `${JSON.stringify(m, null, 2)}\n`);
}
function backup(root, p) {
  const dest = path.join(path.dirname(root), '.zstack-backups', stamp, path.basename(root), path.basename(p));
  if (!DRY) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(p, dest);
  }
  return dest;
}
function refFor(source) {
  return source === 'zstack' ? 'local' : upstreams[prefixToKey[source]].ref.slice(0, 12);
}

function installSkill(skill, root, manifest, report) {
  const dest = path.join(root, skill.name);
  const owned = manifest.skills[skill.name];
  if (fs.existsSync(dest) && !owned) {
    if (!args.replace) { report.skipped.push(`${skill.name} (exists, not installed by zstack; use --replace)`); return; }
    report.backedUp.push(`${skill.name} -> ${backup(root, dest)}`);
  }
  if (DRY) { report.installed.push(skill.name); return; }
  fs.rmSync(dest, { recursive: true, force: true });
  copyDir(skill.dir, dest);
  for (const file of walkFiles(dest)) {
    if (!TEXT_EXT.has(path.extname(file))) continue;
    const before = fs.readFileSync(file, 'utf8');
    const after = transformText(before, { source: skill.source, skillDir: dest, root, localNames });
    if (after !== before) fs.writeFileSync(file, after);
  }
  const overlay = overlayFor(skill.name);
  if (overlay) fs.appendFileSync(path.join(dest, 'SKILL.md'), `\n${overlay}`);
  manifest.skills[skill.name] = { source: skill.source, ref: refFor(skill.source) };
  report.installed.push(skill.name);
}

function installAgents(root, manifest, report) {
  const agentsRoot = args.project
    ? path.join(path.resolve(args.project), '.claude', 'agents')
    : path.join(path.dirname(root), 'agents');
  const agentsDir = path.join(ROOT, 'agents');
  if (!fs.existsSync(agentsDir)) return;
  for (const prefix of fs.readdirSync(agentsDir)) {
    if (args.source && !args.source.split(',').includes(prefix)) continue;
    for (const f of fs.readdirSync(path.join(agentsDir, prefix))) {
      if (!f.endsWith('.md')) continue;
      const dest = path.join(agentsRoot, f);
      if (fs.existsSync(dest) && !manifest.agents[f]) {
        if (!args.replace) { report.skipped.push(`agent ${f} (exists; use --replace)`); continue; }
        report.backedUp.push(`agent ${f} -> ${backup(agentsRoot, dest)}`);
      }
      if (!DRY) {
        fs.mkdirSync(agentsRoot, { recursive: true });
        fs.writeFileSync(dest, transformAgent(fs.readFileSync(path.join(agentsDir, prefix, f), 'utf8')));
      }
      manifest.agents[f] = { source: prefix, path: dest };
      report.installed.push(`agent ${f}`);
    }
  }
}

function uninstall(root, report) {
  const manifest = readManifest(root);
  for (const name of Object.keys(manifest.skills)) {
    if (!DRY) fs.rmSync(path.join(root, name), { recursive: true, force: true });
    report.removed.push(name);
  }
  for (const [f, info] of Object.entries(manifest.agents ?? {})) {
    if (!DRY) fs.rmSync(info.path, { force: true });
    report.removed.push(`agent ${f}`);
  }
  if (!DRY) fs.rmSync(path.join(root, MANIFEST), { force: true });
}

function run(cmd, argv, opts = {}) {
  if (DRY) { log(`  would run: ${cmd} ${argv.join(' ')}${opts.cwd ? `  (in ${opts.cwd})` : ''}`); return 0; }
  const r = spawnSync(cmd, argv, { stdio: 'inherit', ...opts });
  if (r.error) throw r.error;
  return r.status;
}

function installGstack() {
  const hosts = [...new Set(harnessNames.map((h) => harnesses[h].gstackHost).filter(Boolean))];
  const noHost = harnessNames.filter((h) => !harnesses[h].gstackHost);
  if (noHost.length) log(`gstack: no installer for ${noHost.join(', ')}; skipped there.`);
  if (!hosts.length) return;
  if (args.project) {
    log('gstack: project installs are not automated. From the project root run:');
    log(`  git clone --depth 1 ${upstreams.gstack.repo} .claude/skills/gstack && cd .claude/skills/gstack && ./setup --local`);
    return;
  }
  const dir = harnessNames.includes('claude') ? path.join(rootFor('claude'), 'gstack') : path.join(HOME, 'gstack');
  if (fs.existsSync(dir)) {
    log(`gstack: already at ${dir}; leaving it alone (run /gstack-upgrade inside your agent to update).`);
  } else {
    const ref = upstreams.gstack.ref;
    log(`gstack: cloning into ${dir} at ${args['gstack-latest'] ? 'upstream main' : ref.slice(0, 12)}`);
    if (run('git', ['clone', '-q', '--depth', '1', upstreams.gstack.repo, dir]) !== 0) throw new Error('gstack clone failed');
    if (!args['gstack-latest']) {
      // Keep branch main checked out (so /gstack-upgrade can fast-forward) but at the pinned commit.
      if (run('git', ['fetch', '-q', '--depth', '1', 'origin', ref], { cwd: dir }) !== 0) throw new Error(`gstack: could not fetch pinned ref ${ref}`);
      if (run('git', ['reset', '-q', '--hard', ref], { cwd: dir }) !== 0) throw new Error('gstack: reset to pinned ref failed');
    }
  }
  if (spawnSync('bun', ['--version']).status !== 0 && !DRY) {
    throw new Error('gstack needs Bun 1.0+ (https://bun.sh). Install it, then re-run, or pass --no-gstack.');
  }
  const selection = gstackSelection(dir);
  const extra = args['gstack-args'] ? args['gstack-args'].split(/\s+/).filter(Boolean) : [];
  for (const host of hosts) {
    const setupArgs = ['--host', host, ...selection, ...extra];
    log(`gstack: ./setup ${setupArgs.join(' ')}`);
    if (run('./setup', setupArgs, { cwd: dir }) !== 0) throw new Error(`gstack setup failed for host ${host}`);
  }
  // gstack always links its own router; zstack's `stack` router replaces it (profiles/dedupe.json).
  if (harnessNames.includes('claude')) {
    for (const name of dedupe.gstack.removeAfterSetup) {
      const p = path.join(rootFor('claude'), name);
      if (DRY) { log(`  would remove duplicate ${p}`); continue; }
      if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); log(`gstack: removed duplicate ${name} (zstack's stack router replaces it)`); }
    }
  }
}

// --pack core --include <every other gstack skill except the duplicates zstack cuts>.
function gstackSelection(dir) {
  const registry = dir && fs.existsSync(path.join(dir, 'packs', 'skill-packs.json'))
    ? Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(dir, 'packs', 'skill-packs.json'), 'utf8')).packs)
      .filter(([, p]) => p.skills).map(([k, p]) => [k, p.skills]))
    : readJson('profiles/gstack-skills.json').packs;
  const inPacks = new Set(dedupe.gstack.packs.flatMap((k) => registry[k] ?? []));
  const exclude = new Set(dedupe.gstack.exclude);
  const include = [...new Set(Object.values(registry).flat())]
    .filter((s) => !inPacks.has(s) && !exclude.has(s)).sort();
  return ['--pack', dedupe.gstack.packs.join(','), '--include', include.join(',')];
}

// ---------- go ----------
let failed = false;
for (const [root, hs] of targets) {
  const report = { installed: [], skipped: [], backedUp: [], removed: [] };
  log(`\n${DRY ? '[dry run] ' : ''}${args.uninstall ? 'Uninstalling from' : 'Installing into'} ${root}  (${hs.join(', ')})`);
  if (args.uninstall) {
    uninstall(root, report);
    log(`  removed ${report.removed.length}: ${report.removed.join(', ') || 'nothing'}`);
    continue;
  }
  const manifest = readManifest(root);
  manifest.agents ??= {};
  for (const s of skills) installSkill(s, root, manifest, report);
  if (hs.some((h) => harnesses[h].agents)) installAgents(root, manifest, report);
  manifest.installedAt = new Date().toISOString();
  writeManifest(root, manifest);
  log(`  installed ${report.installed.length}`);
  if (report.backedUp.length) log(`  backed up ${report.backedUp.length}:\n    ${report.backedUp.join('\n    ')}`);
  if (report.skipped.length) { log(`  skipped ${report.skipped.length}:\n    ${report.skipped.join('\n    ')}`); }
}

if (!args.uninstall && !args['no-gstack']) {
  try { installGstack(); }
  catch (e) { console.error(`\n${e.message}`); failed = true; }
}
process.exit(failed ? 1 : 0);
