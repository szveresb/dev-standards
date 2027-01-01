import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_IGNORES,
  createReactViteConfig,
} from '../eslint/react-vite.mjs';
import {
  buildStrictDiffEslintArgs,
  collectChangedProductionFiles,
  isProductionTsFile,
  resolveEslintRunner,
  resolveGitBin,
} from '../bin/lint-diff.mjs';
import { bootstrapRepository } from '../bin/bootstrap-repo.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('createReactViteConfig produces strict production rules and relaxed test overrides', async () => {
  const fakeDeps = {
    js: { configs: { recommended: { name: 'js-rec' } } },
    globals: { browser: { window: true } },
    reactHooks: { configs: { recommended: { rules: { 'react-hooks/rules-of-hooks': 'error' } } } },
    reactRefresh: {},
    tseslint: {
      configs: { recommended: [{ name: 'ts-rec' }] },
      config: (...blocks) => blocks,
    },
  };

  const config = await createReactViteConfig({
    deps: fakeDeps,
    extraIgnores: ['generated/**'],
    extraRules: { 'prefer-const': 'error' },
  });

  assert.equal(config.length, 3);
  assert.deepEqual(config[0].ignores, [...DEFAULT_IGNORES, 'generated/**']);
  assert.equal(config[1].rules['@typescript-eslint/no-explicit-any'], 'error');
  assert.deepEqual(config[1].rules['no-console'], ['error', { allow: ['warn', 'error'] }]);
  assert.equal(config[1].rules['no-restricted-imports'][0], 'error');
  assert.equal(config[1].rules['prefer-const'], 'error');
  assert.equal(config[2].rules['@typescript-eslint/no-explicit-any'], 'off');
  assert.equal(config[2].rules['no-console'], 'off');
});

test('tsconfig presets parse cleanly with strict vs ratchet flags', () => {
  const strictCfg = JSON.parse(readFileSync(join(REPO_ROOT, 'tsconfig/react-vite.json'), 'utf8'));
  const ratchetCfg = JSON.parse(readFileSync(join(REPO_ROOT, 'tsconfig/react-vite-ratchet.json'), 'utf8'));

  assert.equal(strictCfg.compilerOptions.strict, true);
  assert.equal(strictCfg.compilerOptions.noUnusedLocals, true);
  assert.equal(ratchetCfg.extends, './react-vite.json');
  assert.equal(ratchetCfg.compilerOptions.strict, false);
  assert.equal(ratchetCfg.compilerOptions.noImplicitAny, false);
});

test('reusable workflow and templates contain required contracts without secrets', () => {
  const qualityYml = readFileSync(join(REPO_ROOT, '.github/workflows/quality-gate.yml'), 'utf8');
  const templateYml = readFileSync(join(REPO_ROOT, 'templates/quality-gate.yml'), 'utf8');
  const templateAgents = readFileSync(join(REPO_ROOT, 'templates/AGENTS.md'), 'utf8');

  assert.match(qualityYml, /workflow_call:/);
  assert.match(qualityYml, /npm audit --omit=dev/);
  assert.match(qualityYml, /docker compose -f/);
  assert.match(templateYml, /szveresb\/dev-standards\/\.github\/workflows\/quality-gate\.yml@v1/);
  assert.match(templateAgents, /GEMINI\.md/);
  assert.doesNotMatch(qualityYml, /ghp_|sk-|eyJ/);
});

test('isProductionTsFile filters production src TypeScript from tests and generated files', () => {
  assert.equal(isProductionTsFile('src/pages/Home.tsx'), true);
  assert.equal(isProductionTsFile('src/lib/math.ts'), true);
  assert.equal(isProductionTsFile('src/test/home.test.tsx'), false);
  assert.equal(isProductionTsFile('src/lib/math.test.ts'), false);
  assert.equal(isProductionTsFile('src/integrations/supabase/types.ts'), false);
  assert.equal(isProductionTsFile('e2e/public.spec.ts'), false);
  assert.equal(isProductionTsFile('README.md'), false);
});

