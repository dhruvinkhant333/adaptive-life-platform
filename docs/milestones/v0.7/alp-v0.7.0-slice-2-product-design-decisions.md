# ALP v0.7.0 — Slice 2 Product & UX Design Decision Record (DDR)

**Date:** 2026-11-18  
**Author:** Chief Engineering Orchestrator  
**Status:** Approved & Authoritative for Slice 2 Implementation  
**Context:** Learn Workspace & Syllabus Navigation for Adaptive Life Platform (ALP)  

---

## 1. Context & Product Vision

ALP is an independent, calm, local-first platform designed to help students master their workloads without vanity metrics or cognitive overload. Slice 2 builds the **Learn Workspace** on top of the ACID Dexie v9 foundation completed in Slices 1 and 1.1.

Rather than building a detached course tracker or a generic CRUD interface, Slice 2 designs an integrated learning environment connecting:
$$\text{Academic Position} \longrightarrow \text{Syllabus Mastery} \longrightarrow \text{Study Actions (Focus \& Notes)} \longrightarrow \text{Honest Revision}$$

---

## 2. Comparative Research & Pattern Evaluation

We investigated patterns from seven premier products in LMS, PKM, and learning science:

| Product | Evaluated Pattern | Strengths to Adopt in ALP | Friction / Anti-Patterns to Avoid |
|---|---|---|---|
| **Canvas LMS** | Course card dashboard & module trees | Familiar subject cards, modular units | Inactive semester clutter; passive reading masquerading as progress. |
| **Notion** | Database views & slide-over peek drawers | Side drawer for atomic detail maintains context; flexible properties. | Endless scrolling without hierarchy anchors; blank-canvas fatigue. |
| **Linear** | Triage inbox, cycle views, keyboard shortcuts | Clear status chips, fast contextual navigation, progressive disclosure. | Developer-heavy jargon; overly strict workflow states. |
| **Obsidian** | Linked notes & local-first markdown | Bi-directional topic-to-note linking; zero vendor lock-in. | Manual linking friction; lack of pedagogical scaffolding. |
| **Anki** | Spaced review queues & honest self-rating | Revision queues based on difficulty and confidence rating; no vanity points. | Flashcard-only format; disconnected from structured curriculum syllabus. |
| **Khan Academy** | Mastery progression model | Discrete progress stages (Familiar $\rightarrow$ Proficient $\rightarrow$ Mastered). | Single-click false mastery; automated completion on video view. |
| **Todoist** | Clean hierarchical projects & sections | Collapsible sections, simple inline item addition. | Tasks treated as checklists rather than deep conceptual units. |

---

## 3. Seven Architectural & Design Decisions

### Decision 1: Contextual Semester Workspace over Unbounded Subject Grid
- **Problem:** Students in later years (e.g. Semester 6 of 8) are overwhelmed if past subjects clutter their workspace.
- **Decision:** The Academic Overview defaults to the **Current Semester** view with an interactive semester pill selector (`All`, `Sem 1`, `Sem 2`, `Sem 3 [Active]`).
- **Rationale:** Focuses immediate attention on current courses while preserving complete history accessible in one click.

### Decision 2: Compact Syllabus Explorer with In-Page Search & Filter
- **Problem:** Syllabi with 5+ units and 30+ topics produce overwhelming vertical scrolling.
- **Decision:** Unit accordions support instant Collapse All / Expand All, topic counts by mastery state, and an in-syllabus filter bar (Filter by `Needs Revision`, `Unstarted`, `Mastered`, or text search). Search queries auto-expand parent units containing matching topics.
- **Rationale:** Reduces visual noise, eliminates excessive scrolling, and lets students find specific concepts immediately.

### Decision 3: Tri-Gate Anti-Vanity Mastery Lifecycle
- **Problem:** Conventional apps allow single-click completion, encouraging students to "check off" topics before understanding them.
- **Decision:**
  - Jumps from `not_started` or `learning` to `mastered` are blocked.
  - Minimum confidence rating of 4/5 is enforced.
  - Transition to `mastered` requires explicit `MasteryEvidence` submitted via dialog: either a quantitative quiz score ($\ge 80\%$) or an active recall attestation confirming independent problem-solving.
