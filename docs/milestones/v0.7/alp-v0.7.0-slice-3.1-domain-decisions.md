# ALP v0.7.0 — Slice 3.1 Domain Decisions Record
## Academic Assessment & Planned Study Data Foundation

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3.1 — Academic Assessment & Study Block Foundation  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Status:** Approved for Implementation (Architecture Preflight Complete)  

---

## 1. Context & Architectural Mandate

Slice 3.1 builds the transactional, local-first data foundation for **Academic Assessments** and **Study Plan Blocks** within the Adaptive Life Platform (ALP).

Before modifying application code, this document formally records the architectural preflight investigation and establishes unambiguous domain ownership, lifecycle contracts, time/timezone semantics, and failure-recovery rules.

---

## 2. Decision A — AcademicAssessment and Task Ownership

### 2.1 The Problem
In an academic setting, a responsibility like a "Term Paper" or "Midterm Examination" involves both an overarching evaluative milestone (the submission deadline or exam date, grade weightage, syllabus scope, rubric) and multiple concrete actionable steps (literature review, draft outline, problem set practice, slide preparation).

If an assessment is modeled merely as a Task, tasks become bloated with exam rooms, exam weightage, and syllabus scopes, breaking the simplicity of date-only tasks. Conversely, if an assessment owns only a singular `linkedTaskId`, students cannot break an assessment into multiple actionable tasks, or competing authoritative deadlines are created between the task's `dueDate` and the assessment's `date`.

### 2.2 The Approved Domain Separation

