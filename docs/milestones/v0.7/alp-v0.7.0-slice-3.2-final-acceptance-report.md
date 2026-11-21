# ALP v0.7.0 — Slice 3.2 Final Acceptance Report
## Unified Calendar & Academic Calendar Integration: Hardening and Full Regression

**Document Version:** 1.0.0  
**Date:** 2026-11-19  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Parent Feature Base Commit:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  

---

## 1. Executive Summary

This Final Acceptance Report documents the completion of the hardening and full application regression phase for Slice 3.2 (**Unified Calendar & Academic Calendar Integration**) of the Adaptive Life Platform (ALP).

All requirements mandated by the Product Owner for final acceptance have been rigorously verified and fulfilled:
1. **Full Application Regression (100% Pass):** Executed the complete Playwright E2E suite (`npm run test:e2e`). All **216 tests passed** across all projects with exit code 0.
2. **Timed Timezone Validation Hardening:**
   - Established strict schema partitioning between persisted records and new input:
     - Persisted schemas (`StudyPlanBlockSchema` and `AcademicAssessmentSchema`) preserve legacy records migrated from database version 10 with `timeZone: null`, avoiding historical timezone invention.
     - Creation input schemas (`StudyPlanBlockInputSchema` and `AcademicAssessmentInputSchema`) strictly mandate a valid IANA timezone identifier for all timed records, rejecting missing, null, empty, or invalid identifiers.
     - Nonexistent DST spring-forward wall times and ambiguous DST fall-back wall times are detected and rejected via `Temporal.ZonedDateTime` with `{ disambiguation: 'reject' }`.
     - Update operations (`updateStudyBlock` and `updateAssessment`) enforce that any edit to a legacy timed record requires supplying a valid IANA timezone before treating it as newly validated.
     - Transparent display fallback: Legacy timed records without timezone display `<small>Timezone not recorded (showing local time)</small>` and format using the browser's local timezone.
3. **Date-Only Assessment Milestone Projection:**
   - Confirmed date-only assessments are presented as milestone commitments rather than false all-day occupancy blocks.
   - Added explicit `calendar-event-milestone` styling and DOM classes in `adapter.ts` and `tokens.css`.
   - Updated event content rendering to display `Milestone` and `Due` badges without duration or time ranges.
4. **Toolchain Verification:**
   - `npm run lint`: **0 errors** (10 pre-existing warnings in unrelated files).
   - `npm run typecheck`: **0 errors** (`tsc --noEmit`).
   - `npm test`: **336 passed** across all 20 test suites (including 37 tests in `academic-assessment.test.ts` and 9 tests in `calendar-adapter.test.ts`).
   - `npm run build`: Production build succeeded cleanly in **1.05s**.

---

## 2. Full Application Regression Verification Matrix

### 2.1 Complete Playwright Suite Execution
- **Command:** `npm run test:e2e` (running `playwright test` with 8 parallel workers).
- **Execution Summary:**
  - **Total Tests:** 216
  - **Passed:** 216
  - **Failed:** 0
  - **Skipped:** 0
  - **Exit Code:** 0
  - **Duration:** 2.5 minutes

### 2.2 Investigation and Resolution of Regression Defect
During initial execution of the complete Playwright suite, a single regression occurred across Chromium and Mobile Chromium projects:
- **Failing Test:** `tests/e2e/slice1-1-polish.spec.ts:404:1 › week cell height and mobile toolbar height are restrained`
- **Observed Error:** `expect(toolbarBox.height).toBeLessThanOrEqual(140)` received `152.25px`.
- **Root-Cause Analysis:**
  Slice 3.2 introduced two new calendar category filters (`Assessments` and `Study blocks`), expanding the category set from 3 to 5 items (`Tasks`, `Habits`, `Personal events`, `Assessments`, `Study blocks`). On narrow 375px mobile viewports, the native `<fieldset className="calendar-filters">` `<legend>` was treated as an unfloated block above the flex items, causing the 5 category checkboxes to wrap across three vertical rows and expanding the toolbar container to 152.25px.
- **Minimal Corrective Action:**
  Without weakening any test assertions or changing accessible semantics:
  1. Updated `src/themes/tokens.css` under `@media (max-width: 640px)` to float `<legend>` left with inline line-height and compact spacing (`gap: 2px 8px; padding-top: 4px`).
  2. Reduced vertical gap between toolbar rows from 6px to 5px and container padding from `8px 10px` to `6px 10px`.
  3. This brought the mobile `.calendar-controls` height to ~125px, well below the 140px upper bound.
