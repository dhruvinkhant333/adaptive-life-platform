# Architecture (v0.4 development)
Layers depend downward: routed UI -> stores/features -> repository interfaces -> Dexie/IndexedDB.

- `data/schemas`: Zod schemas are the source of truth; TypeScript types are inferred from them.
- `data/repositories/types.ts`: interfaces. `dexie.ts` implements them. A SQLite version can replace it later.
- `data/db.ts`: versioned Dexie schema. Version 6 adds habit schedules, routines and routine memberships, and backfills habit metadata and a legacy-derived initial schedule without rewriting logs. Version 7 adds the personal events store without transforming existing data.
- `data/schemas/backup.ts`: versioned JSON backup envelopes. Version 7 exports personal events alongside all existing data; versions 1-6 remain importable, with legacy habit schedules generated from the earliest log or local creation date and no events added by older backups.
- `features/local-storage/BackupPanel.tsx`: explicit export confirmation and validated import preview/confirmation; all data stays in the browser unless the user moves the file.
- `utils/`: pure functions (timer, habits, dates, contrast, search) with no storage or React.
- `features/customization`: widget operations and per-preset layout service.
- `stores/`: Zustand store factories that receive a repository, so tests use throwaway databases.
- `app/App.tsx`: loads local records/preferences and composes the platform data interface.
- `app/App.tsx` exposes habit lifecycle, schedule changes, explicit check-in state, archived habits and schedule history to the UI; components do not access Dexie directly.
- `app/layouts/AppShell.tsx`: application shell, responsive navigation, global actions and routes.
- `modules/`: dashboard widgets and domain screens. `OtherPages.tsx` contains settings, module hub, and intentionally non-functional module previews.
- `components/dialogs` and `features/`: accessible native dialogs, Quick Add and search UI.
- `themes/tokens.css`: semantic theme tokens and responsive component styling; font and icon assets are local dependencies.

Key decisions:
- Habit progress and streaks are derived from one log per habit per day (id `habitId:date`).
- Habit weekly progress uses the schedule effective on each local date. Daily and selected-weekday adherence counts only scheduled dates through today; weekly targets count this week's eligible check-ins against the effective target. Off-day logs do not count toward scheduled-day adherence, and future days are not treated as missed.
- Habit schedule definitions are authoritative history periods with inclusive date-only boundaries. Schedule changes split the period containing the effective date while preserving later periods; overlapping periods are rejected. Selected weekdays use ISO numbering (Monday 1 through Sunday 7). The old `frequency` and `weeklyTarget` fields remain as a compatibility projection of the schedule effective today; metadata updates cannot write these fields.
- Routine memberships reference habit IDs, so habits may be shared across flexible or ordered routines without duplicating check-ins. Archiving routines or habits preserves membership, schedule and log history.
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
- Personal events are independent records in the shared repository/database. All-day date ranges are inclusive date-only values. Timed events retain UTC start/end instants as authoritative values alongside local date/time fields that must match the selected IANA zone; timed events cannot recur yearly. Yearly recurrence is supported only for all-day birthdays and anniversaries and is stored as a month/day rule; February 29 recurs on February 28 in non-leap years. Reminder offsets are stored in minutes before the event; no notification delivery is implemented.
- Start and due dates are validated independently; no start-before-due scheduling rule is imposed in this phase.
- Route screens are lazy-loaded, while the app shell and core styles remain part of the initial load.
- `HTMLDialogElement.showModal()` supplies modal focus containment and Escape behavior; task editing and Quick Add use explicit labels and validation.
- Offline readiness is not claimed: fonts and JavaScript are bundled, but a service worker, install manifest and offline navigation cache are future work.

## Database evolution

The current Dexie schema is version 7. Versions 1-6 are retained unchanged. Version 6 adds habit schedule, routine and routine-item stores, indexes, and new habit metadata. It creates a schedule per existing habit using its prior frequency fields, chooses the earliest dated log as the effective start when available, otherwise converts the local creation timestamp with the shared date-key helper, and preserves all existing log IDs and dates. Version 7 adds an indexed personal events store and requires no data transformation. No task, habit or log IDs are replaced. Do not edit released versions. Add a later `this.version(n + 1).stores(...)` definition and an `.upgrade()` transformation when data migration is needed. Zod schemas validate records at repository boundaries.

## Backup and restore

The JSON envelope is identified by `adaptive-life-platform-backup`. Version 7 includes tasks, projects, habits, dated logs, schedule history, routines, routine memberships, focus sessions, personal events, preferences and layouts. Versions 1-6 remain importable; older habit records receive initial schedules derived from their logs or creation dates, with empty routine and event collections. Schedule and routine-item references are validated before import. The complete import runs in one IndexedDB transaction, adds only new IDs in dependency order, reports skipped broken references and schedule conflicts, and reports conflicts when an imported active focus session would collide with an already active session. Preferences with an existing ID are intentionally not overwritten. This is a local file workflow, not cloud backup or synchronization.
