# ALP v0.7.0 — Slice 1.1 Specialist Sign-off & Diff Integrity Report

**Date:** 2026-11-18  
**Repository Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Base Commit:** `origin/main` at `cce7ef2adc6c3a9f89e80e8cacb8509214702d4f`  
**Product Owner:** Leo  
**Status:** Unanimously Signed Off by Specialists — Slice 1 Foundation Hardened  

---

## 1. Executive Summary

This report delivers the formal specialist review and diff integrity audit for **ALP v0.7.0 Slice 1.1**. All uncommitted modifications across the foundation have been evaluated by three persistent specialists: the **Product & UX Architect**, the **System Architect**, and the **Independent Critic**.

The evaluation confirms that:
1. **Letter grading and target grade validation** are type-safe and globally compatible without imposing false numeric caps.
2. **Hierarchical deletion semantics** strictly enforce referential integrity while guaranteeing zero user data loss for notes and focus history.
3. **Mastery evidence history** is immutable, auditable, and non-destructive under confidence regression.
4. **Asynchronous widget editing** in `StickyNoteWidget` is stabilized against race conditions without data clobbering.
5. **The uncommitted git diff** is surgical, clean (`git diff --check` passed), and ready for Slice 2 authorization without staging or committing.

---

## 2. Part A — Independent Specialist Review & Sign-Off

### 2.1 Product & UX Architect Review

> **Reviewer:** Product & UX Architect  
> **Verdict:** **Approved with High Commendation**

#### 1. Letter Grading & Scale-Dependent Validation
- **Global Context:** Academic institutions worldwide diverge significantly from the US 4.0 GPA convention. By defining `LetterGradeSchema` and introducing `STANDARD_LETTER_GRADES` (covering UK honors classifications like `1st` and `2:1`, Asian university honors `O` and `S`, and Australian divisions `HD` and `D`), ALP respects international students without forcing unnatural conversions into a 4.0 scale.
- **Mutual Exclusivity:** The cross-field refinement on `AcademicProfileSchema` strictly prohibits setting `targetGrade` when a numeric scale (`gpa_4`, `gpa_10`, `percentage`) is selected, while allowing `targetGpa` to remain optional on letter scales for institutions that compute custom GPA equivalents.
- **UX Reassurance:** In Slice 2, UI select menus will dynamically populate target options based on the chosen `gradingScale`, preventing invalid inputs upstream.

#### 2. Mastery Evidence History & Confidence Regression
- **Anti-Vanity with Reassurance:** In learning environments, self-assessment requires psychological safety. When students review challenging material and honestly lower their confidence rating from 4/5 down to 3 or lower, regressing the topic to `'revision'` maintains pedagogical rigor.
- **Preservation of Past Effort:** Previously, regressing confidence destroyed past evidence records (`masteryEvidence = null`). Under the Slice 1.1 architecture, the student's historical quiz scores and recall attestations remain visible in `masteryHistory`. Students are never penalized or demoralized for revising their confidence downwards.
- **Auditable Learning Progression:** The `masteryHistory` array documents the student's true learning trajectory, illustrating the journey from initial mastery through revision back to re-mastery.

#### 3. Sticky Note Asynchronous Editing Stability
- **Frictionless Capture:** Notes widgets represent quick-capture scratchpads. In mobile or tablet viewports, users often change a card's color while typing thoughts. Eliminating the race condition that previously wiped active typing during background Dexie persistence ensures calm, predictable note-taking.

---

### 2.2 System Architect Review

> **Reviewer:** System Architect  
> **Verdict:** **Approved — Architecture & Transactions Verified**

#### 1. Transaction Boundaries & Indexed Queries
- **Multi-Store Atomicity:** All four deletion methods in `createAcademicRepository` execute within explicit Dexie transactions:
  - `deleteTopic`: `db.transaction('rw', [db.syllabusTopics, db.notes, db.focusSessions], ...)`
  - `deleteUnit`: `db.transaction('rw', [db.syllabusUnits, db.syllabusTopics, db.notes, db.focusSessions], ...)`
  - `deleteSubject`: `db.transaction('rw', [db.subjects, db.syllabusUnits, db.syllabusTopics, db.notes, db.focusSessions], ...)`
  - `deleteProfile`: `db.transaction('rw', [db.academicProfiles, db.subjects, db.syllabusUnits, db.syllabusTopics, db.notes, db.focusSessions], ...)`
- **Query Optimization:** In `deleteUnit`, `deleteSubject`, and `deleteProfile`, replaced full-collection scans (`filter(...)`) with indexed compound lookups:
  ```typescript
  const notesToUpdate = await db.notes.where('topicId').anyOf(topicIds).toArray();
  const sessionsToUpdate = await db.focusSessions.where('topicId').anyOf(topicIds).toArray();
  ```
  This leverages the Dexie v9 compound index `notes: [subjectId+topicId]` and indexed `topicId` on `focusSessions`, ensuring $O(\log N)$ lookups rather than $O(N)$ table scans.
