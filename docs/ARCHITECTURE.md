# ALP Architecture (v0.7.0)

Adaptive Life Platform (ALP) is a local-first personal operating environment designed to help people manage their life, work, learning, projects, habits, and personal information.

Layers depend downward:
Routed UI & Views -> Stores / AppData / Hooks -> Pure Calculation Engines -> Repository Interfaces -> Dexie / IndexedDB.

---

## 1. Architectural Layers & Boundaries

1. **Schemas (`src/data/schemas/`):**
   - Zod schemas are the authoritative source of truth; TypeScript types are inferred directly from them.
   - Enforces strict input validation at application, persistence, and backup boundaries.

2. **Persistence & Data Access (`src/data/repositories/`):**
   - Repository interfaces (`types.ts`) abstract all IndexedDB operations.
   - Implementations (`dexie.ts` for core domains; `academicDexie.ts` for academic/study planning) guarantee multi-record transactional atomicity.
   - React components must never access Dexie tables directly; all data operations route through the repository layer or `AppData`.

3. **Stateless Calculation Engines (`src/utils/`, `src/modules/learn/utils/`, `src/features/calendar/`):**
   - Pure, deterministic calculation functions with zero side-effects and zero React/storage dependencies.
   - `utils/timer.ts`: Timestamp-based focus timing (`elapsedMs`, `remainingMs`, `pause`, `resume`, `settle`, `confirmFocus`).
   - `utils/habits.ts` & `utils/habitSchedules.ts`: Effective-dated schedule intervals and ISO weekday adherence.
   - `utils/planning.ts` & `utils/dailyProgress.ts`: Planned task views, daily progress, and filter selectors.
   - `modules/learn/utils/workloadEngine.ts`: Factual daily planned duration summation of scheduled study blocks and all-day commitment isolation without speculative estimation.
   - `modules/learn/utils/revisionEngine.ts`: Epistemically honest 3-tier pedagogical prioritization (imminent exam preparation, regressed/low-confidence practice, and active curriculum progress) with transparent reasoning and single-occurrence deduplication.
   - `modules/learn/utils/studyBlockTiming.ts`: Duration accounting, 24h clock intervals, and Temporal-based wall-clock timezone validation.
   - `modules/learn/utils/learningContext.ts`: Universal taxonomy adapter mapping curriculum concepts to Student, Professional, Vocational, and Self-Directed tracks.
   - `features/calendar/adapter.ts` & `projections.ts`: FullCalendar event synthesis projecting canonical tasks, events, assessments, and study blocks without data duplication.

4. **Application State & Orchestration (`src/app/`, `src/stores/`):**
   - `app/App.tsx`: Central coordinator initializing repositories, loading local preferences, recovering active focus sessions, and composing the `AppData` interface (`app/types.ts`).
   - `stores/taskStore.ts`: Shared Zustand store for task state; instantiated via factory to support isolated test databases.
   - `app/layouts/AppShell.tsx`: Navigation shell, responsive layout breakpoints, global quick-add, search, and notification dialogs.

5. **UI Modules & Presentations (`src/modules/`, `src/features/`):**
   - `modules/dashboard/`: Today workspace featuring the adaptive canvas, customizable widget registry, and daily agenda.
   - `modules/learn/`: Universal learning workspace, curriculum explorer, topic drawers, assessment tracker, and revision radar.
   - `features/calendar/`: Unified calendar presenting month, week, and agenda projections with category toggles and responsive filters.
   - `modules/WorkspacePages.tsx`: Habits workspace (schedule history, check-ins) and Focus workspace (timer recovery).
   - `modules/ProjectsPage.tsx` & `PlanningPages.tsx`: Project hierarchies, Inbox, Upcoming, and Overdue planning views.

---

## 2. Key Architectural Decisions & Invariants

- **Local-First & Offline Resilience:** All primary records reside in browser IndexedDB (`adaptive-life`). The application functions entirely offline. Fonts and icons are bundled locally.
- **Canonical Records vs. Projections:** UI views, widgets, and calendar displays are projections of authoritative records, never separately maintained shadow copies.
- **Epistemic Honesty in Learning:**
  - Planned study time is not actual study time.
  - Focus duration alone is not proof of learning and must never automatically increment mastery state.
  - Confidence rating 0 represents "Unassessed", distinct from low mastery.
  - Topic mastery follows a 5-state lifecycle (`not_started`, `learning`, `practicing`, `revision`, `mastered`). Transitioning into `mastered` strictly enforces a tri-gate rule (prior state is `practicing` or `revision`, confidence $\ge 4$, and explicit evidence logged).
- **Scheduling Semantics:**
  - Preserves explicit distinctions between `date_only` (untimed date intention), `all_day` (full-day calendar commitment), and `timed` (reserved clock interval).
  - Uses `Temporal.ZonedDateTime` validation with `disambiguation: 'reject'` for strict IANA timezone safety.
  - Legacy null timezone values are preserved and never treated as missed sessions.
