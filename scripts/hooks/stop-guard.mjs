#!/usr/bin/env node
// Claude Code Stop hook: before Claude ends a turn, run the fast architecture check.
// Exit 2 feeds the violations back to Claude, which then fixes them instead of stopping.
// stop_hook_active guards against loops: on the second attempt we only warn.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());

const run = spawnSync(
  process.execPath,
  [resolve(root, 'scripts/check-architecture.mjs'), '--quiet'],
  {
    cwd: root,
    encoding: 'utf8',
  },
);

if (run.status === 0) process.exit(0);
process.stderr.write(run.stderr || run.stdout);
process.exit(input.stop_hook_active ? 0 : 2);
