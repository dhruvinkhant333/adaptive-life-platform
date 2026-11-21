# ALP v0.7.0 — Slice 2: Learn Workspace & Course Hub Implementation Plan

**Target Milestone:** ALP v0.7.0 Slice 2  
**Worktree Directory:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Base Commit:** `origin/main` at `cce7ef2`  
**Product Owner:** Leo  
**Specialist Triad:** System Architect, Product & UX Architect, Independent Critic  
**Status:** **Pending Product Owner Review & Authorization**  

---

## 1. Scope & Strategic Intent

Slice 2 builds the user-facing **Learn Workspace & Course Hub** on top of the hardened Academic Foundation established in Slices 1 and 1.1. It connects Dexie v9 academic repositories to ALP's application shell, introducing five core screens/views:
1. **Academic Overview (`/learn`):** Student profile summary, active semester stats, and enrolled subject cards.
2. **Subject Workspace (`/learn/subjects/:subjectId`):** Course header, credit weightage, syllabus units, and study statistics.
3. **Syllabus Explorer (`/learn/subjects/:subjectId/syllabus`):** Hierarchical view of syllabus units and concept topics with reordering.
4. **Topic Detail Drawer / View (`/learn/topics/:topicId`):** Atomic pedagogical concept details, 5-state mastery switcher, confidence ratings, and mastery audit history.
5. **Academic Navigation:** Seamless routing in desktop sidebar, mobile bottom navigation, and search dialog.

### Explicit Scope Boundaries:
- **Included:** Academic Profile setup, Subject CRUD, Syllabus Unit CRUD, Topic CRUD, Safe Reordering, Confidence Rating (0–5), Tri-Gate Mastery Progression & Evidence Modal, Auditable History Timeline, Topic Focus Timer linkage, and Topic Note linkage.
- **Excluded:** Attendance tracking (deferred to v0.7.1), Past Year Questions / PYQ banks (deferred to v0.7.2), Spaced Repetition algorithms (deferred to v0.7.3), Community / cloud sharing.
- **Zero Duplication:** Reuses canonical `NoteRecord` and `FocusSession` without creating parallel note or timer tables. Reuses existing design tokens and UI components.

---

## 2. User Journeys & Workflow Specifications

### Journey 1: First-Time Academic Onboarding
```mermaid
flowchart TD
    A["User navigates to /learn"] --> B{"Academic Profile exists?"}
    B -- No --> C["Display Calm Onboarding Banner"]
    C --> D["Click 'Set Up Academic Profile'"]
    D --> E["Open Profile Setup Dialog"]
    E --> F["Enter Institution, Degree, Current/Total Semesters"]
    F --> G["Select Grading Scale (gpa_4, gpa_10, percentage, letter)"]
    G --> H["Enter Target Grade or Target GPA"]
    H --> I["Save Profile via repos.academic.saveProfile"]
    I --> J["Render Academic Overview with Empty Subjects State"]
    B -- Yes --> K["Render Academic Overview with Active Subjects"]
```

### Journey 2: Enrolling a New Subject & Configuring Syllabus
1. From `/learn`, user clicks **"Add Subject"**.
2. Dialog prompts for:
   - Name (e.g. "Distributed Systems")
   - Course Code (optional, e.g. "CS451")
   - Credits (default: 3, range: 0–60)
   - Semester (pre-filled with current semester)
   - Color accent (preset hex color picker)
3. Upon submit, subject card appears in the grid with `active` status and 0% syllabus progress.
4. User clicks the subject card to enter `/learn/subjects/:subjectId`.
5. User adds **Unit 1**: "Consensus & Replication" (unitNumber auto-assigned: 1).
6. Under Unit 1, user adds **Topic 1**: "Raft Consensus Algorithm", difficulty: `hard`, estimated study time: `60m`.

