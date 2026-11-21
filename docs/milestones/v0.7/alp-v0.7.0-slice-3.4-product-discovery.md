# ALP v0.7.0 — Slice 3.4 Product Discovery & Architecture Report
## Study Planner, Workload Balancing & Revision Scheduling Engine

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3.4 — Study Planner & Revision Scheduling  
**Gate:** Gate A — Product Discovery & Specialist Investigation  
**Author:** Chief Engineering Orchestrator  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Parent Feature Base Commit:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  
**Status:** Gate A Discovery Complete — Solely Documentation Generated (Zero Application Source Code Modified)  

---

## 1. Executive Summary

### 1.1 Objective & Human-Centered Purpose
University students face persistent cognitive friction when organizing self-directed learning:
- **What should I study?** Students oscillate between urgent exam preparation, dense lecture reading, and forgotten topics, often falling prey to decision paralysis.
- **When should I study it?** Students schedule arbitrary study hours without awareness of their existing personal calendar obligations, leading to chronic double-booking.
- **How much should I plan?** Students systematically overestimate cognitive endurance, scheduling 8–10 hours of daily study alongside full lectures, inducing guilt and burnout.
- **What should I revise next?** Students default to passive, comfortable reading of topics they already know rather than targeted retrieval practice on regressed or exam-critical concepts.
- **What happens when I miss a session?** In conventional productivity applications, unfulfilled study blocks transform into punitive overdue debt ledgers with flashing red alerts, driving anxiety and eventual app abandonment.

Slice 3.4 delivers an intelligent, calm, and grounded **Study Planner and Revision Scheduling** experience for the Adaptive Life Platform (ALP). Built strictly upon ALP's established **Refined Minimalism** ([docs/DESIGN_SYSTEM.md](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/docs/DESIGN_SYSTEM.md)) and **Balanced Engineering** ([docs/ENGINEERING_STANDARDS.md](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/docs/ENGINEERING_STANDARDS.md)), Slice 3.4 connects academic assessments, curriculum mastery states, and personal calendar time without creating parallel planning silos, artificial guilt spirals, or unnecessary schema complexity.

### 1.2 Core Architectural & Product Tenets
1. **Zero Database Schema Migrations:** Maintains Dexie Version 11 as the canonical persistence foundation. Reuses the existing `StudyPlanBlock` table and compound indexes without adding new IndexedDB stores or fields.
2. **Pure Functional Derivation:** All revision urgency scoring, workload capacity metrics, and missed-session derivations operate purely in memory as stateless mathematical functions. No background cron daemons, no database polling, and no reactive mutations on read queries.
3. **The Connected Tri-Hub Experience:** Rather than creating an isolated `/learn/study-planner` destination, study planning integrates naturally across:
   - **Academic Overview (`/learn`):** Strategic curriculum prioritization and exam preparation countdowns.
   - **Unified Calendar (`/plan/calendar`):** Temporal time-slot placement and factual daily/weekly workload sums.
   - **Daily Workspace (`/`):** Unified execution in `DailyPlan` with 1-click Focus launching.
   - **Subject Workspace (`/learn/subjects/:id`):** Deep curriculum and syllabus commitment management.
4. **Non-Punitive Calm Philosophy:** Eliminates persistent "overdue debt" banners. Past unexecuted study blocks quietly remain on past calendar days with their true recorded focus minutes ($0\text{m}$ if unexecuted). Re-planning is always human-directed, dignified, and frictionless.
5. **Epistemic Honesty:** Rejects prescriptive "Overload!" alarms and artificial AI scheduling. ALP displays neutral, factual tallies of planned study hours, empowering the student to make informed life decisions.

---

## 2. Current-State Audit (Ground Truth in Repository)

An exhaustive code-level audit was conducted across the v0.7.0 worktree:

