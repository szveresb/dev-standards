export const DEFAULT_IGNORES = [
  'dist',
  'dev-dist',
  'build',
  'coverage',
  '.worktrees/**',
  'supabase/functions/**',
  'src/integrations/supabase/types.ts',
];

export const DEFAULT_TEST_GLOBS = [
  'src/test/**/*.{ts,tsx}',
  '**/*.{test,spec}.{ts,tsx}',
  'e2e/**/*.{ts,tsx}',
];

export const DEEP_RELATIVE_IMPORT_RULE = [
  'error',
  {
    patterns: [
      {
        group: ['../../../*', '../../../../*'],
        message: 'Use the @/ workspace alias rather than deep relative imports (3+ levels).',
      },
    ],
  },
];

export const PRODUCTION_CONSOLE_RULE = ['error', { allow: ['warn', 'error'] }];

/**
 * Builds an ESLint 9 flat-config array for React + Vite + TypeScript repos.
 * Pass plugin modules from the consuming repo (or omit to resolve from peerDependencies).
 */
export async function createReactViteConfig({
  deps,
  strictAny = 'error',
  strictUnused = 'warn',
  allowTestAny = true,
  allowTestConsole = true,
  extraIgnores = [],
  extraRules = {},
  testGlobs = DEFAULT_TEST_GLOBS,
} = {}) {
  const resolved = deps ?? {
    js: (await import('@eslint/js')).default,
    globals: (await import('globals')).default,
    reactHooks: (await import('eslint-plugin-react-hooks')).default,
    reactRefresh: (await import('eslint-plugin-react-refresh')).default,
    tseslint: (await import('typescript-eslint')).default,
  };

  const { js, globals, reactHooks, reactRefresh, tseslint } = resolved;

  const unusedVarsRule =
    strictUnused === 'off'
      ? 'off'
      : [strictUnused, { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }];

  const blocks = [
    {
      ignores: [...DEFAULT_IGNORES, ...extraIgnores],
    },
    {
      extends: [js.configs.recommended, ...tseslint.configs.recommended],
      files: ['**/*.{ts,tsx}'],
      languageOptions: {
        ecmaVersion: 2020,
        globals: globals.browser,
      },
      plugins: {
        'react-hooks': reactHooks,
        'react-refresh': reactRefresh,
      },
      rules: {
        ...reactHooks.configs.recommended.rules,
        'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
        'no-console': PRODUCTION_CONSOLE_RULE,
        'no-restricted-imports': DEEP_RELATIVE_IMPORT_RULE,
        '@typescript-eslint/no-explicit-any': strictAny,
        '@typescript-eslint/no-unused-vars': unusedVarsRule,
        '@typescript-eslint/no-empty-object-type': 'off',
        ...extraRules,
      },
    },
  ];

  const testRules = {};
  if (allowTestAny) {
    testRules['@typescript-eslint/no-explicit-any'] = 'off';
  }
  if (allowTestConsole) {
    testRules['no-console'] = 'off';
  }
  if (Object.keys(testRules).length > 0 && testGlobs.length > 0) {
    blocks.push({
      files: testGlobs,
      rules: testRules,
    });
  }

  return tseslint.config(...blocks);
}
