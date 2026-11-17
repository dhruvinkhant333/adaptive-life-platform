# Testing

## Checks

Use a Node.js version supported by the locked Vitest dependency and npm 10+ (see [Requirements](../README.md#requirements)), then install the exact locked dependency versions with `npm ci`.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

To automatically fix supported ESLint issues, run:

```bash
npm run lint:fix
```

Vitest uses `fake-indexeddb` for isolated IndexedDB repository tests, including task creation/completion and planning-state transitions, dated selectors and weekly agenda, combined filtering/sorting, independent context-specific completed visibility and legacy fallback, habit lifecycle and dated log correction, schedule validation/effective history/conflict handling, daily/weekday/weekly-target progress including midweek schedule changes and rest days, routine membership and ordering, focus recovery, personal event schema and recurrence, date-range queries and CRUD, v6-to-v7 migration preservation, preference/layout persistence, preset isolation, search, project validation, CRUD/archive/restore, task relationships and derived project progress, and version 1-6 backup compatibility with transactional rollback.

## Browser journeys

Install the local Chromium browser once:

```bash
npx playwright install chromium
```

Then run:

```bash
npm run test:e2e
```

Playwright starts Vite on `127.0.0.1:4173` and runs task/habit/focus/customization, habit schedule creation/editing and archive/restore, projects, Inbox capture, Today/Upcoming/Overdue scheduling, persistent completed-task visibility across navigation and reload, task filters/sorting, search deep links, and project/task-assignment journeys in desktop and mobile Chromium, plus navigation and dialog checks. Test contexts have isolated browser storage. Browser reports and traces are generated locally and ignored by Git.

## Scope not yet covered

The suite is not a substitute for a screen-reader audit, broad browser/device coverage, a full WCAG review, offline/PWA validation or visual regression testing.

## GitHub Actions

The workflow in `.github/workflows/ci.yml` runs on pushes to `main` and `feature/v0.6-unified-workspace`, as well as pull requests targeting either branch. It installs dependencies with `npm ci`, runs ESLint (`npm run lint`), TypeScript typecheck (`npm run typecheck`), unit tests (`npm test`), and the production build (`npm run build`), installs Chromium with its Linux system dependencies, and runs both configured Playwright projects (desktop Chromium and mobile Chromium). If a browser test fails, Playwright traces and reports are uploaded as a short-lived workflow artifact when available.