### Journey 3: Studying, Focus, and Pedagogical Mastery
1. Student selects topic "Raft Consensus Algorithm".
2. **Start Studying:** Clicks **"Start Focus"** on topic row $\rightarrow$ triggers ALP focus timer pre-populated with `subjectId` and `topicId`.
3. **Take Notes:** Clicks **"Add Note"** $\rightarrow$ creates a `stickyNote` or `quickNote` pre-linked to `subjectId` and `topicId`.
4. **Self-Assessment:** Sets confidence from 0 to 3 $\rightarrow$ topic transitions to `learning`, then `practicing`.
5. **Demonstrating Mastery:**
   - Confidence set to 4 (or 5).
   - Mastery transition button unlocks $\rightarrow$ opens `MasteryEvidenceDialog`.
   - Student selects **Quiz Score** (e.g., 92%) or **Active Recall Attestation** (confirms memory recall and independent problem solving with study notes).
   - Saves mastery $\rightarrow$ topic transitions to `mastered`, timestamp set, celebration micro-interaction, progress bars update.
6. **Honest Regression (Anti-Vanity):**
   - Weeks later, student reviews Raft, feels rusty, lowers confidence to 3.
   - System regresses state to `revision`, resets `completedAt = null`, **preserves past quiz score**, and appends regression to `masteryHistory`.

---

## 3. Screen Hierarchy & Wireframe Layouts

### 3.1 Academic Overview (`/learn`)
```
+---------------------------------------------------------------------------------+
| Workspace / Learn                                      [Search] [+ Add Subject] |
+---------------------------------------------------------------------------------+
| +-- Academic Profile Banner --------------------------------------------------+ |
| | Stanford University · B.S. Computer Science                                 | |
| | Semester 3 of 8 · Scale: 4.0 GPA · Target GPA: 3.85                         | |
| | [Progress: 18 / 120 Credits Completed]                  [Edit Profile Icon] | |
| +-----------------------------------------------------------------------------+ |
|                                                                                 |
| Active Subjects (Semester 3)                           [Filter: All Semesters v]|
| +------------------------+ +------------------------+ +-----------------------+ |
| | [Blue Bar] CS240       | | [Green Bar] CS161      | | [Purple Bar] MATH113  | |
| | Advanced OS            | | Algorithms             | | Linear Algebra        | |
| | 4 Credits · 12 Topics  | | 4 Credits · 18 Topics  | | 3 Credits · 10 Topics | |
| | Mastery: 65% [====--]  | | Mastery: 40% [===---]  | | Mastery: 80% [=====-] | |
| +------------------------+ +------------------------+ +-----------------------+ |
+---------------------------------------------------------------------------------+
```

### 3.2 Subject Workspace (`/learn/subjects/:subjectId`)
```
+---------------------------------------------------------------------------------+
| Workspace / Learn / CS240 Advanced OS                    [+ Add Unit] [Options] |
+---------------------------------------------------------------------------------+
| +-- Subject Hero Header ------------------------------------------------------+ |
| | CS240 · Advanced Operating Systems                           Status: Active | |
| | 4 Credits · Semester 3 · Color: #3B82F6                                     | |
| | Overall Mastery: 65% (8/12 Topics) · 14.5 Hours Studied                     | |
| +-----------------------------------------------------------------------------+ |
|                                                                                 |
| [Syllabus (12)]   [Study Notes (5)]   [Focus Sessions (8)]                      |
|                                                                                 |
| v Unit 1: Memory Virtualization (Weightage: 25%)                   [+ Add Topic]|
|   ============================================================================= |
|   ::  1. Page Tables & TLBs        [Medium] [45m] [****-] [Mastered]   [...]    |
|   ::  2. Multi-level Paging        [Hard]   [60m] [***--] [Practicing] [...]    |
|   ::  3. Inverted Page Tables      [Medium] [30m] [*----] [Learning]   [...]    |
|                                                                                 |
| > Unit 2: Concurrency & Locks (Weightage: 30%) - 4 Topics                       |
| > Unit 3: File Systems & Crash Recovery (Weightage: 45%) - 5 Topics             |
+---------------------------------------------------------------------------------+
```

