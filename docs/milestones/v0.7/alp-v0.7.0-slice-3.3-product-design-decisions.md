# ALP v0.7.0 — Slice 3.3 Product Design Decisions Record
## Academic Assessment & Study Commitment Workspace

**Document Version:** 1.0.0  
**Date:** 2026-11-19  
**Status:** Approved for Implementation  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Parent Feature Base Commit:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  

---

## 1. Context & Product Goals

ALP v0.7 introduces the **Learn** domain, connecting academic degree programs, subjects, syllabus units, and topic mastery. In Slices 3.1 and 3.2, the data foundation and pure calendar projection for **Academic Assessments** (`AcademicAssessment`) and **Planned Study Commitments** (`StudyPlanBlock`) were established and hardened with strict timezone validation, multi-modal scheduling semantics, and full regression verification.

Slice 3.3 is the user-facing realization of this foundation. The mission is to deliver a cohesive, intuitive academic management experience that empowers students to:
1. Create, organize, track, and record evaluations (Exams, Quizzes, Assignments, Projects, Presentations, Labs) mapped directly to their syllabus coverage.
2. Formulate and schedule actionable study commitments (date-only intentions, all-day revision blocks, and timed study sessions).
3. Connect assessment milestones with preparation tasks in ALP's task management system without coupling due dates or violating domain boundaries.
4. Seamlessly create and manage commitments from the Subject Workspace, Topic Drawer, and Calendar.
5. Move naturally through the student workflow:
   $$\text{Subject} \longrightarrow \text{Assessment} \longrightarrow \text{Preparation Tasks} \longrightarrow \text{Study Plan} \longrightarrow \text{Calendar Commitment} \longrightarrow \text{Focus Session} \longrightarrow \text{Mastery Demonstration}$$

---

## 2. Competitive Product Research & Synthesis

| Benchmark System | Strengths Analyzed | Shortcomings & Traps Avoided in ALP |
|---|---|---|
| **Google Classroom & Canvas LMS** | Clear assignment due dates, rubric/weightage awareness, course-specific scoping. | Bloated institutional forms, clunky grading workflows, disconnected personal study planning. |
| **Notion Student Templates** | Flexible relations between courses, assessments, and study logs. | Unconstrained schemas, manual rollups, lack of timezone awareness, date-only grid pollution. |
| **MyStudyLife** | Distinction between exam timetable and daily revision tasks. | Rigid proprietary timer, lack of topic syllabus mapping, no offline-first local persistence guarantee. |
| **TickTick & Todoist** | Fast task capture, clean subtask hierarchy, habit integration. | Merges task deadlines with exam milestones, confusing actionable tasks with evaluation dates. |
| **Linear** | Restrained visual hierarchy, keyboard-first dialogs, progressive disclosure. | Developer-centric model; adapted Linear's clean modal ergonomics and progressive disclosure for student life. |

---

## 3. Core Architecture Decisions

### Decision AD-3.3-01: Subject Workspace Navigation Architecture
* **Decision:** Expand `SubjectWorkspace` tab bar to include dedicated **Assessments** (`'assessments'`) and **Study Plan** (`'study-plan'`) tabs alongside `'syllabus'`, `'notes'`, and `'focus'`.
* **Rationale:**
  - Assessments represent formal academic milestones with weightages, syllabus coverage, and grading status.
  - Study Plan blocks represent personal study commitments, scheduling modes, and focus timer linkages.
  - Grouping them into distinct tabs maintains visual calm, avoids endless vertical page stacking, and prevents mobile viewports from becoming overwhelmed.
  - The tab bar (`.learn-tabs-bar`) already supports responsive horizontal scrolling with count pills.

### Decision AD-3.3-02: Assessment Lifecycle & Grading Semantics
* **Decision:** Maintain three distinct assessment statuses: `upcoming`, `completed`, and `graded`.
* **Grading Constraints:**
  - Weightage is restricted to $0 \le \text{weightage} \le 100$.
  - Score is restricted to $0 \le \text{score} \le \text{maxScore}$.
  - Assessments in `upcoming` status do not display score badges.
  - Recording a grade requires providing valid numeric `score` and `maxScore`.
* **Rationale:** Preserves domain integrity established in Slice 3.1. Eliminates synthetic grade speculation while providing transparent evaluation tracking.

### Decision AD-3.3-03: Assessment-to-Task Decoupling Invariant
* **Decision:** Support 1-to-N relationships between an `AcademicAssessment` and `Task` records via `task.assessmentId`.
* **Cardinality & Ownership Rules:**
  - The assessment owns the academic evaluation milestone date (`assessment.date`).
  - Each task owns its personal actionable deadline (`task.dueDate`).
  - Creating a preparation task from an assessment **never** forcibly overwrites `task.dueDate` with `assessment.date`.
  - Disassociating a task sets `task.assessmentId = null` without deleting the task.
  - Deleting an assessment nullifies `task.assessmentId` atomically inside the existing Dexie transaction.
* **Rationale:** Prevents artificial deadline conflation. A student writing a term paper due Dec 15 needs preparation tasks due on Dec 1, Dec 5, and Dec 10.

