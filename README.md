# @szveresb/dev-standards

**Updated:** 01/01/2027; 10:19:33; Europe/Budapest

Shared deterministic engineering standards for personal repositories: one ESLint preset, two TypeScript base configs, one reusable GitHub Actions CI (Continuous Integration) workflow, a changed-files strict linter, and minimal starter templates. Updating a rule once here propagates across every subscribed repository without editing dozens of `AGENTS.md` files.

## Publish Requirement (Public Repository)

Publish `szveresb/dev-standards` as a **public** GitHub repository (it contains zero secrets or proprietary code). Making it public lets both private and public `szveresb/*` repositories:
1. Install `"@szveresb/dev-standards": "github:szveresb/dev-standards#v1"` inside Docker and CI with zero extra auth tokens.
2. Call the reusable GitHub Actions workflow (`uses: szveresb/dev-standards/.github/workflows/quality-gate.yml@v1`) without personal-account private-repo restrictions.

After publishing `main`, create tag `v1` (or `v1.0.0`) on GitHub so consuming repositories pin to a stable version.

## What Is Included

- **[eslint/react-vite.mjs](eslint/react-vite.mjs):** Shared ESLint 9 flat-config factory enforcing:
  - No deep relative imports (`../../../` and deeper must use the `@/` workspace alias).
  - Production `console` calls restricted to `console.warn` and `console.error`.
  - No explicit `any` types in production `src/` (`strictAny: 'error'` by default, or `'warn'` while migrating legacy repos).
  - Automatic test-file relaxation (`src/test/**`, `**/*.{test,spec}.{ts,tsx}`, `e2e/**`).
- **[tsconfig/react-vite.json](tsconfig/react-vite.json) & [tsconfig/react-vite-ratchet.json](tsconfig/react-vite-ratchet.json):** Strict TypeScript base for new repos and a transitional ratchet base for existing legacy repos.
- **[bin/lint-diff.mjs](bin/lint-diff.mjs) (`dev-standards-lint-diff`):** Runs strict `no-explicit-any`, `no-console`, and deep-import checks only on production TypeScript files changed relative to a base branch (default `origin/develop`). Lets legacy repos block regressions immediately without refactoring untouched files.
- **[.github/workflows/quality-gate.yml](.github/workflows/quality-gate.yml):** Reusable GitHub Actions workflow supporting both standard Node execution (with optional `npm audit`) and Docker Compose gates.
- **[templates/](templates/) & [bin/bootstrap-repo.mjs](bin/bootstrap-repo.mjs):** Minimal 18-line `AGENTS.md`, 4-line `eslint.config.js`, and 14-line `quality-gate.yml` starter files plus a safe non-destructive bootstrap command.

## Adopting in Any Repository (On-Touch)

1. Install as a dev dependency using the HTTPS tarball URL (works in Alpine Docker `npm ci` without a `git` binary):
   ```bash
   npm install -D https://github.com/szveresb/dev-standards/archive/refs/tags/v1.0.1.tar.gz
   ```
2. Replace `eslint.config.js` with 4 lines (or run `npx dev-standards-bootstrap --target .` for a new repo):
   ```js
   import { createReactViteConfig } from '@szveresb/dev-standards/eslint/react-vite';

   export default await createReactViteConfig({ strictAny: 'error' });
   ```
3. Extend `tsconfig.app.json` from `"@szveresb/dev-standards/tsconfig/react-vite.json"` (or `react-vite-ratchet.json` for legacy repos).
4. Optional for legacy repos: add `"lint:strict:diff": "dev-standards-lint-diff --base origin/develop"` to `package.json`.
5. Call the reusable CI workflow from `.github/workflows/quality-gate.yml` using `uses: szveresb/dev-standards/.github/workflows/quality-gate.yml@v1`.

## Local Verification

```bash
npm test
```
