import { createReactViteConfig } from '@szveresb/dev-standards/eslint/react-vite';

export default await createReactViteConfig({
  // For legacy repos with existing `any` usages, set strictAny: 'warn' and run `dev-standards-lint-diff` in CI.
  strictAny: 'error',
});