- **Rationale:** Preserves pedagogical integrity and ensures progress bars represent genuine competence.

### Decision 4: Cross-Subject Revision Queue ("Revision Radar")
- **Problem:** Topics requiring review get buried inside unit accordions once marked mastered.
- **Decision:** Both the Academic Overview and Subject Workspace feature a prominent **"Needs Revision"** queue highlighting topics where confidence dropped below 4, complete with a direct **"Start Focus"** button.
- **Rationale:** Transforms the app from a passive record book into an active study assistant that prompts timely review.

### Decision 5: Deep, Zero-Duplication Study Integration (Notes & Focus)
- **Problem:** Creating parallel "Academic Notes" or "Academic Timers" duplicates code and fragments user data.
- **Decision:** Reuses canonical `NoteRecord` and `FocusSession` by filtering on `subjectId` and `topicId`.
  - Topic Detail Drawer features **"Start Focus (25m)"** which launches the central ALP timer tagged with the subject/topic.
  - Topic Detail Drawer features **"+ Add Note"** which creates a standard `quickNote`, `stickyNote`, or `checklist` linked to the topic.
- **Rationale:** Maintains single source of truth in IndexedDB and ensures study sessions reflect across the entire platform.

### Decision 6: Multi-Semester Support with Flexible Degree Tracking
- **Problem:** Different institutions use varying semester counts (2 to 12 semesters), grading scales (4.0, 10.0, percentage, letter grades), and degree terms.
- **Decision:** `AcademicProfile` tracks `currentSemester` and `totalSemesters`, supporting smooth transitions between semesters without erasing past records. Scale ceilings adapt dynamically (`gpa_4: 4.0`, `gpa_10: 10.0`, `percentage: 100.0`, `letter: targetGrade`).
- **Rationale:** Global applicability with zero schema constraints.

### Decision 7: Progressive Disclosure Onboarding Dialog
- **Problem:** Complex profile setup forms cause drop-off during first-time use.
- **Decision:** A 2-stage onboarding modal:
  - *Stage 1 (Essential, 3 inputs):* Degree Name, Current Semester, Total Semesters.
  - *Stage 2 (Optional, collapsed accordion):* Institution Name, Grading Scale, Target GPA / Grade.
- **Rationale:** Students can get started in 10 seconds and refine details later.

---

## 4. UI Layout & Component Specifications

### 4.1 Component Architecture Map
```
src/modules/learn/
├── LearnWorkspace.tsx               # Main routing & state container
├── AcademicOverview.tsx             # Academic hero banner, semester switcher, subject grid, revision radar
├── AcademicProfileDialog.tsx        # Profile setup and edit modal
├── SubjectDialog.tsx                # Subject creation & editing modal
├── SubjectWorkspace.tsx             # Course view, hero banner, tabs (Syllabus, Notes, Focus)
├── SyllabusExplorer.tsx             # Syllabus units accordion, in-page filter/search, unit reordering
├── SyllabusUnitDialog.tsx           # Unit creation & editing modal
├── TopicRow.tsx                     # Conceptual topic item, mastery chip, confidence rating, drag handle
├── TopicDialog.tsx                  # Topic creation & editing modal
├── TopicDetailDrawer.tsx            # Slide-over topic detail: mastery switcher, history timeline, notes shelf
├── MasteryEvidenceModal.tsx         # Tri-gate mastery submission dialog (quiz score or attestation)
├── MasteryHistoryTimeline.tsx       # Audit trail component rendering historical state transitions
└── hooks/
    ├── useAcademicData.ts           # Global academic state hook (profile, subjects, refresh)
    └── useSubjectHierarchy.ts       # Subject-scoped hook (units, topics, notes, focus sessions)
```

---

## 5. Summary

This decision record provides the blueprint for Slice 2. All designs prioritize pedagogical rigor, cognitive clarity, zero data duplication, and seamless responsiveness across desktop, tablet, and mobile breakpoints.
