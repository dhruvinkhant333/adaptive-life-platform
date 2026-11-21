# ALP v0.7.0 — Slice 3 Comprehensive Implementation Plan
## Academic Calendar, Study Planner & Focus Integrations

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3 — Academic Calendar & Focus Integrations  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Status:** Implementation Blueprint — Planning Baseline (Zero Application Code Modified)  

---

## 1. Executive Implementation Strategy

Slice 3 connects academic responsibilities to daily calendar schedules, intentional study planning, and focus execution. To avoid high-risk monolithic code changes, Slice 3 is divided into **five sequential, independently testable sub-slices**:

```
+---------------------------------------------------------------------------------------------------------+
|                                    SLICE 3 IMPLEMENTATION ROADMAP                                       |
+---------------------------------------------------------------------------------------------------------+
|                                                                                                         |
|   +-------------------------------------------------------------------------------------------------+   |
|   | Slice 3.1: Academic Assessment & Study Block Foundation (Dexie v10 & Repositories)              |   |
|   | - AcademicAssessment & StudyPlanBlock Zod Schemas                                               |   |
|   | - AppDB v10 migration & Backup v10 payload                                                      |   |
|   | - Transactional repository CRUD & cascading delete handlers                                     |   |
|   | - Vitest unit tests: 100% schema & ACID verification                                            |   |
|   +-------------------------------------------------------------------------------------------------+   |
|                                                   |                                                     |
|                                                   v                                                     |
|   +-------------------------------------------------------------------------------------------------+   |
|   | Slice 3.2: Unified Calendar Projections & Category Filtering                                    |   |
|   | - getCalendarRange projection extensions for Assessments & Study Blocks                         |   |
|   | - FullCalendar event adapter with subject color pips & type badges                              |   |
|   | - Multi-category filter pills & subject facet selector in Calendar toolbar                     |   |
|   | - Calendar modal popover with direct "Start Focus" CTA                                          |   |
|   +-------------------------------------------------------------------------------------------------+   |
|                                                   |                                                     |
|                                                   v                                                     |
|   +-------------------------------------------------------------------------------------------------+   |
|   | Slice 3.3: Assessment Workspace Management (Subject Workspace & Exam Prep)                      |   |
|   | - AssessmentDialog (Exams, Quizzes, Projects, Labs with weightage & units)                     |   |
|   | - Assessments Tab in SubjectWorkspace (/learn/subjects/:id)                                    |   |
|   | - Exam Countdown & Syllabus Preparation Checklist                                               |   |
|   | - Vitest & Playwright E2E verification of assessment lifecycle                                  |   |
|   +-------------------------------------------------------------------------------------------------+   |
|                                                   |                                                     |
|                                                   v                                                     |
|   +-------------------------------------------------------------------------------------------------+   |
|   | Slice 3.4: Study Planner, Time-Blocking & Revision Radar Bridge                                 |   |
|   | - StudyBlockDialog (Quick-schedule popover from Topic Drawer & Revision Radar)                  |   |
|   | - Revision Radar to Calendar Bridge ("Schedule Revision" action)                               |   |
|   | - Non-punitive Missed Session Recovery ("Reschedule", "Completed Offline", "Dismiss")           |   |
|   | - Deterministic Weekly Workload Strip                                                           |   |
|   +-------------------------------------------------------------------------------------------------+   |
|                                                   |                                                     |
|                                                   v                                                     |
|   +-------------------------------------------------------------------------------------------------+   |
|   | Slice 3.5: Contextual Focus Execution & Planned vs Actual Duration Reconciliation               |   |
|   | - AppData.startFocus extension with studyBlockId                                                |   |
|   | - FocusPage UI enhancement (display active assessment/topic/study block context)                 |   |
|   | - Automatic StudyPlanBlock actualMinutes reconciliation upon timer finish                       |   |
|   | - End-to-End browser verification across Desktop, Tablet, and Mobile viewports                  |   |
|   +-------------------------------------------------------------------------------------------------+   |
|                                                                                                         |
+---------------------------------------------------------------------------------------------------------+
```

---

## 2. Sub-Slice 3.1: Academic Assessment & Study Block Foundation

### 2.1 Objectives & Deliverables
Establish the Zod schemas, Dexie v10 schema migration, Backup v10 format, and transactional repository layer for `AcademicAssessment` and `StudyPlanBlock`.

