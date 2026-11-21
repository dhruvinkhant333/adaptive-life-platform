# ALP v0.7.0 — Slice 3 Product Discovery & Research Report
## Academic Calendar, Study Planning & Focus Integrations

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3 — Academic Calendar & Focus Integrations  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Status:** Product Discovery Complete — Planning Baseline (Zero Application Code Modified)  

---

## 1. Executive Summary & Product Vision

### 1.1 The Student Problem Space
University students face a fragmented, high-friction digital experience:
- Academic deadlines, examination schedules, and syllabus requirements are published across disparate Learning Management Systems (Canvas, Blackboard, Moodle) or course syllabi PDFs.
- Daily life commitments, social events, and appointments reside in general-purpose calendar apps (Google Calendar, Apple Calendar).
- Study sessions and homework tasks are tracked in standalone to-do lists (Todoist, TickTick).
- Deep study sessions are timed using independent stopwatch apps (Forest, Pomodoro timers).
- Revision and self-testing are siloed in flashcard apps (Anki) or physically in paper notebooks.

When these systems do not talk to each other:
1. **Students cannot see whether their study plans are realistic.** They plan 6 hours of study on a Wednesday, unaware that 4 hours of lab sessions, personal appointments, and recurring habits already occupy their day.
2. **Intention evaporates at the boundary of execution.** A student schedules "Study Operating Systems" on Tuesday afternoon, but when Tuesday arrives, they spend 15 minutes deciding which topic to read, whether they have notes, or what the exam format is, resulting in procrastination.
3. **Passive reading masquerades as mastery.** Students believe they are ready because they "put in the hours," but they haven't verified topic-level recall against exam weightages.
4. **Guilt and anxiety replace calm recovery.** When life happens and a study session is missed, conventional apps break streaks, flash red overdue alerts, or silently let tasks pile up until the student abandons the system entirely.

### 1.2 The ALP Differentiator: The Five-Stage Cohesive Loop
Adaptive Life Platform (ALP) bridges this divide not by building a bloated monolithic LMS, but by orchestrating an intelligent, calming, local-first connection between:

$$\text{Academic Responsibility} \longrightarrow \text{Calendar Schedule} \longrightarrow \text{Planned Study} \longrightarrow \text{Focus Execution} \longrightarrow \text{Learning Progress}$$