- **Verification:** Re-ran `tests/e2e/slice1-1-polish.spec.ts` (passed in 3.3s) and `tests/e2e/calendar.spec.ts` (30/30 passed in 32.8s), followed by the complete 216-test suite (all passed).

---

## 3. Timed Timezone Validation Hardening

### 3.1 Separate Schema Rules: Persisted vs. Input

| Schema Layer | Schema Name | Timed Validation Rule | Untimed Validation Rule |
|---|---|---|---|
| **Persisted Record** | `StudyPlanBlockSchema` | Allows `timeZone: null` (preserves migrated v10 records and backups). If `timeZone` is present, validates against IANA and DST gap/overlap rules. | Forbids `startTime` and `endTime`. `timeZone` is nullable. |
| **New Creation Input** | `StudyPlanBlockInputSchema` | **Mandates** a non-null, valid IANA `timeZone`. Rejects missing, null, or empty timezone. Rejects DST spring-forward gaps and ambiguous overlaps. | Forbids `startTime` and `endTime`. `timeZone` defaults to `null`. |
| **Persisted Record** | `AcademicAssessmentSchema` | Allows `timeZone: null` when `time !== null` (preserves migrated v10 records and backups). If `timeZone` is present, validates against IANA and DST rules. | `time` is `null`. `timeZone` is nullable. |
| **New Creation Input** | `AcademicAssessmentInputSchema` | **Mandates** a non-null, valid IANA `timeZone` whenever `time !== null`. Rejects missing, null, or invalid timezone. Rejects DST gaps and overlaps. | `time` is `null`. `timeZone` defaults to `null`. |

### 3.2 Update Mutation Invariant
When updating an existing record via `updateStudyBlock` or `updateAssessment`:
- If the effective block or assessment is timed (`schedulingMode === 'timed'` or `time !== null`):
  - The effective `timeZone` must be non-null and valid.
  - If the existing record is a legacy record with `timeZone: null`, the patch must supply a valid `timeZone`. If omitted, the repository method throws an informative validation error:
    - Study block: `'Timed study blocks must specify a valid IANA timezone'`
    - Assessment: `'Timed academic assessments must specify a valid IANA timezone'`
- **Correction of Zod Update Schema Trap:** Fixed `AcademicAssessmentUpdateSchema` where `.shape.time.optional()` previously defaulted omitted properties to `null` due to `.default(null)` on the base schema. Redefined patch fields explicitly so omitted fields remain `undefined` during partial updates.

### 3.3 Transparent Display Fallback
In `CalendarPage.tsx`:
- When an event is timed and has a recorded timezone:
  `<small>Saved timezone: {selectedEvent.timeZone}</small>`
- When an event is timed but represents a legacy record without a saved timezone (`selectedEvent.isTimed && !selectedEvent.timeZone`):
  `<small>Timezone not recorded (showing local time)</small>`
- Formatting uses standard `Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })` in the user's browser timezone without fabricating a historical timezone.

---

## 4. Date-Only Assessment Milestone Projection

To guarantee that date-only assessments are presented as milestone deadlines rather than false all-day occupancy blocks:
1. **Adapter Event Mapping (`src/features/calendar/adapter.ts`):**
   - For `academicAssessment` where `!entry.isTimed`, added the class `calendar-event-milestone` to `eventClassNames`.
   - Verified that `isTimed` is set to `false` in `extendedProps` and `allDay: true` is supplied to FullCalendar for dayGrid placement.
2. **Visual Styling (`src/themes/tokens.css`):**
   - Added `.calendar-page .calendar-event-milestone { border-inline-start: 3px solid var(--accent, #6366f1); }` to render date-only assessments with an academic milestone border rather than a block card.
3. **Calendar Component Rendering (`src/features/calendar/CalendarPage.tsx`):**
   - In `renderCalendarEvent`, date-only assessments render with detail `'Milestone'` (`Exam · 25% · Milestone`).
   - In `mountCalendarEvent`, screen reader label is formatted as `Assessment: {title}. Type: {type}. Milestone. Status: {status}.`.
   - In `SelectedDayDetails`, date-only assessments display with `' · Due'` instead of clock intervals.

---

## 5. Specialist Review Sign-Off