- **Habit History & Adherence:**
  - Adherence and streaks derive from one check-in log per habit per date (`habitId:date`).
  - Schedules are stored as effective-dated history periods (`effectiveFrom` to `effectiveTo`). Modifying a schedule splits the active period without overwriting historical records.
- **Focus Timer Lifecycle:**
  - Focus sessions store timestamps (`startedAt`, `pausedAt`, `pausedTotalMs`, `completedAt`) and pause state.
  - Remaining time is calculated on demand; reloads and tab closures recover accurately upon restart via `settle()`.
  - `FocusSession.durationMs` represents active focus duration.
- **Study Block Actual-Time Reconciliation & Completion Provenance (Slice 3.5):**
  - Actual study duration derives from verified linked completed `FocusSession` records (`durationMs`).
  - `StudyPlanBlock.completionSource` tracks authoritative provenance:
    - `manual`: Explicit human check-off. Monotonic and permanently immune from automatic demotion upon session removal or reassignment.
    - `focus`: Derived automatic completion achieved when total active focus minutes meet or exceed the 80% planned duration threshold. Demotes truthfully to `partially_completed` (if actuals $> 0$) or `scheduled` (if actuals $= 0$) if linked sessions are removed or planned duration expands.
    - `legacy`: Historical completed records from pre-Slice 3.5 data. Never inferred from actual-minute thresholds. Permanently protected against automatic demotion upon session changes, preserving user intent across upgrades.
    - `null`: Block is not completed.
  - Reconciliation operates within an atomic multi-table transaction `[db.studyPlanBlocks, db.focusSessions]` without schema version increments (Dexie remains Version 11).

---

## 3. Database Evolution (Dexie Schema Versions 1 to 11)

The application database uses Dexie (`AppDB`). In accordance with repository standards, released versions are immutable; schema extensions are added strictly via incremental version definitions:

- **Version 1:** Initial stores for `tasks`, `habits`, `habitLogs`, `focusSessions`, `preferences`, and `layouts`.
- **Version 2:** Added `linkedTaskId` and `subjectId` indexes to `focusSessions`.
- **Version 3:** Added `projects` store; added `projectId`, `startDate`, `description`, `tags`, and compound indexes to `tasks`.
- **Version 4:** Added `planningStatus` ('planned' | 'inbox') and `[planningStatus+status]` compound index to `tasks`.
- **Version 5:** Added `showCompletedTasks` preference backfill.
- **Version 6:** Added `habitSchedules`, `routines`, and `routineItems` stores; added effective schedule migration and habit metadata.
- **Version 7:** Added `personalEvents` store with UTC instants, local date/time fields, timeZone, and recurrence rules.
- **Version 8:** Added `notes` store (`QuickNote`, `StickyNote`, `Checklist`) with `[type+updatedAt]` and `[type+pinned]` indexes.
- **Version 9 (v0.7 Academic Foundation):** Added `academicProfiles`, `subjects`, `syllabusUnits`, and `syllabusTopics` stores. Extended `focusSessions` and `notes` with `topicId` and compound indexes.
- **Version 10 (v0.7 Academic Planning):** Added `academicAssessments` and `studyPlanBlocks` stores. Added `studyBlockId` index to `focusSessions`. Added `subjectId`, `topicId`, and `assessmentId` foreign keys to `tasks`.
- **Version 11 (v0.7 Unified Calendar Scheduling):** Added `schedulingMode` and `timeZone` to `studyPlanBlocks` with compound index `[schedulingMode+date]`. Upgraded existing study blocks to default to `timed` or `date_only` modes without data loss.

---

## 4. Backup & Restore (Format Version 11)

- The JSON envelope is identified by `adaptive-life-platform-backup`.
- **Current Version:** Version 11 exports all 18 canonical collections: tasks, projects, habits, habitLogs, habitSchedules, routines, routineItems, focusSessions, personalEvents, preferences, layouts, notes, academicProfiles, subjects, syllabusUnits, syllabusTopics, academicAssessments, and studyPlanBlocks.
- **Backward Compatibility:** Backup versions 1 through 10 remain fully importable through a discriminated union schema (`BackupImportFileSchema`). Older backups have legacy structures safely adapted (e.g., initial habit schedules generated from logs, empty academic collections defaulted).
- **Import Guarantees:** Imports execute inside an atomic IndexedDB transaction in dependency order. Foreign keys are validated; existing preferences are preserved; conflicting active focus sessions are safely reported.
- **Downgrade Limitations & Completion Provenance (Slice 3.5):** Restoring a Slice 3.5 Backup v11 in an older v0.7.0 build can strip the optional `completionSource` property on `studyPlanBlocks` due to Zod default object stripping in earlier schemas. When that data is subsequently loaded by Slice 3.5 or later, completed records with missing provenance are conservatively classified as `legacy`. Completion status (`completed`) is preserved, but the original manual-versus-focus provenance cannot be guaranteed after such a downgrade roundtrip. This downgrade path is not lossless.

---

## 5. Milestone History

For complete historical specifications, architecture decision records (ADRs), risk registers, and specialist sign-offs, refer to the archived milestone index:
- [`docs/milestones/v0.7/README.md`](./milestones/v0.7/README.md)