### 2.2 Files Created & Modified
- `src/data/schemas/academicAssessments.ts` (**NEW**): `AcademicAssessmentSchema`, `AcademicAssessmentInputSchema`.
- `src/data/schemas/studyPlanBlocks.ts` (**NEW**): `StudyPlanBlockSchema`, `StudyPlanBlockInputSchema`.
- `src/data/schemas/index.ts` (**MODIFIED**): Export new schemas; update `FocusSessionSchema` with `studyBlockId: z.string().nullable()`; update `TaskSchema` with `subjectId` and `topicId`.
- `src/data/schemas/backup.ts` (**MODIFIED**): Add `academicAssessments` and `studyPlanBlocks` arrays to `BackupPayloadSchema` (v10).
- `src/data/db.ts` (**MODIFIED**): Add `this.version(10)` with stores and `.upgrade()` step.
- `src/data/repositories/types.ts` (**MODIFIED**): Add assessment and study block signatures to `AcademicRepository`.
- `src/data/repositories/academicDexie.ts` (**MODIFIED**): Implement assessment and study block CRUD with cascading delete and disassociation.
- `src/tests/academic-assessment.test.ts` (**NEW**): Comprehensive unit tests.

### 2.3 Acceptance Criteria
1. Zod schemas strictly validate assessment types (`exam`, `quiz`, `assignment`, `project`, `presentation`, `lab`), 24-hr time strings, scores, and weightages.
2. Dexie version 10 upgrades existing databases without data loss; `focusSessions` gains `studyBlockId: null`; `tasks` gains `subjectId: null, topicId: null`.
3. Backup import from versions 1..9 initializes new tables to empty arrays.
4. Deleting a `SyllabusTopic` safely nullifies `topicId` on linked study blocks without deleting the study block.
5. Deleting a `Subject` atomically cascades through all child assessments and study blocks within a single ACID transaction.
6. `npm run typecheck` and Vitest unit tests pass with zero warnings or errors.

---

## 3. Sub-Slice 3.2: Unified Calendar Projections & Category Filtering

### 3.1 Objectives & Deliverables
Integrate academic records into the existing pure calendar projection engine (`getCalendarRange`) and FullCalendar rendering adapter with subject color accents and category filtering.

### 3.2 Files Modified
- `src/features/calendar/types.ts` (**MODIFIED**):
  - Extend `CalendarCategorySchema` to `['tasks', 'habits', 'personalEvents', 'academicAssessments', 'studyBlocks']`.
  - Add `AcademicAssessmentCalendarEntry` and `StudyPlanBlockCalendarEntry` types.
- `src/features/calendar/projections.ts` (**MODIFIED**):
  - `projectAcademicAssessment(assessment: AcademicAssessment, subject: Subject): AcademicAssessmentCalendarEntry`.
  - `projectStudyPlanBlock(block: StudyPlanBlock, subject: Subject, topic?: SyllabusTopic): StudyPlanBlockCalendarEntry`.
- `src/features/calendar/index.ts` (**MODIFIED**):
  - Update `getCalendarRange` to fetch assessments and study blocks when corresponding categories are active.
- `src/features/calendar/adapter.ts` (**MODIFIED**):
  - Adapt academic projections to FullCalendar `EventInput` format.
  - Apply `backgroundColor` and `borderColor` using `Subject.color`.
  - Add event class names (`calendar-event-assessment`, `calendar-event-study-block`).
  - Prefix event titles: `[EXAM] CS304 Midterm`, `[STUDY] OS Virtual Memory`.
- `src/features/calendar/CalendarPage.tsx` (**MODIFIED**):
  - Add category filter pills for `Assessments` and `Study Blocks`.
  - Add subject filter facet dropdown allowing isolation of a single course.
  - Update `openEvent` to handle clicks on academic entries.
- `src/tests/calendar-academic.test.ts` (**NEW**): Unit tests for academic calendar projections.

### 3.3 Acceptance Criteria
1. `getCalendarRange` projects academic assessments and study blocks into the requested date range without writing to IndexedDB.
2. Timed assessments and study blocks render in the correct hourly time slot; all-day assessments render in the all-day lane.
3. Category filters operate independently; unticking "Study Blocks" removes them from the view; reloading the page preserves category filter state in the URL query parameters.
4. Subject filter narrows calendar entries to only the selected subject's commitments.
5. Clicking an assessment displays a readable popover with location, weightage, and syllabus units.
6. Clicking a study block displays a popover with topic title, planned minutes, and a prominent **"Start Focus"** CTA button.

---

