# ALP v0.7.0 — Slice 3 Requirements Traceability Matrix
## Complete Mapping from Product Blueprint to Architecture & Implementation

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3 — Academic Calendar & Focus Integrations  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Status:** Requirements Authoritative & Verified — Planning Baseline  

---

## 1. Traceability Architecture & Framework

This matrix establishes an unbroken line of traceability from the foundational **ALP Product Blueprint v1.0 (5 November 2026)** to the current technical foundation (v0.6 and Slices 1–2), through the new capabilities proposed in **Slice 3**, and into future deferred milestones.

### Traceability Vector:
$$\text{Blueprint Requirement} \longrightarrow \text{Existing Capability} \longrightarrow \text{Slice 3 Proposed Scope} \longrightarrow \text{Target Sub-Slice} \longrightarrow \text{Acceptance Criteria} \longrightarrow \text{Roadmap Status}$$

---

## 2. Requirements Traceability Matrix

| ID | Blueprint Requirement (5 Nov 2026 Blueprint) | Current Baseline Capability (v0.6 / Slices 1–2) | Slice 3 Proposed Scope | Sub-Slice | Exact Acceptance Criteria | Roadmap Status |
|---|---|---|---|---|---|---|
| **REQ-01** | **Assignment Deadlines**<br>(Blueprint Module 4, p. 182) | Date-only tasks with `category: 'academic'`. No direct link to subjects or syllabus units. | Bridge actionable assignments to canonical `Task` with `subjectId` and `topicId`; support assignment milestones in `AcademicAssessment`. | **Slice 3.1 & 3.3** | Tasks can be filtered by `subjectId`. Assignment due dates project on `/calendar` with subject color pip and appear in Subject Workspace. | **IN SCOPE (Slice 3)** |
| **REQ-02** | **Examination Countdown**<br>(Blueprint Module 4, p. 182) | No examination entity exists; only personal events and date-only tasks. | Dedicated `AcademicAssessment` schema supporting `exam` type with date, start/end time, location, exam weightage, and days-remaining countdown. | **Slice 3.1 & 3.3** | Subject Workspace hero and `/calendar` display dynamic countdown (e.g., *"Midterm in 12 days"*). Covered units and topics are linked. | **IN SCOPE (Slice 3)** |
| **REQ-03** | **Subject-Wise Preparation Dashboard**<br>(Blueprint Module 4, p. 182) | Subject Workspace (`/learn/subjects/:id`) features syllabus tree, study notes, and focus history. | Add **Assessments** tab and **Exam Preparation Checklist** cross-referencing exam units with unmastered topics. | **Slice 3.3** | Student opens an exam and sees exact number of unmastered topics in covered units with total estimated study minutes. | **IN SCOPE (Slice 3)** |
| **REQ-04** | **Calendar & Time-Blocking Capabilities**<br>(Blueprint Module 1, p. 114) | FullCalendar projection engine displays tasks, habits, and personal events. No study blocks. | `StudyPlanBlock` schema and pure projection layer; allows time-blocking syllabus topics onto the calendar grid. | **Slice 3.1 & 3.2** | Students can schedule 15–120m study blocks on specific dates and times. Blocks render in time grid with subject color. | **IN SCOPE (Slice 3)** |
| **REQ-05** | **Study-Session Tracking & Focus Link**<br>(Blueprint Module 3 & 4, p. 161, 195) | `FocusSession` has `subjectId` and `topicId` (Dexie v9), but can only be launched from drawer or standalone. | Contextual Focus Launching: Start Focus directly from planned study blocks with pre-filled duration and `studyBlockId`. | **Slice 3.5** | Clicking "Start Focus" on a calendar block launches the timer. Session completion updates `StudyPlanBlock.actualMinutes`. | **IN SCOPE (Slice 3)** |
| **REQ-06** | **Planned vs. Actual Study Tracking**<br>(Blueprint Module 5, p. 250) | Only completed focus sessions are tracked; no concept of planned study duration. | Deterministic duration reconciliation between `StudyPlanBlock.plannedDurationMinutes` and `actualMinutes`. | **Slice 3.5** | Study block updates status to `completed` ($\ge 80\%$) or `partially_completed` ($< 80\%$). Subject study time increments accurately. | **IN SCOPE (Slice 3)** |
| **REQ-07** | **Revision Schedules & Radar Bridge**<br>(Blueprint Module 4, p. 182, 193) | Slice 2 **Revision Radar** highlights regressed topics, but only allows immediate "Start Focus". | Add **"Schedule Revision Block"** to Revision Radar cards and Topic Detail Drawers. | **Slice 3.4** | Clicking "Schedule Revision" opens `StudyBlockDialog` and creates a `StudyPlanBlock` on the calendar for a future date/time. | **IN SCOPE (Slice 3)** |
| **REQ-08** | **Daily and Weekly Planning Intelligence**<br>(Blueprint Module 1, p. 112) | Manual calendar view switching; no weekly workload summary. | Deterministic Weekly Workload Strip displaying total planned study hours, assessment count, and deadline count. | **Slice 3.4** | Week view displays total scheduled study hours and flags overallocated days without moralizing or using opaque AI scores. | **IN SCOPE (Slice 3)** |
| **REQ-09** | **Intelligent Rescheduling (Non-Punitive Recovery)**<br>(Blueprint Module 1 & 2, p. 142) | Habits and tasks record missed states, but offer no recovery workflows. | Non-punitive missed study session recovery card ("Reschedule", "Completed Offline", "Dismiss"). | **Slice 3.4** | Missed study blocks prompt calm 1-click recovery. Zero red failure warnings, zero broken streaks. | **IN SCOPE (Slice 3)** |
| **REQ-10** | **Time Allocated to Each Subject**<br>(Blueprint Module 4, p. 182) | Subject Workspace shows aggregated completed focus hours from canonical `focusSessions`. | Extend subject metrics to show both **Planned Study Hours** and **Completed Study Hours**. | **Slice 3.3 & 3.5** | Subject Workspace metrics strip shows: "Completed: 14.5 hrs · Planned: 3.0 hrs". | **IN SCOPE (Slice 3)** |
| **REQ-11** | **Spaced Repetition Algorithm (SM-2 / Leitner)**<br>(Blueprint Module 4, p. 182) | Manual confidence rating (0–5) and Tri-Gate mastery engine in Slice 2. | Algorithmic spaced interval calculation for flashcard retrieval. | *Deferred* | Deferred to **Slice 4 / v0.8.0 (Flashcards & Spaced Retrieval)** to avoid scope inflation in calendar. | **DEFERRED (Slice 4)** |
| **REQ-12** | **Automated AI Calendar Rescheduling**<br>(Blueprint Shared Services, p. 330) | No automated rescheduling; user owns schedule. | Motion-style automated rearrangement of calendar slots. | *Rejected* | **Explicitly Rejected:** Violates core ALP principle of user autonomy and predictable local-first control. | **REJECTED (Principle)** |
| **REQ-13** | **Practical & Laboratory Records**<br>(Blueprint Module 4, p. 182) | No lab-specific tracking. | Supported via `AcademicAssessment` with `type: 'lab'`. | **Slice 3.1 & 3.3** | Lab practicals and submissions can be recorded with weightage and syllabus units. | **IN SCOPE (Slice 3)** |
| **REQ-14** | **Previous-Year Question Bank**<br>(Blueprint Module 4, p. 182) | Study notes attached to topics. | Dedicated PYQ question bank repository and tagging. | *Deferred* | Deferred to **v0.8+ (Academic Resource Library)**. | **DEFERRED (v0.8+)** |
| **REQ-15** | **Theory and Numerical Question Tracking**<br>(Blueprint Module 4, p. 182) | Topics have difficulty badges (`EASY`, `MEDIUM`, `HARD`). | Question-level taxonomy and practice sets. | *Deferred* | Deferred to **v0.8+ (Question Bank Module)**. | **DEFERRED (v0.8+)** |
| **REQ-16** | **Attendance Tracking & Timetable Roll Call**<br>(Blueprint General Ideas) | No timetable or attendance entity. | Tracking daily class attendance percentages per subject. | *Deferred* | Deferred to **v0.8+ (Class Timetable & Attendance Extension)**. Not essential for independent self-study. | **DEFERRED (v0.8+)** |
| **REQ-17** | **Grade / GPA Prediction Calculators**<br>(Blueprint Module 5, p. 250) | Academic Profile stores target GPA and scale ceilings (Slice 1 & 2). | Predictive forecasting of final semester GPA based on assessment scores. | *Deferred* | Deferred to **v0.8+ (Academic Performance Analytics)**. | **DEFERRED (v0.8+)** |
| **REQ-18** | **External Calendar Two-Way Sync (Google/iCal)**<br>(Blueprint Module 8, p. 323) | Local-first FullCalendar projection engine. | Bidirectional sync with external third-party cloud calendars. | *Deferred* | Deferred to **Module 8 (Extensions & Integrations)**. Offline-first local database remains source of truth. | **DEFERRED (Module 8)** |

