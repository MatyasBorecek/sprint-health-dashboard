#!/usr/bin/env node
// Architecture guard: enforces the layer rules from docs/ARCHITECTURE.md.
// Fast (plain file scan, no TS compiler) so it can run as a Claude Code Stop hook and in CI.
// Usage: node scripts/check-architecture.mjs [--quiet]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'src', 'app');

/** Layer of a file, from its path under src/app. */
function layerOf(file) {
  const rel = relative(APP, file).split(sep);
  if (rel[0] === '..')
    return relative(ROOT, file).startsWith('src' + sep + 'testing') ? 'testing' : 'outside';
  if (rel.length === 1) return 'root'; // app.ts, app.config.ts, app.routes.ts
  if (rel[0] === 'features') return `features/${rel[1]}`;
  if (rel[0] === 'shared') return 'shared';
  return rel[0]; // domain | import | data-access | core
}

/** Which layers each layer may import. 'features/*' means any feature (only root may). */
const ALLOWED = {
  domain: ['domain'],
  import: ['import', 'domain'],
  'data-access': ['data-access', 'import', 'domain'],
  shared: ['shared', 'domain'],
  core: ['core', 'shared', 'data-access', 'domain'],
  feature: ['shared', 'core', 'data-access', 'domain'], // + its own feature folder
  root: ['root', 'core', 'shared', 'data-access', 'domain', 'features/*'],
};

/** Packages a pure layer may use. Everything else (Angular, browser libs) is banned there. */
const PURE_LAYERS = { domain: [], import: ['papaparse'] };

/** Calls that make code non-deterministic; banned in pure layers (outside specs). */
const IMPURE_CALLS = [
  [/\bnew Date\(\s*\)/, 'new Date() without an argument — take "now" as a parameter'],
  [/\bDate\.now\(/, 'Date.now() — take "now" as a parameter'],
  [/\bMath\.random\(/, 'Math.random() — take ids/randomness as a parameter'],
  [/\b(window|document|localStorage|indexedDB)\./, 'browser global — pure layers run anywhere'],
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts')) out.push(p);
  }
  return out;
}

const IMPORT_RE =
  /^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/gm;

const violations = [];
const files = walk(APP);

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const isSpec = file.endsWith('.spec.ts');
  const from = layerOf(file);
  const fromKind = from.startsWith('features/') ? 'feature' : from;
  const relFile = relative(ROOT, file).split(sep).join('/');

  for (const m of source.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2] ?? m[3];
    const line = source.slice(0, m.index).split('\n').length;
    const where = `${relFile}:${line}`;

    if (spec.startsWith('.')) {
      const target = resolve(dirname(file), spec);
      // A barrel import ('../domain') points at a folder: classify it by the folder, not its parent.
      const isDir = existsSync(target) && statSync(target).isDirectory();
      const to = layerOf(isDir ? join(target, 'index.ts') : target);
      if (to === 'testing') {
        if (!isSpec) violations.push(`${where} — only *.spec.ts may import src/testing`);
        continue;
      }
      if (to === from) continue;
      const allowed = ALLOWED[fromKind] ?? [];
      const ok =
        allowed.includes(to) ||
        (to.startsWith('features/') && allowed.includes('features/*') && fromKind === 'root');
      if (!ok) violations.push(`${where} — layer "${from}" must not import "${to}" (${spec})`);
    } else if (from in PURE_LAYERS) {
      const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      const testOnly = isSpec && (pkg === 'vitest' || pkg === '@angular/core');
      if (!PURE_LAYERS[from].includes(pkg) && !testOnly) {
        violations.push(`${where} — pure layer "${from}" must not depend on package "${pkg}"`);
      }
    }
  }

  if (from in PURE_LAYERS && !isSpec) {
    source.split('\n').forEach((text, i) => {
      if (/^\s*(\/\/|\*)/.test(text)) return;
      for (const [re, why] of IMPURE_CALLS) {
        if (re.test(text)) violations.push(`${relFile}:${i + 1} — ${why}`);
      }
    });
  }
}

if (violations.length) {
  console.error(
    `Architecture check failed (${violations.length}). Rules: docs/ARCHITECTURE.md#layers\n`,
  );
  for (const v of violations) console.error('  ' + v);
  process.exit(1);
}
if (!process.argv.includes('--quiet'))
  console.log(`Architecture check passed (${files.length} files).`);
