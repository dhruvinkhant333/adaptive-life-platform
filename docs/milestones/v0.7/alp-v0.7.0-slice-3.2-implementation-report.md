# ALP v0.7.0 — Slice 3.2 Implementation Report
## Unified Calendar & Academic Calendar Integration

**Document Version:** 1.0.0  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Parent Feature Base Commit:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  

---

## 1. Executive Summary

Slice 3.2 establishes the pure, non-destructive integration of academic responsibilities—specifically **academic assessments** and **planned study blocks**—into ALP's existing unified Calendar experience.

All functional, architectural, data integrity, and visual calm criteria set forth by the Product Owner have been satisfied:
1. **Tri-Modal Scheduling Semantics Implemented:** `timed`, `all_day`, and `date_only` modes are strictly enforced at the Zod schema boundary with strict interval equality (`plannedDurationMinutes === calculateIntervalMinutes(startTime, endTime)`), overnight rejection, and DST wall time validation via `temporal-polyfill`.
2. **Visual Calm & All-Day Lane Protection:** Flexible study blocks (`date_only`) are excluded from the FullCalendar grid events to prevent all-day grid pollution, but are displayed prominently in the dedicated "Anytime / Flexible Study" day details panel and mobile agenda.
3. **Focus Duration Precision Hardening:** `recalculateStudyBlockActuals()` aggregates completed session durations in milliseconds before rounding once to minutes, eliminating sub-minute truncation drift.
4. **Pure Projection Architecture:** Calendar entries are read-only projections. No duplicate or shadow records are created in Dexie or FullCalendar.
5. **Orthogonal Category & Subject Filtering:** 5 category toggles (`Tasks`, `Habits`, `Personal events`, `Assessments`, `Study blocks`) and an accessible Subject filter dropdown operate with bi-directional URL query sync (`?categories=...&subject=...`). Subject filtering scopes academic items without hiding personal events or habits.
6. **Zero Regression & Full Verification:** 332 unit tests pass (20/20 test suites), 30 Playwright E2E browser tests pass across desktop and mobile projects, TypeScript typecheck passes with 0 errors, and the Vite production build succeeds cleanly.

---

## 2. Core Architecture Decisions

| Decision | Area | Specification | Rationale |
|---|---|---|---|
| **AD-3.2-01** | Scheduling Semantics | Explicit `schedulingMode`: `'timed'`, `'all_day'`, `'date_only'`. Strict interval equality for timed blocks. | Eliminates ambiguity between time-slotted study and flexible daily intentions. Protects against duration drift. |
| **AD-3.2-02** | Timezone & DST Safety | Wall times paired with IANA `timeZone`. Strict validation via `Temporal.ZonedDateTime` with `{ disambiguation: 'reject' }`. | Guarantees nonexistent spring-forward and ambiguous fall-back times are rejected at schema validation. |
| **AD-3.2-03** | Focus Precision | Aggregate millisecond duration before single rounding: `Math.round(sum(ms) / 60_000)`. | Prevents multiple short or paused study sessions from losing or inflating minutes. |
| **AD-3.2-04** | Pure Projections | Pure functions `projectAcademicAssessment` and `projectStudyPlanBlock` mapping to unified `CalendarEntry`. | Adheres strictly to ALP canonical storage rules: zero synthetic or duplicate persisted records. |
| **AD-3.2-05** | Grid Layout Calmness | Exclude `date_only` study blocks from FullCalendar grid; display in day details panel. | Fulfills PO Section 3.A: prevents study blocks without set hours from cluttering all-day banner lanes. |
| **AD-3.2-06** | Orthogonal Filtering | Subject filter scopes academic items; leaves personal events and habits visible. | Allows students to focus on specific course commitments without blinding themselves to general life responsibilities. |

---

## 3. Data Model & Migration Details

### 3.1 Zod Schema Extensions
- `StudyPlanBlockSchema` in `src/data/schemas/studyPlanBlocks.ts`:
  - Added `schedulingMode`: `z.enum(['date_only', 'all_day', 'timed'])`.
  - Added `timeZone`: `z.string().nullable().default(null)`.
  - Implemented auto-inference fallback: if `startTime && endTime` are provided and `schedulingMode` is omitted, defaults to `'timed'`; otherwise defaults to `'date_only'`.
  - Added `parseTimeToMinutes(timeStr)` and `calculateIntervalMinutes(startStr, endStr)`.
  - Enforced `.superRefine`:
    - `timed`: Requires both `startTime` and `endTime`, `startTime < endTime`, and `plannedDurationMinutes === calculateIntervalMinutes(startTime, endTime)`.
    - `all_day` and `date_only`: Forbids `startTime` and `endTime`.
    - Nonexistent or ambiguous local wall times in specified timezone are rejected.
