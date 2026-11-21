# ALP — UX Simplification, Navigation Reliability & Universal Experience
## Consolidated Fault Register & Implementation Architecture

**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Base Commit:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  
**Date:** 2026-11-19  
**Status:** Approved for Implementation (Gate 1 Complete)

---

## 1. Executive Summary & Specialist Consensus

The Chief Engineering Orchestrator, in coordination with the three persistent specialist agents (**Product & UX Architect** `dc48ae79`, **System Architect** `1acf2627`, and **Independent Critic** `2b090672`), has completed Stage 1 of the Product Improvement Initiative.

### Core Architecture Commitments
1. **Zero Database Version Increment:** Dexie schema remains strictly at **Version 11**. Zero new tables, zero index migrations, and zero backup payload schema churn.
2. **Zero Core Test Weakening or Deletions:** All existing unit tests (358 tests) and E2E Playwright tests (232 tests) must remain 100% green. Accessible names for all form fields, calendar filters, and navigation links remain intact.
3. **No Extra Click on Primary Actions:** `QuickAddDialog` retains immediate access to Title, Due Date, and Project. Form progressive disclosure is applied strictly to secondary and optional metadata.
4. **Standard Navigation State:** Context preservation (`returnTo`) uses standard React Router URL query parameters and location state—zero global side effects or storage hacks.

---

## 2. Consolidated Usability Fault Register

| ID | Workstream | Severity | Defect Description | Root Cause | Architectural Remedy |
|---|---|---|---|---|---|
| **FAULT-A01** | **A: Popovers** | P1 | Theme dropdown and `<select>` controls overflow mobile viewport in device emulation. | In `tokens.css:591`, `.setting-row` flex layout with `min-width: 110px` on `<select>` and `max-width: 210px` on labels exceeds 320px viewport width. | Stack `.setting-row` vertically at $\le 480\text{px}$ (`width: 100%`). Apply `max-width: min(360px, calc(100vw - 24px))` to all floating popovers. |
| **FAULT-B01** | **B: Navigation** | P0 | Clicking topbar avatar (`AL`) instantly navigates to `/settings`, wiping calendar date, active tab, and search filters. | `AppShell.tsx:116` hardcodes `<Link to="/settings">` without state or quick menu affordance. | Introduce Avatar Quick Menu popover (Theme, Accent, Workspace Info, Settings link). Pass `returnTo` state on Settings navigation. |
| **FAULT-B02** | **B: Navigation** | P1 | Settings and Subject workspaces lack return affordance, redirecting exclusively to `/` or `/learn`. | `SubjectWorkspace.tsx:402` and `OtherPages.tsx:70` hardcode static redirect targets. | Implement `resolveReturnUrl()` and contextual "Return to [Origin]" header action in Settings and Subject Workspace. |
| **FAULT-C01** | **C: Forms** | P1 | Subject dialog presents 6 fields immediately; Assessment dialog presents 11 blocks including raw IANA timezone input. | Dialogs lack progressive disclosure, exposing all secondary configurations up-front. | Implement two-tier form architecture: Primary essential fields visible; optional fields in `<details className="alp-form-collapsible">`. Auto-detect IANA timezone via `Intl`. |
| **FAULT-D01** | **D: Notes** | P2 | Notes widgets occupy large, fixed grid cards on Today; header displays 5 unexplained icon-only buttons. | Multiple quick note widgets spawn independent cards; icon buttons lack accessible text labels. | Consolidate Today notes preview into a compact Everyday Scratchpad card with labeled actions ("Copy", "Pin", "More"). |
| **FAULT-E01** | **E: Dashboard** | P1 | 225px gradient illustration and 140px empty-state cards dominate the initial viewport on mobile. | Fixed minimum heights on `.alp-greeting-card` and `.alp-daily-empty` consume screen space without user content. | Replace greeting banner with compact header ($\le 60\text{px}$); reduce empty states to slim cards ($\le 52\text{px}$). Set card heights to adaptive. |
| **FAULT-F01** | **F: Learn** | P1 | Academic profile hero and Revision Radar cards push course subjects 700px below the fold on mobile. | Fixed desktop ordering in `AcademicOverview.tsx` places profile summary and radar cards above the syllabus grid. | Reorder mobile hierarchy: 1. Compact identity $\rightarrow$ 2. Continue Learning / Next Study CTA $\rightarrow$ 3. Course Subjects $\rightarrow$ 4. Collapsible Radar & Analytics. |
| **FAULT-G01** | **G: Calendar** | P1 | 5 category checkboxes + subject dropdown wrap into 3-4 rows on viewports $< 1200\text{px}$, cluttering the calendar view. | All category checkboxes rendered simultaneously in toolbar without responsive consolidation. | Desktop ($\ge 900\text{px}$): Render inline pill group (preserving E2E test locators). Mobile ($< 900\text{px}$): Collapse into compact Filters popover with active count badge. |
| **FAULT-H01** | **H: Settings** | P1 | 8 scattered settings sections; users confused whether "Presets" delete or modify their personal records. | Flat list of 8 sections in `OtherPages.tsx` without semantic grouping or plain-language reassurance. | Reorganize into 4 clear groups: Appearance, Home Screen, Modules, Local Data. Add explicit reassurance banner that presets never touch user data. |
| **FAULT-I01** | **I: Universal** | P2 | Learn workspace enforces university terminology ("Institution", "Degree", "Semester"), alienating professionals and independent learners. | Hardcoded academic strings in UI components. | Introduce stateless `useLearningTerms()` persona adapter (Student, Professional, Vocational, Independent) with zero Dexie schema changes. |

