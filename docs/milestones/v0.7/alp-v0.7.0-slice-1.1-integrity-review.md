# ALP v0.7.0 — Slice 1.1: Final Academic Foundation Integrity Review Report

**Date:** 2026-11-18  
**Repository Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation` (base: `origin/main` at `cce7ef2`)  
**Product Owner:** Leo  
**Status:** Verification Complete — Ready for Product Owner Review Prior to Slice 2  

---

## 1. Executive Summary

Following the completion of Academic Slice 1, the Product Owner commissioned **Slice 1.1: Final Academic Foundation Integrity Review** to audit and harden the academic foundation before beginning Slice 2.

This review focused on three core engineering issues, resolved an edge-case race condition in dashboard widget state synchronization, confirmed zero user data loss across all hierarchical deletion operations, and verified all pedagogical invariants.

### Key Outcomes:
- **Issue 1 (Letter Grading):** Resolved the false assumption of a universal 4.0 numeric scale for letter grading. Introduced type-safe `LetterGradeSchema` and standard global notation constants (`A+` to `F`, Asian `O`/`S`, UK degree classifications `1st`, `2:1`, Australian honours `HD`, `D`). Eliminated artificial GPA ceilings for letter scales without requiring Dexie schema migrations.
- **Issue 2 (Hierarchical Deletion Semantics):** Audited and verified all four deletion methods (`deleteTopic`, `deleteUnit`, `deleteSubject`, `deleteProfile`). Proved that deleting topics or units strictly preserves subject associations on Notes and FocusSessions, and deleting subjects or profiles disassociates academic foreign keys while 100% preserving user study artifacts and focus history. Discovered and fixed an omission in `repos.notes.create` where `topicId` was not propagated to note records.
- **Issue 3 (Mastery Evidence History):** Corrected the schema refinement that previously wiped `masteryEvidence` upon confidence regression. Implemented `MasteryHistoryEntrySchema`—an append-only audit log tracking achievements, regressions, confidence changes, evidence snapshots, timestamps, and transition reasons. Mastery transitions are now fully explicit, auditable, and reversible.
- **Widget State Synchronization:** Diagnosed and eliminated a race condition in `StickyNoteWidget` where asynchronous color updates could overwrite in-flight title edits with stale state.
- **Verification:**
  - `npm run lint`: **0 errors**, 10 baseline warnings.
  - `npm run typecheck`: **0 errors** (clean pass).
  - `npm test`: **281 / 281 passed** across 18 test files (up from 277).
  - `npm run build`: **Clean production build** in 970ms.
  - `npm run test:e2e`: **202 / 202 passed** (100% pass rate across desktop and mobile-chromium viewports).

---

## 2. Issue 1 Resolution: Type-Safe Letter Grading & Scale Ceilings

### 2.1 The Problem
In Slice 1, `getGradingScaleMaxGpa('letter')` returned `4.0`, and `isTargetGpaValidForScale` asserted `targetGpa <= 4.0` for all letter scales. This assumed a US-centric 4.0 conversion and lacked a first-class representation for letter-grade targets (e.g. `'A'`, `'A+'`, `'1st'`). International institutions utilize varying grading paradigms:
- UK / Commonwealth: Degree honours classifications (`1st`, `2:1`, `2:2`, `3rd`).
- Asian / Indian universities: Performance grade letters (`O` for Outstanding, `S` for Satisfactory, `A+`, `A`).
- Australian universities: Division honours (`HD`, `D`, `CR`, `P`).
- Alternate GPA conversions: 4.3 (Columbia/Cornell), 5.0 (MIT), or 7.0 scales.

### 2.2 The Solution
1. **Type-Safe Letter Grade Schema:**
   Defined `LetterGradeSchema` validated against standard alphanumeric notation (`/^[A-Za-z0-9+:\- ]+$/`) with maximum length 10, alongside a shared constant `STANDARD_LETTER_GRADES` for UI pickers:
   ```typescript
   export const LetterGradeSchema = z.string().trim().min(1).max(10).regex(
     /^[A-Za-z0-9+:\- ]+$/,
     'Target grade must be a valid grade notation (e.g. A+, A, A-, B, 1st, 2:1, HD)',
   );
   ```
2. **Ceiling Independence:**
   `getGradingScaleMaxGpa('letter')` now returns `null`. `isTargetGpaValidForScale` enforces scale bounds strictly for numeric scales (`gpa_4: 4.0`, `gpa_10: 10.0`, `percentage: 100.0`), while permitting letter scales to carry optional institutional GPA values without an arbitrary 4.0 ceiling.
3. **Target Grade Mutual Exclusivity:**
   `AcademicProfileSchema` and `AcademicProfileInputSchema` include `targetGrade: LetterGradeSchema.nullable().default(null)` with a cross-field refinement enforcing that `targetGrade` can only be populated when `gradingScale === 'letter'`.
4. **Zero Migration Impact:**
   `targetGrade` is an unindexed property in the `academicProfiles` Dexie store. Zod parses missing values as `null` by default, guaranteeing 100% backward compatibility with Slice 1 data and existing backups.

---

## 3. Issue 2 Resolution: Hierarchical Deletion Semantics & Zero Data Loss

### 3.1 Contract Audit & Invariants

| Operation | Deletion Scope | Notes Impact | FocusSessions Impact | Subject Preservation |
|---|---|---|---|---|
| `deleteTopic(topicId)` | Topic record only; sibling positions re-indexed | `topicId = null` | `topicId = null` | **Preserved:** `note.subjectId` remains untouched |
| `deleteUnit(unitId)` | Unit & child topics; sibling unit numbers re-indexed | `topicId = null` for all child topics | `topicId = null` for all child topics | **Preserved:** `note.subjectId` remains untouched |
| `deleteSubject(subjectId)` | Subject, child units, child topics | `subjectId = null`, `topicId = null` | `subjectId = null`, `topicId = null` | Disassociated; **note records never deleted** |
| `deleteProfile(profileId)` | Profile & all subjects, units, topics under profile | `subjectId = null`, `topicId = null` for all subjects | `subjectId = null`, `topicId = null` for all subjects | Disassociated; **all user notes & focus history 100% preserved** |

### 3.2 Bug Discovery & Remediation in `repos.notes.create`
During regression test implementation, a hidden defect was discovered in `src/data/repositories/dexie.ts`:
- In `repos.notes.create`, candidate objects constructed for `quickNote`, `stickyNote`, and `checklist` included `subjectId: validated.subjectId ?? null` but omitted `topicId: validated.topicId ?? null`.
- Because `NoteRecordSchema` defaults missing `topicId` to `null`, notes created with an explicit `topicId` were silently initialized with `topicId: null`.
- **Remediation:** Added `topicId: validated.topicId ?? null` to all note candidate branches in `src/data/repositories/dexie.ts`. Verified with targeted unit tests.

### 3.3 Transactional Optimization
In `deleteUnit`, `deleteSubject`, and `deleteProfile`, replaced table full-scans (`filter(...)`) with indexed compound queries:
- Notes disassociation uses `db.notes.where('topicId').anyOf(topicIds)`.
- Multi-query results are deduplicated via an in-memory `Map<string, NoteRecord>` before issuing a single atomic `bulkPut`.
- All operations remain wrapped inside explicit Dexie transactions covering `[academicProfiles, subjects, syllabusUnits, syllabusTopics, notes, focusSessions]`.

---

## 4. Issue 3 Resolution: Auditable Mastery Evidence & Non-Destructive Progression

### 4.1 The Flaw in Previous Logic
In Slice 1, `SyllabusTopicSchema` contained the following refinement:
```typescript
.refine((t) => (t.masteryState === 'mastered') === (t.masteryEvidence !== null))
```
This bi-directional equivalence forced `masteryEvidence` to be `null` whenever a topic was not in `mastered` state. Consequently, if a student lowered their self-assessed confidence below 4 (causing the topic to regress to `revision`), their recorded mastery evidence (quiz scores or active-recall attestations) was permanently wiped from the database.

### 4.2 Reversible, Auditable Architecture
1. **Mastery History Schema (`MasteryHistoryEntrySchema`):**
   ```typescript
   export const MasteryHistoryEntrySchema = z.object({
     id: z.string().trim().min(1, 'History entry ID is required'),
     transition: z.enum(['achieved', 'regressed']),
     fromState: TopicMasteryStateSchema,
     toState: TopicMasteryStateSchema,
     confidence: z.number().int().min(0).max(5),
     evidence: MasteryEvidenceSchema.nullable().default(null),
     timestamp: z.number().int().nonnegative(),
     reason: z.string().trim().max(500).optional(),
   });
   ```
2. **Refined Invariants on `SyllabusTopicSchema`:**
   - Mastered topics require `completedAt !== null`, `masteryEvidence !== null`, and `confidence >= 4`.
   - Unmastered topics cannot have `completedAt` timestamp (`completedAt === null`).
   - `not_started` topics cannot have `masteryEvidence`.
   - Topics in `learning`, `practicing`, or `revision` **can retain historical mastery evidence** from previous mastery cycles.
3. **Repository Progression & Regression Semantics:**
   - **Confidence Regression (`updateTopic`):** When confidence drops below 4 on a mastered topic, `masteryState` becomes `'revision'` and `completedAt` is set to `null`, but `masteryEvidence` is **strictly preserved**. A history entry (`transition: 'regressed'`) is appended to `masteryHistory`.
   - **Achievement (`setTopicMastery`):** Gate 1 (progression from practicing/revision), Gate 2 (confidence >= 4), and Gate 3 (explicit evidence) are enforced. Upon achievement, `masteryEvidence` is updated and a history entry (`transition: 'achieved'`) is appended.
   - **Re-Mastery / Explicit Transitions:** When a topic in `revision` re-achieves mastery with new evidence (e.g. Attestation following an earlier quiz), both the initial achievement, the regression, and the re-mastery evidence snapshots are preserved in sequence in `masteryHistory`. Historical evidence is never silently overwritten.

---

## 5. Specialist Triad Integrity Review

### 5.1 System Architect Review
- **Transaction Boundaries:** Verified that all four deletion methods (`deleteTopic`, `deleteUnit`, `deleteSubject`, `deleteProfile`) execute within single atomic `db.transaction('rw', [...stores], ...)` scopes. In the event of an IndexedDB failure midway through cascade or disassociation, Dexie automatically rolls back all table mutations, preventing dangling references or orphaned child units/topics.
- **Index Alignment:** All foreign-key queries (`profileId` on subjects, `subjectId` on units/topics/notes/sessions, `topicId` on notes/sessions) match existing Dexie v9 compound indexes. Replaced unindexed table scans with `where('topicId').anyOf(topicIds)`.
- **Concurrency & State Safety:** Fixed the `StickyNoteWidget` state synchronization race condition where concurrent color updates from Dexie wiped in-flight title typing. By comparing incoming prop values against `prevProp*Ref` rather than volatile local synchronization refs, external updates no longer clobber active user input.

### 5.2 Product & UX Architect Review
- **Global Academic Usability:** Eliminating the universal 4.0 numeric cap allows students in percentage-based, 10-point GPA, letter-grade, and honors-classification systems to set accurate targets without artificial validation failures.
- **Pedagogical Anti-Vanity Integrity:** Lowering confidence reflects honest self-assessment during review. By preserving historical quiz and attestation evidence, students are not punished for acknowledging doubts. The history audit trail demonstrates genuine learning curves over time.
- **Calm, Distraction-Free Defaults:** The data model accommodates complete auditability in `masteryHistory` without requiring complex UI clutter in Slice 2.

### 5.3 Independent Critic Review
- **Zero User Data Loss:** Proved via isolated regression tests that neither subject deletion nor academic profile deletion deletes user-created Notes or FocusSessions. All study artifacts remain intact with `subjectId: null` and `topicId: null`.
- **Referential Consistency:** Proved that child topic creation strictly validates unit existence and ensures that `topic.subjectId === parentUnit.subjectId`. Cross-unit moves (`moveTopic`) automatically update `topic.subjectId` to match the target unit's parent subject.
- **Test Integrity:** Confirmed that no tests were weakened or deleted. Four dedicated regression tests were added to test each deletion tier independently.

---

## 6. Verification & Test Execution Results

All commands were executed in `/home/Leo/Documents/project/alp-v0.7-academic-foundation` on branch `feature/v0.7-academic-foundation`.

### 6.1 ESLint
```bash
npm run lint
```
**Result:** 0 errors, 10 baseline warnings (pre-existing in App.tsx, WorkspacePages, CalendarPage, Dashboard).

### 6.2 TypeScript Compilation
```bash
npm run typecheck
```
**Result:** Passed with 0 errors.

### 6.3 Vitest Unit & Integration Suite
```bash
npm test
```
**Result:** **281 / 281 passed** across 18 test files (Duration: 1.10s).
- `src/tests/academic-domain.test.ts`: **24 / 24 passed** (added 4 new regression tests).
- `src/tests/notes-domain.test.ts`: 13 / 13 passed.
- `src/tests/layout-engine.test.ts`: 72 / 72 passed.
- `src/tests/habit-foundation.test.ts`: 21 / 21 passed.
- `src/tests/project-foundation.test.ts`: 16 / 16 passed.
- `src/tests/planning.test.ts`: 16 / 16 passed.
- `src/tests/calendar.test.ts`: 13 / 13 passed.
- `src/tests/personal-events.test.ts`: 13 / 13 passed.
- `src/tests/reliability.test.ts`: 8 / 8 passed.
- `src/tests/dashboard-metrics.test.ts`: 13 / 13 passed.
- `src/tests/customization.test.ts`: 12 / 12 passed.
- `src/tests/unified-canvas.test.ts`: 11 / 11 passed.
- `src/tests/calendar-adapter.test.ts`: 7 / 7 passed.
- `src/tests/search.test.ts`: 6 / 6 passed.
- `src/tests/layoutPersistence.test.ts`: 4 / 4 passed.
- `src/tests/timer.test.ts`: 3 / 3 passed.
- `src/tests/data.test.ts`: 7 / 7 passed.
- `src/tests/useWidgetResize.test.ts`: 22 / 22 passed.

### 6.4 Production Build
```bash
npm run build
```
**Result:** Succeeded in 970ms. Output bundles created in `dist/`.

### 6.5 Playwright Browser E2E Suite
```bash
npm run test:e2e
```
**Result:** **202 / 202 passed** (Duration: 2.1m using 8 workers across Chromium desktop and mobile viewports).

---

## 7. Modified & Created Files Summary

### Modified Files:
- `src/data/schemas/academic.ts`:
  - Added `LetterGradeSchema` and `STANDARD_LETTER_GRADES`.
  - Updated `getGradingScaleMaxGpa` and `isTargetGpaValidForScale` for letter grading.
  - Added `targetGrade` to `AcademicProfileSchema`, `AcademicProfileInputSchema`, and `AcademicProfileUpdateSchema`.
  - Added `MasteryHistoryEntrySchema` and `masteryHistory` array to `SyllabusTopicSchema`.
  - Refined invariants to preserve mastery evidence on unmastered topics in practicing/revision.
- `src/data/repositories/academicDexie.ts`:
  - Propagated `targetGrade` in `saveProfile`.
  - Updated `deleteUnit`, `deleteSubject`, and `deleteProfile` with indexed disassociation and topic-id tracking.
  - Updated `updateTopic` and `setTopicMastery` to preserve historical `masteryEvidence` and append `MasteryHistoryEntry` records upon achievement and regression.
- `src/data/repositories/dexie.ts`:
  - Fixed `repos.notes.create` to copy `topicId` into candidate records for quickNote, stickyNote, and checklist.
- `src/modules/dashboard/notes/StickyNoteWidget.tsx`:
  - Resolved race condition by tracking previous prop values with `prevProp*Ref`.
- `src/tests/academic-domain.test.ts`:
  - Updated test assertions for letter grading and targetGrade exclusivity.
  - Updated tri-gate schema tests to reflect preserved historical evidence.
  - Added 4 dedicated regression tests for `deleteTopic`, `deleteUnit`, `deleteSubject`, and `deleteProfile`.

---

## 8. Final Git Status

```
## feature/v0.7-academic-foundation...origin/main
 M src/data/db.ts
 M src/data/repositories/academicDexie.ts
 M src/data/repositories/dexie.ts
 M src/data/repositories/types.ts
 M src/data/schemas/academic.ts
 M src/data/schemas/backup.ts
 M src/data/schemas/dateKey.ts
 M src/data/schemas/index.ts
 M src/features/local-storage/BackupPanel.tsx
 M src/modules/dashboard/notes/StickyNoteWidget.tsx
 M src/tests/academic-domain.test.ts
 M src/tests/habit-foundation.test.ts
 M src/tests/layout-engine.test.ts
 M src/tests/notes-domain.test.ts
 M src/tests/personal-events.test.ts
 M src/tests/planning.test.ts
 M src/tests/project-foundation.test.ts
 M src/tests/reliability.test.ts
 M src/utils/timer.ts
?? alp-v0.7.0-slice-1-academic-foundation-report.md
?? alp-v0.7.0-slice-1.1-integrity-review.md
```

**Boundaries Adhered To:**
- All work strictly confined to `/home/Leo/Documents/project/alp-v0.7-academic-foundation` on branch `feature/v0.7-academic-foundation`.
- No commits, pushes, merges, or modifications to `main`.
- Other worktrees (`alp`, `alp-v0.5-workspace`, `alp-v0.6-engineering`, etc.) and `.cursor/` configurations were preserved untouched.
- Slice 2 functionality (UI components, `/learn` screen routes) was not started.

---

## 9. Conclusion & Readiness for Slice 2

The Academic Foundation (Slice 1 & 1.1) is robust, fully tested, and architecturally verified:
- Zero data loss is guaranteed across all deletion tiers.
- Mastery progressions and regressions are fully auditable, reversible, and non-destructive.
- Letter-grade and global GPA systems are supported cleanly.
- The foundation provides a stable baseline for Slice 2 (Academic Data Wiring & Read-Only Course Hub).

**Awaiting Product Owner review and authorization before beginning Slice 2.**