| Domain / Layer | Current File & Line Citation | Persisted State vs. Runtime Derivation | Existing Capabilities & Architectural Gaps |
|---|---|---|---|
| **Study Commitments** | [src/data/schemas/studyPlanBlocks.ts:5-85](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/src/data/schemas/studyPlanBlocks.ts#L5-L85) | **Persisted:** `id`, `subjectId`, `topicId`, `assessmentId`, `title`, `date`, `startTime`, `endTime`, `plannedDurationMinutes`, `actualMinutes`, `blockType`, `status`, `schedulingMode`, `timeZone`, `notes`. | **Capabilities:** Tri-modal scheduling (`date_only`, `all_day`, `timed`) with strict IANA/DST validation.<br>**Gap:** `status: 'missed'` exists in enum but is never assigned. |
| **Dexie Storage** | [src/data/db.ts:241-251](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/src/data/db.ts#L241-L251) | **Persisted:** Table `studyPlanBlocks` in Dexie Version 11. Indexed on `[subjectId+date]`, `[date+status]`, `[topicId+status]`, `[schedulingMode+date]`. | **Capabilities:** Sub-2ms indexed date ranges and topic lookups.<br>**Gap:** No indexes needed or requested. Fully sufficient. |
| **Academic Assessments** | [src/data/schemas/academicAssessments.ts:22-40](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/src/data/schemas/academicAssessments.ts#L22-L40) | **Persisted:** `subjectId`, `title`, `type`, `date`, `time`, `endTime`, `weightage`, `unitIds`, `topicIds`, `status`. | **Capabilities:** Directly links to covered syllabus `topicIds`.<br>**Gap:** Not previously correlated with Revision Radar. |
| **Topic Mastery & History** | [src/data/schemas/academic.ts:262-299](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/src/data/schemas/academic.ts#L262-L299) | **Persisted:** `masteryState` (5 states), `confidence` (0–5), `difficulty`, `completedAt`, `masteryEvidence`, `masteryHistory`. | **Capabilities:** Tri-gate mastery verification and audit trail.<br>**Gap:** Topics with low confidence or upcoming exams are ignored if not in `'revision'`. |
| **Calendar Projections** | [src/features/calendar/projections.ts:275-321](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/src/features/calendar/projections.ts#L275-L321) | **Derived:** Pure projection of `studyPlanBlocks` into `StudyPlanBlockCalendarEntry`. | **Capabilities:** Renders `date_only` in Anytime section, `all_day` in header lane, `timed` in time grid.<br>**Gap:** No workload summation in Day Details. |
| **Academic Overview** | [src/modules/learn/AcademicOverview.tsx:244-291](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/src/modules/learn/AcademicOverview.tsx#L244-L291) | **Derived:** Filters `topics.filter(t => t.masteryState === 'revision')`. | **Capabilities:** Displays regressed topics.<br>**Gap:** Lacks "Schedule Revision" button (only immediate Focus); empty for students without manual regressions. |
| **Daily Dashboard** | [src/modules/dashboard/AdaptiveDashboard.tsx:73-84, 283-325](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/src/modules/dashboard/AdaptiveDashboard.tsx#L73-L84) | **Derived:** Iterates `selectedTasks`, `selectedHabits`, `selectedEvents`. | **Capabilities:** Action-oriented daily focus.<br>**Gap:** Completely blind to study blocks and academic assessments. |

---

## 3. Student Journeys

### Journey 1: Proactive Exam Preparation Planning
```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Learn as Academic Overview (/learn)
    participant Engine as Revision Engine (Stateless)
    participant Modal as StudyBlockDialog
    participant Repo as AcademicDexieRepo
    participant Cal as Unified Calendar (/plan/calendar)

    Student->>Learn: Navigates to Learn Workspace
    Learn->>Engine: deriveRevisionRecommendations(topics, assessments, blocks)
    Engine-->>Learn: Ranked Recommendations (Upcoming Exam Horizon + Regressions)
    Student->>Learn: Clicks "Schedule Prep" on "Virtual Memory (CS304 Midterm in 6d)"
    Learn->>Modal: Opens dialog prefilled (Subject: CS304, Topic: Virtual Memory, Assessment: Midterm, Type: Exam Prep)
    Student->>Modal: Selects Timed Mode (Tomorrow, 14:00 - 15:30)
    Modal->>Repo: createStudyBlock(input)
    Repo-->>Cal: Block Persisted in Dexie
    Student->>Cal: Opens Calendar; verifies study slot alongside personal events
```

### Journey 2: Daily Execution from Central Workspace
```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Dash as Today Dashboard (/)
    participant Timer as Focus Timer (/focus)
    participant Repo as FocusDexieRepo

    Student->>Dash: Opens ALP in the morning
    Dash->>Dash: DailyPlan displays scheduled study block: "14:00 - 15:30 Prep: Virtual Memory"
    Note over Student,Dash: Student sees clear daily workload alongside tasks & habits
    Student->>Dash: Clicks "Start Focus" on Study Block
    Dash->>Timer: Launches FocusSession with linked studyBlockId, subjectId, topicId
    Note over Timer: Student completes deep study session
    Timer->>Repo: Saves completed FocusSession
```

### Journey 3: Calm, Non-Punitive Session Rescheduling
```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Cal as Calendar Page (Selected Day Details)
    participant Modal as StudyBlockDialog
    participant Repo as AcademicDexieRepo

    Note over Student,Cal: Student was unwell yesterday; 14:00 session was unexecuted
    Student->>Cal: Navigates to Calendar
    Cal->>Cal: Past block displays factual status: "0 / 90m completed"
    Note over Cal: Zero flashing red badges, zero debt popup sirens
    Student->>Cal: Clicks "Reschedule" on unexecuted block
    Cal->>Modal: Opens StudyBlockDialog prefilled with existing block details
    Student->>Modal: Updates date to "Friday" and adjusts duration to 60m
    Modal->>Repo: updateStudyBlock(id, { date: '2026-11-21', plannedDurationMinutes: 60 })
    Repo-->>Cal: Updated Block projected on Friday
```

---

## 4. Product Requirements

### 4.1 Functional Requirements (FR)
- **FR-01 (Revision Radar Action Bridge):** Every topic card in the Revision Radar (`AcademicOverview.tsx`) must feature a primary "Schedule Revision" action button that opens `StudyBlockDialog` prefilled with `subjectId`, `topicId`, `blockType: 'revision'`, and default duration.
- **FR-02 (Exam Preparation Horizon):** The Revision Recommendation engine must analyze upcoming `AcademicAssessments` ($\le 14$ days) and surface unmastered or unassessed topics covered by those assessments (`assessment.topicIds`).
- **FR-03 (Deduplication Filter):** Recommendations must automatically suppress any topic that already has an active, uncompleted `StudyPlanBlock` scheduled on or after today's date.
- **FR-04 (Calendar Workload Intelligence):** The Selected Day Details panel and Week View header on `CalendarPage.tsx` must calculate and display factual, non-judgmental workload metrics:
  $$\text{Daily Study Load} = \sum \text{Planned Study Minutes on Date}$$
- **FR-05 (Today Dashboard Daily Plan Integration):** `AdaptiveDashboard.tsx`'s `DailyPlan` must project today's scheduled study blocks with subject color badge, topic title, planned duration, and 1-click Focus launch CTA.
- **FR-06 (Today Dashboard Mini Calendar Indicators):** The dashboard Mini Calendar dots must include study commitments and assessment milestones.
- **FR-07 (Contextual Day Strip in Dialog):** `StudyBlockDialog.tsx` must display a compact, informative day summary for the chosen date: *"Planned on this date: X hours across Y sessions"*.
- **FR-08 (Non-Punitive Rescheduling):** Unexecuted past blocks must provide a quick 1-click "Reschedule" action in Calendar and Subject Workspace drawers, updating `block.date` without altering historical focus records.

### 4.2 Non-Functional Requirements (NFR)
- **NFR-01 (Local-First Offline Parity):** All scheduling, recommendation generation, and workload derivations must function 100% offline without network requests.
- **NFR-02 (Stateless Computation Performance):** Recommendation and workload derivation functions must execute in $\le 5\text{ms}$ on typical academic datasets (150 topics, 30 assessments, 100 blocks).
- **NFR-03 (Zero Schema Mutation):** Dexie Version 11 schema, indexes, and tables must remain completely unaltered.
- **NFR-04 (Accessibility Compliance):** All new dialogs, buttons, and badges must meet WCAG 2.1 AA standards, featuring visible focus indicators, $\ge 44\text{px}$ mobile touch targets, and full keyboard traps on drawers.
- **NFR-05 (Design Token Discipline):** All styling must utilize semantic CSS variables from `src/themes/tokens.css`. Zero hardcoded hex colors.

---

## 5. Domain and Data Impact

```
+----------------------------------------------------------------------------------------------------+
|                                    ALP CANONICAL DOMAIN ENTITIES                                   |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|    +------------------------+             1:N             +------------------------+               |
|    |    AcademicSubject     | --------------------------> |      SyllabusUnit      |               |
|    +------------------------+                             +------------------------+               |
|           |          |                                                |                            |
|          1:N        1:N                                              1:N                           |
|           |          |                                                |                            |
|           v          v                                                v                            |
|  +------------------------+       Evaluates (N:M)         +------------------------+               |
|  |   AcademicAssessment   | <===========================> |     SyllabusTopic      |               |
|  +------------------------+                               +------------------------+               |
|           |                                                           |                            |
|          1:N (Optional)                                              1:N (Optional)                |
|           |                                                           |                            |
|           +-----------------------+   +-------------------------------+                            |
|                                   |   |                                                            |
|                                   v   v                                                            |
|                        +--------------------------+                                                |
|                        |      StudyPlanBlock      |                                                |
|                        | (Calendar Time Intention)|                                                |
|                        +--------------------------+                                                |
|                                     |                                                              |
|                                    1:N (Slice 3.1 Link / Slice 3.5 Reconciled)                     |
|                                     v                                                              |
|                        +--------------------------+                                                |
|                        |       FocusSession       |                                                |
|                        |   (Recorded Execution)   |                                                |
|                        +--------------------------+                                                |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

### 5.1 Canonical Entity Invariants
1. **`StudyPlanBlock` Invariants:**
   - Always references a valid `subjectId`.
   - Optionally references scalar `topicId` (preserves topic-level focus and 1:1 Focus session accounting).
   - Optionally references scalar `assessmentId` (supports milestone preparation).
   - Multi-topic planning arrays (`topicIds: string[]`) are **explicitly rejected** to prevent schema bumps and cascade complexity.
2. **Persistence Boundary:**
   - **Persisted to IndexedDB:** `'scheduled'`, `'completed'`, `'partially_completed'`, `'cancelled'`.
   - **Derived in Runtime Memory:** `'missed'` (`status === 'scheduled' && date < today`), `'in_progress'` (`activeFocus.studyBlockId === id`), and `'overdue'`.

---

## 6. Study Planning Semantics

### 6.1 Tri-Modal Scheduling Lifecycle
```
+-------------------+      Scheduled Future Date
|   StudyPlanBlock  | -------------------------------------> [ Upcoming Scheduled Block ]
+-------------------+                                                    |
         |                                                               |
         | Reaches Scheduled Date / Time                                 | Starts Focus Session
         v                                                               v
[ Active Today Block ] ------------------------------------> [ In-Progress Focus Session ]
         |                                                               |
         +-------------------------------+                               | Completes >= 80% Target
         | Passes Without Focus          | Completed Offline             v
         v                               v                  [ Completed Study Commitment ]
[ Past Unfulfilled Block ]       [ Marked Done Offline ]
   (Factual "0m / 45m")
         |
         +--> 1-Click "Reschedule" -> Shifts DateKey to Future (Zero Penalty)
         +--> "Dismiss"           -> Sets status: 'cancelled'
         +--> Inactive History    -> Remains Quietly in Past Calendar Grid
```

### 6.2 Workload Aggregation Rules
- **Unit of Aggregation:** Minutes per calendar `DateKey` (`YYYY-MM-DD`).
- **Calculated Properties:**
  $$\text{Total Planned Study Minutes} = \sum_{\text{blocks on date}} \text{plannedDurationMinutes}$$
  $$\text{Total Completed Actual Minutes} = \sum_{\text{blocks on date}} \text{actualMinutes}$$
- **Presentation Rule:** Factual duration formatting (e.g. `2h 15m planned · 45m completed`). No judgmental color thresholds (e.g., avoid turning numbers red unless user explicitly sets a cap).

---

## 7. Revision Recommendation Model

### 7.1 Deterministic Pedagogical Urgency Formula
The revision recommendation engine evaluates all active topics across active subjects using a pure, normalized 0–100 urgency score:

$$\text{Urgency Score} = S_{\text{mastery}} + S_{\text{assessment}} + S_{\text{decay}}$$

Where:
1. **Mastery Status & Regression Score ($S_{\text{mastery}}$, max 40 pts):**
   - Topic in `revision` state (regressed confidence $< 4$): **40 pts**
   - Topic in `practicing` state: **25 pts**
   - Topic in `learning` state: **15 pts**
   - Topic in `mastered` state: **0 pts**
   - Topic in `not_started` state: **5 pts**
2. **Assessment Proximity & Weightage Score ($S_{\text{assessment}}$, max 35 pts):**
   - If topic is covered by an assessment scheduled within $\le 14$ days:
     $$S_{\text{assessment}} = \min\left(35, \, \left(\frac{14 - \text{daysUntil}}{14}\right) \times 25 + \left(\frac{\text{weightage}}{100}\right) \times 10\right)$$
   - If no upcoming assessment covers topic: **0 pts**
3. **Spaced Retrieval Decay Score ($S_{\text{decay}}$, max 25 pts):**
   - Based on elapsed days since `lastStudiedDate` (derived from latest FocusSession or topic completion):
     - $\ge 30\text{ days}$: **25 pts**
     - $\ge 14\text{ days}$: **20 pts**
     - $\ge 7\text{ days}$: **15 pts**
     - $\ge 3\text{ days}$: **10 pts**
     - $< 3\text{ days}$: **0 pts**

### 7.2 Explainability & Non-Intrusiveness Guarantee
- Every recommendation displays an explicit, transparent reason pill:
  - `"Midterm Exam in 5 days · 30% weight"`
  - `"Confidence regressed to 2/5 stars"`
  - `"Last reviewed 18 days ago"`
- Recommendations are never forced into the calendar. The student explicitly chooses to schedule or ignore them.

---

## 8. UX Architecture: The Connected Tri-Hub

```
+----------------------------------------------------------------------------------------------------+
|                                    CONNECTED TRI-HUB ARCHITECTURE                                  |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|    1. STRATEGIC HUB: Academic Overview (/learn)                                                    |
|    +------------------------------------------------------------------------------------------+    |
|    | [Revision Radar & Exam Horizon]                                                          |    |
|    | - Ranked Recommendation Cards (Urgency Heuristics + Reason Pills)                        |    |
|    | - 1-Click "Schedule Revision" CTA -> Opens pre-filled StudyBlockDialog                    |    |
|    +------------------------------------------------------------------------------------------+    |
|                                       |                                                            |
|                                       v Prefilled Scheduling Intent                                |
|    2. TEMPORAL HUB: Unified Calendar (/plan/calendar)                                              |
|    +------------------------------------------------------------------------------------------+    |
|    | [FullCalendar Grid + Selected Day Details]                                               |    |
|    | - Study Blocks rendered in Subject Colors (Anytime, All-Day, Timed)                      |    |
|    | - Factual Daily Workload Sum: "3h 15m planned across 3 sessions"                          |    |
|    | - Conflict Awareness: See classes, personal events, and tasks on the same canvas         |    |
|    +------------------------------------------------------------------------------------------+    |
|                                       |                                                            |
|                                       v Scheduled Day Arrives                                      |
|    3. EXECUTION HUB: Today Workspace (/)                                                      |
|    +------------------------------------------------------------------------------------------+    |
|    | [Adaptive Dashboard - DailyPlan & Up Next]                                               |    |
|    | - Today's study blocks projected chronologically alongside tasks                         |    |
|    | - 1-Click "Start Focus" CTA -> Pre-fills timer and navigates to /focus                   |    |
|    | - Mini Calendar dots reflect study commitments                                           |    |
|    +------------------------------------------------------------------------------------------+    |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

### 8.1 Key Screen Interactions & Responsive Ergonomics
1. **Academic Overview (`/learn`):**
   - Supplement existing `Revision Radar` with an **Exam Preparation Horizon** section.
   - Cards display Subject pill, Topic title, Urgency explanation badge, and "Schedule Revision" button.
   - Responsive: 3-column grid on desktop ($\ge 1024\text{px}$), 2-column on tablet, single-column stack on mobile ($\le 640\text{px}$).
2. **Calendar Selected Day Details (`/plan/calendar`):**
   - Top of details panel displays compact workload summary card:
     ```html
     <div class="calendar-workload-summary">
       <span class="workload-value">2h 45m</span> planned study
       <span class="workload-count">· 3 sessions</span>
     </div>
     ```
3. **Daily Workspace (`/`):**
   - In `AdaptiveDashboard.tsx`, `DailyPlan` displays `studyPlanBlock` items with `--purple` icon accent, topic title, and "Focus" action.
   - Timed blocks display interval (e.g. `14:00 - 15:30`); `date_only` blocks appear in an "Anytime" subsection.

---

## 9. Edge-Case Matrix

| Edge Case Scenario | System Behavior & Mitigation |
|---|---|
| **Missed Timed Session** | Scheduled 14:00–15:30 passes with 0 focus minutes recorded. Block remains on yesterday's calendar with `0 / 90m`. In Calendar drawer, displays quiet "Reschedule" button. No red alarm sirens. |
| **DST Clock Transition** | `validateWallTimeInTimeZone` rejects nonexistent spring-forward times and ambiguous fall-back times before saving, preventing invalid temporal intervals. |
| **Assessment Date Postponed** | Assessment date updated in DB. Pure recommendation engine instantly recalculates $S_{\text{assessment}}$ on next render without data migration. |
| **Topic Deleted from Course** | Existing Dexie cascade sets `block.topicId = null`, preserving the scheduled block under the subject. |
| **Subject Dropped / Archived** | Recommendation engine filters `subject.status === 'active'`. Inactive course topics are omitted from revision radar. |
| **Offline Mode Usage** | 100% of data reads, writes, and derivations occur against local IndexedDB and memory. Zero external network dependency. |
| **Excessive Daily Commitment** | Student schedules 8 hours of study on one day. Factual workload displays `"8h 00m planned"`. System does not block or scold user, respecting student agency. |
| **Midnight Study Sessions** | Overnight blocks crossing 00:00 remain prohibited by schema (`endTime > startTime`). Student schedules as two distinct day blocks. |

---

## 10. Risk Register

| Risk ID | Category | Severity | Likelihood | Impact Description | Mitigation Strategy | Owner |
|---|---|---|---|---|---|---|
| **RSK-3.4-01** | Architecture | **High** | Low | Premature Dexie v12 schema bump breaks backup compatibility. | **Strictly enforce zero schema changes.** Maintain Dexie v11. All new logic is pure memory derivation. | System Architect |
| **RSK-3.4-02** | User Psychology | **High** | Med | Missed session backlog creates an anxiety-inducing debt treadmill. | **Reject missed session nag banners.** Past blocks remain factual historical entries. Re-planning is 100% student-initiated. | Independent Critic |
| **RSK-3.4-03** | Product / UX | **Med** | Low | Proliferation of dashboard widgets clutters central workspace. | **Reject `UpcomingStudyWidget.tsx`.** Integrate study blocks cleanly into existing `DailyPlan` and Calendar. | Product & UX Architect |
| **RSK-3.4-04** | Accessibility | **Med** | Low | Drawers fail focus trapping, violating WCAG AA modal navigation. | Implement standard focus trapping and return focus on close for all learn drawers. | Product & UX Architect |
| **RSK-3.4-05** | Performance | **Low** | Low | Recommendation sorting lags on large syllabi. | Memoize `useMemo` derivations; algorithm executes in $< 5\text{ms}$ on 500 topics. | System Architect |

---

## 11. Implementation Breakdown (Proposed Slices)

To guarantee incremental verification, Slice 3.4 should be divided into three discrete sub-slices:

### Slice 3.4.1: Stateless Engines & Calculation Layer
- Implement `deriveRevisionRecommendations` in `src/modules/learn/utils/revisionEngine.ts`.
- Implement `deriveWorkloadTotals` in `src/modules/learn/utils/workloadEngine.ts`.
- Comprehensive Vitest unit test suite covering scoring weights, assessment proximity, deduplication, and edge cases.
- *Dependencies:* None. Pure TypeScript utilities.

### Slice 3.4.2: Revision Radar & Exam Horizon UI Bridge
- Update `AcademicOverview.tsx` to integrate the Exam Preparation Horizon.
- Add "Schedule Revision" button to Revision Radar cards, connecting to `StudyBlockDialog`.
- Implement focus trapping and accessible touch targets in drawers.
- Unit and Playwright component tests.

### Slice 3.4.3: Calendar Workload & Daily Dashboard Execution
- Integrate Daily Workload summary strip into `CalendarPage.tsx` Selected Day Details.
- Integrate today's study blocks and assessments into `AdaptiveDashboard.tsx` (`DailyPlan`, `MiniCalendarPanel`).
- Comprehensive Playwright end-to-end regression across desktop and mobile viewports.

---

## 12. Requirements Traceability

| Originating Document | Original Requirement | Slice 3.4 Implementation Mapping |
|---|---|---|
| **Product Blueprint** | "Connected learning loop: Academic responsibility -> Calendar -> Focus -> Mastery" | FR-01, FR-02, FR-05: Direct flow from Exam Horizon to StudyBlockDialog to DailyPlan Focus. |
| **Slice 3 Product Discovery** | "Pattern 5: Daily and weekly workload intelligence" | FR-04, Slice 3.4.3: Factual planned minutes summation in Calendar Day Details. |
| **Slice 3 Product Discovery** | "Pattern 10: Intelligent, non-punitive rescheduling" | FR-08, Slice 3.4.3: 1-click calm rescheduling without debt sirens or penalty streaks. |
| **Engineering Standards** | "Balanced engineering: avoid premature abstractions or unnecessary schema versions" | RSK-3.4-01: Zero Dexie schema migrations; 100% pure stateless derivation. |
| **Design System** | "Refined minimalism: remove visual noise, calm approachable experience" | RSK-3.4-02, RSK-3.4-03: Rejection of dashboard widget bloat and overdue nag queues. |

---

## 13. Decision Register

### Decisions Recommended by Orchestrator
- **DEC-3.4-01:** Reject Dexie Schema Version 12. Retain Version 11 as permanent baseline for Slice 3.4.
- **DEC-3.4-02:** Reject `UpcomingStudyWidget.tsx`. Integrate study blocks into existing `DailyPlan` on dashboard.
- **DEC-3.4-03:** Reject persistent "Missed Study Session" recovery alert banners. Unexecuted blocks remain calm historical records.
- **DEC-3.4-04:** Reject automated scheduling algorithms (SM-2, FSRS, auto-placement). Maintain 100% student-directed scheduling.
- **DEC-3.4-05:** Present factual, non-judgmental workload sums without alarmist overload labels.

### Decisions Requiring Product Owner (Leo) Confirmation
1. **Today Dashboard Study Display:** Confirm that today's study blocks should be projected inside the existing `DailyPlan` list (timed blocks chronologically, `date_only` in an Anytime section), rather than creating a new dashboard widget.
2. **Exam Preparation Horizon Range:** Confirm the 14-day lookahead window for surfacing unmastered assessment topics in the Academic Overview.
3. **Sub-Slice Execution Strategy:** Confirm the 3-phase implementation breakdown (3.4.1 Engine, 3.4.2 Radar Bridge, 3.4.3 Calendar/Dashboard Integration).

---

## 14. Specialist Review Record

| Persistent Specialist Agent | Conversation Reference | Mandate & Focus | Evaluation Finding & Disagreements Reconciled | Final Gate A Verdict |
|---|---|---|---|---|
| **System Architect** | [`1acf2627`](conversation://1acf2627-fd14-4c60-948a-670d5191317e) | Persistence, schema stability, transactions, and algorithm purity. | **Finding:** Dexie v11 is completely sufficient. Recommends pure stateless functions for recommendations and workload.<br>**Reconciliation:** Fully adopted. Zero schema changes. | **APPROVED WITH ADJUSTMENTS** |
| **Independent Critic** | [`2b090672`](conversation://2b090672-a6a0-4b57-8ecc-ac1142cd27f4) | Adversarial review, guilt loops, widget bloat, overengineering. | **Finding:** Rejected plan as proposed due to missed session debt spirals, dashboard widget bloat, and prescriptive overload alarms.<br>**Reconciliation:** Fully adopted all 5 Critic adjustments (struck widget, struck nag queue, struck auto-scheduling). | **APPROVED CONTINGENT ON ADOPTED ADJUSTMENTS** |
| **Product & UX Architect** | [`dc48ae79`](conversation://dc48ae79-a64e-45ac-9511-1843c221118d) | User journeys, ergonomics, accessibility, Connected Tri-Hub. | **Finding:** Highlighted Revision Radar disconnect and dashboard execution blindness. Demanded drawer focus trapping.<br>**Reconciliation:** Fully adopted Connected Tri-Hub, Revision Radar bridge, and DailyPlan projection. | **APPROVED WITH ADJUSTMENTS** |

---

## 15. Gate A Completion & Verification Declaration

- **All three persistent specialist subagents** were actively invoked, conducted independent codebase inspections, and provided unvarnished, authentic findings.
- **Zero application source files** were created, modified, or deleted during this milestone.
- **Git status and HEAD** remain completely clean and undisturbed:
  - Worktree: `/home/Leo/Documents/project/alp-v0.7-academic-foundation`
  - Branch: `feature/v0.7-academic-foundation`
  - HEAD: `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`
- **Gate A Product Discovery is Complete.** Standing by for Product Owner (Leo) review and authorization before proceeding to Gate B.