- `AcademicAssessmentSchema` in `src/data/schemas/academicAssessments.ts`:
  - Added local wall time validation against DST transitions when `time` and `timeZone` are provided.

### 3.2 Dexie Database Version 11
- `src/data/db.ts`:
  - Incremented Dexie schema version to `11`.
  - Added `schedulingMode` and compound `[schedulingMode+date]` indexes to `studyPlanBlocks`.
  - Added `.upgrade()` migration handler that backfills existing unmigrated v10 study plan blocks:
    - Blocks with `startTime && endTime` -> `schedulingMode = 'timed'`
    - Blocks without -> `schedulingMode = 'date_only'`
    - `timeZone` -> `null`

### 3.3 Backup Format Version 11
- `src/data/schemas/backup.ts` & `src/data/repositories/dexie.ts`:
  - Bumped `BACKUP_VERSION = 11`.
  - Added `BackupDataV11Schema` and `BackupFileV11Schema`.
  - Extended `BackupImportFileSchema` supporting backward compatibility for versions 1 through 11.
  - Implemented cascading upgrade in `parseBackupData()`: v10 backups without `schedulingMode` or `timeZone` are automatically upgraded upon import.
  - Retained atomic rollback across all 18 tables if any error occurs during import.

---

## 4. UI & Calendar Integration

### 4.1 Projections & Adapter
- `src/features/calendar/types.ts`:
  - Extended `CalendarCategorySchema` with `'academicAssessments'` and `'studyPlanBlocks'`.
  - Added `AcademicAssessmentCalendarEntry` and `StudyPlanBlockCalendarEntry`.
  - Extended `TaskCalendarEntry` with academic foreign keys (`subjectId`, `topicId`, `assessmentId`).
  - Added `subjectId` and `subjects` to `CalendarRangeResult`.
- `src/features/calendar/projections.ts`:
  - `projectAcademicAssessment(assessment, subjects)`: Projects assessment into calendar entry with title, weightage, assessment type, subject code/name/color, and timing.
  - `projectStudyPlanBlock(block, subjects, topics, assessments)`: Projects study block with title, duration, block type, subject metadata, and scheduling mode.
- `src/features/calendar/adapter.ts`:
  - `toEvent()`: Converts calendar entries into FullCalendar event objects with class names `.calendar-event-academicAssessments` and `.calendar-event-studyPlanBlocks`.
  - Excludes `date_only` study blocks from FullCalendar event output.

### 4.2 Calendar Page & Selected Day Details
- `src/features/calendar/CalendarPage.tsx`:
  - **Category Checkboxes:** Added `Assessments` and `Study blocks` with Lucide icons (`GraduationCap`, `BookOpen`).
  - **Subject Filter Dropdown:** Accessible select element synced with `?subject=...`.
  - **SelectedDayDetails Panel:**
    - Rendered `Assessments ({count})` with subject code badge, assessment type, weightage percentage, and due/start time.
    - Rendered `Study Blocks ({count})` with scheduled time interval and duration pill.
    - Rendered `Anytime / Flexible Study ({count})` with planned duration pill and status.
  - **Modal Dialog:** Clicking any assessment or study block opens the accessible `Modal` showing title, subject badge, type, duration/weightage, and status.

### 4.3 Styling & Tokens
- `src/themes/tokens.css`:
  - Added `.calendar-event-academicAssessments` and `.calendar-event-studyPlanBlocks` badge styles.
  - Styled subject pills, assessment weightage badges, and study block duration chips.
  - Designed responsive toolbar layout for category checkboxes and subject dropdown.

---

## 5. Verification Matrix & Results