---

## 3. Implementation Blueprint by Workstream

### Workstream A: Responsive Dropdown & Popover Positioning
1. In `src/themes/tokens.css`:
   - Update `.setting-row` with `@media (max-width: 480px)` rule: `flex-direction: column; align-items: stretch; gap: 8px;`.
   - Update `.setting-row select` with `width: 100%; min-width: 0; box-sizing: border-box;`.
   - Add `.alp-dropdown-menu`, `.alp-popover-panel`, and `.fc-popover` viewport clamping: `max-width: min(360px, calc(100vw - 24px)); overflow-y: auto;`.

### Workstream B: Navigation Continuity & Avatar Quick Menu
1. In `src/app/layouts/AppShell.tsx`:
   - Replace `<Link to="/settings" className="topbar-avatar">` with `<button className="topbar-avatar" aria-haspopup="menu" aria-expanded={isAvatarMenuOpen} onClick={toggleAvatarMenu}>AL</button>`.
   - Render anchored `AvatarQuickMenu` popover:
     - Header: Guest Workspace (Saved locally).
     - Theme Segmented Toggle (Dark / Light / System).
     - Accent Color Dots (Blue, Violet, Teal, Amber).
     - Link to full `/settings` with `state={{ returnTo: location.pathname + location.search }}`.
     - Escape key listener, outside-click detection, and focus restoration to avatar button.
2. In `src/modules/OtherPages.tsx` (`SettingsPage`):
   - Read `location.state?.returnTo` or `searchParams.get('returnTo')`.
   - Render a prominent "← Return to [Origin]" button in the `PageHeader` whenever a return path exists.
3. In `src/modules/learn/SubjectWorkspace.tsx`:
   - Synchronize `activeTab` with `?tab=` query parameter.
   - Respect originating return path on back button.

### Workstream C: Form Simplification
1. In `src/modules/learn/SubjectDialog.tsx`:
   - Primary: Subject Name (`autofocus`), Color Tag swatches.
   - Expandable `<details className="alp-form-collapsible">`: Course Code, Semester, Credits (default: 3), Status (default: 'active').
2. In `src/modules/learn/AssessmentDialog.tsx`:
   - Primary: Assessment Title, Subject, Type, Date.
   - Timed toggle: Start Time, End Time. Auto-detect IANA timezone via `Intl.DateTimeFormat().resolvedOptions().timeZone`—remove raw text input.
   - Expandable `<details>`: Weightage %, Location, Syllabus Units/Topics coverage, Description.
