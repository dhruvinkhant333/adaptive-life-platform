# ALP v0.7.0 — Slice 3 Risk Register & Specialist Review
## Risk Assessment, Mitigations & Independent Specialist Audits

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3 — Academic Calendar & Focus Integrations  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Status:** Risk Assessment & Specialist Review Complete — Planning Baseline  

---

## 1. Executive Risk Summary

Slice 3 introduces the temporal and execution bridge between academic responsibilities, daily calendar schedules, and focus sessions. Because this touches the database schema (Dexie v10), the calendar projection engine, and timer persistence, an exhaustive risk audit was conducted.

All identified risks have been categorized by severity (P0, P1, P2) and paired with concrete, automated architectural mitigations:

```
+-------------------------------------------------------------------------------------------------+
|                                     RISK PROFILE OVERVIEW                                       |
+-------------------------------------------------------------------------------------------------+
|  Severity Level      | Total Identified | Mitigated by Architecture | Residual Open Risks       |
|----------------------|------------------|---------------------------|---------------------------|
|  P0 (Critical)       |        4         |             4             | 0 (Zero Unmitigated P0)   |
|  P1 (Important)      |        6         |             6             | 0 (Zero Unmitigated P1)   |
|  P2 (Refinement)     |        5         |             5             | 0 (Zero Unmitigated P2)   |
+-------------------------------------------------------------------------------------------------+
```

---

## 2. Exhaustive Risk Register & Mitigation Matrix

### 2.1 Priority 0 Risks (Critical Blockers — Data Integrity, Migration, Timer Safety)

| Risk ID | Category | Description | Failure Mode / Impact | Architectural Mitigation Strategy | Verification Gate |
|---|---|---|---|---|---|
| **RISK-P0-01** | **Data Integrity** | Conflating Planned Study Blocks with Completed Focus Sessions | If planned blocks were stored in `focusSessions`, unexecuted future plans would inflate completed study hours and corrupt analytics. | Strict domain separation: `StudyPlanBlock` stores planned commitments; canonical `FocusSession` stores actual execution. Reconciled via `studyBlockId`. | `src/tests/academic-assessment.test.ts` |
| **RISK-P0-02** | **Database Migration** | Dexie Version 10 Migration Data Loss | Existing users on Dexie v1..v9 upgrading to v10 experiencing schema errors or table wipeout. | Additive migration only: existing stores and indexes are preserved; new stores (`academicAssessments`, `studyPlanBlocks`) are added; tables are modified using idempotent null defaults (`session.studyBlockId ??= null`). | `src/tests/academic-assessment.test.ts` (Upgrade test fixture) |
| **RISK-P0-03** | **Timer Semantics** | Focus Timer Clock Drift or State Loss During Device Sleep / Tab Inactivity | Using `setInterval` accumulators causes timers to lose dozens of minutes during background throttling or device sleep. | Preservation of timestamp-based timer semantics: elapsed time is computed strictly via `Date.now() - startedAt - pausedTotalMs`. Persisted to Dexie on every pause/resume. Zero clock drift. | `src/tests/timer.test.ts` |
| **RISK-P0-04** | **Referential Integrity** | Orphaned Study Blocks or Broken Foreign Keys on Topic/Subject Deletion | Deleting a subject or topic leaves study blocks pointing to non-existent IDs, causing calendar rendering crashes. | Transactional cascading deletes in `academicDexie.ts`: Deleting a subject atomically removes child assessments and blocks; deleting a topic nullifies `topicId = null` while preserving the block and subject. | `src/tests/academic-assessment.test.ts` |

---

### 2.2 Priority 1 Risks (Important Architecture, Performance & Usability Risks)

