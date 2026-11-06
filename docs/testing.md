# Testing

## Checks

```bash
npm run typecheck
npm test
npm run build
```

Vitest uses `fake-indexeddb` for isolated IndexedDB repository tests, including task creation/completion, dated habit logs, focus recovery, preference/layout persistence, preset isolation, search, backup validation/import and database migration.

## Browser journeys

Install the local Chromium browser once:

```bash
npx playwright install chromium
```

Then run:

```bash
npm run test:e2e
```

Playwright starts Vite on `127.0.0.1:4173` and runs the task/habit/focus/customization journey in desktop and mobile Chromium, plus mobile Discover/More navigation checks. Test contexts have isolated browser storage. Browser reports and traces are generated locally and ignored by Git.

## Scope not yet covered

The suite is not a substitute for a screen-reader audit, broad browser/device coverage, a full WCAG review, offline/PWA validation or visual regression testing.
