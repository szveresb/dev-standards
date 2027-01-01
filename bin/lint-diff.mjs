#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const TEST_OR_GENERATED_PATTERNS = [
  /^src\/test\//u,
  /(?:^|\/)[^/]+\.(?:test|spec)\.[cm]?[jt]sx?$/u,
  /^e2e\//u,
  /^supabase\/functions\//u,
  /^src\/integrations\/supabase\/types\.ts$/u,
];

export function resolveGitBin() {
  if (process.env.GIT_BIN && existsSync(process.env.GIT_BIN)) {
    return process.env.GIT_BIN;
  }
  const direct = spawnSync('git', ['--version'], { encoding: 'utf8' });
  if (direct.status === 0) {
    return 'git';
  }
  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Program Files\\Git\\cmd\\git.exe',
      'C:\\Program Files\\Git\\bin\\git.exe',
    ];
    const localAppData = process.env.LOCALAPPDATA;
    if (localAppData) {
      const ghDesktopDir = join(localAppData, 'GitHubDesktop');
      if (existsSync(ghDesktopDir)) {
        const apps = readdirSync(ghDesktopDir)
          .filter((name) => name.startsWith('app-'))
          .sort()
          .reverse();
        for (const app of apps) {
          candidates.push(join(ghDesktopDir, app, 'resources', 'app', 'git', 'cmd', 'git.exe'));
        }
      }
    }
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  }
  throw new Error('Git executable not found. Add git to PATH or set GIT_BIN.');
}

export function isProductionTsFile(relPath) {
  const normalized = relPath.replaceAll('\\', '/').replace(/^\.\//u, '');
  if (!/^src\/.+\.tsx?$/u.test(normalized)) {
    return false;
  }
  return !TEST_OR_GENERATED_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function collectChangedProductionFiles(repoDir, baseRef = 'origin/develop') {
  const gitBin = resolveGitBin();
  const cwd = resolve(repoDir);
  const files = new Set();

  const diffCheck = spawnSync(
    gitBin,
    ['-C', cwd, 'diff', '--name-only', '--diff-filter=ACMR', `${baseRef}...HEAD`],
    { encoding: 'utf8' },
  );
  if (diffCheck.status === 0) {
    for (const line of diffCheck.stdout.split(/\r?\n/u)) {
      const trimmed = line.trim();
      if (trimmed) files.add(trimmed);
    }
  }

  const workingTree = execFileSync(
    gitBin,
    ['-C', cwd, 'status', '--porcelain', '-uall'],
    { encoding: 'utf8' },
  );
  for (const line of workingTree.split(/\r?\n/u)) {
    if (!line || line.length < 4) continue;
    const status = line.slice(0, 2);
    if (status.includes('D')) continue;
    const filePath = line.slice(3).trim().replace(/^"(.*)"$/u, '$1');
    if (filePath) files.add(filePath);
  }

  return [...files]
    .filter(isProductionTsFile)
    .filter((relPath) => existsSync(resolve(cwd, relPath)))
    .sort();
}

export function buildStrictDiffEslintArgs(files) {
  return [
    '--no-warn-ignored',
    '--rule',
    '@typescript-eslint/no-explicit-any: error',
    '--rule',
    'no-console: [error, {allow: [warn, error]}]',
    '--rule',
    'no-restricted-imports: [error, {patterns: ["../../../*", "../../../../*"]}]',
    ...files,
  ];
}

function parseArgs(argv) {
  const opts = { base: 'origin/develop', cwd: process.cwd(), dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--base' && argv[i + 1]) {
      opts.base = argv[i + 1];
      i += 1;
    } else if (token === '--cwd' && argv[i + 1]) {
      opts.cwd = resolve(argv[i + 1]);
      i += 1;
    } else if (token === '--dry-run') {
      opts.dryRun = true;
    }
  }
  return opts;
}

export function resolveEslintRunner(cwd) {
  const localEslintJs = resolve(cwd, 'node_modules/eslint/bin/eslint.js');
  if (existsSync(localEslintJs)) {
    return { cmd: process.execPath, prefixArgs: [localEslintJs], shell: false };
  }
  return { cmd: 'npx', prefixArgs: ['eslint'], shell: process.platform === 'win32' };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const files = collectChangedProductionFiles(opts.cwd, opts.base);
  if (files.length === 0) {
    console.log(`dev-standards-lint-diff: 0 changed production TypeScript files against ${opts.base}.`);
    return;
  }

  const eslintArgs = buildStrictDiffEslintArgs(files);
  if (opts.dryRun) {
    console.log(JSON.stringify({ base: opts.base, files, eslintArgs }, null, 2));
    return;
  }

  const runner = resolveEslintRunner(opts.cwd);
  const result = spawnSync(runner.cmd, [...runner.prefixArgs, ...eslintArgs], {
    cwd: opts.cwd,
    stdio: 'inherit',
    shell: runner.shell,
  });
  if (result.error) {
    console.error(`dev-standards-lint-diff failed to spawn ESLint: ${result.error.message}`);
  }
  process.exitCode = result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
