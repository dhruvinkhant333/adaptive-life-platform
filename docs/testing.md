# Testing

## Checks

Use a Node.js version supported by the locked Vitest dependency and npm 10+ (see [Requirements](../README.md#requirements)), then install the exact locked dependency versions with `npm ci`.

```bash
npm run typecheck
npm test
npm run build
```

Vitest uses `fake-indexeddb` for isolated IndexedDB repository tests, including task creation/completion, dated habit logs, focus recovery, preference/layout persistence, preset isolation, search, project validation, CRUD/archive/restore, task relationships and derived project progress, version 2-to-3 migration, and version 1/2 backup compatibility.

## Browser journeys

Install the local Chromium browser once:

```bash
npx playwright install chromium
```

Then run:

```bash
npm run test:e2e
```

Playwright starts Vite on `127.0.0.1:4173` and runs task/habit/focus/customization and project/task-assignment journeys in desktop and mobile Chromium, plus mobile navigation and dialog checks. Test contexts have isolated browser storage. Browser reports and traces are generated locally and ignored by Git.

## Scope not yet covered

The suite is not a substitute for a screen-reader audit, broad browser/device coverage, a full WCAG review, offline/PWA validation or visual regression testing.

## GitHub Actions

The workflow in `.github/workflows/ci.yml` runs on pushes to `main` and pull requests targeting `main`. It installs dependencies with `npm ci`, runs the typecheck, unit tests, and production build, installs Chromium with its Linux system dependencies, and runs both configured Playwright projects (desktop Chromium and mobile Chromium). If a browser test fails, Playwright traces and reports are uploaded as a short-lived workflow artifact when available.