### 3.3 Topic Detail Slide-over / Drawer
```
+---------------------------------------------------------+
| Topic Details                                       [X] |
+---------------------------------------------------------+
| CS240 > Unit 1 > Multi-level Paging                     |
|                                                         |
| Estimated Study Time: 60 minutes                        |
| Difficulty: [ Medium v ]                                |
| Target Date: [ 2026-11-25 ]                             |
|                                                         |
| --- Mastery Progression (Anti-Vanity) ----------------- |
| State: [ Practicing v ]                                 |
| Confidence: [ * ] [ * ] [ * ] [ - ] [ - ] (3 / 5)       |
|                                                         |
| [ Complete Mastery (Requires Confidence >= 4) ]         |
|                                                         |
| --- Study Actions ------------------------------------- |
| [ > Start 25m Focus ]   [ + Add Study Note ]            |
|                                                         |
| --- Mastery Audit History ----------------------------- |
| * 2026-11-18 10:30: Regressed to Revision               |
|   Reason: Confidence dropped to 3                       |
|   Prior Evidence: Quiz Score (92%)                      |
| * 2026-11-10 14:15: Achieved Mastery                    |
|   Evidence: Quiz Score (92%) on Unit 1 Diagnostic       |
+---------------------------------------------------------+
```

---

## 4. Academic State Management & Data Flow

```mermaid
sequenceDiagram
    participant UI as Learn Pages (React)
    participant Store as Academic Context / Hook
    participant Repos as AcademicRepository (academicDexie.ts)
    participant DB as Dexie v9 (IndexedDB)

    UI->>Store: useAcademicData()
    Store->>Repos: getProfile(), listSubjects()
    Repos->>DB: db.academicProfiles.first(), db.subjects.toArray()
    DB-->>Repos: Profile & Subject records
    Repos-->>Store: Parsed domain entities
    Store-->>UI: Reactive state { profile, subjects, loading }

    Note over UI,Store: User updates confidence or completes mastery
    UI->>Store: setTopicMastery(topicId, input)
    Store->>Repos: repos.academic.setTopicMastery(topicId, input)
    Repos->>Repos: Validate Tri-Gate & Invariants
    Repos->>DB: db.syllabusTopics.put(candidate)
    DB-->>Repos: Success
    Repos-->>Store: Updated SyllabusTopic
    Store-->>UI: Optimistic render + toast notification
```

### Data Contract Wiring:
1. **Extend `AppData` in `src/app/types.ts`:**
   ```typescript
   export interface AppData {
     // ... existing fields ...
     academicProfile: AcademicProfile | null;
     subjects: Subject[];
     refreshAcademic(): Promise<void>;
     createSubject(input: SubjectInput): Promise<Subject>;
     updateSubject(id: string, patch: SubjectUpdate): Promise<Subject>;
     deleteSubject(id: string): Promise<void>;
     saveAcademicProfile(input: AcademicProfileInput): Promise<AcademicProfile>;
   }
   ```
2. **Dedicated Hierarchy Hook `useSubjectHierarchy(subjectId)`:**
   Dedicated lightweight hook for the Subject Workspace to load units, topics, and study artifacts without cluttering global `AppData`:
   ```typescript
   export function useSubjectHierarchy(subjectId: string) {
     // loads subject, units, topics via repos.academic.getSubjectHierarchy(subjectId)
     // filters data.notes and data.completedFocus by subjectId
   }
   ```

---

## 5. Mastery Interaction & Anti-Vanity Modals

