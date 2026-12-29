# Agent Configuration — <Project Name>

**Updated:** <mm/dd/yyyy; HH:mm:ss; Europe/Budapest>

> Global persona, truthfulness, plain-English, blast-radius tiers, anti-test-gaming, toolchain-first back-propagation, and 6-part Owner Handoff rules live in the shared workstation instructions (`GEMINI.md` / `CLAUDE.md` / `.codex/AGENTS.md`). Keep this file limited to repository-specific facts.

## Stack & Source of Truth
- **Stack:** React / TypeScript / Vite (update per project)
- **Architecture doc:** `SYSTEM_DESCRIPTION.md` or `README.md`
- **State tracker:** `BLUEPRINT.md` (if present)

## Critical Safety Boundaries
- Confirm before destructive file deletions, `.env` edits, or database migrations.
- Protected paths (require explicit spec approval): `src/App.tsx`, `src/context/*`.
- Git identity boundary: commit as `szveresb <151048381+szveresb@users.noreply.github.com>`.

## Verification Commands
- Standard quality gate: `npm run quality`
- Changed-files strict ratchet (optional for legacy repos): `npx dev-standards-lint-diff --base origin/develop`