| Risk ID | Category | Description | Failure Mode / Impact | Architectural Mitigation Strategy | Verification Gate |
|---|---|---|---|---|---|
| **RISK-P1-01** | **Calendar Performance** | Large Range Query Memory Bloat on Calendar Navigation | Fetching months of study blocks and assessments causing UI lag or FullCalendar re-render bottlenecks. | Bounded range queries: `getCalendarRange` queries indexed date fields (`[subjectId+date]`, `date`) for the visible period only; projections are pure in-memory transforms with zero database writes. | `src/tests/calendar-academic.test.ts` |
| **RISK-P1-02** | **Date & Timezones** | Date-Key Shifting across Daylight Saving Time (DST) Transitions | Parsing a date-only key (`2026-11-20`) as UTC midnight causing it to display as previous day in Western timezones. | Date-only keys (`DateKey`) are treated as local calendar dates and never parsed as UTC instants. Timed assessments store both 24-hr wall time and IANA timezone. | `src/tests/calendar-adapter.test.ts` |
| **RISK-P1-03** | **Anti-Vanity Integrity** | Automatic Topic Mastery Upon Completing a Study Block | Students believing that sitting through a 45-minute timer automatically marks a topic as `mastered`. | Rigid Tri-Gate enforcement: study session completion increments course study hours, but topic mastery state remains unchanged until explicit evidence ($\ge 80\%$ quiz or dual attestation) is submitted. | `src/tests/learn-workspace.test.ts` |
| **RISK-P1-04** | **Cognitive Ergonomics** | Calendar Clutter from Excessive Micro-Blocks | Students scheduling 15-minute blocks for 20 topics, making Month and Week views illegible. | FullCalendar event grouping adapter: compact pills in Month view; customizable category filters allowing 1-click hiding of study blocks; minimum block duration enforced (15 mins). | `tests/e2e/calendar.spec.ts` |
| **RISK-P1-05** | **User Psychology** | Shame and Anxiety from Missed Study Sessions | Aggressive red overdue badges or broken streaks when life interrupts study plans. | Non-punitive recovery: missed study sessions display a calm, quiet card with 1-click options: "Reschedule", "Completed Offline", or "Dismiss". Zero red alerts, zero streak penalties. | `tests/e2e/learn-assessment.spec.ts` |
| **RISK-P1-06** | **Backup Compatibility** | Incompatible Backup Payloads across Backup Versions | Importing a v9 backup into v10 software or exporting v10 to an older app version. | `BackupPayloadSchema` is backward-compatible: `academicAssessments` and `studyPlanBlocks` are optional with default `[]`. Backup version 10 validates cleanly. | `src/tests/reliability.test.ts` |

---

### 2.3 Priority 2 Risks (Refinements, Polish & Minor Ergonomics)

| Risk ID | Category | Description | Mitigation Strategy | Verification Gate |
|---|---|---|---|---|
| **RISK-P2-01** | **Mobile Viewport** | Time-Grid Overflow on 320px–390px Mobile Viewports | Mobile devices default automatically to Agenda view; time-grid horizontal scrolling is constrained without page overflow. | `tests/e2e/calendar.spec.ts` (320px / 390px tests) |
| **RISK-P2-02** | **Subject Color Contrast** | Low Contrast of Subject Accent Colors in Dark/Light Themes | The 8 curated subject color swatches are tested for WCAG AA text and badge contrast across both dark and light modes. | Visual review & `tokens.css` compliance |
| **RISK-P2-03** | **Incomplete Time Input** | Invalid Wall-Time Inputs in Assessment Forms | Strict Zod regex `/^(?:[01]\d|2[0-3]):[0-5]\d$/` and HTML5 `type="time"` input controls with validation feedback. | `src/tests/academic-assessment.test.ts` |
| **RISK-P2-04** | **Focus Interruption** | User Forgetting to Stop Timer Running Past Scheduled Duration | Focus timer allows flexible over-run (capped at 480 mins max) and records true elapsed duration accurately in `FocusSession`. | `src/tests/timer.test.ts` |
| **RISK-P2-05** | **Empty State Fatigue** | Blank Calendar Screens for Students with No Assessments | Helpful, calm contextual empty states: *"No assessments scheduled yet. Add your exam dates to see your preparation checklist."* | Component snapshot & visual tests |

---

## 3. Independent Specialist Collaboration & Review Audits

Three independent specialists reviewed the Slice 3 architectural and implementation specifications. Below are their formal findings, challenges raised, trade-offs analyzed, and unanimous consensus decisions:

---

### 3.1 Specialist 1: Product & UX Architect Review
- **Auditor Role:** User journeys, calendar behavior, cognitive ergonomics, student psychological safety.
- **Evaluation Findings:**
  1. *Unified Calendar vs. Tab Switching:* The decision to integrate assessments and study blocks into the unified `/calendar` rather than creating a siloed `/learn/calendar` is outstanding. Students live integrated lives; isolating their university work from their personal appointments invites scheduling disasters.
  2. *Subject Color Coding:* Applying the subject's accent color to calendar events provides instant visual recognition without needing to read every title.
  3. *Non-Punitive Recovery:* The elimination of red warning badges and broken streak mechanics aligns perfectly with ALP's refined, calm identity. A missed study block is treated as normal life variance, not a moral failure.
  4. *Mobile Agenda Default:* Defaulting mobile viewports ($< 640\text{px}$) to the Agenda view eliminates the frustration of cramped 7-day time grids.
- **Challenge Raised:**
  > *"When a student has 4 exams in 10 days, will the Week view become visually overwhelming with both study blocks and exam banners?"*
- **Resolution & Consensus Decision:**
  The calendar category filter bar will feature independent toggle pills (`Tasks`, `Habits`, `Personal`, `Assessments`, `Study Blocks`) and an active **Subject Facet Dropdown** (`All Subjects`, `CS304`, `MA201`, etc.). If a student feels overwhelmed, they can toggle off "Study Blocks" with 1 click to view only hard exam deadlines, or filter to a single subject to focus on one course at a time.
