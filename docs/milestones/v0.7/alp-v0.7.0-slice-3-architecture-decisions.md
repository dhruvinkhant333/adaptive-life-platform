# ALP v0.7.0 — Slice 3 Architecture Decisions Record (ADR)
## Academic Calendar, Study Planner & Focus Architecture

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3 — Academic Calendar & Focus Integrations  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Status:** Architecture Specified & Verified — Planning Baseline (Zero Application Code Modified)  

---

## 1. Context & Architectural Mandate

In Slice 1 and Slice 2, ALP established the local-first academic data model (`AcademicProfile`, `Subject`, `SyllabusUnit`, `SyllabusTopic`) with transactional Dexie v9 persistence, anti-vanity Tri-Gate mastery, and the Revision Radar.

Slice 3 addresses the temporal and execution dimension:
- How academic responsibilities (examinations, tests, assignment deadlines, project submissions) are represented and visualized.
- How students schedule intentional study and revision sessions against syllabus topics.
- How planned study blocks trigger canonical focus sessions and reconcile planned versus actual elapsed duration.
- How the existing Calendar projection engine incorporates academic commitments without data duplication.

### Strict Architectural Invariants:
1. **Single Source of Truth:** Never duplicate existing tasks, habits, personal events, or focus sessions.
2. **Pedagogical Separation of Concerns:**
   $$\text{Academic Responsibility} \ne \text{Calendar Commitment} \ne \text{Planned Study} \ne \text{Focus Session} \ne \text{Mastery Progress}$$
3. **Local-First & Transactional Safety:** All writes occur inside indexed Dexie transactions. Foreign keys cascade cleanly. Zero orphaned records.
4. **Non-Breaking Migrations:** Dexie v10 and Backup v10 must remain 100% backward-compatible with older backups and database states.

---

## 2. Seven Authoritative Architecture Decisions

### Decision 1: Unified Calendar with Domain Projections over Isolated Academic Calendars
- **Problem:** Students juggle personal appointments, social birthdays, habits, university lectures, exam dates, and study blocks. Maintaining a separate "Academic Calendar" forces students to switch tabs, leading to double-booking and schedule neglect.
- **Evaluated Alternatives:**
  - *Alternative A (Separate Academic Calendar `/learn/calendar`):* Isolates coursework but fragments the student's daily perception of time.
  - *Alternative B (Unified Calendar `/calendar` with Domain Projections):* Projections of tasks, personal events, habits, academic assessments, and planned study blocks are merged dynamically in memory for the requested date range.
- **Architectural Decision:** **Adopt Alternative B (Unified Calendar).**
  - The central `/calendar` remains the single window for the user's life.
  - `getCalendarRange` is extended to project `academicAssessments` and `studyBlocks`.
  - Rich contextual filtering allows students to toggle `All`, `Personal`, `Academic`, `Habits`, or isolate a single Subject (`CS304`) with 1 click.
  - Subject Workspace (`/learn/subjects/:id`) features a scoped projection widget showing only that course's upcoming assessments and study blocks.

### Decision 2: Dual Academic Responsibility Model (Exams as `AcademicAssessment` vs Actionable Assignments as Tasks)
- **Problem:** University requirements span two fundamentally distinct categories:
  1. *Fixed Temporal Assessment Events (Examinations, Midterms, Quizzes, Lab Vivas, Presentations):* Occur at a fixed date, time window, and location (e.g., Nov 25, 09:00–12:00 in Hall 3B); carry grade weightage; cover specific syllabus units; cannot be checked off before they occur.
  2. *Actionable Student Deliverables (Assignments, Homework, Lab Reports, Problem Sets):* Have hard due dates (e.g., Nov 22, 23:59), but execution happens flexibly in advance through subtasks, drafts, and research.
- **Evaluated Alternatives:**
  - *Alternative A (Force Everything into `Task`):* Bloats `Task` with exam rooms, exam weightage, start times, end times, syllabus unit arrays, breaking the date-only simplicity of tasks.
  - *Alternative B (Force Everything into `PersonalEvent`):* Personal events lack subject association, syllabus links, weightage, and submission tracking.
  - *Alternative C (Dedicated `AcademicAssessment` Record for Evaluations + Canonical `Task` Bridge for Deliverables):* Clean domain separation.