```
================================================================================
VERIFICATION SUITE SUMMARY
================================================================================
1. TypeScript Typecheck:
   Command: npm run typecheck
   Result:  PASS (0 errors)

2. Unit Test Suite:
   Command: npm test
   Result:  PASS (332/332 tests across 20 test files)
   Key Coverage:
   - academic-assessment.test.ts (33 tests): Schemas, Invariants, Sub-minute actuals, Migration v10->v11, Backup v11
   - calendar.test.ts (17 tests): getCalendarRange, Category filtering, Subject filtering, Projections
   - calendar-adapter.test.ts (9 tests): FullCalendar event conversion, date_only exclusion, status labels
   - All other 17 existing domain and UI suites passing 100%

3. Playwright Browser E2E Suite:
   Command: npx playwright test tests/e2e/calendar.spec.ts
   Result:  PASS (30/30 tests across Desktop Chromium and Mobile Chromium)
   Key Coverage:
   - Month, Week, Agenda navigation and URL state restoration
   - 5 Category toggle checkboxes and filtered-empty states
   - Academic assessment and timed study block grid rendering
   - Flexible study block placement in Anytime section (omitted from month grid)
   - Orthogonal subject filtering preserving personal events
   - Event modal inspection dialogs
   - Responsive breakpoints (320px, 375px, 390px, 768px, 1280px, 1440px)

4. Production Build:
   Command: npm run build
   Result:  PASS (0 errors, Vite build completed cleanly in 717ms)
================================================================================
```

---

## 6. Scope Boundaries & Slice 3.3 Readiness

All implementation work remained strictly within the Slice 3.2 mandate:
- **No Creation / Editing Dialogs:** Academic assessment creation dialogs and study plan block creation dialogs were strictly omitted; they remain designated for Slice 3.3.
- **No Revision Radar or Auto-Scheduling:** Automatic generation of study blocks remains reserved for Slice 3.4+.
- **No Destructive Database Changes:** AppDB v11 cleanly upgrades existing user records without data loss.
- **Branch Discipline:** All edits remain uncommitted in `/home/Leo/Documents/project/alp-v0.7-academic-foundation` on branch `feature/v0.7-academic-foundation`.

---

## 7. Changed Files Summary

| File | Status | Description |
|---|---|---|
| `src/data/schemas/studyPlanBlocks.ts` | Modified | Added `schedulingMode`, `timeZone`, interval equality invariant, and DST validation |
| `src/data/schemas/academicAssessments.ts` | Modified | Added DST wall time validation for timed assessments |
| `src/data/schemas/backup.ts` | Modified | Bumped `BACKUP_VERSION = 11`, added V11 backup schemas and backward compatibility |
| `src/data/db.ts` | Modified | Added Dexie version 11 migration with `schedulingMode` indexes and backfill handler |
| `src/data/repositories/academicDexie.ts` | Modified | Sub-minute precision in `recalculateStudyBlockActuals()` and CRUD mode support |
| `src/data/repositories/dexie.ts` | Modified | Updated backup import parsing for version 11 and backward compatibility |
| `src/features/calendar/types.ts` | Modified | Added academic categories, calendar entry types, and subject filter types |
| `src/features/calendar/projections.ts` | Modified | Added `projectAcademicAssessment` and `projectStudyPlanBlock` pure mappers |
| `src/features/calendar/adapter.ts` | Modified | Updated event adapter, metadata, and grid exclusion for `date_only` blocks |
| `src/features/calendar/index.ts` | Modified | Integrated assessments and study blocks into `getCalendarRange` with subject filtering |
| `src/features/calendar/CalendarPage.tsx` | Modified | Added category checkboxes, subject dropdown, day details sections, and modal details |
| `src/themes/tokens.css` | Modified | Added styles for academic calendar events, badges, subject filter, and day items |
| `src/tests/academic-assessment.test.ts` | Modified | Added 33 unit tests for invariants, sub-minute precision, migration v10->v11, and backup v11 |
| `src/tests/calendar.test.ts` | Modified | Added 4 tests for calendar academic projection, category, and subject filtering |
| `src/tests/calendar-adapter.test.ts` | Modified | Added 2 tests for event mapping and `date_only` grid exclusion |
| `tests/e2e/calendar.spec.ts` | Modified | Added 2 E2E tests for academic calendar integration and subject filtering |
| `alp-v0.7.0-slice-3.2-scheduling-semantics.md` | Created | Comprehensive specification of tri-modal scheduling semantics and DST rules |
| `alp-v0.7.0-slice-3.2-architecture-decisions.md` | Created | Documentation of Architectural Decisions AD-3.2-01 through AD-3.2-06 |
| `alp-v0.7.0-slice-3.2-specialist-review.md` | Created | Multi-specialist audit and review report |
| `alp-v0.7.0-slice-3.2-implementation-report.md` | Created | Final engineering implementation and verification report |

---

## 8. Conclusion

Slice 3.2 has been implemented with architectural precision, comprehensive test verification, and complete fidelity to ALP's design and data principles.

The codebase is ready for Product Owner review and authorization to proceed to Slice 3.3.
