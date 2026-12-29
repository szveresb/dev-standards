#!/usr/bin/env node
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE_MAP = [
  { src: 'templates/AGENTS.md', dest: 'AGENTS.md' },
  { src: 'templates/eslint.config.js', dest: 'eslint.config.js' },
  { src: 'templates/quality-gate.yml', dest: '.github/workflows/quality-gate.yml' },
];

export function bootstrapRepository(targetDir, { force = false, dryRun = false } = {}) {
  const resolvedTarget = resolve(targetDir);
  const actions = [];

  for (const item of TEMPLATE_MAP) {
    const srcPath = join(PACKAGE_ROOT, item.src);
    const destPath = join(resolvedTarget, item.dest);
    const exists = existsSync(destPath);

    if (exists && !force) {
      actions.push({ file: item.dest, status: 'skipped_existing' });
      continue;
    }

    if (!dryRun) {
      mkdirSync(dirname(destPath), { recursive: true });
      copyFileSync(srcPath, destPath);
    }
    actions.push({ file: item.dest, status: exists ? 'overwritten' : 'created' });
  }

  return actions;
}

function parseArgs(argv) {
  const opts = { target: process.cwd(), force: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--target' && argv[i + 1]) {
      opts.target = resolve(argv[i + 1]);
      i += 1;
    } else if (token === '--force') {
      opts.force = true;
    } else if (token === '--dry-run') {
      opts.dryRun = true;
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const actions = bootstrapRepository(opts.target, opts);
  for (const action of actions) {
    console.log(`${action.status}: ${action.file}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