## 4. Sub-Slice 3.3: Assessment Workspace Management (Subject Workspace & Exam Prep)

### 4.1 Objectives & Deliverables
Build the user-facing assessment creation and management interface within the Subject Workspace (`/learn/subjects/:id`), including exam countdowns and syllabus preparation checklists.

### 4.2 Files Created & Modified
- `src/modules/learn/AssessmentDialog.tsx` (**NEW**): Accessible modal form for creating/editing assessments (Title, Type, Date, Time, Location, Weightage %, Unit/Topic multi-select, Description).
- `src/modules/learn/AssessmentCard.tsx` (**NEW**): Scanned card component displaying assessment type badge, days-remaining pill, weightage, time/location, and action menu.
- `src/modules/learn/ExamPreparationChecklist.tsx` (**NEW**): Component rendered when viewing an exam; lists covered syllabus units, topic mastery breakdown, and quick study actions.
- `src/modules/learn/SubjectWorkspace.tsx` (**MODIFIED**):
  - Add **Assessments** tab alongside Syllabus, Notes, and Focus History.
  - Display upcoming assessments banner in the course hero.
- `src/modules/learn/hooks/useSubjectHierarchy.ts` (**MODIFIED**): Include assessments in subject hierarchy hook.
- `src/tests/learn-assessment.test.ts` (**NEW**): Integration tests.
- `tests/e2e/learn-assessment.spec.ts` (**NEW**): Browser E2E tests for exam creation and syllabus linking.

### 4.3 Acceptance Criteria
1. Students can create an assessment with exam weightage and select specific syllabus units covered.
2. The Subject Workspace hero displays an active countdown banner (e.g., *"Midterm Exam in 14 days"*).
3. The Exam Preparation Checklist shows the exact number of unmastered topics in the covered units and calculates estimated study hours required.
4. Editing or deleting an assessment immediately updates the calendar and subject view.
5. All dialog inputs meet WCAG AA contrast and full keyboard accessibility standards.

---

## 5. Sub-Slice 3.4: Study Planner, Time-Blocking & Revision Radar Bridge

### 5.1 Objectives & Deliverables
Enable students to schedule planned study and revision blocks against syllabus topics, bridge the Revision Radar to the calendar, and provide calm recovery for missed sessions.

### 5.2 Files Created & Modified
- `src/modules/learn/StudyBlockDialog.tsx` (**NEW**): Quick popover modal to schedule a study block (Date, Start Time, Duration pre-filled with topic estimate, Notes).
- `src/modules/learn/TopicDetailDrawer.tsx` (**MODIFIED**): Add **"Schedule Study Block"** action button alongside "Start Focus".
- `src/modules/learn/AcademicOverview.tsx` (**MODIFIED**):
  - Add **"Schedule Revision"** button to Revision Radar cards.
  - Add a calm **"Missed Study Sessions"** recovery card if any past blocks have `status === 'missed'`.
- `src/modules/dashboard/widgets/UpcomingStudyWidget.tsx` (**NEW**): Compact dashboard widget displaying today's planned study blocks.
- `src/tests/study-planner.test.ts` (**NEW**): Unit and integration tests.

### 5.3 Acceptance Criteria
1. Clicking "Schedule Revision" on a Revision Radar card opens `StudyBlockDialog` pre-filled with the topic title and duration.
2. Saving creates a `StudyPlanBlock` that immediately appears on the calendar.
3. If a scheduled block's date/time has passed with zero recorded focus time, its status is marked `missed`.
4. Missed blocks trigger a quiet recovery card offering 1-click **"Reschedule"**, **"Mark Completed Offline"**, or **"Dismiss"** — zero shaming, zero streak loss.
5. Rescheduling updates the block date/time atomically.

---

## 6. Sub-Slice 3.5: Contextual Focus Execution & Planned vs Actual Reconciliation

### 6.1 Objectives & Deliverables
Wire the end-to-end execution loop so starting focus from a study block links the session, tracks actual duration, and reconciles planned versus actual hours.

### 6.2 Files Modified
- `src/app/App.tsx` (**MODIFIED**):
  - Extend `startFocus` signature to accept `(durationMinutes, linkedTaskId, subjectId, topicId, studyBlockId)`.
  - In timer completion / endSession handler, reconcile with `repos.academic.reconcileStudyBlockActuals(studyBlockId, elapsedMinutes)`.