### The `MasteryEvidenceModal` Component
- Triggered when user attempts to move topic to `mastered`.
- **Validation Pre-condition:** Current topic state must be `practicing` or `revision`, and confidence must be $\ge 4$. If confidence is $< 4$, the modal displays a helpful prompt explaining the confidence threshold.
- **Tab 1: Quantitative Quiz Score**
  - Numeric score input (minimum: 80%, maximum: 100%).
  - Optional quiz summary text (e.g. "Scored 92% on Midterm Review Quiz").
- **Tab 2: Active Recall Attestation**
  - Checkbox 1: *"I can explain this concept and recall core definitions from memory without notes."* (mandatory `true`).
  - Checkbox 2: *"I can solve problems or write implementations independently without reference material."* (mandatory `true`).
  - Attestation notes / self-reflection textarea.
- **Confirmation:** Emits validated `MasteryEvidence` union to `repos.academic.setTopicMastery`.

---

## 6. Study Artifacts Integration (Notes & Focus Domain Reuse)

### 6.1 Notes Domain Integration
- **Zero Parallel Tables:** Subject and topic notes are stored in `db.notes`.
- **Filtering:**
  ```typescript
  const subjectNotes = data.notes.filter((n) => n.subjectId === subjectId);
  const topicNotes = subjectNotes.filter((n) => n.topicId === topicId);
  ```
- **Creation from Subject / Topic View:**
  - Invokes `data.createNote({ type: 'quickNote', title, content, subjectId, topicId })`.
  - Created note appears immediately on the topic's notes shelf and in the global Notes Library.

### 6.2 Focus Domain Integration
- **Starting a Topic Focus Session:**
  - `startFocus(durationMinutes, linkedTaskId, subjectId, topicId)`.
  - Active session displays subject color pill and topic title on the Today dashboard and Focus widget.
- **Aggregating Subject Study Hours:**
  - Computed live from `data.completedFocus.filter(s => s.subjectId === subjectId)`.
  - Formula: $\text{Study Hours} = \sum (\text{durationMs} - \text{pausedTotalMs}) / 3,600,000$.

---

## 7. Responsive Behavior & Design Tokens

### Breakpoint Matrix

| Viewport | Layout Mode | Navigation | Topic Detail |
|---|---|---|---|
| **Desktop** ($\ge 1024\text{px}$) | 3-column subject grid; sidebar units | Desktop sidebar rail with `Learn` link | Slide-over side drawer ($420\text{px}$ width) |
| **Tablet** ($768\text{px} - 1023\text{px}$) | 2-column subject grid; full-width units | Topbar menu drawer | Modal dialog ($560\text{px}$ width) |
| **Mobile** ($< 768\text{px}$) | 1-column cards; accordion stack | Mobile bottom nav (`Discover` $\rightarrow$ `Learn`) | Bottom sheet ($100\%$ width, rounded top) |

### Design Tokens Used:
- Surfaces: `var(--surface)`, `var(--surface-raised)`, `var(--surface-sunken)`
- Text: `var(--text-primary)`, `var(--text-secondary)`, `var(--text-muted)`
- Borders: `var(--border-subtle)`, `var(--border-strong)`
- Semantic Colors: `var(--accent)`, `var(--success)` for Mastered badges, `var(--warning)` for Revision badges
- Subject Color Accents: 12 accessible curated palette swatches with automatic light/dark contrast verification.

---

## 8. Accessibility & Semantics

- **Keyboard Traps Eliminated:** All modal dialogs and slide-over drawers use focus trapping with Esc key dismissal.
- **Accessible Names:**
  - Action buttons: `aria-label="Add syllabus unit to CS240"`, `aria-label="Mark Raft Consensus as mastered"`.
  - Color pickers: `aria-label="Select blue accent for subject"`.
  - Confidence stars: `aria-label="Set confidence to 4 out of 5 stars"`.
- **Screen Reader Announcements:** Dynamic state changes announced via live region (`aria-live="polite"`): *"Topic Raft Consensus achieved Mastered state."*
- **Headings Structure:** Semantic `h1` (Subject title), `h2` (Units), `h3` (Topics), preserving strict heading order without skipping levels.