- **Architectural Decision:** **Adopt Alternative C.**
  - **`AcademicAssessment`:** Dedicated Dexie table for examinations, midterms, quizzes, and project evaluations. Fields include: `type`, `subjectId`, `date`, `time`, `endTime`, `location`, `weightage`, `unitIds`, `topicIds`, `status` (`upcoming`, `completed`, `graded`), `score`, and `maxScore`.
  - **Actionable Assignments:** Modeled as canonical `Task` records with `category: 'academic'`, extended in Dexie v10 with optional `subjectId` and `topicId`. An assessment can optionally link to a parent task (`linkedTaskId`).
  - **Zero Duplication:** Exams are temporal assessments; assignment tasks are actionable checklists.

### Decision 3: Deterministic Study Planner with `StudyPlanBlock` (Time Blocking)
- **Problem:** When students plan study sessions, they need to allocate calendar blocks to specific subjects and syllabus topics. If planned study is not represented in the database, the calendar cannot show time blocks. However, if planned study is saved as a `FocusSession`, unfinished plans will falsely inflate completed study metrics!
- **Evaluated Alternatives:**
  - *Alternative A (Treat Planned Study as Future `FocusSession` records):* Severe data corruption. Completed focus statistics would count unexecuted future study sessions.
  - *Alternative B (Dedicated `StudyPlanBlock` Record):* A planned commitment (`StudyPlanBlock`) stores intention: `subjectId`, `topicId`, `date`, `startTime`, `endTime`, `plannedDurationMinutes`, `actualMinutes`, and `status` (`scheduled`, `completed`, `partially_completed`, `missed`, `cancelled`).
- **Architectural Decision:** **Adopt Alternative B.**
  - `StudyPlanBlock` represents the planned calendar time block.
  - Canonical `FocusSession` represents actual execution.
  - When a study block finishes, its `actualMinutes` are reconciled from the completed `FocusSession`.

### Decision 4: Bi-Directional Focus Execution Loop & Duration Reconciliation
- **Problem:** How does a planned study block transition to active execution and reconcile duration differences?
- **Workflow Architecture:**
  1. *Contextual Launch:* In `/calendar`, the Today widget, or `/learn`, clicking **"Start Focus"** on a `StudyPlanBlock` calls:
     ```ts
     data.startFocus(block.plannedDurationMinutes, null, block.subjectId, block.topicId, block.id);
     ```
  2. *Canonical Timer Execution:* The central timer runs with full pause, resume, and crash recovery. Offline timestamp semantics guarantee zero clock drift.
  3. *Reconciliation on Completion:*
     - When the timer ends, a `FocusSession` record is persisted with `studyBlockId: block.id`.
     - In the same transaction (or reactive handler), `actualMinutes` on `StudyPlanBlock` is updated with $\text{round}(\text{elapsedMs} / 60\,000)$.
     - Status updates deterministically:
       - If $\text{actualMinutes} \ge 0.8 \times \text{plannedDurationMinutes} \implies \text{status} = \text{'completed'}$.
       - If $0 < \text{actualMinutes} < 0.8 \times \text{plannedDurationMinutes} \implies \text{status} = \text{'partially_completed'}$.
       - If $\text{elapsed} = 0 \implies \text{status} = \text{'scheduled'}$.
  4. *Anti-Vanity Safety:* Completing a study block does **not** mark a topic as `mastered`. It updates course study hours, but topic mastery still requires passing the Tri-Gate verification.