test('collectChangedProductionFiles detects committed and working-tree production TS changes', () => {
  const gitBin = resolveGitBin();
  const tempRepo = mkdtempSync(join(tmpdir(), 'dev-standards-diff-'));
  try {
    execFileSync(gitBin, ['init', '-b', 'develop'], { cwd: tempRepo });
    execFileSync(gitBin, ['config', 'user.name', 'szveresb'], { cwd: tempRepo });
    execFileSync(gitBin, ['config', 'user.email', '151048381+szveresb@users.noreply.github.com'], { cwd: tempRepo });

    mkdirSync(join(tempRepo, 'src/lib'), { recursive: true });
    mkdirSync(join(tempRepo, 'src/test'), { recursive: true });
    writeFileSync(join(tempRepo, 'src/lib/base.ts'), 'export const base = 1;\n');
    execFileSync(gitBin, ['add', '.'], { cwd: tempRepo });
    execFileSync(gitBin, ['commit', '-m', 'init'], { cwd: tempRepo });

    execFileSync(gitBin, ['checkout', '-b', 'feat/sample'], { cwd: tempRepo });
    writeFileSync(join(tempRepo, 'src/lib/feature.ts'), 'export const x = 2;\n');
    writeFileSync(join(tempRepo, 'src/test/feature.test.ts'), 'export const t = 3;\n');
    writeFileSync(join(tempRepo, 'README.md'), '# hello\n');
    execFileSync(gitBin, ['add', '.'], { cwd: tempRepo });
    execFileSync(gitBin, ['commit', '-m', 'add feature'], { cwd: tempRepo });

    // Unstaged production edit + untracked file
    writeFileSync(join(tempRepo, 'src/lib/untracked.tsx'), 'export const Y = () => null;\n');

    const files = collectChangedProductionFiles(tempRepo, 'develop');
    assert.deepEqual(files, ['src/lib/feature.ts', 'src/lib/untracked.tsx']);

    const args = buildStrictDiffEslintArgs(files);
    assert.ok(args.includes('@typescript-eslint/no-explicit-any: error'));
    assert.ok(args.includes('src/lib/feature.ts'));
    assert.ok(args.includes('src/lib/untracked.tsx'));
  } finally {
    rmSync(tempRepo, { recursive: true, force: true });
  }
});

test('bootstrapRepository creates starter files without overwriting existing files unless forced', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'dev-standards-boot-'));
  try {
    writeFileSync(join(tempDir, 'AGENTS.md'), '# Existing custom rules\n');

    const firstPass = bootstrapRepository(tempDir);
    assert.deepEqual(firstPass, [
      { file: 'AGENTS.md', status: 'skipped_existing' },
      { file: 'eslint.config.js', status: 'created' },
      { file: '.github/workflows/quality-gate.yml', status: 'created' },
    ]);
    assert.equal(readFileSync(join(tempDir, 'AGENTS.md'), 'utf8'), '# Existing custom rules\n');
    assert.equal(existsSync(join(tempDir, 'eslint.config.js')), true);
    assert.equal(existsSync(join(tempDir, '.github/workflows/quality-gate.yml')), true);

    const forcedPass = bootstrapRepository(tempDir, { force: true });
    assert.equal(forcedPass[0].status, 'overwritten');
    assert.match(readFileSync(join(tempDir, 'AGENTS.md'), 'utf8'), /GEMINI\.md/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('resolveEslintRunner prefers local node_modules/eslint/bin/eslint.js via process.execPath (Windows EINVAL safe)', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'dev-standards-eslint-bin-'));
  try {
    const fakeBin = join(tempDir, 'node_modules/eslint/bin/eslint.js');
    mkdirSync(dirname(fakeBin), { recursive: true });
    writeFileSync(fakeBin, '// fake eslint\n');

    const runner = resolveEslintRunner(tempDir);
    assert.equal(runner.cmd, process.execPath);
    assert.equal(runner.shell, false);
    assert.equal(runner.prefixArgs[0], resolve(fakeBin));
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
