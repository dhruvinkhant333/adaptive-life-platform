# Architecture (v0.2.1)
Layers depend downward: routed UI -> stores/features -> repository interfaces -> Dexie/IndexedDB.

- `data/schemas`: Zod schemas are the source of truth; TypeScript types are inferred from them.
- `data/repositories/types.ts`: interfaces. `dexie.ts` implements them. A SQLite version can replace it later.
- `data/db.ts`: versioned Dexie schema. Add a new `version(n+1)` with `.upgrade()` for changes; never edit released versions.
- `data/schemas/backup.ts`: versioned JSON backup envelope and validated import-report models.
- `features/local-storage/BackupPanel.tsx`: explicit export confirmation and validated import preview/confirmation; all data stays in the browser unless the user moves the file.
- `utils/`: pure functions (timer, habits, dates, contrast, search) with no storage or React.
- `features/customization`: widget operations and per-preset layout service.
- `stores/`: Zustand store factories that receive a repository, so tests use throwaway databases.
- `app/App.tsx`: loads local records/preferences and composes the platform data interface.
- `app/layouts/AppShell.tsx`: application shell, responsive navigation, global actions and routes.
- `modules/`: dashboard widgets and domain screens. `OtherPages.tsx` contains settings, module hub, and intentionally non-functional module previews.
- `components/dialogs` and `features/`: accessible native dialogs, Quick Add and search UI.
- `themes/tokens.css`: semantic theme tokens and responsive component styling; font and icon assets are local dependencies.

Key decisions:
- Habit progress and streaks are derived from one log per habit per day (id `habitId:date`).
- Focus sessions store timestamps and pause state only. Remaining time is computed on demand, so reloads recover correctly. `confirmedFocus` is the user's own answer, separate from elapsed time.
- Each preset has its own saved layout (`preset:<key>`). Switching presets never touches task or habit data.
- Personal layouts use `presetKey: null`; loading one copies its widget configuration into the current preset’s working layout. Restoring defaults removes only that preset’s saved override.
- Search input state belongs to the search dialog rather than the application root, so typing does not remount the input or move its caret. Search results are derived from memoized item groups.
- `utils/dailyProgress.ts` derives planned, completed, overdue and undated task groups from date keys. Only tasks due on the selected date contribute to its completion ratio.
- Focus persistence stores timestamps and optional task/subject references; active timers are recovered by computing remaining time from stored start and pause values.
- Route screens are lazy-loaded, while the app shell and core styles remain part of the initial load.
- `HTMLDialogElement.showModal()` supplies modal focus containment and Escape behavior; task editing and Quick Add use explicit labels and validation.
- Offline readiness is not claimed: fonts and JavaScript are bundled, but a service worker, install manifest and offline navigation cache are future work.

## Database evolution

The current Dexie schema is version 2. Version 1 is retained to support existing installations; version 2 adds an index for focus-session task links and backfills nullable task/subject references. Do not edit released versions. Add the next `this.version(n + 1).stores(...)` definition and an `.upgrade()` transformation when data migration is needed. Zod schemas validate records at repository boundaries.

## Backup and restore

The JSON envelope is identified by `adaptive-life-platform-backup` and version `1`. Zod validates the whole file before import. Import is one IndexedDB transaction, adds only new IDs, skips broken references, and reports conflicts when an imported active focus session would collide with an already active session. Preferences with an existing ID are intentionally not overwritten. This is a local file workflow, not cloud backup or synchronization.