### Decision 5: Pedagogical Revision Planning Engine (Revision Radar to Calendar Bridge)
- **Problem:** Slice 2 introduced the Revision Radar, which surfaces topics where confidence dropped below 4. However, students frequently acknowledge the warning but fail to allocate time to study it before an exam.
- **Architectural Solution:**
  - Revision Radar cards and Topic Detail Drawers receive a secondary action: **"Schedule Revision Block"**.
  - A quick modal allows selecting Date, Start Time, and Duration (defaulting to topic's `estimatedMinutes`).
  - Creates a `StudyPlanBlock` with `blockType: 'revision'`.
  - When an `AcademicAssessment` of type `exam` is scheduled, ALP cross-references the assessment's `unitIds` with all child topics in `revision` or `not_started`, and displays an **"Exam Preparation Checklist"** allowing 1-click batch scheduling of revision blocks across the available days.
  - Crucial Rule: Setting or completing a revision block does not alter mastery state or confidence. Only fresh evidence submitted via `MasteryEvidenceModal` can re-master the topic.

### Decision 6: Transparent Arithmetic Workload Intelligence (Zero Vanity Scores)
- **Problem:** Products like Motion or various LMSs present opaque "Productivity Percentages" or "AI Stress Scores" that cause confusion and anxiety.
- **Architectural Solution:**
  - Workload metrics are 100% deterministic, traceable arithmetic:
    $$\text{Daily Study Load} = \sum_{\text{blocks on date}} \text{plannedDurationMinutes}$$
    $$\text{Weekly Study Load} = \sum_{\text{blocks in week}} \text{plannedDurationMinutes}$$
    $$\text{Assessment Horizon} = \text{Assessments due in } [t_{\text{today}}, t_{\text{today}} + 14\text{ days}]$$
    $$\text{Unmastered Exam Topics} = \text{Topics in Exam Units where } \text{masteryState} \ne \text{'mastered'}$$
  - No speculative AI scores, no judgment words. Honest counts only.

### Decision 7: Multi-View Calendar Ergonomics & Subject Color Accents
- **Problem:** Adding exams and study blocks to the calendar could cause visual clutter and illegible time slots.
- **Architectural Solution:**
  - **Month View:** Timed study blocks and assessments render with subject color pills, clear title, and type badge (`[EXAM] CS304 Midterm`, `[STUDY] OS Virtual Memory`).
  - **Week / Day Time Grid:** Timed personal events, timed exams, and scheduled study blocks occupy accurate hourly time slots. All-day tasks and all-day exams remain in the top all-day lane.
  - **Agenda View (Preferred Mobile View):** Chronological stream grouped by day with clear icons, subject color swatches, duration badges, and direct action triggers ("Start Focus", "View Syllabus").
  - **A11y:** Full keyboard navigation, ARIA live region updates, semantic role attributes, and high-contrast color tokens.

---

## 3. Comprehensive Domain Model Specification

```
+-----------------------------------------------------------------------------------------------------------------+
|                                           ALP ENTITY RELATIONSHIP DIAGRAM                                       |
+-----------------------------------------------------------------------------------------------------------------+
|                                                                                                                 |
|   +-----------------------+             1:N              +-----------------------+                              |
|   |    AcademicProfile    | ---------------------------> |        Subject        |                              |
|   |  (institution, etc.)  |                              |  (name, color, code)  |                              |
|   +-----------------------+                              +-----------------------+                              |
|                                                               | 1:N          | 1:N                              |
|                          +------------------------------------+              |                                  |
|                          |                                                   v                                  |
|                          v                                      +--------------------------+                    |
|             +--------------------------+                        |    AcademicAssessment    |                    |
|             |       SyllabusUnit       |                        |   (exam, quiz, lab,      |                    |
|             | (unitNumber, weightage)  |                        |    weightage, date/time) |                    |
|             +--------------------------+                        +--------------------------+                    |
|                          | 1:N                                               |                                  |
|                          v                                                   | (exam prep)                      |
|             +--------------------------+                                     |                                  |
|             |      SyllabusTopic       | <-----------------------------------+                                  |
|             |  (masteryState, conf)    |                                                                        |
|             +--------------------------+                                                                        |
|                 | 1:N (study targets)                                                                           |
|                 v                                                                                               |
|             +--------------------------+             1:N (execution)             +--------------------------+   |
|             |      StudyPlanBlock      | --------------------------------------> |       FocusSession       |   |
|             |  (planned calendar block)|                                         | (actual timed execution) |   |
|             +--------------------------+                                         +--------------------------+   |
|                                                                                                                 |
+-----------------------------------------------------------------------------------------------------------------+
```

### 3.1 `AcademicAssessmentSchema` (`src/data/schemas/academicAssessments.ts`)
```ts
import { z } from 'zod';
import { DateKeySchema } from './dateKey';

export const AcademicAssessmentTypeSchema = z.enum([
  'exam',          // Major midterm or final examination
  'quiz',          // Short in-class or online quiz
  'assignment',    // Actionable submission milestone
  'project',       // Capstone or term project presentation/code
  'presentation',  // Oral presentation / viva
  'lab',           // Laboratory practical exam or evaluation
]);
export type AcademicAssessmentType = z.infer<typeof AcademicAssessmentTypeSchema>;

export const AcademicAssessmentStatusSchema = z.enum(['upcoming', 'completed', 'graded']);
export type AcademicAssessmentStatus = z.infer<typeof AcademicAssessmentStatusSchema>;

export const AcademicAssessmentSchema = z.object({
  id: z.string().trim().min(1, 'Assessment ID is required'),
  subjectId: z.string().trim().min(1, 'Subject ID is required'),
  title: z.string().trim().min(1, 'Title is required').max(200),
  type: AcademicAssessmentTypeSchema.default('exam'),
  date: DateKeySchema,
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm').nullable().default(null),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm').nullable().default(null),
  timeZone: z.string().min(1).nullable().default(null),
  location: z.string().trim().max(200).nullable().default(null),
  weightage: z.number().min(0).max(100).nullable().default(null),
  unitIds: z.array(z.string().trim().min(1)).default([]),
  topicIds: z.array(z.string().trim().min(1)).default([]),
  status: AcademicAssessmentStatusSchema.default('upcoming'),
  score: z.number().min(0).nullable().default(null),
  maxScore: z.number().min(0).nullable().default(null),
  linkedTaskId: z.string().trim().min(1).nullable().default(null),
  description: z.string().trim().max(2000).default(''),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).refine((a) => {
  if (a.time && a.endTime) return a.endTime > a.time;
  return true;
}, {
  message: 'End time must follow start time',
  path: ['endTime'],
}).refine((a) => {
  if (a.score !== null && a.maxScore !== null) return a.score <= a.maxScore;
  return true;
}, {
  message: 'Score cannot exceed maxScore',
  path: ['score'],
}).refine((a) => a.updatedAt >= a.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
});
export type AcademicAssessment = z.infer<typeof AcademicAssessmentSchema>;

export const AcademicAssessmentInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  subjectId: AcademicAssessmentSchema.shape.subjectId,
  title: AcademicAssessmentSchema.shape.title,
  type: AcademicAssessmentTypeSchema.default('exam'),
  date: DateKeySchema,
  time: AcademicAssessmentSchema.shape.time.default(null),
  endTime: AcademicAssessmentSchema.shape.endTime.default(null),
  timeZone: AcademicAssessmentSchema.shape.timeZone.default(null),
  location: AcademicAssessmentSchema.shape.location.default(null),
  weightage: AcademicAssessmentSchema.shape.weightage.default(null),
  unitIds: z.array(z.string().trim().min(1)).default([]),
  topicIds: z.array(z.string().trim().min(1)).default([]),
  linkedTaskId: AcademicAssessmentSchema.shape.linkedTaskId.default(null),
  description: AcademicAssessmentSchema.shape.description.default(''),
});
export type AcademicAssessmentInput = z.input<typeof AcademicAssessmentInputSchema>;
```

### 3.2 `StudyPlanBlockSchema` (`src/data/schemas/studyPlanBlocks.ts`)
```ts
import { z } from 'zod';
import { DateKeySchema } from './dateKey';

export const StudyPlanBlockTypeSchema = z.enum([
  'study',            // General conceptual study
  'revision',         // Active recall / review of regressed topic
  'assignment_work',  // Work on an assignment deliverable
  'exam_prep',        // Intensive exam preparation
]);
export type StudyPlanBlockType = z.infer<typeof StudyPlanBlockTypeSchema>;

export const StudyPlanBlockStatusSchema = z.enum([
  'scheduled',           // Upcoming planned block
  'in_progress',         // Active focus timer running
  'completed',           // >= 80% duration completed
  'partially_completed', // > 0% but < 80% duration completed
  'missed',              // Scheduled time passed with 0 minutes completed
  'cancelled',           // User dismissed or cancelled
]);
export type StudyPlanBlockStatus = z.infer<typeof StudyPlanBlockStatusSchema>;

export const StudyPlanBlockSchema = z.object({
  id: z.string().trim().min(1, 'Block ID is required'),
  subjectId: z.string().trim().min(1, 'Subject ID is required'),
  topicId: z.string().trim().min(1).nullable().default(null),
  assessmentId: z.string().trim().min(1).nullable().default(null),
  title: z.string().trim().min(1, 'Title is required').max(200),
  date: DateKeySchema,
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm').nullable().default(null),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm').nullable().default(null),
  plannedDurationMinutes: z.number().int().min(5).max(480).default(45),
  actualMinutes: z.number().int().min(0).default(0),
  blockType: StudyPlanBlockTypeSchema.default('study'),
  status: StudyPlanBlockStatusSchema.default('scheduled'),
  notes: z.string().trim().max(1000).default(''),
  completedAt: z.number().int().nullable().default(null),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).refine((b) => {
  if (b.startTime && b.endTime) return b.endTime > b.startTime;
  return true;
}, {
  message: 'End time must follow start time',
  path: ['endTime'],
}).refine((b) => b.updatedAt >= b.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
});
export type StudyPlanBlock = z.infer<typeof StudyPlanBlockSchema>;

export const StudyPlanBlockInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  subjectId: StudyPlanBlockSchema.shape.subjectId,
  topicId: StudyPlanBlockSchema.shape.topicId.default(null),
  assessmentId: StudyPlanBlockSchema.shape.assessmentId.default(null),
  title: StudyPlanBlockSchema.shape.title,
  date: DateKeySchema,
  startTime: StudyPlanBlockSchema.shape.startTime.default(null),
  endTime: StudyPlanBlockSchema.shape.endTime.default(null),
  plannedDurationMinutes: StudyPlanBlockSchema.shape.plannedDurationMinutes.default(45),
  blockType: StudyPlanBlockTypeSchema.default('study'),
  notes: StudyPlanBlockSchema.shape.notes.default(''),
});
export type StudyPlanBlockInput = z.input<typeof StudyPlanBlockInputSchema>;
```

### 3.3 Additive Extensions to Existing Schemas
1. **`FocusSessionSchema`:**
   Add optional `studyBlockId: z.string().trim().min(1).nullable().default(null)`.
2. **`TaskSchema`:**
   Add optional `subjectId: z.string().trim().min(1).nullable().default(null)` and `topicId: z.string().trim().min(1).nullable().default(null)`.
3. **`CalendarCategorySchema`:**
   Extend enum to `['tasks', 'habits', 'personalEvents', 'academicAssessments', 'studyBlocks']`.

---

## 4. Dexie Database Architecture (Version 10)

### 4.1 Schema Migration (`src/data/db.ts`)
```ts
// AppDB constructor extension:
this.version(10).stores({
  // Existing stores preserved exactly
  tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, subjectId, topicId, [planningStatus+status], [projectId+status], [projectId+dueDate], [subjectId+status]',
  habits: 'id, archived, updatedAt',
  habitLogs: 'id, habitId, date',
  focusSessions: 'id, status, startedAt, linkedTaskId, subjectId, topicId, studyBlockId',
  preferences: 'id',
  layouts: 'id, presetKey',
  projects: 'id, status, name, createdAt, updatedAt, archivedAt',
  habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
  routines: 'id, archived, orderingMode, createdAt, updatedAt',
  routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
  personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
  notes: 'id, type, pinned, color, subjectId, topicId, createdAt, updatedAt, [type+updatedAt], [type+pinned], [subjectId+topicId]',
  academicProfiles: 'id, currentSemester, createdAt, updatedAt',
  subjects: 'id, profileId, semester, status, createdAt, updatedAt, [profileId+semester], [profileId+status]',
  syllabusUnits: 'id, subjectId, unitNumber, createdAt, [subjectId+unitNumber]',
  syllabusTopics: 'id, unitId, subjectId, position, masteryState, [unitId+position], [subjectId+masteryState]',

  // New stores for Slice 3:
  academicAssessments: 'id, subjectId, date, type, status, createdAt, [subjectId+date], [subjectId+status], [subjectId+type]',
  studyPlanBlocks: 'id, subjectId, topicId, assessmentId, date, status, blockType, createdAt, [subjectId+date], [date+status], [topicId+status]',
}).upgrade(async (transaction) => {
  await transaction.table('focusSessions').toCollection().modify((session: Record<string, unknown>) => {
    session.studyBlockId ??= null;
  });
  await transaction.table('tasks').toCollection().modify((task: Record<string, unknown>) => {
    task.subjectId ??= null;
    task.topicId ??= null;
  });
});
```

### 4.2 Backup v10 Format (`src/data/schemas/backup.ts`)
- Update `BackupPayloadSchema` to support version 10:
  ```ts
  academicAssessments: z.array(AcademicAssessmentSchema).default([]),
  studyPlanBlocks: z.array(StudyPlanBlockSchema).default([]),
  ```
- Backup import from versions 1..9 initializes `academicAssessments` and `studyPlanBlocks` to empty arrays `[]`.
- Zero backward-compatibility breaking changes.

---

## 5. Repository Contracts & Transaction Boundaries

### 5.1 `AcademicRepository` Interface Extensions
```ts
export interface AcademicRepository {
  // Existing profile, subject, unit, topic methods preserved unchanged...

  // Assessments CRUD & Queries
  listAssessments(subjectId?: string): Promise<AcademicAssessment[]>;
  listAssessmentsWithin(fromDate: string, toDate: string): Promise<AcademicAssessment[]>;
  getAssessment(id: string): Promise<AcademicAssessment | undefined>;
  createAssessment(input: AcademicAssessmentInput): Promise<AcademicAssessment>;
  updateAssessment(id: string, patch: Partial<AcademicAssessmentInput>): Promise<AcademicAssessment>;
  deleteAssessment(id: string): Promise<void>;

  // Study Plan Blocks CRUD & Queries
  listStudyBlocks(subjectId?: string): Promise<StudyPlanBlock[]>;
  listStudyBlocksWithin(fromDate: string, toDate: string): Promise<StudyPlanBlock[]>;
  getStudyBlock(id: string): Promise<StudyPlanBlock | undefined>;
  createStudyBlock(input: StudyPlanBlockInput): Promise<StudyPlanBlock>;
  updateStudyBlock(id: string, patch: Partial<StudyPlanBlockInput>): Promise<StudyPlanBlock>;
  deleteStudyBlock(id: string): Promise<void>;
  reconcileStudyBlockActuals(studyBlockId: string, elapsedMinutes: number): Promise<StudyPlanBlock>;
  rescheduleStudyBlock(id: string, targetDate: string, startTime?: string | null): Promise<StudyPlanBlock>;
}
```

### 5.2 Referential Integrity & Cascading Operations
Inside `src/data/repositories/academicDexie.ts`:
1. **Topic Deletion Cascade:**
   - When `deleteTopic(topicId)` is called:
     - Nullify `topicId = null` on all `studyPlanBlocks` linked to this topic (retaining the block and `subjectId`).
     - Remove `topicId` from any `AcademicAssessment.topicIds` array.
     - Nullify `topicId = null` on associated `notes` and `focusSessions` (existing Slice 2 behavior).
2. **Subject Deletion Cascade:**
   - When `deleteSubject(subjectId)` is called inside a single ACID transaction:
     - Delete all child `syllabusUnits`, `syllabusTopics`, `academicAssessments`, and `studyPlanBlocks`.
     - Nullify `subjectId = null` and `topicId = null` on associated `tasks`, `notes`, and `focusSessions`.
3. **Assessment Deletion:**
   - When an assessment is deleted, nullify `assessmentId = null` on linked `studyPlanBlocks`.

---

## 6. Calendar Projection Architecture

```
+----------------------------------------------------------------------------------------------------+
|                                    CALENDAR PROJECTION FLOW                                        |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|  [Tasks] ---------> projectTask -----------------------+                                           |
|  [Habits] --------> projectHabitDays / weeklySummaries -+                                          |
|  [PersonalEvents] -> projectPersonalEvents ------------+                                           |
|                                                        |                                           |
|  [Assessments] ---> projectAcademicAssessment ---------+                                           |
|                     (title, subject color, type,       |                                           |
|                      time grid or all-day lane)        |                                           |
|                                                        v                                           |
|  [StudyBlocks] ---> projectStudyPlanBlock -------------> [sortCalendarEntries]                     |
|                     (title, topic, planned minutes,    |  (chronological + allDay sort)            |
|                      actual minutes, subject color)    |                                           |
|                                                        v                                           |
|                                                [calendarEntriesToEvents]                           |
|                                                        v                                           |
|                                                FullCalendar View (Month/Week/Agenda)               |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

### Projection Entry Types:
1. **`AcademicAssessmentCalendarEntry`:**
   - `category: 'academicAssessments'`
   - `sourceType: 'academicAssessment'`
   - `color: subject.color`
   - `allDay: event.time === null`
   - Start / End times mapped accurately to local wall time.
2. **`StudyPlanBlockCalendarEntry`:**
   - `category: 'studyBlocks'`
   - `sourceType: 'studyPlanBlock'`
   - `color: subject.color`
   - `allDay: event.startTime === null`
   - Start / End times mapped accurately; metadata includes `topicTitle`, `plannedDurationMinutes`, `actualMinutes`, and `status`.

---

## 7. Architecture Summary & Specialist Alignment

The proposed architecture:
1. **Zero Data Duplication:** Canonical tables remain clean; new domains (`AcademicAssessment`, `StudyPlanBlock`) model genuinely distinct concepts.
2. **Full Temporal Accuracy:** Both all-day dates and timed intervals are supported with strict local wall-clock validation.
3. **Deterministic Workload:** Pure arithmetic indicators protect user trust.
4. **Backward Compatibility:** Dexie v10 and Backup v10 provide seamless, non-destructive migration.

This architecture forms the authoritative blueprint for Slice 3 implementation planning.
