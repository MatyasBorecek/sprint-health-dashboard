#!/usr/bin/env node
// Claude Code PostToolUse hook (Edit|Write|MultiEdit): runs Prettier on the file Claude just touched,
// so formatting never shows up as review noise. Never blocks: formatting problems are reported, not fatal.
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, relative, resolve } from 'node:path';

const FORMATTED = new Set(['.ts', '.html', '.scss', '.css', '.json', '.md', '.mjs', '.js']);

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const filePath = input.tool_input?.file_path;
const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
if (!filePath || !FORMATTED.has(extname(filePath))) process.exit(0);

const abs = resolve(filePath);
const rel = relative(root, abs);
if (rel.startsWith('..') || rel.startsWith('node_modules') || rel.endsWith('package-lock.json')) {
  process.exit(0);
}

try {
  const prettier = await import('prettier');
  const options = (await prettier.resolveConfig(abs)) ?? {};
  const info = await prettier.getFileInfo(abs, { ignorePath: resolve(root, '.prettierignore') });
  if (info.ignored || !info.inferredParser) process.exit(0);
  const source = readFileSync(abs, 'utf8');
  const formatted = await prettier.format(source, { ...options, filepath: abs });
  if (formatted !== source) writeFileSync(abs, formatted);
} catch (error) {
  console.error(`prettier skipped ${rel}: ${error instanceof Error ? error.message : error}`);
}