### Decision AD-3.3-04: Study Block Tri-Modal Ergonomics
* **Decision:** The Study Block form (`StudyBlockDialog`) presents an explicit tri-modal selector with real-time feedback:
  1. **Date Only (Flexible Intention):** Requires `date` and `plannedDurationMinutes`. Forbids start/end times. Appears in Calendar's "Anytime / Flexible Study" day details.
  2. **All Day (Full-Day Commitment):** Requires `date` and `plannedDurationMinutes`. Occupies the Calendar all-day header row.
  3. **Timed (Reserved Slot):** Requires `date`, `startTime`, `endTime`, and valid IANA `timeZone`. Automatically enforces `plannedDurationMinutes = interval`. Rejects overnight ranges and DST gaps/overlaps.
* **Rationale:** Adheres to Slice 3.2 scheduling semantics while making validation intuitive for the user before submission.

### Decision AD-3.3-05: Contextual Creation Prefilling
* **Decision:** Support unified prefilling across all entry points:
  - From **Subject Workspace:** Prefills `subjectId`.
  - From **Topic Detail Drawer:** Prefills `subjectId`, `topicId`, and title `Study: {topicTitle}`.
  - From **Assessment Detail:** Prefills `subjectId`, `assessmentId`, `blockType: 'exam_prep'`, and title `Prep: {assessmentTitle}`.
  - From **Calendar Page:** Prefills `date: selectedDate`.
* **Rationale:** Minimizes student friction when planning study immediately following course exploration or syllabus review.

### Decision AD-3.3-06: Calendar Quick-Add & Non-Destructive Management
* **Decision:** Extend the existing Calendar view (`CalendarPage.tsx`) with:
  1. A "+ Add" action in the controls bar and selected day details, offering "Add Study Block" or "Add Assessment" with `date: selectedDate` prefilled.
  2. Actionable buttons in the event inspection modal:
     - For `academicAssessment`: "Edit", "Manage in Subject", and "Delete" (with confirmation).
     - For `studyPlanBlock`: "Start Focus", "Edit / Reschedule", and "Delete" (with confirmation).
* **Rationale:** Keeps calendar projections strictly read-only and pure while providing full CRUD management workflows that update persisted Dexie records and trigger automatic calendar projection refreshes.

### Decision AD-3.3-07: Focus Session Integration & Boundary Scope
* **Decision:** Connect planned study commitments to ALP's focus timer while maintaining clean slice boundary separation.
* **Delivered in Slice 3.3:**
  - Focus launches directly from a study block (in Subject Workspace, Topic Drawer, Assessment Drawer, or Calendar Event Modal).
  - Updates `startFocus` in `AppData` and `App.tsx` to accept `studyBlockId: string | null`.
  - The canonical `FocusSession` record is persisted with `session.studyBlockId = block.id`.
  - The relational association is persisted and retained in IndexedDB for future reconciliation.
* **Explicitly Deferred to Slice 3.5:**
  - Automatic recalculation of actual study duration (`studyBlock.actualMinutes`) upon `FocusSession` completion.
  - Reliable lifecycle handling of retries, multi-session aggregation, session reassignment between blocks, and session deletion.
  - Full planned-versus-actual synchronization across workspaces and calendar views.
* **Rationale:** Preserves architectural boundaries. Slice 3.3 focuses strictly on workspace management, contextual creation, and launch ergonomics without introducing unverified automated background reconciliation prior to Slice 3.5.

---

## 4. UI/UX Interaction Architecture

```mermaid
flowchart TD
    subgraph Learn Workspace
        SW[Subject Workspace] --> TAB_SYL[Syllabus Tab]
        SW --> TAB_ASS[Assessments Tab]
        SW --> TAB_STU[Study Plan Tab]
        
        TAB_SYL --> TD[Topic Detail Drawer]
        TD -->|Schedule Study| SBD[Study Block Dialog]
        TD -->|Start Focus| FS[Focus Session]
        
        TAB_ASS --> AD[Assessment Dialog]
        TAB_ASS --> ADET[Assessment Detail Drawer]
        ADET -->|Add / Attach Task| TASK[Preparation Task]
        ADET -->|Schedule Study| SBD
        ADET -->|Record Score| GRADE[Grade Modal]
        
        TAB_STU --> SBD
        TAB_STU -->|Start Focus| FS
    end
    
    subgraph Calendar Page
        CAL[Unified Calendar] -->|Quick Add| AD
        CAL -->|Quick Add| SBD
        CAL -->|Click Event| EMOD[Event Detail Modal]
        EMOD -->|Edit Assessment| AD
        EMOD -->|Edit Study Block| SBD
        EMOD -->|Start Focus| FS
    end
```

---

## 5. Specialist Review Sign-Off (Preflight)

* **Product & UX Architect:** Approved. Tabular separation between syllabus, assessments, and study plan preserves visual clarity. Prefilled workflows from Topic and Assessment details substantially reduce cognitive friction.
* **System & Persistence Architect:** Approved. Canonical repository methods are reused without creating secondary stores or database schema churn. Task-to-assessment decoupling is strictly preserved.
* **Independent Critic:** Approved. Scope boundaries are respected; no automatic scheduling or AI dependencies. Verification covers unit, integration, and full Playwright E2E suites.