---

## 9. Implementation Steps & Work Plan (Slice 2)

```
Step 1: Routing & AppShell Wiring
  - Update src/data/modules.ts: set learn.implemented = true.
  - Update src/app/layouts/AppShell.tsx: register lazy routes for /learn, /learn/subjects/:subjectId, etc.
  - Update src/data/modules.ts: add Learn to DESKTOP_NAV.

Step 2: AppData & State Wiring
  - Update src/app/types.ts with academic state and refresh methods.
  - Update src/app/App.tsx with academic loading, state hooks, and action dispatchers.

Step 3: Component Development (src/modules/learn/)
  - ProfileSetupDialog.tsx
  - AcademicOverview.tsx
  - SubjectWorkspace.tsx
  - SyllabusUnitAccordion.tsx
  - TopicRow.tsx
  - TopicDetailDrawer.tsx
  - MasteryEvidenceModal.tsx
  - MasteryHistoryTimeline.tsx

Step 4: Verification & Automated Tests
  - Unit tests: Component unit tests in src/tests/learn-workspace.test.ts.
  - Playwright E2E: tests/e2e/learn-workspace.spec.ts covering desktop and mobile workflows.
```

---

## 10. Playwright E2E Test Specifications for Slice 2

### Suite 1: Academic Profile & Subject Lifecycle (`tests/e2e/learn-workspace.spec.ts`)
1. **Onboarding:** Visit `/learn` on clean database $\rightarrow$ verify onboarding banner $\rightarrow$ complete profile setup $\rightarrow$ verify profile summary renders.
2. **Subject Creation:** Create subject "Algorithms" (code: "CS161", 4 credits, color: `#10B981`) $\rightarrow$ verify card appears on overview.
3. **Subject Edit & Delete:** Edit credits to 5 $\rightarrow$ verify update $\rightarrow$ delete subject $\rightarrow$ confirm confirmation prompt and clean deletion.

### Suite 2: Syllabus & Anti-Vanity Mastery Progression
1. **Syllabus Construction:** Add Unit 1 "Divide and Conquer" $\rightarrow$ Add Topic 1 "Merge Sort" (45m, medium).
2. **Illegal Mastery Blocked:** Attempt to master from `not_started` $\rightarrow$ verify action disabled or gate error surfaced.
3. **Valid Mastery Transition:** Rate confidence 4 $\rightarrow$ open mastery modal $\rightarrow$ submit 90% quiz evidence $\rightarrow$ verify badge updates to "Mastered".
4. **Confidence Regression:** Lower confidence to 2 $\rightarrow$ verify state regresses to "Revision" $\rightarrow$ open Topic Detail $\rightarrow$ verify past quiz evidence is displayed in audit history.

### Suite 3: Cross-Domain Integration (Notes & Focus)
1. **Topic Focus:** Click "Start Focus" on topic $\rightarrow$ verify timer starts with topic label $\rightarrow$ complete session $\rightarrow$ verify session appears in Subject Workspace focus history.
2. **Topic Note:** Click "Add Note" on topic $\rightarrow$ create sticky note $\rightarrow$ verify note appears on topic and in global Notes Library.

---

## 11. Acceptance Criteria Checklist (Definition of Done for Slice 2)

- [ ] `/learn` route is accessible from Desktop navigation rail and Mobile Discover.
- [ ] Academic profile creation, editing, and scale selection work without validation errors.
- [ ] Subject creation, color assignment, and credit aggregation function cleanly.
- [ ] Syllabus units and topics support full CRUD and safe reordering.
- [ ] Anti-vanity tri-gate progression is strictly enforced in the UI.
- [ ] Confidence regression to revision preserves past mastery evidence and logs to history.
- [ ] Notes and Focus integration reuses canonical domains with zero duplication.
- [ ] All UI states adhere to refined minimalism and ALP design tokens.
- [ ] All verification commands pass: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.
