import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

export function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) {
      key = kv[1];
      out[key] = kv[2].replace(/^["']|["']$/g, '');
    } else if (key && /^\s+\S/.test(line)) {
      out[key] = `${out[key]} ${line.trim()}`.trim();
    }
  }
  return out;
}

// Every skill in the repo: skills/stack plus skills/<prefix>/<name>.
export function listSkills() {
  const base = path.join(ROOT, 'skills');
  const found = [];
  for (const top of fs.readdirSync(base, { withFileTypes: true })) {
    if (!top.isDirectory()) continue;
    const topDir = path.join(base, top.name);
    if (fs.existsSync(path.join(topDir, 'SKILL.md'))) {
      found.push({ name: top.name, source: 'zstack', dir: topDir });
      continue;
    }
    for (const sub of fs.readdirSync(topDir, { withFileTypes: true })) {
      const dir = path.join(topDir, sub.name);
      if (sub.isDirectory() && fs.existsSync(path.join(dir, 'SKILL.md'))) {
        found.push({ name: sub.name, source: top.name, dir });
      }
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

// Source prefix -> upstream key in profiles/upstreams.json.
export function sourceByPrefix() {
  const up = readJson('profiles/upstreams.json');
  const map = {};
  for (const [key, cfg] of Object.entries(up)) if (cfg.prefix) map[cfg.prefix] = key;
  return map;
}

export function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (entry.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(s), d);
    else fs.copyFileSync(s, d);
  }
}

export function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(p));
    else if (entry.isFile()) out.push(p);
  }
  return out;
}

export function parseArgs(argv, spec) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const [k, inline] = a.slice(2).split('=', 2);
    if (spec.bool?.includes(k)) out[k] = true;
    else if (spec.value?.includes(k)) {
      const v = inline ?? argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`--${k} needs a value`);
      out[k] = v;
    } else throw new Error(`Unknown option --${k}`);
  }
  return out;
}