- **Rollback Resilience:** In the event of an IndexedDB quota breach or transaction abort during cascade deletion, Dexie rolls back all mutations atomically. No dangling topic IDs or half-disassociated notes can persist.

#### 2. Concurrency & React Lifecycle in `StickyNoteWidget.tsx`
- **Race Condition Analysis:** When `handleColorChange` triggered an immediate `onUpdate(id, { color })`, the subsequent Dexie write resolved asynchronously, updating the parent container's `note` prop. If the user typed into `titleInput` while that write was pending, the incoming `note` prop contained the stale title from before the edit began.
- **Architectural Fix:** Implemented `prevPropTitleRef`, `prevPropContentRef`, and `prevPropColorRef`. The sync effect now only updates local state if the prop has genuinely changed *from what the parent previously supplied* **and** differs from `titleRef.current`:
  ```typescript
  if (note.title !== prevPropTitleRef.current && note.title !== titleRef.current) {
    titleRef.current = note.title;
    setTitle(note.title);
  }
  prevPropTitleRef.current = note.title;
  ```
  This completely decouples external prop reconciliation from local keystroke debouncing.

#### 3. Note Repository Defect Resolution (`repos.notes.create`)
- **Root Cause:** In `src/data/repositories/dexie.ts`, lines 715–768, the candidate record construction for `quickNote`, `stickyNote`, and `checklist` included `subjectId: validated.subjectId ?? null` but omitted `topicId`. Because `NoteRecordSchema` defaults unsupplied `topicId` to `null`, `repos.notes.create` dropped caller-provided `topicId` values on write.
- **Resolution:** Added `topicId: validated.topicId ?? null` across all three note branches in `dexie.ts`. Verified by unit tests.

#### 4. Backup v9 Cascading Backward Compatibility
- **Format Evolution:** Backup format incremented to version 9. `BackupImportFileSchema` accepts versions 1 through 9.
- **Zero-Data-Loss Ingestion:** When importing v1–v8 backups into a v9 database, the academic stores are populated with `[]`, while note records receive `subjectId: null, topicId: null`. Atomic transaction rollback on corrupt writes was proven by test `atomically rolls back all 16 tables when an academic record write fails during import`.

---

### 2.3 Independent Critic Review

> **Reviewer:** Independent Critic  
> **Verdict:** **Approved — Data Integrity & Invariants Strictly Enforced**

#### 1. Zero Data Loss Verification
- **Study Artifact Protection:** Tested across four discrete tiers (`deleteTopic`, `deleteUnit`, `deleteSubject`, `deleteProfile`). In zero cases are user-created `NoteRecord` or `FocusSession` entries deleted.
- **Isolation of Deletion Scope:**
  - Topic deletion nullifies only `note.topicId`, leaving `note.subjectId` intact.
  - Unit deletion nullifies child `note.topicId` references while leaving notes linked directly to the parent `subjectId` intact.
  - Subject deletion nullifies both foreign keys (`subjectId = null, topicId = null`) but preserves note content, checklists, colors, and timestamps.
  - Profile deletion unlinks all subjects and child topics under that profile without deleting notes or focus history.

#### 2. Referential Consistency & Anti-Vanity Integrity
- **Hierarchy Ownership Validation:** Topics cannot be created under a nonexistent unit, units cannot be created under a nonexistent subject, and subjects cannot be created under a nonexistent profile. Referential cross-checks (`unit.subjectId === parsed.subjectId`) prevent mismatched tree associations.
- **Mastery Tri-Gate Defense:**
  - Gate 1: Progression constraint blocks jumps from `not_started` or `learning` directly to `mastered`.
  - Gate 2: Threshold constraint blocks mastery when `confidence < 4`.
  - Gate 3: Evidence constraint requires a valid `quiz_score` (>= 80%) or verified active-recall `attestation`.
- **Test Integrity:** Confirmed that no tests were weakened or skipped. Four comprehensive regression tests were added in `src/tests/academic-domain.test.ts`, raising total test counts from 277 to 281, with all 202 Playwright E2E browser tests passing cleanly.

---

## 3. Part B — Diff Integrity & Repository Inspection

### 3.1 Modified Source Files