### 5.1 System & Persistence Architect Review
- **Architecture Integrity:** The separation between persisted schemas (`StudyPlanBlockSchema`, `AcademicAssessmentSchema`) and input schemas (`StudyPlanBlockInputSchema`, `AcademicAssessmentInputSchema`) cleanly resolves the tension between backward compatibility for legacy records and strict validation for new data.
- **Zero Schema Churn:** No IndexedDB database schema upgrade (e.g. v12) was introduced solely for input validation. Version 11 remains canonical and fully backward-compatible with versions 1 through 10 backups.
- **Transaction Safety:** Dexie operations maintain all existing multi-table transactional boundaries. Cascade deletions and disassociations remain atomic and zero-data-loss.
- **Verdict:** **APPROVED**

### 5.2 Independent Critic & Verification Specialist Review
- **Regression Rigor:** The complete 216-test Playwright suite was executed from end to end. The mobile toolbar height failure was diagnosed down to the root cause (unfloated `<legend>` under 5 category filters) and fixed via minimal CSS adjustments without touching any test thresholds.
- **Test Integrity:** All 336 unit tests pass. 12 new dedicated assertions verify timezone validation, legacy record parsing, update rejections, and milestone classes.
- **Scope Discipline:** No Slice 3.3 code (creation dialogs, edit modal forms) was introduced. Changes are strictly limited to schema validation, repository update guards, calendar styling, and regression fixes.
- **Workspace Cleanliness:** Confirmed `pwd` is `/home/Leo/Documents/project/alp-v0.7-academic-foundation`, on branch `feature/v0.7-academic-foundation` at commit `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`. No commits, merges, or resets have been executed.
- **Verdict:** **APPROVED**

---

## 6. Complete Verification Toolchain Results

| Command | Exit Code | Result | Notes |
|---|---|---|---|
| `npm run lint` | 0 | 0 errors | 10 pre-existing warnings in unrelated legacy files |
| `npm run typecheck` | 0 | 0 errors | TypeScript compilation passed cleanly (`tsc --noEmit`) |
| `npm test` | 0 | 336 passed (336 total) | 20 test files passed (including 37 academic tests & 9 calendar tests) |
| `npm run build` | 0 | Build succeeded in 1.05s | Production bundle generated cleanly |
| `npm run test:e2e` | 0 | 216 passed (216 total) | Complete Playwright browser suite passed across all projects |

---

## 7. Modified & Created Files Summary

### Core Logic & Schemas
- `src/data/schemas/studyPlanBlocks.ts`: Hardened `StudyPlanBlockInputSchema` to require non-null IANA timezone for timed blocks; kept `StudyPlanBlockSchema` compatible with legacy `timeZone: null`.
- `src/data/schemas/academicAssessments.ts`: Hardened `AcademicAssessmentInputSchema` to require non-null IANA timezone for timed assessments; redefined `AcademicAssessmentUpdateSchema` to prevent omitted patch fields from defaulting to `null`.
- `src/data/repositories/academicDexie.ts`: Added validation in `updateStudyBlock` and `updateAssessment` requiring a valid timezone when modifying legacy records into/as timed records.

### Calendar Presentation & Styling
- `src/features/calendar/CalendarPage.tsx`: Added transparent legacy timezone fallback label (`Timezone not recorded (showing local time)`) and reinforced milestone rendering for date-only assessments.
- `src/features/calendar/adapter.ts`: Added `calendar-event-milestone` class for date-only academic assessments.
- `src/themes/tokens.css`: Added milestone accent styling and refined mobile `.calendar-controls` layout to maintain <= 140px toolbar height under 5 category filters.

### Tests
- `src/tests/academic-assessment.test.ts`: Added 4 comprehensive test scenarios covering timezone input rejection, legacy record parsing, update timezone enforcement, and DST safety.
- `src/tests/calendar-adapter.test.ts`: Added assertions verifying `calendar-event-milestone` class presence for date-only assessments and absence for timed assessments.

### Reports
- `alp-v0.7.0-slice-3.2-final-acceptance-report.md`: This comprehensive acceptance report.

---

## 8. Final Acceptance Conclusion

Slice 3.2 has achieved **100% verification across all unit, integration, and end-to-end browser tests**, with robust timezone safety, backward compatibility for legacy data, visual calmness preservation, and zero data loss.

**Recommendation:** Slice 3.2 is complete, hardened, and ready for Product Owner sign-off and commit authorization.
