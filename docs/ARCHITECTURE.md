# Architecture (v0.3 development)
Layers depend downward: routed UI -> stores/features -> repository interfaces -> Dexie/IndexedDB.

- `data/schemas`: Zod schemas are the source of truth; TypeScript types are inferred from them.
- `data/repositories/types.ts`: interfaces. `dexie.ts` implements them. A SQLite version can replace it later.
- `data/db.ts`: versioned Dexie schema. Version 3 adds projects and project/date indexes; version 4 adds planning-state indexes and backfills existing tasks to `planned`; version 5 backfills the shared `showCompletedTasks` preference to `false`.
- `data/schemas/backup.ts`: versioned JSON backup envelopes. Version 5 exports context-specific completed-task preferences; versions 1-4 remain importable, with legacy preferences retained as a fallback.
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
- `utils/planning.ts` derives Inbox-independent planned task views, Today/Upcoming/Overdue selections, weekly agenda, combined filters and sort orders from task records. Date-only values are compared as keys, not timestamps.
- `utils/dailyProgress.ts` uses the shared planning selectors for scheduled, completed, overdue and undated task groups.
- Focus persistence stores timestamps and optional task/subject references; active timers are recovered by computing remaining time from stored start and pause values.
- Project records are validated at repository boundaries. Task creation and reassignment check project references transactionally; archived projects retain their tasks but cannot receive newly assigned tasks. Undo/restore and backup import may restore historical tasks linked to archived projects; importing archived projects and their tasks is supported as a historical restore.
- Projects are presented through nested Plan routes and use the shared task store/repository. Project progress is derived from linked top-level task records; embedded subtasks are not counted separately. Archive and restore change project state without deleting or unlinking tasks.
- Task tags are trimmed, whitespace-normalized and lowercased before case-insensitive deduplication. Date-only task fields remain `YYYY-MM-DD` strings and are not converted through UTC timestamps.
- Task completion (`open`/`done`) is independent of planning state (`inbox`/`planned`). Existing tasks migrate to `planned`; inbox capture is explicit and does not depend on project or date assignment.
- The legacy `showCompletedTasks` preference is a compatibility fallback. Context-specific overrides in the same preferences record keep All Tasks, Inbox, Today, Upcoming, Overdue, and each project independent; Today uses one shared context key, and visibility is applied after each view's selectors and filters.
- Start and due dates are validated independently; no start-before-due scheduling rule is imposed in this phase.
- Route screens are lazy-loaded, while the app shell and core styles remain part of the initial load.
- `HTMLDialogElement.showModal()` supplies modal focus containment and Escape behavior; task editing and Quick Add use explicit labels and validation.
- Offline readiness is not claimed: fonts and JavaScript are bundled, but a service worker, install manifest and offline navigation cache are future work.

## Database evolution

The current Dexie schema is version 5. Version 1 is retained to support existing installations; version 2 adds an index for focus-session task links and backfills nullable task/subject references; version 3 adds the projects table and task-project/date indexes; version 4 adds task planning-state indexes and backfills `planningStatus: 'planned'`; version 5 backfills `showCompletedTasks: false` for existing preference records. No IDs or existing user records are removed. Do not edit released versions. Add the next `this.version(n + 1).stores(...)` definition and an `.upgrade()` transformation when data migration is needed. Zod schemas validate records at repository boundaries.

## Backup and restore

The JSON envelope is identified by `adaptive-life-platform-backup`. Version 5 includes explicit task planning state and context-specific completed-task preferences; versions 1-4 remain importable. Older backups without context overrides use the legacy boolean when available and otherwise default to `false`. Zod validates records before import. Import is one IndexedDB transaction, adds only new IDs in dependency order, reports tasks with missing project references, skips broken references, and reports conflicts when an imported active focus session would collide with an already active session. Preferences with an existing ID are intentionally not overwritten. This is a local file workflow, not cloud backup or synchronization.
