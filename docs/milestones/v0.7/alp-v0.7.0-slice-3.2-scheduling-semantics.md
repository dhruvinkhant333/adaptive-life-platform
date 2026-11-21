# ALP v0.7.0 — Slice 3.2 Scheduling Semantics Specification
## Study Plan Blocks, Academic Assessments, and Temporal Invariants

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3.2 — Unified Calendar & Academic Calendar Integration  
**Author:** Chief Engineering Orchestrator  
**Date:** 2026-11-18  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Base HEAD:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  
**Status:** Approved Specification  

---

## 1. Executive Summary & Purpose

A major failure mode in student scheduling systems is the conflation of **calendar occupancy** with **flexible intention**. If an application treats every dated intention as an all-day event, the calendar header becomes cluttered with clutter banners, obscuring true all-day deadlines and scheduled time slots. Conversely, if unscheduled intentions are rejected, students are forced into artificial time-boxing that fractures upon the first schedule disruption.

This specification establishes three unambiguous scheduling modes for `StudyPlanBlock`, codifies IANA timezone preservation, defines deterministic Daylight Saving Time (DST) validation, and clarifies `AcademicAssessment` temporal semantics for calendar projection.

---

## 2. StudyPlanBlock Scheduling Modes

```
+--------------------------------------------------------------------------------------------------+
|                            STUDY PLAN BLOCK SCHEDULING TAXONOMY                                   |
+--------------------------------------------------------------------------------------------------+
|                                                                                                  |
|  1. date_only (Intention)         2. all_day (Commitment)          3. timed (Reserved Slot)       |
|  +-------------------------+     +-------------------------+      +-------------------------+    |
|  | date: "2026-12-01"      |     | date: "2026-12-01"      |      | date: "2026-12-01"      |    |
|  | startTime: null         |     | startTime: null         |      | startTime: "14:00"      |    |
|  | endTime: null           |     | endTime: null           |      | endTime: "15:30"        |    |
|  | plannedMinutes: 90      |     | plannedMinutes: 180     |      | plannedMinutes: 90      |    |
|  | mode: "date_only"       |     | mode: "all_day"         |      | mode: "timed"           |    |
|  +-------------------------+     +-------------------------+      +-------------------------+    |
|               |                               |                                |                 |
|               v                               v                                v                 |
|     Rendered in "Anytime"           Rendered in Calendar             Rendered in Time Grid       |
|    Section of Day Details              All-Day Lane                    at 14:00 - 15:30          |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

### 2.1 Mode: `date_only` (Flexible Daily Intention)
- **Concept:** The student knows they need to study on a specific date, but has not reserved a fixed clock interval.
- **Example:** *"Study Operating Systems memory management for 90 minutes this Tuesday."*
- **Schema Contracts:**
  - `date`: Valid `DateKey` (`YYYY-MM-DD`).
  - `startTime`: `null`.
  - `endTime`: `null`.
  - `plannedDurationMinutes`: Explicit intended duration between 5 and 480 minutes (default 45).
  - `timeZone`: `null`.
  - `schedulingMode`: `'date_only'`.
- **Calendar Projection Invariant:**
  - **Does NOT occupy the all-day calendar lane.**
  - `allDay: false` on base entry, but without `startAt`/`endAt`.
  - Appears in the dedicated **"Anytime / Flexible Study"** section in `SelectedDayDetails` and mobile agenda.
  - Represents an intended quota of work, not a chronological booking.

### 2.2 Mode: `all_day` (Full-Day Commitment)
- **Concept:** The student explicitly designates a whole-day academic commitment (e.g. reading day, revision retreat, conference attendance).
- **Example:** *"Finals Revision Retreat on Saturday (3 hours study allocated)."*
- **Schema Contracts:**
  - `date`: Valid `DateKey` (`YYYY-MM-DD`).
  - `startTime`: `null`.
  - `endTime`: `null`.
  - `plannedDurationMinutes`: Independent duration estimate (5 to 480 minutes).
  - `timeZone`: `null`.
  - `schedulingMode`: `'all_day'`.
- **Calendar Projection Invariant:**
  - **Occupies the all-day calendar lane.**
  - `allDay: true` in FullCalendar adapter.
  - Rendered with an explicit all-day badge.
  - Never inferred automatically from null times or long duration.

### 2.3 Mode: `timed` (Reserved Calendar Interval)
- **Concept:** The student has booked a concrete start and end window on the calendar clock.
- **Example:** *"Discrete Mathematics problem set from 14:00 to 15:30 on Wednesday."*
- **Schema Contracts:**
  - `date`: Valid `DateKey` (`YYYY-MM-DD`).
  - `startTime`: Valid 24-hr `HH:mm` format.
  - `endTime`: Valid 24-hr `HH:mm` format.
  - `schedulingMode`: `'timed'`.
  - `timeZone`: Valid IANA timezone string (e.g. `'Asia/Kolkata'`, `'America/New_York'`).
- **Strict Invariants:**
  1. **Chronological Order:** $\text{endTime} > \text{startTime}$.
  2. **No Overnight Spanning:** Blocks crossing 00:00 midnight are rejected. Separate blocks must be scheduled across the two respective dates.
  3. **Strict Equality of Reserved Interval:**
     $$\text{plannedDurationMinutes} \equiv \text{intervalMinutes}(\text{startTime}, \text{endTime})$$
     A 14:00–15:30 block is strictly 90 planned minutes. ALP rejects mismatches (e.g. declaring a 120-minute window for 45 planned minutes). If a student intends 45 minutes of work within a larger window, they book a 45-minute timed block.
- **Calendar Projection Invariant:**
  - Rendered in chronological order and time grid views.
  - `startAt` and `endAt` are constructed as ISO 8601 strings in the event's recorded timezone.

---

## 3. Timezone & Daylight Saving Time (DST) Semantics

### 3.1 Preservation of Scheduled Wall Time
When a student creates a timed study block or timed assessment in `Asia/Kolkata` at 10:00 AM, that commitment was planned for 10:00 AM local time.
- The IANA timezone identifier is stored with the record (`timeZone: string`).
- When viewed in a different timezone or when the user travels, the original scheduled wall time and origin timezone are preserved in record metadata.
- DateKey is always a local calendar date string (`YYYY-MM-DD`), never UTC midnight.

### 3.2 Daylight Saving Time Invariants
Using `temporal-polyfill` and standard `Intl`:
1. **Spring-Forward Gap (Nonexistent Wall Time):**
   - In timezones observing DST (e.g. `America/New_York` skipping from 02:00 to 03:00 on 2026-03-08), scheduling a block at 02:30 is a physical impossibility.
   - **Behavior:** The schema validator detects nonexistent local wall times using Temporal disambiguation rejection (`{ disambiguation: 'reject' }`) and rejects the input with: `"The selected start or end time does not exist in timezone <timeZone> due to Daylight Saving Time spring-forward."`
2. **Fall-Back Overlap (Ambiguous Wall Time):**
   - When the clock is set back (e.g. 01:30 occurring twice), ALP rejects ambiguous un-disambiguated wall times or requires explicit disambiguation rather than guessing.

---

## 4. AcademicAssessment Temporal Semantics

1. **Date-Only Assessments:**
   - `time: null`, `endTime: null`.
   - Represents an academic submission deadline or exam milestone on that day without a specific clock time.
   - **Calendar Projection:** Displayed as an academic milestone with an `"Assessment"` or `"Due"` indicator. It does **not** claim full-day calendar occupancy.
2. **Timed Assessments:**
   - `time: "HH:mm"`, optional `endTime: "HH:mm"`, and `timeZone: string`.
   - Represents an in-person or proctored examination window (e.g. 09:00–12:00).
   - Calendar projection renders exact time span with subject-specific color and weightage badge.

---

## 5. Summary Matrix of Scheduling Modes

| Entity | Mode | Start/End Time | Planned Minutes | Timezone | Calendar Position |
|---|---|---|---|---|---|
| `StudyPlanBlock` | `date_only` | `null` / `null` | Independent (5–480 min) | `null` | Anytime Section |
| `StudyPlanBlock` | `all_day` | `null` / `null` | Independent (5–480 min) | `null` | All-Day Lane |
| `StudyPlanBlock` | `timed` | `HH:mm` / `HH:mm` | Exactly equals window | IANA ID | Time Grid / Timed |
| `AcademicAssessment` | `date_only` | `null` / `null` | N/A (Milestone) | `null` | Academic Due Badge |
| `AcademicAssessment` | `timed` | `HH:mm` / `HH:mm?` | N/A (Exam Window) | IANA ID | Timed Slot |