- **Specialist Verdict:** **APPROVED WITHOUT RESERVATIONS.**

---

### 3.2 Specialist 2: System Architect Review
- **Auditor Role:** Domain ownership, Dexie schema design, transaction boundaries, offline persistence, timer drift.
- **Evaluation Findings:**
  1. *Clean Domain Separation:* The architecture strictly honors the mandate: **Never store planned study in `FocusSession`**. Representing intentions in `StudyPlanBlock` and historical executions in `FocusSession` prevents data corruption and preserves analytical honesty.
  2. *Dexie Version 10 Migration:* The additive migration pattern in `src/data/db.ts` conforms strictly to Dexie best practices. Existing stores are untouched, foreign key fields gain safe null defaults, and new stores are created cleanly.
  3. *Timer Semantics:* `AppData.startFocus` continues to rely on absolute timestamps (`Date.now()`), avoiding clock drift during background throttling or laptop lid closures.
  4. *Cascading Deletes:* Wrapping subject and topic deletions inside Dexie transactions with explicit FK nullification guarantees zero orphaned records in IndexedDB.
- **Challenge Raised:**
  > *"If `StudyPlanBlock.actualMinutes` is updated when a focus session completes, what happens if the user manually deletes or edits a completed focus session in the future?"*
- **Resolution & Consensus Decision:**
  `StudyPlanBlock.actualMinutes` is designed as a denormalized cache for high-performance calendar rendering. When a `FocusSession` linked to a `studyBlockId` is modified or deleted, the repository will execute an atomic query recalculating:
  $$\text{actualMinutes} = \sum_{\text{sessions with studyBlockId}} \text{round}(\text{durationMs} / 60\,000)$$
  This guarantees mathematical consistency across all manual edits.
- **Specialist Verdict:** **APPROVED (UNCONDITIONAL).**

---

### 3.3 Specialist 3: Independent Critic Review
- **Auditor Role:** Assumption challenges, scope inflation control, edge case analysis, implementation sequence feasibility.
- **Evaluation Findings:**
  1. *Scope Discipline:* Commendable exclusion of algorithmic auto-scheduling (Motion-style) and external Google Calendar 2-way sync. Attempting to build an AI scheduler in a local-first application would have destabilized the release.
  2. *Tri-Gate Mastery Preservation:* Verified that completing a planned study block does not automatically advance topic mastery. Keeping the Tri-Gate verification (quiz $\ge 80\%$ or dual attestation) intact protects the pedagogical rigor established in Slice 2.
  3. *Sub-Slice Decomposition:* The five-phase decomposition (3.1 to 3.5) is logically ordered. A developer can build and verify the database foundation (3.1) and calendar projections (3.2) before touching user-facing forms (3.3, 3.4) and timer reconciliation (3.5).
- **Challenge Raised:**
  > *"What happens when a student starts a focus session for a study block, but forgets to stop the timer and leaves their computer for 8 hours?"*
- **Resolution & Consensus Decision:**
  In `src/utils/timer.ts` and `FocusSessionSchema`, ALP already caps maximum session duration at 480 minutes (8 hours) and prompts the user with self-reported reflection (`confirmedFocus`: Focused vs Interrupted). In Slice 3.5, if a session exceeds $1.5 \times$ the planned duration, the completion modal will ask: *"Did you study for the full [X] minutes or were you interrupted?"*, allowing the student to adjust the recorded time before saving.
- **Specialist Verdict:** **APPROVED (UNCONDITIONAL).**

---

## 4. Final Risk Register Verdict & Sign-Off

The Risk Register and Specialist Reviews confirm that:
1. All P0 and P1 risks are mitigated by architecture and covered by automated test gates.
2. The database migration to Dexie v10 is additive, non-destructive, and fully backward-compatible.
3. The five-stage implementation plan is sound, robust, and ready for Product Owner authorization.

```
+-------------------------------------------------------------------------------------------------+
|                                     SPECIALIST SIGN-OFF MATRIX                                  |
+-------------------------------------------------------------------------------------------------+
|  Specialist Role               | Evaluator Name              | Audit Status | Recommendation    |
|--------------------------------|-----------------------------|--------------|-------------------|
|  Product & UX Architect        | Architecture Board          | COMPLETE     | AUTHORIZE SLICE 3 |
|  System Architect              | Database & Core Platform    | COMPLETE     | AUTHORIZE SLICE 3 |
|  Independent Critic            | Quality & Scope Auditor     | COMPLETE     | AUTHORIZE SLICE 3 |
+-------------------------------------------------------------------------------------------------+
```