3. In `src/modules/learn/StudyBlockDialog.tsx`:
   - Primary: Title, Subject, Date, Scheduling Mode (Anytime / Timed / All-Day), Planned Duration pills (25m, 45m, 60m, 90m). Auto-detect timezone.
   - Expandable `<details>`: Block Type, Connected Topic, Connected Assessment, Notes.
4. In `src/modules/learn/SyllabusUnitDialog.tsx` & `TopicDialog.tsx`:
   - Primary: Title.
   - Expandable: Unit number, weightage, difficulty, estimated minutes, target dates.

### Workstream D: Everyday Notes Redesign
1. In `src/modules/dashboard/notes/`:
   - Add clear text labels to action buttons ("Copy" with "Copied!" feedback, "Pin", "More").
   - Truncate multi-line notes on Today to 4 lines with "Show more" button.
   - Retain 350ms debounced auto-save + `onBlur` persistence in `QuickNoteWidget`.

### Workstream E: Dashboard Simplification
1. In `src/modules/dashboard/AdaptiveDashboard.tsx`:
   - Replace 225px gradient landscape card on default viewport with a sleek, compact summary bar ($\le 60\text{px}$).
   - Compact inline quick-capture input with inline date chip.
   - Reduce empty-state height from 140px to $\le 52\text{px}$.
   - Ensure widget card heights adapt smoothly to content.

### Workstream F: Mobile-First Learning Workspace
1. In `src/modules/learn/AcademicOverview.tsx`:
   - On mobile ($\le 640\text{px}$):
     - Identity bar: Single compact line (`"Computer Science · Sem 3/8"` with edit button).
     - Study CTA card: Prominently display the next upcoming exam / priority topic with "Start Focus (25m)" button.
     - Course Subjects list placed directly below the CTA.
     - Revision Radar rendered as a compact collapsible strip.
     - Macro-analytics and GPA progress placed at bottom.
2. In `src/modules/learn/SubjectWorkspace.tsx`:
   - Collapse 5-card KPI strip into a single horizontal summary strip on mobile.

### Workstream G: Calendar Simplification
1. In `src/features/calendar/CalendarPage.tsx`:
   - Desktop ($\ge 900\text{px}$): Render `<fieldset className="calendar-filters">` as a compact inline pill group, preserving accessible checkbox names (`Tasks`, `Habits`, `Personal events`, `Assessments`, `Study blocks`).
   - Mobile ($< 900\text{px}$): Collapse into `<button className="calendar-filter-btn"><Filter size={14} /> Filters ({count})</button>` opening the accessible checkbox panel.
   - Guarantee 100% compatibility with `tests/e2e/calendar.spec.ts`.

### Workstream H: Settings Reorganization
1. In `src/modules/OtherPages.tsx`:
   - Reorganize into 4 sections:
     1. **Appearance & Accessibility** (Theme, Accent, Density, Text Scale, Motion).
     2. **Home Screen & Layouts** (Preset selector with plain-language reassurance banner, Custom layouts).
     3. **Features & Modules** (Module toggles, Active/Preview status).
     4. **Account & Local Data** (Guest workspace, IndexedDB records summary, Backup/Restore).

### Workstream I: Universal Learning Architecture
1. Create `src/modules/learn/utils/learningContext.ts`:
   - Provide `useLearningTerms(persona)` supporting Student, Professional, Vocational, and Independent tracks.
   - Pure presentation mapping with **zero schema changes** to Dexie v11 tables.

---

## 4. Verification Protocol

The implementation will be verified against the strict ALP test pipeline:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

**Gate Requirements:**
- 0 TypeScript compiler errors.
- 0 ESLint warnings or errors.
- 100% unit tests passing across all 23 suites.
- Production build completes cleanly in Vite.
- All 232 Playwright E2E browser tests pass on desktop and mobile Chromium.