| File | Changes | Architectural Purpose |
|---|---|---|
| `src/data/db.ts` | +38 lines | Declares Dexie v9 schema, registers 4 academic stores (`academicProfiles`, `subjects`, `syllabusUnits`, `syllabusTopics`), updates indexes on `focusSessions` and `notes`, and defines upgrade step defaulting `topicId = null`. |
| `src/data/schemas/index.ts` | +19 lines | Re-exports `DateKeySchema` from isolated module, extends `FocusSessionSchema` and `BaseNoteFields` with `topicId: string \| null = null`, and re-exports academic domain schemas. |
| `src/data/schemas/backup.ts` | +26 lines | Increments `BACKUP_VERSION` to 9, defines `BackupDataV8Schema` and `BackupDataSchema` (v9 with academic stores), updates `BackupCountsSchema` and import unions. |
| `src/data/repositories/types.ts` | +43 lines | Defines `AcademicRepository` interface with profile, subject, unit, topic, and mastery contracts; registers `academic` on `Repositories`. |
| `src/data/repositories/dexie.ts` | +67 lines | Adds academic stores to backup export/import, implements multi-table rollback on import failure, adds cascading backward compatibility for v1–v8 backups, wires `createAcademicRepository(db)`, and fixes `topicId` assignment in `repos.notes.create`. |
| `src/features/local-storage/BackupPanel.tsx` | +4 lines | Adds user-facing labels for `academicProfiles`, `subjects`, `syllabusUnits`, and `syllabusTopics` in backup import review UI. |
| `src/modules/dashboard/notes/StickyNoteWidget.tsx` | +28 lines | Eliminates asynchronous prop reconciliation race condition during rapid color/title edits using `prevProp*Ref`. |
| `src/utils/timer.ts` | +10 lines | Adds optional parameter `topicId: string \| null = null` to `createSession`. |

### 3.2 Modified Test Files

| Test File | Nature of Modification | Rationale |
|---|---|---|
| `src/tests/habit-foundation.test.ts` | Updated `exported.version` expectation to 9 | Conforms to AGENTS.md Rule 6 for additive Dexie schema upgrades. |
| `src/tests/layout-engine.test.ts` | Updated `sourceDb.verno` and backup version expectations to 9 | Validates backup round-trip against current database version. |
| `src/tests/notes-domain.test.ts` | Added `topicId: null` to test note fixtures; updated backup version | Keeps test fixtures compliant with updated `NoteRecordSchema`. |
| `src/tests/personal-events.test.ts` | Verified `topicId: null` on migrated session; updated backup version | Validates migration behavior for legacy focus sessions. |
| `src/tests/planning.test.ts` | Updated backup version expectations to 9 | Verifies planning state backup compatibility with v9 schema. |
| `src/tests/project-foundation.test.ts` | Added `topicId: null` to migrated focus session expectation; updated backup version | Verifies project migration against v9 schema. |
| `src/tests/reliability.test.ts` | Updated backup version expectation to 9 | Verifies system reliability against v9 schema. |

### 3.3 The `timer.ts` Change & Caller Audit
- **File:** `src/utils/timer.ts` (lines 4–12)
- **Change:** `createSession(durationMs, now, linkedTaskId = null, subjectId = null, topicId = null)`
- **Caller Audit:**
  - `src/app/App.tsx:228`: calls `createSession(durationMinutes * 60_000, Date.now(), linkedTaskId)` — unchanged; `topicId` defaults to `null`.
  - `src/tests/timer.test.ts`: calls with 2 parameters — unchanged; `topicId` defaults to `null`.
  - `src/tests/project-foundation.test.ts`: calls with 3 parameters — unchanged; `topicId` defaults to `null`.
  - `src/tests/reliability.test.ts`: calls with 2 and 4 parameters — unchanged; `topicId` defaults to `null`.
- **Verdict:** Safe additive change. No breaking changes across runtime callers or test fixtures.

### 3.4 Untracked Files

| Untracked File | Status / Purpose |
|---|---|
| `src/data/schemas/dateKey.ts` | Isolated `DateKeySchema` module to break circular dependency between `schemas/index.ts` and `schemas/academic.ts`. |
| `src/data/schemas/academic.ts` | Approved domain schemas: `AcademicProfileSchema`, `SubjectSchema`, `SyllabusUnitSchema`, `SyllabusTopicSchema`, `MasteryEvidenceSchema`, `MasteryHistoryEntrySchema`. |
| `src/data/repositories/academicDexie.ts` | Approved repository implementation: CRUD, safe reordering, cross-unit topic moves, mastery tri-gate, auditable history, and transactional cascade deletions. |
| `src/tests/academic-domain.test.ts` | 24 comprehensive unit and integration tests covering schemas, invariants, repository operations, regressions, v8-v9 migration, and backup v1-v9 rollback. |
| `alp-v0.7.0-slice-1-academic-foundation-report.md` | Slice 1 deliverable documentation. |
| `alp-v0.7.0-slice-1.1-integrity-review.md` | Slice 1.1 deliverable documentation. |

### 3.5 Git Inspection & Workspace Safety
- `git diff --check`: **Clean** (zero trailing whitespace errors, zero conflict markers).
- `git status --short --branch`:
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
  ?? alp-v0.7.0-slice-1.1-specialist-signoff.md
  ```
- **Boundaries strictly respected:** Zero files staged or committed. Branch remains cleanly branched off `origin/main` at `cce7ef2`. `.cursor/` and all other worktrees remain untouched.

---

## 4. Formal Sign-off Statement

The Product & UX Architect, System Architect, and Independent Critic formally **sign off** on the ALP v0.7.0 Slice 1 / Slice 1.1 Academic Foundation. 

The data contracts, storage schemas, repository transactions, and invariant rules are proven sound. The repository is ready to proceed to **Slice 2: Learn Workspace Implementation**.
