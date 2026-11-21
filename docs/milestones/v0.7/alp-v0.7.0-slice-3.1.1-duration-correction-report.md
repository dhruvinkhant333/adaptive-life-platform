# ALP v0.7.0 — Slice 3.1.1 Duration Correction Report
## Focus Duration Calculation & Reconciliation Hardening

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3.1.1 — Focus Duration Calculation Correction (Finding F-01)  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Base HEAD:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  
**Status:** Complete & Verified  

---

## 1. Executive Summary & Problem Analysis

During the **Slice 3.1 Final Engineering Integrity Audit**, finding **F-01** identified an inconsistency in `recalculateStudyBlockActuals()` in `src/data/repositories/academicDexie.ts`:

### 1.1 The Finding (F-01)
In the initial Slice 3.1 implementation, the aggregation loop calculated:
```typescript
const effectiveMs = Math.max(0, s.durationMs - (s.pausedTotalMs ?? 0));
```

### 1.2 Root Cause Analysis
An inspection of ALP's canonical timer implementation (`src/utils/timer.ts`) and `FocusSession` schema contracts demonstrated that:
1. `s.durationMs` represents the **target active concentration work duration** (e.g. 25 minutes = 1,500,000 ms).
2. `s.pausedTotalMs` records the total elapsed wall-clock time spent in the paused state.
3. When a timer finishes or is settled via `settle(timer, completedAt)` in `src/utils/timer.ts`:
   $$\text{completedAt} = \text{startedAt} + \text{pausedTotalMs} + \text{durationMs}$$
   The user performed active work for `durationMs`. Pauses pushed back the completion timestamp, but did *not* decrease the student's active focus time.
4. Subtracting `pausedTotalMs` from `durationMs` penalized the student for pausing and, if pauses exceeded target work time ($\text{pausedTotalMs} \ge \text{durationMs}$), erroneously clamped actual study time to 0 minutes!

---

## 2. Engineering Correction

In `src/data/repositories/academicDexie.ts`, line 1137 was corrected to use the canonical active duration:

```typescript
// Before (Slice 3.1):
const effectiveMs = Math.max(0, s.durationMs - (s.pausedTotalMs ?? 0));

// After (Slice 3.1.1 Correction):
const effectiveMs = s.durationMs;
```

### Safety & Invariants Maintained:
- **Zero Timer Side Effects:** No timer semantics, state machines, or settlement algorithms in `src/utils/timer.ts` or `src/features/focus/` were modified.
- **Source of Truth Integrity:** Completed `FocusSession` records remain immutable. Historical session records were not modified.
- **Local-First Transactional Idempotence:** `recalculateStudyBlockActuals` aggregates only sessions with `status === 'completed'` and rounds to whole minutes idempotently:
  $$\text{actualMinutes} = \sum_{s \in \text{completed sessions}} \text{round}\left(\frac{s.\text{durationMs}}{60\,000}\right)$$

---

## 3. Comprehensive Regression Test Suite

Seven rigorous regression test cases were authored and integrated into `src/tests/academic-assessment.test.ts` within the `Focus Duration Calculation & Reconciliation Regression Tests (Slice 3.1.1 - Finding F-01)` describe block:

| # | Regression Test Scenario | Specification & Expected Outcome | Result |
|:---:|:---|:---|:---:|
| 1 | **25-min active session, 0 min paused** | Active `durationMs = 25 * 60_000`, `pausedTotalMs = 0`. Expects exactly **25 minutes** recorded. | **PASS** |
| 2 | **25-min active session, 5 min paused** | Active `durationMs = 25 * 60_000`, `pausedTotalMs = 5 * 60_000`. Expects exactly **25 minutes** recorded (pause not subtracted). | **PASS** |
| 3 | **25-min active session, multiple pauses (35 min total)** | Active `durationMs = 25 * 60_000`, `pausedTotalMs = 35 * 60_000` (pause > duration). Expects exactly **25 minutes** recorded (no clamping to 0). | **PASS** |
| 4 | **Zero-duration session contributes zero** | Direct Dexie storage record with `durationMs: 0`. Expects **0 minutes** contribution. | **PASS** |
| 5 | **Multiple sessions & state isolation** | One 25-min completed session + one 15-min completed session + one running session + one abandoned session. Expects exactly **40 minutes** recorded (`25 + 15`). | **PASS** |
| 6 | **Strict recalculation idempotence** | Invoking `recalculateStudyBlockActuals` 5 times in a loop maintains identical `actualMinutes`, `status`, and `completedAt`. | **PASS** |
| 7 | **Reassigned & deleted sessions** | Reassigning a session to a different study block or deleting a session from Dexie immediately updates `actualMinutes` cleanly upon recalculation. | **PASS** |

All 28 tests in `src/tests/academic-assessment.test.ts` pass in **176ms**.

---

## 4. Full Verification Matrix

The standard verification commands were executed within `/home/Leo/Documents/project/alp-v0.7-academic-foundation`:

```bash
# 1. ESLint check
npm run lint
# Result: 0 errors (10 pre-existing warnings in untouched legacy files)

# 2. TypeScript typecheck
npm run typecheck
# Result: 0 errors (tsc --noEmit clean)

# 3. Vitest full suite
npm test
# Result: 20 test files passed, 321 tests passed, 0 failed

# 4. Vite production build
npm run build
# Result: built in 871ms (production bundle created cleanly)
```

---

## 5. Files Changed & Documentation Deliverables

### Files Modified:
- `src/data/repositories/academicDexie.ts`: Corrected `recalculateStudyBlockActuals()` to use canonical `s.durationMs`.
- `src/tests/academic-assessment.test.ts`: Added 7 regression test scenarios verifying Finding F-01 resolution and duration invariants.
- `alp-v0.7.0-slice-3.1-domain-decisions.md`: Updated Section 3.2 formula and added clarification note regarding active concentration vs. pause time.
- `alp-v0.7.0-slice-3.1-implementation-report.md`: Updated test counts (321 total, 28 in assessment suite) and documentation for `recalculateStudyBlockActuals`.

### Deliverable Created:
- `alp-v0.7.0-slice-3.1.1-duration-correction-report.md`: This comprehensive verification report.

---

## 6. Scope Boundaries & Compliance

- **No Premature Scope:** Slice 3.2 (UI, calendar presentation, assessment editors) has NOT been started.
- **No Git Mutations:** No commits, staging, cherry-picks, rebases, or pushes were performed.
- **Working Tree Preservation:** All user files, other worktrees, and IndexedDB stores remain protected.
