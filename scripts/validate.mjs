#!/usr/bin/env node
// Repo checks, run in CI and before every push. Exit 1 on any error.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJson, listSkills, parseFrontmatter, walkFiles } from './lib.mjs';
import { transformText } from './transform.mjs';

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);

const upstreams = readJson('profiles/upstreams.json');
const gstack = readJson('profiles/gstack-skills.json');
const skills = listSkills();
const local = new Set();

// 1. Frontmatter and unique names among zstack's own skills.
for (const s of skills) {
  const fm = parseFrontmatter(fs.readFileSync(path.join(s.dir, 'SKILL.md'), 'utf8'));
  if (!fm) { err(`${s.source}/${s.name}: SKILL.md has no frontmatter`); continue; }
  if (!fm.description) err(`${s.source}/${s.name}: no description`);
  if (fm.name && fm.name !== s.name) warnings.push(`${s.source}/${s.name}: frontmatter name "${fm.name}" differs from folder; the folder name is what installs`);
  if (local.has(s.name)) err(`duplicate skill name "${s.name}" across sources`);
  local.add(s.name);
}

// 2. No clash with gstack, which installs into the same skills folder.
const gstackNames = new Set(gstack.skills);
for (const n of local) if (gstackNames.has(n)) err(`"${n}" is also a gstack skill; one would overwrite the other`);
if (gstack.ref !== upstreams.gstack.ref) err('profiles/gstack-skills.json is stale: run node scripts/sync-upstream.mjs --only gstack');

// 3. Every upstream has its license and a notices entry.
const notices = fs.readFileSync(path.join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
for (const [key, cfg] of Object.entries(upstreams)) {
  if (!fs.existsSync(path.join(ROOT, 'licenses', `${key}.LICENSE`))) err(`licenses/${key}.LICENSE missing`);
  if (!notices.includes(cfg.ref)) err(`THIRD_PARTY_NOTICES.md does not list ${key} at ${cfg.ref}`);
}
const prefixes = new Set(Object.values(upstreams).map((c) => c.prefix).filter(Boolean));
for (const s of skills) if (s.source !== 'zstack' && !prefixes.has(s.source)) err(`skills/${s.source} has no upstream in profiles/upstreams.json`);

// 4. Sibling links (`../<name>/SKILL.md`) resolve once skills are installed side by side.
for (const s of skills) {
  const text = fs.readFileSync(path.join(s.dir, 'SKILL.md'), 'utf8');
  for (const m of text.matchAll(/\.\.\/([a-z0-9-]+)\/SKILL\.md/g)) {
    if (m[1] !== '<name>' && !local.has(m[1])) err(`${s.source}/${s.name}: links to ../${m[1]}/SKILL.md, which zstack does not install`);
  }
}

// 5. Dedupe record: cuts are really gone, redirects land on installed skills, no kept file still points at a cut one.
const dedupe = readJson('profiles/dedupe.json');
const gstackInstalled = new Set([...gstackNames].filter((n) => n !== 'gstack' && !dedupe.gstack.exclude.includes(n)));
const installed = new Set([...local, ...gstackInstalled]);
const cutNames = new Set();
const localCutNames = new Set();
for (const c of dedupe.clusters) {
  for (const k of c.keep) if (!k.includes(' ') && !installed.has(k)) err(`dedupe: "${c.job}" keeps "${k}", which is not installed`);
  for (const entry of c.cut) {
    const [pack, name] = entry.split(':');
    cutNames.add(name);
    if (pack === 'gstack') {
      if (gstackInstalled.has(name)) err(`dedupe: gstack "${name}" is cut but still selected for install`);
      if (!gstackNames.has(name) && !dedupe.gstack.removeAfterSetup.includes(name)) err(`dedupe: gstack "${name}" does not exist upstream`);
    } else {
      localCutNames.add(name);
      if (local.has(name)) err(`dedupe: "${name}" is cut but still in skills/`);
    }
  }
}
for (const [from, to] of Object.entries(dedupe.redirects)) {
  if (!cutNames.has(from)) err(`dedupe: redirect from "${from}", which is not a cut skill`);
  if (!installed.has(to)) err(`dedupe: redirect "${from}" -> "${to}", which is not installed`);
}
for (const n of local) if (gstackInstalled.has(n)) err(`"${n}" installs from two packs`);
// gstack's cut names (learn, guard, codex) are ordinary words, so only pack-specific names are scanned.
const cutRe = new RegExp(`(?<![\\w-])(${[...localCutNames].filter((n) => n !== 'astack').join('|')})(?![\\w-])`);
for (const s of skills) {
  for (const file of walkFiles(s.dir)) {
    if (!/\.(md|ts|py|json|ya?ml)$/.test(file)) continue;
    const text = transformText(fs.readFileSync(file, 'utf8'), { source: s.source, skillDir: '/x', root: '/r', localNames: local });
    const m = text.match(cutRe);
    if (m) err(`${path.relative(ROOT, file)} still references cut skill "${m[1]}"`);
  }
}

// 6. Every skill the router names is installed.
const router = fs.readFileSync(path.join(ROOT, 'skills', 'stack', 'SKILL.md'), 'utf8');
for (const m of router.matchAll(/`\/?([a-z][a-z0-9-]+)`/g)) {
  const n = m[1];
  if (['stack'].includes(n)) continue;
  if (!installed.has(n)) err(`router names "${n}", which zstack does not install`);
}

// 7. Overlays target real skills.
for (const f of fs.readdirSync(path.join(ROOT, 'overlays'))) {
  const n = f.replace(/\.md$/, '');
  if (!local.has(n)) err(`overlays/${f} targets unknown skill "${n}"`);
}

for (const w of warnings) console.log(`warn  ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(`\n${skills.length} skills (router + ${[...prefixes].map((p) => `${p}:${skills.filter((s) => s.source === p).length}`).join(' ')}), ${gstackNames.size} gstack names checked. ${errors.length} errors, ${warnings.length} warnings.`);
process.exit(errors.length ? 1 : 0);