- `src/app/types.ts` (**MODIFIED**): Update `AppData['startFocus']` contract.
- `src/modules/WorkspacePages.tsx` (**MODIFIED**):
  - `FocusPage`: Display active course and topic pill when `activeFocus` has `subjectId` or `topicId`.
  - Allow manual selection of subject/topic for standalone focus sessions.
- `src/tests/focus-academic-integration.test.ts` (**NEW**): Comprehensive reconciliation integration tests.
- `tests/e2e/academic-calendar-focus.spec.ts` (**NEW**): Full 5-stage loop E2E browser tests (Chromium & Mobile Chromium).

### 6.3 Acceptance Criteria
1. Clicking "Start Focus" on a study block launches `/focus` with pre-filled timer duration and `studyBlockId`.
2. Completing the focus session saves the canonical `FocusSession` record and updates `StudyPlanBlock.actualMinutes`.
3. If actual duration is $\ge 80\%$ of planned duration, the block status updates to `completed`.
4. If actual duration is $< 80\%$, the block status updates to `partially_completed`.
5. Subject Workspace study metrics reflect the actual completed focus hours immediately.
6. The entire 5-stage loop functions 100% offline with zero network requests.

---

## 7. Component Hierarchy & Layout Specifications

```
src/
├── app/
│   ├── App.tsx                                   # startFocus signature extension & reconciliation
│   └── types.ts                                  # AppData interface updates
├── data/
│   ├── db.ts                                     # Dexie v10 schema & migration
│   ├── schemas/
│   │   ├── academicAssessments.ts                # NEW: Assessment Zod schemas
│   │   ├── studyPlanBlocks.ts                    # NEW: Study block Zod schemas
│   │   ├── backup.ts                             # v10 backup schema
│   │   └── index.ts                              # Re-exports & Task/FocusSession extensions
│   └── repositories/
│       ├── types.ts                              # Repository interfaces
│       └── academicDexie.ts                      # ACID assessment & study block persistence
├── features/
│   └── calendar/
│       ├── types.ts                              # New academic calendar entry types
│       ├── projections.ts                        # Pure projection functions
│       ├── adapter.ts                            # FullCalendar event mapping & styling
│       ├── CalendarPage.tsx                      # Categories filter & subject facet dropdown
│       └── CalendarAcademicPopover.tsx           # NEW: Contextual popover with "Start Focus" CTA
└── modules/
    ├── learn/
    │   ├── AssessmentDialog.tsx                  # NEW: Assessment creation & edit modal
    │   ├── AssessmentCard.tsx                    # NEW: Assessment list card
    │   ├── ExamPreparationChecklist.tsx          # NEW: Exam readiness & topic checklist
    │   ├── StudyBlockDialog.tsx                  # NEW: Study block scheduling popover
    │   ├── SubjectWorkspace.tsx                  # Added Assessments tab & countdown banner
    │   ├── AcademicOverview.tsx                  # Revision Radar scheduling & missed session recovery
    │   ├── TopicDetailDrawer.tsx                 # Added "Schedule Study Block" CTA
    │   └── learn.css                             # Refined CSS adhering to tokens.css
    └── WorkspacePages.tsx                        # FocusPage subject & topic context pill
```

---

## 8. Step-by-Step Test Execution Plan

| Sub-Slice | Automated Test Suite | Test Type | Coverage Focus |
|---|---|---|---|
| **Slice 3.1** | `src/tests/academic-assessment.test.ts` | Vitest Unit | Schema validation, Dexie v10 migration, ACID CRUD, cascading deletes. |
| **Slice 3.2** | `src/tests/calendar-academic.test.ts` | Vitest Unit | Projection purity, all-day vs timed mapping, subject color assignment, category filtering. |
| **Slice 3.3** | `src/tests/learn-assessment.test.ts`<br>`tests/e2e/learn-assessment.spec.ts` | Vitest & Playwright | Assessment creation, syllabus unit linking, countdown calculations, desktop & mobile UI. |
| **Slice 3.4** | `src/tests/study-planner.test.ts` | Vitest Integration | Revision Radar scheduling, missed session detection, non-punitive rescheduling. |
| **Slice 3.5** | `src/tests/focus-academic-integration.test.ts`<br>`tests/e2e/academic-calendar-focus.spec.ts` | Vitest & Playwright E2E | End-to-end 5-stage loop: Assessment $\rightarrow$ Calendar $\rightarrow$ Plan $\rightarrow$ Focus $\rightarrow$ Learning Progress. |

All existing 293 Vitest unit tests and 212 Playwright E2E tests must continue to pass with zero regressions.