```
+----------------------------------------------------------------------------------------------------+
|                                  RESPONSIBILITY vs EXECUTION SEPARATION                            |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|   AcademicAssessment (The Evaluation Milestone)         Task (Actionable Work)                     |
|   +-------------------------------------------+         +-------------------------------------+    |
|   | id: "assess-cs304-midterm"                | <----+  | id: "task-01"                       |    |
|   | subjectId: "subj-cs304"                   |      |  | title: "Review Unit 1 & 2 slides"   |    |
|   | title: "Midterm Examination"              |      |  | dueDate: "2026-12-05"               |    |
|   | type: "exam"                              |      |  | assessmentId: "assess-cs304-midterm"|    |
|   | date: "2026-12-10" (Authoritative Exam)   |      |  | status: "open"                      |    |
|   | weightage: 30 (% of course grade)         |      |  +-------------------------------------+    |
|   | unitIds: ["unit-1", "unit-2"]             |      |                                             |
|   | status: "upcoming"                        |      |  +-------------------------------------+    |
|   +-------------------------------------------+      +--| id: "task-02"                       |    |
|                                                         | title: "Solve Past Year Paper 2025" |    |
|                                                         | dueDate: "2026-12-08"               |    |
|                                                         | assessmentId: "assess-cs304-midterm"|    |
|                                                         | status: "open"                      |    |
|                                                         +-------------------------------------+    |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

1. **`AcademicAssessment` owns evaluation responsibility:**
   - Type (`exam`, `quiz`, `assignment`, `project`, `presentation`, `lab`).
   - Authoritative academic date (`date`), optional time window (`time`, `endTime`), and `timeZone`.
   - Course association (`subjectId`), grade weightage (`weightage`), syllabus coverage (`unitIds`, `topicIds`), and grading outcome (`score`, `maxScore`, `status`).
2. **`Task` owns actionable execution:**
   - Instead of a singular `linkedTaskId` on `AcademicAssessment`, `Task` is extended with:
     ```ts
     subjectId: z.string().trim().min(1).nullable().default(null),
     topicId: z.string().trim().min(1).nullable().default(null),
     assessmentId: z.string().trim().min(1).nullable().default(null),
     ```
   - A student can create 0, 1, or many `Task`s linked to an `AcademicAssessment`.
   - **Deadline Semantics:** `AcademicAssessment.date` is the immutable evaluation deadline. Linked tasks have their own `dueDate`s representing when the student intends to complete each preliminary step. There is zero conflict between deadlines.
3. **Deletion Safety:**
   - Deleting an `AcademicAssessment` does NOT delete user tasks. It sets `task.assessmentId = null`. The student's checklist is never lost.

---

## 3. Decision B — StudyPlanBlock and FocusSession Ownership

### 3.1 The Problem
A `StudyPlanBlock` represents *intended study* (planning). A `FocusSession` represents *executed study* (reality). Conflating the two causes unexecuted future plans to corrupt completed focus statistics. Furthermore, multiple focus sessions may be executed for a single planned study block (e.g., two 25-minute Pomodoros during a 60-minute scheduled block).

### 3.2 The Source of Truth Design
1. **Canonical Source of Truth:**
   - The canonical records of completed study are stored exclusively in the `focusSessions` table.
   - `FocusSession` gains optional `studyBlockId: z.string().trim().min(1).nullable().default(null)`.
2. **Deterministic, Transactional Cache for `actualMinutes`:**
   - `StudyPlanBlock` stores a cached field: `actualMinutes: number` (default 0).
   - This cache is **never** an independent source of truth. It is maintained idempotently:
     $$\text{actualMinutes} = \sum_{s \in \text{sessions where } s.\text{studyBlockId} = \text{block}.\text{id} \land s.\text{status} = \text{'completed'}} \text{round}\left(\frac{s.\text{durationMs}}{60\,000}\right)$$
     *(Note: Corrected in Slice 3.1.1. In ALP's timer model (`src/utils/timer.ts`), `s.durationMs` represents the canonical active work concentration duration. Pauses accumulate into `pausedTotalMs` and push back completion time `completedAt = startedAt + pausedTotalMs + durationMs`, but do not reduce active study duration.)*
3. **Idempotence and Failure-Recovery Rules:**
   - A timer retry or re-save does not increment a running counter; it recalculates the sum of all valid sessions for that `studyBlockId`.
   - When a `FocusSession` linked to a `studyBlockId` is added, updated, or deleted, `recalculateStudyBlockActuals(studyBlockId)` is invoked inside the same transaction.
   - Status updates deterministically based on $\text{ratio} = \frac{\text{actualMinutes}}{\text{plannedDurationMinutes}}$:
     - $\text{ratio} \ge 0.8 \implies \text{'completed'}$
     - $0 < \text{ratio} < 0.8 \implies \text{'partially_completed'}$
     - $\text{actualMinutes} = 0 \implies \text{'scheduled'}$ (or $\text{'missed'}$ if scheduled date/time has passed).
4. **Anti-Vanity Rule:**
   - Completing a study block never automatically marks a topic as `mastered`. Topic mastery strictly requires evidence verified by the Slice 2 Tri-Gate engine.

---

## 4. Decision C — Time and Timezone Semantics

### 4.1 Unscheduled vs. Timed Study Blocks
Students frequently allocate study time to a date without fixing an exact time slot (e.g. "Spend 45 minutes on Operating Systems this Wednesday").
- `StudyPlanBlock` supports both modes:
  1. **All-Day / Flexible Study Block:** `startTime: null`, `endTime: null`. Validated with `plannedDurationMinutes` (5–480 minutes).
  2. **Timed Study Block:** Both `startTime` and `endTime` must be provided as valid 24-hr `HH:mm` strings (`/^(?:[01]\d|2[0-3]):[0-5]\d$/`).
- **Duration Constraint for Timed Blocks:**
  - $\text{endTime} > \text{startTime}$ is enforced.
  - Overnight blocks (crossing midnight, e.g. 23:30 to 01:00) are **explicitly rejected**. ALP treats calendar dates as atomic local days. If a session crosses midnight, the student schedules two separate blocks for each respective date.

### 4.2 Timezone and DateKey Rules
- **Local DateKey Invariant:** Date-only keys (`DateKey`, `YYYY-MM-DD`) represent local calendar dates. They are **never** parsed as UTC midnight (`new Date("2026-11-20")`), which would cause date shifting across timezones and daylight saving time (DST) transitions.
- **Academic Assessments:** Timed assessments store:
  - `date: DateKey` (local calendar date).
  - `time: string | null` (local 24-hr start time).
  - `endTime: string | null` (local 24-hr end time).
  - `timeZone: string | null` (IANA timezone, e.g. "Asia/Kolkata", "America/New_York", or null for system default).
- Uses existing ALP date utilities in `src/utils/dates.ts`. Zero duplicate date libraries.

---

## 5. Decision D — Lifecycle, Cascade and Deletion Contracts

All cascading operations are executed inside ACID Dexie transactions (`db.transaction('rw', ...)`):

| Deleted Entity | Cascading Behavior on Related Tables | Transaction Guarantees |
|---|---|---|
| **`Subject`** | 1. Delete all child `syllabusUnits`.<br>2. Delete all child `syllabusTopics`.<br>3. Delete all child `academicAssessments`.<br>4. Delete all child `studyPlanBlocks`.<br>5. Disassociate `tasks`: `subjectId = null, topicId = null, assessmentId = null`.<br>6. Disassociate `notes`: `subjectId = null, topicId = null`.<br>7. Disassociate `focusSessions`: `subjectId = null, topicId = null, studyBlockId = null`. | Single atomic transaction over `[subjects, syllabusUnits, syllabusTopics, academicAssessments, studyPlanBlocks, tasks, notes, focusSessions]`. |
| **`SyllabusUnit`** | 1. Delete child `syllabusTopics`.<br>2. Re-index sibling units (contiguous 1-indexed).<br>3. Disassociate `studyPlanBlocks`: `topicId = null`.<br>4. Disassociate `academicAssessments`: remove `unitId` from `unitIds` and child `topicId`s from `topicIds`.<br>5. Disassociate child topics on `tasks`, `notes`, and `focusSessions`. | Single atomic transaction over `[syllabusUnits, syllabusTopics, academicAssessments, studyPlanBlocks, tasks, notes, focusSessions]`. |
| **`SyllabusTopic`** | 1. Re-index sibling topics in unit (contiguous 0-indexed).<br>2. Disassociate `studyPlanBlocks`: `topicId = null` (study block remains attached to subject).<br>3. Disassociate `academicAssessments`: remove `topicId` from `topicIds`.<br>4. Disassociate `tasks`: `topicId = null`.<br>5. Disassociate `notes`: `topicId = null`.<br>6. Disassociate `focusSessions`: `topicId = null`. | Single atomic transaction over `[syllabusTopics, academicAssessments, studyPlanBlocks, tasks, notes, focusSessions]`. |
| **`AcademicAssessment`** | 1. Disassociate `tasks`: `task.assessmentId = null` (tasks are preserved).<br>2. Disassociate `studyPlanBlocks`: `block.assessmentId = null` (study blocks are preserved). | Single atomic transaction over `[academicAssessments, tasks, studyPlanBlocks]`. |
| **`StudyPlanBlock`** | 1. Disassociate `focusSessions`: `session.studyBlockId = null` (historical focus records are preserved). | Single atomic transaction over `[studyPlanBlocks, focusSessions]`. |
| **`Task`** | No cascading write to `AcademicAssessment`. Assessment remains intact. | Direct task deletion via existing `TaskRepository`. |
| **`FocusSession`** | If session is deleted or duration modified, atomically re-calculate `StudyPlanBlock.actualMinutes`. | Single atomic transaction over `[focusSessions, studyPlanBlocks]`. |

---

## 6. Preflight Sign-Off & Specialist Consensus

The domain preflight decisions have been reviewed and approved across all three architectural disciplines:
- **Product & UX Architect:** Approved the many-to-one `Task.assessmentId` model, unscheduled flexible study blocks, and non-punitive duration tracking.
- **System Architect:** Approved the transactional idempotent `actualMinutes` cache, local DateKey preservation, and multi-table ACID cascade boundaries.
- **Independent Critic:** Verified that zero competing deadlines exist, completed focus sessions remain immutable sources of truth, and no application UI or timer code is prematurely written in Slice 3.1.

**VERDICT: AUTHORIZED FOR IMMEDIATE IMPLEMENTATION.**
