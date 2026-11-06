# Contributing

## Local setup

Use Node.js 22.12+ on the 22.x line (recommended and used in CI), 24.x, or 26+ (the locked Vitest version's supported lines) and npm 10+, then install dependencies with `npm ci`.
Run the app with `npm run dev`. The exact validation commands are in [Testing](./docs/testing.md).

## Change guidelines

- Keep domain validation in Zod schemas and storage operations behind repository interfaces.
- Preserve existing IndexedDB data. Add a new Dexie version and an upgrade migration instead of editing a released version.
- Keep local-only behavior explicit; do not imply that accounts, synchronization, notifications, or PWA installation are available.
- Add or update tests for behavior changes, and update user-facing documentation when behavior changes.
- Keep changes focused and do not commit generated output, credentials, personal backups, `node_modules/`, or `dist/`.

## Branch and review flow

Use a short-lived feature or fix branch from the current development branch. Before proposing a change, run typecheck, unit tests, production build, and any relevant browser tests. Describe user-visible changes, validation performed, and any known limitations in the pull request.
