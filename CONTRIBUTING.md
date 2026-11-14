# Contributing

## Local setup

Use Node.js 22.13.0+ on the 22.x line (recommended and used in CI for ESLint 10 compatibility), 24.x, or 26+ (the locked Vitest version's supported lines) and npm 10+, then install dependencies with `npm ci`.
Run the app with `npm run dev`. The exact validation commands are in [Testing](./docs/testing.md).

## Change guidelines

- Keep domain validation in Zod schemas and storage operations behind repository interfaces.
- Preserve existing IndexedDB data. Add a new Dexie version and an upgrade migration instead of editing a released version.
- Keep local-only behavior explicit; do not imply that accounts, synchronization, notifications, or PWA installation are available.
- Add or update tests for behavior changes, and update user-facing documentation when behavior changes.
- Keep changes focused and do not commit generated output, credentials, personal backups, `node_modules/`, or `dist/`.

## Verification commands

Run the standard check suite before proposing changes:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

To automatically fix supported ESLint issues, run:

```bash
npm run lint:fix
```

## Branch and review flow

Create short-lived feature or fix branches from the active development branch (`feature/v0.6-unified-workspace` or `main` for release and hotfix work).

Pull requests should target the appropriate base branch (`feature/v0.6-unified-workspace` or `main`). CI automatically runs linting, typecheck, unit tests, production build, and Playwright browser tests on pushes and pull requests to both branches.

Before proposing a change, verify the full suite locally. In the pull request, describe user-visible changes, validation performed, and any known limitations or technical debt.