---

## 3. Explicit Preservation of Deferred Roadmap Requirements

No requirements from the 5 November 2026 blueprint have been discarded or ignored. The table below documents the strategic sequencing of capabilities scheduled beyond Slice 3:

```
+---------------------------------------------------------------------------------------------------------+
|                                    LONG-TERM REQUIREMENTS SEQUENCING                                    |
+---------------------------------------------------------------------------------------------------------+
|                                                                                                         |
|   +------------------------------------+       +------------------------------------+                   |
|   | Slice 1 & 2 (COMPLETED)            |       | Slice 3 (CURRENT TARGET)           |                   |
|   | - Academic Profile & Degrees       | ----> | - Academic Assessments & Exams     |                   |
|   | - Subject & Multi-Semester Hierarchy|       | - Calendar Academic Projections    |                   |
|   | - Syllabus Units & Topics          |       | - Study-Block Time Blocking        |                   |
|   | - Tri-Gate Anti-Vanity Mastery     |       | - Contextual Focus Launching       |                   |
|   | - Revision Radar Foundation        |       | - Planned vs Actual Reconciliation |                   |
|   +------------------------------------+       +------------------------------------+                   |
|                                                                  |                                      |
|                                                                  v                                      |
|   +------------------------------------+       +------------------------------------+                   |
|   | Slice 4 (NEXT: v0.7.x)             |       | Milestone v0.8.0 (FUTURE)          |                   |
|   | - Flashcards & Active Retrieval    | ----> | - PYQ & Question Bank Management   |                   |
|   | - Spaced Repetition (SM-2 / FSRS)  |       | - Class Timetable & Attendance     |                   |
|   | - Configurable Mastery Thresholds  |       | - Academic Performance Analytics   |                   |
|   | - Spaced Review Queues             |       | - External Calendar 2-Way Sync     |                   |
|   +------------------------------------+       +------------------------------------+                   |
|                                                                                                         |
+---------------------------------------------------------------------------------------------------------+
```

### Strategic Alignment:
1. **Slice 3 completes the core execution loop:** A student can now take a curriculum syllabus, see when assessments happen, schedule study sessions onto their real calendar, execute them in Focus mode, and see their hours accumulate.
2. **Pedagogical continuity:** The Tri-Gate mastery engine and Revision Radar created in Slice 2 remain the authoritative arbiters of learning progress; Slice 3 provides the temporal bridge to put those principles into practice.
3. **Data safety:** All deferred features can be introduced cleanly on top of the Dexie v10 foundation without rewriting database stores.
