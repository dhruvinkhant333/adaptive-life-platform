# Known Limitations and Roadmap Status (v0.7.0)

This document records genuine limitations, deferred capabilities, and architectural boundaries in ALP as of v0.7.0.

---

## 1. Cloud & Connectivity Boundaries

- **Local-First Architecture:** All data is persisted locally in the browser's IndexedDB (`adaptive-life`). Account authentication, cloud sync, remote backup, multi-device sync, and server-side notifications are not implemented.
- **Privacy by Default:** No telemetry, tracking, or network calls are made during normal platform operation. All domain operations run client-side.

---

## 2. PWA & Offline Installation Status

- **Not a Complete PWA:** Although application code, fonts, and icon assets are locally bundled and persistent data resides in IndexedDB, the platform does not yet have:
  - A Service Worker (`sw.js`).
  - A Web App Manifest (`manifest.json` / `manifest.webmanifest`).
  - An offline cache fallback strategy for navigation routes.
  - Background synchronization.
- **Offline Readiness:** Offline operation is functional for open browser sessions, but claiming formal PWA installability or offline service worker resilience requires a future PWA milestone.

---

## 3. Planning & Calendar Limitations

- **Planning Workflows:** Local task management, project hierarchy, Inbox-to-Plan flows, Upcoming, and Overdue planning are implemented. Kanban boards, task dependencies, milestone planning, and automated subtask scheduling remain future roadmap work.
- **Recurrence Limitations:** Yearly recurrence is supported only for personal events (birthdays and anniversaries). Recurring tasks, recurring habit routines, and recurring academic study blocks are not yet implemented.
- **Calendar Integration:** Calendar projections dynamically unify tasks, personal events, assessments, and study blocks via FullCalendar. Direct drag-and-drop event resizing/re-scheduling and external calendar synchronization (iCal, CalDAV, Google Calendar) are not implemented.

---

## 4. Academic & Study Planning Limitations

- **Completed Actual-Time Reconciliation (Slice 3.5):** FocusSession-to-StudyPlanBlock actual-duration reconciliation is fully operational. Focus sessions (natural settlement and early completion) automatically and atomically reconcile with linked study plan blocks, preserving manual completions (monotonic provenance) and supporting partial completion without schema migrations.
- **Backup Downgrade Roundtrip (Slice 3.5 Provenance):** Restoring a Slice 3.5 Backup v11 in an older v0.7.0 build can strip the optional `completionSource` property. When that data is subsequently loaded by Slice 3.5 or later, completed records with missing provenance are conservatively classified as `legacy`. Completion status is preserved, but the original manual-versus-focus provenance cannot be guaranteed after such a downgrade roundtrip. This downgrade path is not lossless.
- **Academic Lifecycle Boundary:** The Learn workspace currently manages academic queries via `useAcademicData`, interfacing directly with `repos.academic` rather than the top-level `AppData` coordinator. Global reset or backup restoration requires component remount to resynchronize academic view state.
- **Grade & Performance Metrics:** Academic profiles store target grades/GPAs, and assessments capture weightage and scores. However, automated weighted-GPA calculations, grade curve modeling, and performance projections across semesters are not implemented.
- **Curriculum Import/Export:** Syllabus building is manual through the Learn workspace; bulk import or export of curricula (CSV, JSON, syllabus markdown parsing) is not yet supported.

---

## 5. Habit & Focus Limitations

- **Habit History Querying:** Adherence and streaks are calculated accurately from dated logs and effective schedule periods. However, log queries are unbounded and will require validated pagination as user history grows over years.
- **Focus Timer:** Focus timers track active duration and recover accurately across reloads via timestamps. Ambient focus sounds, break intervals (Pomodoro intervals), and background notifications are not implemented.

---

## 6. Testing & Accessibility Status

- **Automated Verification:** 387 Vitest unit tests and 244 Playwright E2E browser tests verify domain logic, migrations, calendar projections, mobile responsive containment, and navigation flows.
- **Accessibility:** Modal dialogs use native `<dialog>` with focus trapping, and primary mobile interactive elements meet $\ge 44\text{px}$ touch target standards. However, a full assistive technology (screen-reader) audit and comprehensive contrast matrix across all accent-theme permutations remain ongoing.

---

## Recommended Next Steps

1. **PWA Foundation:** Introduce a Service Worker, web manifest, and verified offline route cache without introducing remote dependencies.
2. **Academic Grade & GPA Projections:** Implement a pure calculation engine for weighted grading and GPA tracking.
3. **Habit History Pagination:** Add bounded querying and pagination for long-lived habit log tables.
4. **Accessibility Audit:** Perform automated screen-reader and contrast verification across all semantic tokens and themes.
