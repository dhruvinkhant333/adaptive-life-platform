# ALP v0.7.0 — Slice 3.2 Architecture Decisions Record
## Unified Calendar & Academic Calendar Integration Architecture

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3.2 — Unified Calendar & Academic Calendar Integration  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Base HEAD:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  
**Status:** Approved for Implementation  

---

## 1. Context & Architectural Mandate

Slice 3.2 integrates **Academic Assessments** and **Planned Study Blocks** directly into the unified ALP Calendar experience. 

In accordance with ALP engineering standards:
- One Calendar. Multiple clearly owned domains.
- Persisted domain records are the single source of truth. Calendar entries are read-only projections.
- No duplicate database records or phantom "calendar event" rows.
- Zero data loss, zero schema breakage, full backward compatibility.

---

## 2. Decision 1 — Focus Duration Precision Refinement

### 2.1 The Issue
In `recalculateStudyBlockActuals()`, rounding each session individually before summation (`Math.round(durationMs / 60_000)`) causes precision drift when users perform multiple shorter focus bouts (e.g. two 40-second bouts rounding to $1 + 1 = 2$ min, or two 25-second bouts rounding to $0 + 0 = 0$ min).

### 2.2 Approved Architecture
Aggregate total milliseconds from all completed sessions first, and apply whole-minute rounding exactly once after summation:

$$\text{totalActualMinutes} = \text{round}\left( \frac{\sum_{s \in \text{completed}} s.\text{durationMs}}{60\,000} \right)$$

This maintains strict integer minutes in Dexie storage while maximizing precision across multiple sub-minute or micro-focus sessions.

---

## 3. Decision 2 — Schema Evolution & Additive Dexie v11 Migration

### 3.1 StudyPlanBlock Schema Additions
To enforce the three scheduling modes and timezone preservation:
```typescript
export const StudyPlanBlockSchedulingModeSchema = z.enum(['date_only', 'all_day', 'timed']);

// In StudyPlanBlockSchema:
schedulingMode: StudyPlanBlockSchedulingModeSchema.default('date_only'),
timeZone: z.string().min(1).nullable().default(null),
```

### 3.2 Additive Dexie v11 Migration
To prevent rewriting any existing version 10 migration:
1. Retain Dexie `this.version(10)` untouched.
2. Introduce `this.version(11)` in `src/data/db.ts`:
   - Store indexing update:
     `studyPlanBlocks: 'id, subjectId, topicId, assessmentId, date, status, blockType, schedulingMode, createdAt, [subjectId+date], [date+status], [topicId+status], [schedulingMode+date]'`
3. Upgrade handler for existing records:
   - For rows where `startTime !== null && endTime !== null` $\implies$ `schedulingMode: 'timed'`.
   - For rows with null times $\implies$ `schedulingMode: 'date_only'` (never infer `all_day`).
   - `timeZone: null`.

---

## 4. Decision 3 — Backup Format v11 & Backward Compatibility

- Bump `BACKUP_VERSION = 11`.
- Define `BackupDataV11Schema` incorporating updated `StudyPlanBlockSchema`.
- `BackupImportFileSchema` accepts schemas v1 through v11.
- In `createImportPlan` and `importData`, legacy v10 backups are parsed and upgraded with default `schedulingMode` and `timeZone: null`.
- Atomic rollback across all 18 tables is preserved.

---

## 5. Decision 4 — Pure Calendar Projection Architecture

### 5.1 Projection Layer (`src/features/calendar/`)
- `getCalendarRange` queries canonical repositories (`tasks`, `habits`, `personalEvents`, `academic`).
- It loads assessments within range via `repositories.academic.listAssessmentsWithin(from, to)`.
- It loads study blocks within range via `repositories.academic.listStudyBlocksWithin(from, to)`.
- It loads active subjects via `repositories.academic.listSubjects()` to enrich projections with subject metadata (`subjectName`, `subjectCode`, `subjectColor`).

### 5.2 Projection Categories
The five top-level categories:
1. `tasks` (TaskCalendarEntry)
2. `habits` (HabitCalendarEntry)
3. `personalEvents` (PersonalEventCalendarEntry)
4. `academicAssessments` (AcademicAssessmentCalendarEntry)
5. `studyPlanBlocks` (StudyPlanBlockCalendarEntry)

### 5.3 Pure Projections
Projections are read-only views generated on demand:
- Preserves `sourceId`, `sourceType`, and domain relationships.
- Does not modify Dexie stores.
- Does not generate artificial events.

---

## 6. Decision 5 — Accessible Category & Subject Filtering

### 6.1 Category Filters
Users can toggle:
- Tasks
- Habits
- Personal events
- Academic assessments
- Study blocks

### 6.2 Subject Filter Behavior
- Students can filter by a specific subject (or show "All subjects").
- **Orthogonality Invariant:** Filtering by subject scopes academic assessments, study blocks, and subject-linked tasks. **Unrelated personal events and habits are NOT hidden** when a subject filter is active, ensuring students do not miss personal commitments while focusing on coursework.

---

## 7. Decision 6 — Responsive & Accessible UI Integration

### 7.1 Calendar Grid vs. Anytime Section
- **All-day Lane:** Explicit `all_day` study blocks and personal all-day events.
- **Timed Events:** Timed study blocks and timed assessments display scheduled clock times.
- **Anytime / Flexible Section:** `date_only` study blocks appear in the dedicated "Anytime / Flexible Study" subsection in `SelectedDayDetails` and Mobile Agenda.

### 7.2 Accessibility & Mobile Usability
- Full keyboard navigation for category checkboxes and subject dropdown.
- Screen-reader friendly aria-labels specifying item type, subject name, status, and duration.
- Mobile layout adapts with touch-accessible buttons and responsive agenda view.
