# Adaptive Life Platform v0.4 development

A responsive, local-first life-management prototype built with React, TypeScript, Vite, Tailwind CSS, Zustand, Dexie/IndexedDB, Zod, React Router and Lucide.

## Requirements

- Node.js 22.13.0+ on the 22.x line (recommended and used in CI for ESLint 10 compatibility), 24.x, or 26+ (the locked Vitest version's supported lines)
- npm 10 or newer
- A modern browser with IndexedDB support

## Install and run

From the project directory:

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). To validate the project:

```bash
npm run typecheck
npm test
npm run build
```

`npm run build` performs a TypeScript check before creating `dist/`. `npm run preview` serves that production build locally.

To run the Chromium browser journeys, install Playwright's browser once and run:

```bash
npx playwright install chromium
npm run test:e2e
```

The browser suite starts its own Vite server on `127.0.0.1:4173`.

## What works in this milestone

- Responsive Today dashboard with five experience presets and an editable, separately persisted widget layout for each preset.
- Personal dashboard layouts; add, remove, reorder, resize and reset widgets.
- Task create, complete/reopen, edit, subtask check-off, delete and undo; task records are stored in IndexedDB.
- Explicit Inbox capture, organization into the plan, and date-based Today, Upcoming, Overdue and weekly agenda views.
- Combined task filters and sorting, including project, priority, category, tags, status, planning state and due-date range.
- Habit creation and management with daily, selected-weekday, or weekly-target schedules, schedule-aware check-ins and weekly progress, metadata/schedule editing, and archive/restore with preserved history.
- Optional flexible or ordered routines that reference shared habits without duplicating habit records or check-ins.
- Timestamp-based focus timer with pause/resume/reset, recovery after reload and completed session history. Timer elapsed time does not claim that a person concentrated.
- Global search with `Ctrl+K` / `Cmd+K`, grouped results, keyboard navigation and Escape dismissal.
- Quick Add dialog, Discover module hub, More navigation and local preference controls.
- Dark, light and system themes; accent colours; density; font scaling; reduced motion; module visibility.
- Date-correct planning progress, including start-date scheduling, overdue and undated tasks.
- Versioned local JSON export/import with validation, preview, append-only duplicate handling and active-timer conflict reporting; backup versions 1 through 5 remain importable.
- Focus sessions can optionally link to tasks; existing IndexedDB data migrates through schema version 7 without changing task, habit or log IDs. Personal events are stored locally with inclusive date ranges, validated time-zone-aware timed records, and on-demand yearly birthday/anniversary occurrences; reminders are preferences only and do not send notifications.
- Plus Jakarta Sans and Lucide assets are bundled locally. No font or icon CDN is used.

## Data and privacy

This prototype stores its records in browser IndexedDB. It has no backend, account, cloud synchronization, AI service or production notifications. Clearing browser site data removes local records. The sidebar’s “Saved on this device” status is real local-only status, not simulated synchronization.

Academic, progress/reflection, community, progression, and integrations screens include previews rather than complete modules. Complete PWA installation, offline navigation caching, and background synchronization are not implemented.

## Documentation

- [Step-by-step build process](./docs/BUILD_PROCESS.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Migration from v0.1](./docs/MIGRATION_FROM_V0.1.md)
- [Known limitations and next steps](./docs/KNOWN_LIMITATIONS.md)
- [Testing](./docs/testing.md)
- [AI context and agent setup](./docs/ai/README.md)
- [Daily Productivity Experience roadmap](./docs/product/DAILY_PRODUCTIVITY_EXPERIENCE.md)
- [Release checklist](./docs/release-checklist.md)
- [Contributing](./CONTRIBUTING.md)
- [Changelog](./CHANGELOG.md)