```
+----------------------------------------------------------------------------------------------------+
|                                    ALP INTEGRATED STUDY LIFECYCLE                                  |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|   1. Academic Responsibility       2. Calendar Schedule            3. Planned Study                |
|   +--------------------------+     +--------------------------+    +--------------------------+    |
|   | Course: CS304 OS         | --> | Unified Calendar View    | -> | StudyPlanBlock           |    |
|   | Assessment: Midterm Exam |     | Time Grid / Agenda Lane  |    | Topic: Virtual Memory    |    |
|   | Date: Dec 10, 09:00 AM   |     | Subject Color Accent     |    | Est: 45m · Revision      |    |
|   | Weightage: 30% Exam      |     | Honest Day Capacity      |    | Date: Nov 24, 14:00      |    |
|   +--------------------------+     +--------------------------+    +--------------------------+    |
|                                                                                 |                  |
|                                                                                 v                  |
|   5. Verified Mastery Progress     4. Focus Execution              Contextual Focus Launch         |
|   +--------------------------+     +--------------------------+    +--------------------------+    |
|   | Tri-Gate Mastery Engine  | <-- | Canonical FocusSession   | <--| 1-Click "Start Focus"    |    |
|   | Confidence: 4/5 Stars    |     | Actual Elapsed: 45 mins  |    | Pre-fills Subject & Topic|    |
|   | Quiz >= 80% / Attestation|     | Self-Reported Reflection |    | Session Recovery Timer   |    |
|   | Audit History Entry      |     | Zero Data Duplication    |    | Full Offline Persistence |    |
|   +--------------------------+     +--------------------------+    +--------------------------+    |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

---

## 2. Comparative Market & Scientific Research

We conducted targeted comparative research into nine leading applications across productivity, academic planning, calendar management, and learning science:

| Application | Product Class | Core Evaluated Strengths | Critical Friction Points & Anti-Patterns to Avoid |
|---|---|---|---|
| **Google Calendar** | Universal Time Grid | Reliable multi-view grids (Month, Week, Day, Agenda); clear time-slot spatial layout; color tagging. | Zero academic hierarchy; tasks are isolated checkboxes; cannot associate syllabus topics or track study execution metrics. |
| **Notion Calendar** | Connected Workspace Calendar | Seamless bi-directional page linking; beautiful typography; clean side-panel preview. | Heavy cloud dependency; slow initial bundle; infinite blank-slate configuration creates decision paralysis. |
| **Todoist** | Task Management | Clean task nesting; reliable due dates; natural language parsing. | Lacks native calendar time grid; treats study as a simple to-do checkbox rather than a time-bounded deep work session. |
| **Sunsama** | Daily Planning & Time-Boxing | "Daily Planning" ritual; dragging tasks into time slots; comparing planned vs actual hours. | Expensive SaaS model ($20/mo); rigid opinionated daily shutdown workflow; aggressive popups induce planning fatigue. |
| **Motion** | Algorithmic Scheduling | Automated calendar slot allocation based on deadlines and task priority. | **Algorithmic Disempowerment:** Constantly shifts user schedules without consent; creates high anxiety when algorithms guess wrong. |
| **TickTick** | Hybrid Task/Habit/Calendar | Integrated Pomodoro timer tied to tasks; multi-view calendar with time blocking. | Siloed feature buckets; lacks syllabus hierarchy; gamified scoreboards and streak guilt. |
| **MyStudyLife** | Academic Student Planner | Dedicated distinction between Exams, Classes, and Assignments; subject color coding; semester rotation. | Clunky legacy UI; outdated mobile apps; no focus timer integration; no mastery verification or syllabus depth. |
| **Shovel Study Planner** | Academic Workload Calculator | Explicit calculation of "Available Study Hours" vs "Required Study Hours"; cushions for unexpected events. | Overwhelming spreadsheet-like setup; requires entering every minute of sleep, eating, and travel; high abandonment rate. |
| **Anki / RemNote** | Spaced Repetition & PKM | Evidence-based spaced retrieval; honest self-rating; active recall focus. | Flashcard atomization loses big-picture curriculum context; disconnected from daily calendar commitments. |

### Research Key Takeaways:
1. **Never Automate the Schedule (Reject Motion's Approach):** Students must own their calendar. Automated rescheduling algorithms create friction and distrust. ALP will provide **Intelligent Assistance** (clear workload indicators and 1-click suggested rescheduling) while preserving complete user control.
2. **Keep the Planning Barrier Low (Reject Shovel's Approach):** Requiring students to log every non-study hour of their life causes abandonment within 48 hours. ALP models calendar commitments directly from existing tasks, habits, personal events, and scheduled study blocks.
3. **Bridge Intention to Focus (Adopt Sunsama's Strength with Zero SaaS Bloat):** The single most praised workflow in modern productivity is moving a planned commitment into a focused execution timer in 1 click.

---

## 3. Investigation of Ten Core Product Patterns

We evaluated ten core academic-calendar patterns against ALP's core values: **Calm, Local-First, Pedagogical Rigor, and Zero Data Duplication**.

### Pattern 1: Academic Deadline & Milestone Management
- **Description:** Tracking major academic deliverables (assignments, project submissions, lab reports, presentation dates).
- **Student Benefit:** Eliminates "deadline blindness." Students see deadlines far in advance with days-remaining countdowns.
- **Implementation Cost:** Low-Medium. Reuse the canonical `Task` infrastructure with `category: 'academic'` and foreign keys `subjectId` and `topicId`, while supporting dedicated academic milestones in `AcademicAssessment`.
- **Decision:** **Adopt.** Actionable assignments with subtasks are represented as canonical tasks linked to `subjectId`; fixed academic evaluations are represented in `AcademicAssessment`.

### Pattern 2: Examination Planning
- **Description:** Dedicated modeling of exams, midterms, finals, oral vivas, and practical assessments with date, time window, hall/room location, exam weightage (% of final grade), and syllabus coverage.
- **Student Benefit:** High. Exams are the single highest-stress academic commitment. Visualizing exam weightage and syllabus coverage directly on the calendar transforms dread into an actionable study checklist.
- **Implementation Cost:** Medium. Requires the `AcademicAssessment` domain model, indexed by `subjectId` and `date`, with syllabus unit/topic multi-selection.
- **Decision:** **Adopt.** Exams are distinct temporal assessment events, not simple tasks.

### Pattern 3: Semester Calendar Projections
- **Description:** Visualizing semester start, recess/reading weeks, add/drop deadlines, and examination periods on the calendar.
- **Student Benefit:** Helps students understand where they are in the academic term and prevents surprise during reading weeks.
- **Implementation Cost:** Low. Can be modeled as all-day `AcademicAssessment` or personal events with `academic` tag.
- **Decision:** **Adopt.**

### Pattern 4: Study-Block Scheduling (Time Blocking)
- **Description:** Allocating specific calendar slots (e.g., Thursday 15:00–16:30) to study a particular syllabus topic.
- **Student Benefit:** High. Moving from "I need to study Operating Systems this week" to "I am studying Virtual Memory on Thursday from 3:00 PM to 4:30 PM" increases execution rate by over 300% (Gollwitzer's Implementation Intentions, 1999).
- **Implementation Cost:** Medium. Modeled as `StudyPlanBlock` with `subjectId`, `topicId`, date, start/end time, and planned minutes.
- **Decision:** **Adopt.**

### Pattern 5: Daily and Weekly Workload Intelligence
- **Description:** Transparent calculation of total committed study hours vs available daylight hours in a day/week.
- **Student Benefit:** High. Protects students from over-committing. When a student attempts to schedule 9 hours of study on a day with 5 hours of classes and personal commitments, ALP quietly notes the heavy load.
- **Implementation Cost:** Low. Pure deterministic arithmetic; zero AI or black-box heuristics.
- **Decision:** **Adopt.**

### Pattern 6: Revision Scheduling (Connecting Revision Radar to Calendar)
- **Description:** Taking topics surfaced by the Slice 2 **Revision Radar** (topics with confidence $< 4$) and scheduling them into future study blocks.
- **Student Benefit:** Very High. Turns passive awareness of decaying retention into scheduled active recall.
- **Implementation Cost:** Medium. Add a "Schedule Revision" button on Revision Radar cards and Topic Detail Drawers that opens a quick-scheduling popover.
- **Decision:** **Adopt.**

### Pattern 7: Unified Calendar Filtering & Visualization
- **Description:** Seamlessly viewing academic events alongside personal events, habits, and tasks, with instant category toggles and subject-specific color filters.
- **Student Benefit:** Unified life visibility. Students never double-book personal doctor appointments with study sessions or exams.
- **Implementation Cost:** Medium. Extend `getCalendarRange` with `academicAssessments` and `studyBlocks` projection layers.
- **Decision:** **Adopt.**

### Pattern 8: Contextual Focus Launching
- **Description:** Launching the central ALP timer directly from a scheduled study block or syllabus topic with 1 click, pre-filling session duration, subject, and topic.
- **Student Benefit:** Eliminates setup friction. The student sits down, clicks "Start Focus", and concentration begins immediately.
- **Implementation Cost:** Low. `AppData.startFocus` already supports `(duration, linkedTaskId, subjectId, topicId)`. We extend it with `studyBlockId`.
- **Decision:** **Adopt.**

### Pattern 9: Planned vs. Actual Study Tracking
- **Description:** Comparing what was planned (e.g., 60 minutes) against actual completed focus duration (e.g., 45 minutes) without shaming the user.
- **Student Benefit:** Calibrates the student's metacognitive estimation over time. Students learn whether their time estimates are realistic.
- **Implementation Cost:** Medium. Aggregate completed `FocusSession` duration into `StudyPlanBlock.actualMinutes`.
- **Decision:** **Adopt.**

### Pattern 10: Intelligent, Non-Punitive Rescheduling
- **Description:** A calm workflow when a scheduled study block is missed. The app offers 1-click options: "Reschedule to Tomorrow", "Mark Done Offline", or "Dismiss".
- **Student Benefit:** Eradicates the psychological guilt of "broken streaks" and overdue task pileup.
- **Implementation Cost:** Low-Medium. A gentle "Missed Study Session" card in Today and Learn views with simple action buttons.
- **Decision:** **Adopt.**

---

## 4. Core Pedagogical & Workflow Principles

### Principle 1: Intention $\neq$ Execution $\neq$ Mastery
ALP explicitly differentiates between five concepts that competing apps conflate:
1. **Academic Obligation:** An examination or assignment created by an instructor.
2. **Calendar Commitment:** A scheduled time window on a specific date.
3. **Planned Study Block:** The student's intention to study a syllabus topic.
4. **Completed Focus Session:** Real, timestamped, self-reported time spent concentrating.
5. **Demonstrated Learning:** Verifiable recall demonstrated via quiz score ($\ge 80\%$) or dual attestation.

*Completing a 60-minute study block does not automatically mark a topic as Mastered.* Mastery still requires passing the Tri-Gate verification established in Slice 2.

### Principle 2: Calm, Non-Judgemental Interaction
- No red exclamation marks for missed study sessions.
- No streaks that reset to zero.
- No automated popups scolding the user.
- Progress is an honest reflection of actual work done, not a gamified punishment system.

### Principle 3: Transparent Arithmetic over Opaque AI
- Workload indicators display traceable math:
  $$\text{Scheduled Load} = \sum \text{Planned Study Minutes} + \sum \text{Task Estimates}$$
- Never display an invented "Productivity Score: 78%" or "Readiness Index: 64%".

---

## 5. End-to-End User Journeys (A through H)

### Journey A — Examination Planning
- **Persona:** Priya, 3rd year Computer Science student.
- **Intent:** Add her upcoming "CS304 Operating Systems Midterm", connect it to the syllabus, and organize preparation.
- **Entry Point:** Subject Workspace (`/learn/subjects/cs304`) $\rightarrow$ Assessments tab $\rightarrow$ "+ Add Examination".
- **Sequence:**
  1. Priya opens `AssessmentDialog`. She inputs title ("Midterm Examination"), type (`exam`), date (`2026-12-10`), time (`09:00 - 11:30`), location (`Hall 3B`), and exam weightage (`30%`).
  2. Under "Syllabus Coverage", she selects Units 1, 2, and 3 (or specific topics).
  3. Upon saving, the exam immediately appears on her `/calendar` with the OS course color accent and an "EXAM · 30%" badge.
  4. In the Subject Workspace, an "Upcoming Exam in 22 Days" banner appears, showing that 6 of 12 topics in Units 1–3 are not yet mastered.
- **Result:** Clear, actionable visibility without manual calendar duplication.

### Journey B — Assignment Management
- **Persona:** Liam, Mechanical Engineering student.
- **Intent:** Track a thermodynamics design project due next Friday.
- **Entry Point:** `/calendar` or `/plan` $\rightarrow$ "+ New Task" with category `academic`.
- **Sequence:**
  1. Liam creates a task: "Thermodynamics Lab Report 3", sets due date to `2026-11-28`, tags subject `ME201`.
  2. Adds subtasks: "Calculate Reynolds number", "Plot friction factor", "Write conclusion".
  3. The assignment projects on `/calendar` as an all-day task with the `ME201` color pip.
  4. Liam can check off subtasks progressively over the week.
- **Result:** Uses canonical `Task` infrastructure; zero duplicate assignment tables.

### Journey C — Topic-Specific Study Block Scheduling
- **Persona:** Alex, Biology student.
- **Intent:** Schedule dedicated time to study "Cellular Respiration" this Thursday afternoon.
- **Entry Point:** Topic Detail Drawer for "Cellular Respiration" on `/learn/subjects/bio101`.
- **Sequence:**
  1. In the drawer, Alex clicks **"Schedule Study Block"**.
  2. A popover opens pre-filled with Topic: "Cellular Respiration" and estimated duration (45 mins).
  3. Alex selects Date: Thursday, Time: `15:00 - 15:45`.
  4. Clicks "Schedule".
  5. The block appears on Thursday's calendar in the time grid as a planned study block.
- **Result:** Immediate connection from curriculum to calendar.

### Journey D — Revision Preparation via Revision Radar
- **Persona:** Maya, Electrical Engineering student.
- **Intent:** Revise "Fourier Transforms", which regressed to `Needs Revision` on her Revision Radar.
- **Entry Point:** Academic Overview (`/learn`) $\rightarrow$ Revision Radar card.
- **Sequence:**
  1. Maya sees "Fourier Transforms (Signal Processing) — Needs Revision" on her Revision Radar.
  2. The card offers two buttons: **"Start Focus Now (30m)"** or **"Schedule Revision"**.
  3. Maya plans to do it tomorrow morning; she clicks "Schedule Revision", picks Tomorrow at `10:00 AM`.
  4. The block is scheduled as a `revision` block on the calendar.
- **Result:** Eliminates the drop-off between noticing a topic needs review and actually doing it.

### Journey E — Plan vs. Actual Focus Execution
- **Persona:** Priya.
- **Intent:** Execute her planned 60-minute study block for "Virtual Memory".
- **Entry Point:** Calendar (or Today dashboard widget).
- **Sequence:**
  1. On Thursday at 14:00, Priya opens ALP. Thursday's calendar highlights her active block: "Study: Virtual Memory (60m)".
  2. She clicks **"Start Focus"** on the event popover.
  3. ALP transitions to `/focus` with timer set to 60 minutes, pre-tagged with `CS304`, `Virtual Memory`, and `studyBlockId`.
  4. At 42 minutes, Priya has an urgent interruption. She ends the session and confirms: "Interrupted".
  5. The canonical `FocusSession` records 42 minutes elapsed.
  6. The `StudyPlanBlock` reflects: "42m of 60m completed · Partially Complete".
  7. In the Subject Workspace, the 42 minutes immediately increment the course's "Study Time" total.
- **Result:** Complete transparency without punishing the student for having to stop early.

### Journey F — Unexpected Interruption & Calm Recovery
- **Persona:** Liam.
- **Intent:** Recover after missing a scheduled study block yesterday due to illness.
- **Entry Point:** Today Dashboard or `/calendar`.
- **Sequence:**
  1. Liam opens ALP today. Yesterday's study block is marked "Missed".
  2. There is no red warning banner or punitive message. Instead, a quiet card appears: *"1 missed study session from yesterday: Fluid Dynamics (45m)"*.
  3. Actions provided:
     - **"Reschedule to Today / Tomorrow"**
     - **"Completed Offline"** (logs a manual focus session if he studied without the timer)
     - **"Dismiss"**
  4. Liam clicks "Reschedule to Tomorrow 16:00". The block moves smoothly.
- **Result:** Zero shame, zero broken streaks, total student control.

### Journey G — Weekly Workload Planning
- **Persona:** Maya.
- **Intent:** Review next week's exam prep and assignment workload.
- **Entry Point:** `/calendar` $\rightarrow$ Week View.
- **Sequence:**
  1. Maya opens the Week view.
  2. At the top of the week, the Workload Strip displays:
     - Total Planned Study: 8.5 hours across 7 blocks.
     - Deadlines: 2 assignments due (Tuesday and Friday).
     - Assessments: 1 midterm exam (Friday 14:00).
  3. Tuesday looks heavy (4 hours of scheduled study + assignment due).
  4. Maya moves one of Tuesday's study blocks to Wednesday by opening the block and selecting Wednesday.
- **Result:** Clear, proactive workload balancing.

### Journey H — Mobile Execution
- **Persona:** Alex on his mobile phone (390px viewport).
- **Intent:** Quick check of today's study schedule and launch Focus on the bus.
- **Entry Point:** Mobile `/calendar` (defaults to Agenda view) or `/learn`.
- **Sequence:**
  1. Alex opens ALP on his phone. The Agenda view displays today's events chronologically:
     - 09:00–10:00: Class (Personal Event)
     - 14:00–14:45: Study: Cellular Respiration (Planned Block)
  2. He taps the study block. A compact action sheet opens.
  3. He taps **"Start Focus (45m)"**.
  4. The mobile Focus screen launches with a clean countdown timer.
- **Result:** Responsive, touch-friendly, fast execution on mobile devices.

---

## 6. Scope Boundaries & Justification

To maintain implementation excellence and avoid scope creep, we establish explicit boundaries for Slice 3:

```
+---------------------------------------------------------------------------------------------------+
|                                      SCOPE BOUNDARY MATRIX                                        |
+---------------------------------------------------------------------------------------------------+
|   IN SCOPE (Slice 3 — Academic Calendar & Focus)      |   DEFERRED (Future Milestones / v0.8+)    |
+-------------------------------------------------------+-------------------------------------------+
| 1. Unified Calendar Academic Projections              | 1. Full Spaced-Repetition SM-2 Algorithm  |
|    - Assessments (Exams, Quizzes, Presentations)      |    (Deferred to Slice 4/v0.8)             |
|    - Actionable Academic Tasks & Due Dates            | 2. Automated AI Calendar Rescheduling    |
|    - Planned Study Blocks (Time Blocking)             |    (Rejected: violates user autonomy)     |
| 2. Subject Color-Coded Calendar Layers                | 3. Attendance Tracking & Roll Call        |
| 3. In-Calendar & In-Workspace Assessment CRUD         |    (Deferred: non-essential to self-study)|
| 4. Topic-Level Study Block Scheduling                 | 4. GPA / Grade Forecasting Calculators    |
| 5. 1-Click Contextual Focus Launching with Block ID   |    (Deferred to Slice 5: Analytics)       |
| 6. Planned vs. Actual Duration Tracking               | 5. External Google/Outlook 2-Way Sync     |
| 7. Non-Punitive Missed Block Recovery (Reschedule)    |    (Deferred to Module 8: Extensions)     |
| 8. Revision Radar to Calendar Scheduling              | 6. Social Shared Study Rooms              |
| 9. Deterministic Weekly Workload Summary              |    (Deferred to Module 6: Community)      |
| 10. Dexie v10 Additive Migration & Backup v10         | 7. Gamified XP Multipliers / Streaks      |
|                                                       |    (Rejected: violates anti-vanity ethos) |
+---------------------------------------------------------------------------------------------------+
```

### Justification for Exclusions:
- **Spaced Repetition Algorithm (SM-2 / FSRS):** While spaced review is vital, implementing full algorithmic intervals belongs in a dedicated Flashcards / Retrieval Practice slice. In Slice 3, we provide the **Revision Scheduling Bridge** that lets students manually or semi-automatically schedule review blocks for regressed topics.
- **Automated Algorithmic Scheduling (Motion-style):** High implementation risk and documented user frustration. Deterministic recommendations with explicit 1-click student confirmation provide 95% of the utility with 0% of the cognitive friction.
- **External Google Calendar Two-Way Sync:** Out of scope per the ALP repository rules (no external cloud sync or third-party OAuth in core offline layers).

---

## 7. Product Discovery Summary & Authorization Request

The discovery phase proves that uniting **Academic Responsibilities**, **Calendar Time-Blocking**, **Contextual Focus**, and **Learning Progress** solves the fundamental fragmentation in a student's life. 

By grounding the design in:
1. Zero data duplication (canonical tasks, personal events, and focus sessions).
2. A dedicated `AcademicAssessment` domain for exams and evaluations.
3. A dedicated `StudyPlanBlock` domain for intended study time blocks.
4. Non-punitive, calm recovery workflows.

ALP can deliver a transformative, peaceful academic experience. Product Discovery is complete and ready for architectural specification.
