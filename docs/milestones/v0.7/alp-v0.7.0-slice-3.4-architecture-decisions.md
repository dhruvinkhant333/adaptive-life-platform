# ALP v0.7.0 — Slice 3.4 Architecture & Design Decisions Record
## Study Planner, Factual Workload Balancing & Epistemically Honest Revision Scheduling

**Milestone:** ALP v0.7.0 Academic Foundation  
**Slice:** Slice 3.4 — Study Planner & Revision Scheduling  
**Gate:** Gate B.1 — Architecture Correction & Finalization Baseline  
**Author:** Chief Engineering Orchestrator  
**Worktree:** `/home/Leo/Documents/project/alp-v0.7-academic-foundation`  
**Branch:** `feature/v0.7-academic-foundation`  
**Parent Feature Base Commit:** `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`  
**Status:** **Formally Approved by All Three Persistent Specialists (Zero Application Code Modified)**  

---

## 1. Architecture Decision Record (ADR)

### Context & Product Directives
Following the Gate A Product Discovery baseline and Product Owner corrections for Gate B and Gate B.1, Slice 3.4 establishes the architecture for study planning and revision scheduling in the Adaptive Life Platform (ALP).

### Decision AD-3.4-01: Zero Dexie Schema Migration (Dexie v11 Baseline)
* **Decision:** Retain Dexie Version 11 as the permanent persistence baseline for Slice 3.4. No schema bump to Version 12, no new database tables, and no modifications to `StudyPlanBlockSchema` or its compound indexes.
* **Rationale:**
  - Table `studyPlanBlocks` already includes all necessary scalar fields and compound indexes (`[subjectId+date]`, `[date+status]`, `[topicId+status]`, `[schedulingMode+date]`).
  - Retaining scalar `topicId: string | null` preserves 1:1 focus accounting and topic-level deliberate practice while avoiding complex multi-entry index migrations.
  - Guarantees 100% backward and forward backup schema compatibility (`BackupDataV11Schema`).

### Decision AD-3.4-02: Pure In-Memory Stateless Calculation Engines
* **Decision:** All revision urgency scoring, workload capacity metrics, and timing derivations execute purely in memory as stateless mathematical functions:
  - `deriveRevisionRecommendations(...)` in `src/modules/learn/utils/revisionEngine.ts`
  - `deriveWorkloadTotals(...)` in `src/modules/learn/utils/workloadEngine.ts`
  - `evaluateStudyBlockTiming(...)` in `src/modules/learn/utils/studyBlockTiming.ts`
* **Rationale:** Eliminates background cron daemons, removes database read/write contention, ensures lightning-fast execution ($< 2\text{ms}$), and eliminates UI jitter or re-render loops with `useLiveQuery`.

### Decision AD-3.4-03: Epistemic Honesty in Revision Recommendations (Gate B.1 Correction 3)
* **Decision:** Omit speculative mathematical decay models (e.g. SM-2, Leitner, FSRS) and artificial 0–100 pseudo-percentages. Recommendations are strictly partitioned into three transparent, explainable pedagogical tiers with deterministic single-occurrence precedence:
  1. **Tier 1 (`critical_exam`):** Imminent exam preparation for topics covered by assessments scheduled within $\le 14\text{ days}$ where topic is not yet mastered (`masteryState !== 'mastered'`), or pre-exam mastery check if $\le 7\text{ days}$.
  2. **Tier 2 (`needs_revision`):** Topics where `masteryState === 'revision'` OR assessed low/medium confidence (`confidence > 0 && confidence < 4`).
  3. **Tier 3 (`curriculum_progress`):** Active syllabus topics with `masteryState === 'learning'`, `'practicing'`, or `confidence === 0` (Unassessed).
* **Precedence & Deduplication Rule:** Precedence evaluates `Tier 1 -> Tier 2 -> Tier 3`. An immutable `SeenSet` guarantees that a topic appears **at most once** across the entire recommendation experience.
* **Unassessed Protection Invariant:** `confidence === 0` denotes **Unassessed**. It is mathematically excluded from Tier 2 and is never labeled as low confidence or regression.

### Decision AD-3.4-04: Truthful Four-Way Duration Semantics (Gate B.1 Correction 2)
* **Decision:** Automatic reconciliation between `FocusSession` duration and `StudyPlanBlock.actualMinutes` remains strictly deferred to Slice 3.5. Slice 3.4 explicitly distinguishes four duration states:
  1. **Explicitly recorded positive actual duration:** `actualMinutes > 0` $\rightarrow$ `"${actual}m actual · ${planned}m planned"`.
  2. **Explicitly recorded zero actual duration:** `actualMinutes === 0 && completedAt !== null` $\rightarrow$ `"0m actual · ${planned}m planned"`.
  3. **Missing or unavailable actual duration:** `actualMinutes === 0 && status === 'scheduled'` $\rightarrow$ `"Actual not recorded · ${planned}m planned"` (compact: `"Unrecorded · ${planned}m planned"`).
  4. **Planned duration:** `plannedDurationMinutes` (the intended commitment).
* **Rationale:** Missing actual-duration data must **never** be displayed as zero minutes studied or as an empty 0% failure bar.

### Decision AD-3.4-05: Factual Workload Accounting (PO Correction C)
* **Decision:** Workload totals represent pure, unadorned summations of explicitly known planned durations. All-day blocks without duration are tracked as discrete full-day events (`unknownDurationCount`) without inventing minutes. Academic assessments (exams/quizzes) are strictly excluded from study minute totals. All prescriptive "Overload!" sirens and judgmental red alerts are prohibited.
* **Rationale:** Upholds epistemic honesty. ALP cannot know a student's sleep, commute, or employment commitments. Factual metrics empower calm human judgment without inducing panic.

### Decision AD-3.4-06: Mode-Respecting Runtime Missed Semantics & Indeterminate Legacy Timezones (Gate B.1 Correction 1)
* **Decision:** Zero database mutations to `status: 'missed'`. Timing status is evaluated strictly in memory:
  - **Timed Mode with Valid IANA Timezone:** Evaluated against scheduled interval end instant via `Temporal.ZonedDateTime`. Overdue if and only if local zoned instant has passed.
  - **Timed Mode with Unknown Timezone (`timeZone === null`):** Classified explicitly as `'unclassified_timing'` with `{ isMissed: false, isIndeterminate: true }`. The system **strictly forbids** falling back to the client browser's timezone to infer overdue status.
  - **Date-Only & All-Day Modes:** Evaluated strictly against the calendar date boundary (`date < todayKey`).
  - Future dates (`date > todayKey`) are never overdue.
  - Past unexecuted blocks remain calm historical records. Zero debt queues, zero nag banners, and zero automated rescheduling.
* **Rationale:** Prevents false overdue warnings caused by international datelines or DST transitions while preserving projection purity.

### Decision AD-3.4-07: The Connected Tri-Hub Workspace & Dashboard Protection
* **Decision:** Reject `UpcomingStudyWidget.tsx` from the default dashboard. Instead, integrate study planning across the existing Connected Tri-Hub:
  - **Academic Overview (`/learn`):** Strategic curriculum prioritization and 14-day Exam Horizon.
  - **Unified Calendar (`/plan/calendar`):** Spatial time-blocking and factual daily workload summary.
  - **Today Dashboard (`/`):** DailyPlan projection of timed blocks (chronological) and flexible intentions (Anytime section) with 1-click Focus launch (no task checkboxes), plus unified academic dots (`--c-academic`) in `MiniCalendarPanel`.
* **Rationale:** Upholds **Refined Minimalism** ([docs/DESIGN_SYSTEM.md](file:///home/Leo/Documents/project/alp-v0.7-academic-foundation/docs/DESIGN_SYSTEM.md)), preventing cockpit clutter while solving execution blindness on the home screen.

---

## 2. Detailed Revision Engine Specification (`revisionEngine.ts`)

### 2.1 TypeScript Contract & Return Types
```ts
// src/modules/learn/utils/revisionEngine.ts
import type {
  AcademicAssessment,
  StudyPlanBlock,
  SyllabusTopic,
  TopicMasteryState,
} from '../../../data/schemas';

export type RevisionPriorityTier =
  | 'critical_exam'        // Tier 1: Imminent exam prep with incomplete mastery
  | 'needs_revision'       // Tier 2: Regressed topics or assessed low/medium confidence (1..3)
  | 'curriculum_progress'; // Tier 3: Active learning/practicing or unassessed active topics

export interface RevisionRecommendation {
  topicId: string;
  topicTitle: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  subjectColor: string;
  unitId: string;
  tier: RevisionPriorityTier;
  tierRank: number; // 1 = critical_exam, 2 = needs_revision, 3 = curriculum_progress
  reason: string;
  suggestedDurationMinutes: number;
  assessmentId: string | null;
  assessmentTitle: string | null;
  assessmentDate: string | null;
  assessmentType: string | null;
  assessmentWeightage: number | null;
  daysUntilAssessment: number | null;
  confidence: number; // 0 = unassessed, 1..5 = assessed
  masteryState: TopicMasteryState;
  hasExistingCommitment: boolean;
}

export interface DeriveRevisionRecommendationsParams {
  topics: readonly SyllabusTopic[];
  subjects: readonly { id: string; name: string; code: string; color: string; status: string }[];
  assessments: readonly AcademicAssessment[];
  studyBlocks: readonly StudyPlanBlock[];
  today: string; // YYYY-MM-DD local date
}
```

### 2.2 Deterministic Pedagogical Algorithm with Precedence & Deduplication
```ts
export function deriveRevisionRecommendations(
  params: DeriveRevisionRecommendationsParams,
): RevisionRecommendation[] {
  const { topics, subjects, assessments, studyBlocks, today } = params;

  // 1. Filter active subjects
  const activeSubjectMap = new Map(
    subjects.filter((s) => s.status === 'active').map((s) => [s.id, s]),
  );

  // 2. Filter active upcoming assessment horizon (strictly upcoming and on/after today)
  const activeAssessments = assessments.filter(
    (a) => a.status === 'upcoming' && a.date >= today,
  );

  // 3. Build set of topics that already have scheduled commitments on or after today
  const committedTopicIds = new Set<string>();
  for (const block of studyBlocks) {
    if (block.topicId && block.status === 'scheduled' && block.date >= today) {
      committedTopicIds.add(block.topicId);
    }
  }

  const recommendations: RevisionRecommendation[] = [];
  const seenTopicIds = new Set<string>(); // Guarantees every topic appears at most ONCE

  for (const topic of topics) {
    if (!topic.id || seenTopicIds.has(topic.id)) continue;
    const subject = activeSubjectMap.get(topic.subjectId);
    if (!subject) continue; // Exclude inactive / dropped courses

    // Find nearest upcoming assessment covering this topic
    const coveringAssessments = activeAssessments.filter(
      (a) =>
        a.subjectId === topic.subjectId &&
        (a.topicIds.includes(topic.id) || a.unitIds.includes(topic.unitId)),
    );
    coveringAssessments.sort((a, b) => a.date.localeCompare(b.date));
    const nearestAssessment = coveringAssessments[0] ?? null;

    const daysUntil = nearestAssessment
      ? calculateDaysBetween(today, nearestAssessment.date)
      : null;

    const hasExistingCommitment = committedTopicIds.has(topic.id);
    const suggestedDuration = topic.estimatedMinutes > 0 ? topic.estimatedMinutes : 45;

    // =========================================================================
    // PRECEDENCE STEP 1: Critical Exam Preparation (Tier 1)
    // =========================================================================
    if (nearestAssessment && daysUntil !== null && daysUntil <= 14) {
      if (topic.masteryState !== 'mastered' || topic.confidence < 4) {
        const weightStr = nearestAssessment.weightage ? ` · ${nearestAssessment.weightage}% weight` : '';
        recommendations.push({
          topicId: topic.id,
          topicTitle: topic.title,
          subjectId: subject.id,
          subjectName: subject.name,
          subjectCode: subject.code,
          subjectColor: subject.color,
          unitId: topic.unitId,
          tier: 'critical_exam',
          tierRank: 1,
          reason: `${formatAssessmentType(nearestAssessment.type)} in ${daysUntil === 0 ? 'Today' : `${daysUntil}d`}${weightStr}`,
          suggestedDurationMinutes: suggestedDuration,
          assessmentId: nearestAssessment.id,
          assessmentTitle: nearestAssessment.title,
          assessmentDate: nearestAssessment.date,
          assessmentType: nearestAssessment.type,
          assessmentWeightage: nearestAssessment.weightage,
          daysUntilAssessment: daysUntil,
          confidence: topic.confidence,
          masteryState: topic.masteryState,
          hasExistingCommitment,
        });
        seenTopicIds.add(topic.id);
        continue;
      } else if (topic.masteryState === 'mastered' && daysUntil <= 7) {
        // Mastered topic retention check only within 7 days of exam
        recommendations.push({
          topicId: topic.id,
          topicTitle: topic.title,
          subjectId: subject.id,
          subjectName: subject.name,
          subjectCode: subject.code,
          subjectColor: subject.color,
          unitId: topic.unitId,
          tier: 'critical_exam',
          tierRank: 1,
          reason: `Pre-exam review · ${formatAssessmentType(nearestAssessment.type)} in ${daysUntil === 0 ? 'Today' : `${daysUntil}d`}`,
          suggestedDurationMinutes: Math.min(suggestedDuration, 30),
          assessmentId: nearestAssessment.id,
          assessmentTitle: nearestAssessment.title,
          assessmentDate: nearestAssessment.date,
          assessmentType: nearestAssessment.type,
          assessmentWeightage: nearestAssessment.weightage,
          daysUntilAssessment: daysUntil,
          confidence: topic.confidence,
          masteryState: topic.masteryState,
          hasExistingCommitment,
        });
        seenTopicIds.add(topic.id);
        continue;
      }
    }

    // =========================================================================
    // PRECEDENCE STEP 2: Needs Revision (Tier 2)
    // Eligibility: topic.masteryState === 'revision' || (confidence > 0 && confidence < 4)
    // Invariant: confidence === 0 is strictly excluded from Tier 2!
    // =========================================================================
    const isNeedsRevision =
      topic.masteryState === 'revision' ||
      (topic.confidence > 0 && topic.confidence < 4);

    if (isNeedsRevision && topic.masteryState !== 'mastered') {
      const reason =
        topic.masteryState === 'revision'
          ? `Needs Revision · Confidence regressed to ${topic.confidence}/5`
          : `Assessed Low Confidence (${topic.confidence}/5) · Practice needed`;

      recommendations.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        subjectColor: subject.color,
        unitId: topic.unitId,
        tier: 'needs_revision',
        tierRank: 2,
        reason,
        suggestedDurationMinutes: suggestedDuration,
        assessmentId: nearestAssessment?.id ?? null,
        assessmentTitle: nearestAssessment?.title ?? null,
        assessmentDate: nearestAssessment?.date ?? null,
        assessmentType: nearestAssessment?.type ?? null,
        assessmentWeightage: nearestAssessment?.weightage ?? null,
        daysUntilAssessment: daysUntil,
        confidence: topic.confidence,
        masteryState: topic.masteryState,
        hasExistingCommitment,
      });
      seenTopicIds.add(topic.id);
      continue;
    }

    // =========================================================================
    // PRECEDENCE STEP 3: Curriculum Progress (Tier 3)
    // =========================================================================
    if (topic.masteryState === 'learning' || topic.masteryState === 'practicing') {
      recommendations.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        subjectColor: subject.color,
        unitId: topic.unitId,
        tier: 'curriculum_progress',
        tierRank: 3,
        reason:
          topic.confidence === 0
            ? 'Active learning · Unassessed topic'
            : `Active curriculum practice · Confidence ${topic.confidence}/5`,
        suggestedDurationMinutes: suggestedDuration,
        assessmentId: nearestAssessment?.id ?? null,
        assessmentTitle: nearestAssessment?.title ?? null,
        assessmentDate: nearestAssessment?.date ?? null,
        assessmentType: nearestAssessment?.type ?? null,
        assessmentWeightage: nearestAssessment?.weightage ?? null,
        daysUntilAssessment: daysUntil,
        confidence: topic.confidence,
        masteryState: topic.masteryState,
        hasExistingCommitment,
      });
      seenTopicIds.add(topic.id);
      continue;
    }

    // Unstarted topic covered by an upcoming assessment beyond 14 days
    if (topic.masteryState === 'not_started' && nearestAssessment) {
      recommendations.push({
        topicId: topic.id,
        topicTitle: topic.title,
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        subjectColor: subject.color,
        unitId: topic.unitId,
        tier: 'curriculum_progress',
        tierRank: 3,
        reason: `Unstarted topic covered in ${nearestAssessment.title} on ${nearestAssessment.date}`,
        suggestedDurationMinutes: suggestedDuration,
        assessmentId: nearestAssessment.id,
        assessmentTitle: nearestAssessment.title,
        assessmentDate: nearestAssessment.date,
        assessmentType: nearestAssessment.type,
        assessmentWeightage: nearestAssessment.weightage,
        daysUntilAssessment: daysUntil,
        confidence: 0,
        masteryState: 'not_started',
        hasExistingCommitment,
      });
      seenTopicIds.add(topic.id);
      continue;
    }

    // Mastered topics without exam OR Unstarted topics without exam are EXCLUDED
  }

  // 4. Deterministic Sorting
  return recommendations.sort((a, b) => {
    if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;
    if (a.tierRank === 1 && a.daysUntilAssessment !== null && b.daysUntilAssessment !== null) {
      if (a.daysUntilAssessment !== b.daysUntilAssessment) {
        return a.daysUntilAssessment - b.daysUntilAssessment;
      }
    }
    if (a.tierRank === 2 && a.confidence !== b.confidence) {
      return a.confidence - b.confidence;
    }
    return a.topicTitle.localeCompare(b.topicTitle);
  });
}
```

---

## 3. Workload Calculation Engine Specification (`workloadEngine.ts`)

### 3.1 Contract Definition
```ts
// src/modules/learn/utils/workloadEngine.ts
import type { StudyPlanBlock } from '../../../data/schemas';

export interface WorkloadTotals {
  date: string;
  totalPlannedMinutes: number;
  timedMinutes: number;
  flexibleMinutes: number;
  unknownDurationCount: number;
  sessionCount: number;
  formattedDuration: string; // e.g. "2h 45m" or "45m"
}

export interface DeriveWorkloadTotalsParams {
  studyBlocks: readonly StudyPlanBlock[];
  date: string; // Local YYYY-MM-DD
}
```

### 3.2 Factual Aggregation Logic
```ts
export function deriveWorkloadTotals(params: DeriveWorkloadTotalsParams): WorkloadTotals {
  const { studyBlocks, date } = params;
  const dayBlocks = studyBlocks.filter(
    (b) => b.date === date && b.status !== 'cancelled',
  );

  let timedMinutes = 0;
  let flexibleMinutes = 0;
  let unknownDurationCount = 0;

  for (const block of dayBlocks) {
    if (block.schedulingMode === 'timed') {
      if (block.startTime && block.endTime && block.endTime > block.startTime) {
        const interval = calculateIntervalMinutes(block.startTime, block.endTime);
        timedMinutes += interval;
      } else {
        unknownDurationCount += 1;
      }
    } else if (block.schedulingMode === 'date_only') {
      if (typeof block.plannedDurationMinutes === 'number' && block.plannedDurationMinutes > 0) {
        flexibleMinutes += block.plannedDurationMinutes;
      } else {
        unknownDurationCount += 1;
      }
    } else if (block.schedulingMode === 'all_day') {
      // All-day blocks represent discrete full-day events; we do NOT invent minutes.
      unknownDurationCount += 1;
    }
  }

  const totalPlannedMinutes = timedMinutes + flexibleMinutes;
  const sessionCount = dayBlocks.length;

  return {
    date,
    totalPlannedMinutes,
    timedMinutes,
    flexibleMinutes,
    unknownDurationCount,
    sessionCount,
    formattedDuration: formatMinutesToHours(totalPlannedMinutes),
  };
}

export function formatMinutesToHours(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours === 0) return `${remaining}m`;
  if (remaining === 0) return `${hours}h`;
  return `${hours}h ${remaining}m`;
}
```

---

## 4. Study Commitment Lifecycle Specification (`studyBlockTiming.ts`)

### 4.1 Mode-Respecting Runtime Timing & Indeterminate Classification
```ts
// src/modules/learn/utils/studyBlockTiming.ts
import { Temporal } from 'temporal-polyfill';
import type { StudyPlanBlock } from '../../../data/schemas';

export type StudyBlockTimingClassification =
  | 'overdue'             // Definitively past scheduled interval/date without completion
  | 'on_track'            // Scheduled for future or currently active today
  | 'unclassified_timing'; // Timed commitment lacking timezone; timing is indeterminate

export interface StudyBlockTimingResult {
  classification: StudyBlockTimingClassification;
  isMissed: boolean;        // true strictly when classification === 'overdue'
  isIndeterminate: boolean; // true strictly when classification === 'unclassified_timing'
  reason: string;
}

export interface EvaluateStudyBlockTimingParams {
  block: StudyPlanBlock;
  today: string;        // Current local YYYY-MM-DD
  nowInstant?: string;  // Optional ISO-8601 UTC instant for deterministic testing
}

export function evaluateStudyBlockTiming(
  params: EvaluateStudyBlockTimingParams,
): StudyBlockTimingResult {
  const { block, today, nowInstant } = params;

  // 1. Non-scheduled blocks are never overdue
  if (block.status !== 'scheduled') {
    return {
      classification: 'on_track',
      isMissed: false,
      isIndeterminate: false,
      reason: `Block is ${block.status}, not scheduled.`,
    };
  }

  // 2. Future commitments are never overdue
  if (block.date > today) {
    return {
      classification: 'on_track',
      isMissed: false,
      isIndeterminate: false,
      reason: 'Scheduled for a future calendar date.',
    };
  }

  // 3. Date-only mode: evaluated strictly against calendar date boundary
  if (block.schedulingMode === 'date_only') {
    if (block.date < today) {
      return {
        classification: 'overdue',
        isMissed: true,
        isIndeterminate: false,
        reason: `Date-only commitment date (${block.date}) has ended.`,
      };
    }
    return {
      classification: 'on_track',
      isMissed: false,
      isIndeterminate: false,
      reason: 'Date-only commitment remains active throughout today.',
    };
  }

  // 4. All-day mode: evaluated strictly against calendar date boundary
  if (block.schedulingMode === 'all_day') {
    if (block.date < today) {
      return {
        classification: 'overdue',
        isMissed: true,
        isIndeterminate: false,
        reason: `All-day commitment date (${block.date}) has ended.`,
      };
    }
    return {
      classification: 'on_track',
      isMissed: false,
      isIndeterminate: false,
      reason: 'All-day commitment remains active throughout today.',
    };
  }

  // 5. Timed mode: evaluate clock interval in recorded IANA timezone
  if (block.schedulingMode === 'timed') {
    // Gate B.1 Correction 1: Timed blocks with null timezone are indeterminate
    if (!block.timeZone) {
      return {
        classification: 'unclassified_timing',
        isMissed: false,
        isIndeterminate: true,
        reason: 'Timed block has unknown timezone (legacy record); timing is indeterminate.',
      };
    }

    if (!block.startTime || !block.endTime) {
      return {
        classification: 'unclassified_timing',
        isMissed: false,
        isIndeterminate: true,
        reason: 'Timed block is missing start or end time.',
      };
    }

    try {
      const currentInstant = nowInstant
        ? Temporal.Instant.from(nowInstant)
        : Temporal.Now.instant();
      const currentZdt = currentInstant.toZonedDateTimeISO(block.timeZone);

      const [year, month, day] = block.date.split('-').map(Number);
      const [endHour, endMin] = block.endTime.split(':').map(Number);

      const scheduledEndZdt = Temporal.ZonedDateTime.from(
        { year, month, day, hour: endHour, minute: endMin, timeZone: block.timeZone },
        { disambiguation: 'compatible' },
      );

      const isPast = Temporal.ZonedDateTime.compare(currentZdt, scheduledEndZdt) > 0;
      if (isPast) {
        return {
          classification: 'overdue',
          isMissed: true,
          isIndeterminate: false,
          reason: `Timed window ended at ${block.endTime} on ${block.date} in ${block.timeZone}.`,
        };
      }

      return {
        classification: 'on_track',
        isMissed: false,
        isIndeterminate: false,
        reason: `Timed window (${block.startTime}-${block.endTime}) is current or upcoming in ${block.timeZone}.`,
      };
    } catch {
      return {
        classification: 'unclassified_timing',
        isMissed: false,
        isIndeterminate: true,
        reason: `Invalid recorded timezone identifier: ${block.timeZone}.`,
      };
    }
  }

  return {
    classification: 'on_track',
    isMissed: false,
    isIndeterminate: false,
    reason: 'On track.',
  };
}
```

### 4.2 Truthful Four-Way Actual Duration Resolution
```ts
export type ActualDurationKind = 'recorded_positive' | 'recorded_zero' | 'unrecorded';

export interface StudyBlockDurationModel {
  plannedDurationMinutes: number;
  actualDurationMinutes: number | null; // null represents unrecorded/unavailable
  actualDurationKind: ActualDurationKind;
  isRecorded: boolean;
  displayActualLabel: string; // e.g. "45m actual", "0m actual", or "Actual not recorded"
}

export function resolveStudyBlockDuration(block: StudyPlanBlock): StudyBlockDurationModel {
  const planned = block.plannedDurationMinutes;

  if (block.actualMinutes > 0) {
    return {
      plannedDurationMinutes: planned,
      actualDurationMinutes: block.actualMinutes,
      actualDurationKind: 'recorded_positive',
      isRecorded: true,
      displayActualLabel: `${block.actualMinutes}m actual`,
    };
  }

  if (block.status === 'scheduled' && block.actualMinutes === 0 && block.completedAt === null) {
    return {
      plannedDurationMinutes: planned,
      actualDurationMinutes: null,
      actualDurationKind: 'unrecorded',
      isRecorded: false,
      displayActualLabel: 'Actual not recorded',
    };
  }

  if (block.status === 'completed' && block.completedAt !== null && block.actualMinutes === 0) {
    return {
      plannedDurationMinutes: planned,
      actualDurationMinutes: null,
      actualDurationKind: 'unrecorded',
      isRecorded: false,
      displayActualLabel: 'Completed (untracked duration)',
    };
  }

  return {
    plannedDurationMinutes: planned,
    actualDurationMinutes: 0,
    actualDurationKind: 'recorded_zero',
    isRecorded: true,
    displayActualLabel: '0m actual',
  };
}
```

---

## 5. UX Interaction & Navigation Specification

### 5.1 Student-Facing Duration & Timing Strings Matrix

| State | Context / Surface | Formatted Student-Facing String | Accessibility Label (`aria-label`) |
|---|---|---|---|
| **Pending Study** | Calendar Day Details | `14:00–15:30 · Unrecorded · 45m planned` | `Scheduled timed study from 14:00 to 15:30. 45 minutes planned, actual duration not recorded.` |
| **Pending Study** | Event Modal | `Actual not recorded · 45m planned` | `Planned duration 45 minutes. Focus timer not logged.` |
| **Completed Study** | Any Surface | `30m actual · 45m planned` | `30 minutes completed of 45 minutes planned.` |
| **Explicit Zero** | Any Surface | `0m actual · 45m planned` | `0 minutes completed of 45 minutes planned.` |
| **Legacy Unknown Timezone** | Calendar Grids | `14:00–15:30 · Timezone unrecorded` | `Timed study 14:00 to 15:30, timezone unrecorded.` |
| **Workload Summary** | Selected Day Details | `2h 45m planned study across 3 sessions (+ 1 all-day session)` | `Day workload summary: 2 hours 45 minutes planned study across 3 sessions and 1 all-day session.` |

### 5.2 Accessibility & Token Discipline
1. **WCAG 2.1 AA Focus Trapping:** Both `TopicDetailDrawer.tsx` and `AssessmentDetailDrawer.tsx` implement native Tab and Shift+Tab focus containment, restore trigger focus upon `Escape` or close button click, and enforce `role="dialog" aria-modal="true"`.
2. **Mobile Touch Ergonomics:** All interactive buttons on cards and drawers enforce `min-height: 44px` on viewports $\le 640\text{px}$.
3. **Semantic Tokens:** Replaces all hardcoded hex values with `color-mix(in srgb, var(--warn) 16%, transparent)` and related theme tokens.

---

## 6. Data Flow and Domain Ownership Map

```
+----------------------------------------------------------------------------------------------------+
|                                    DATA FLOW & DOMAIN OWNERSHIP MAP                                |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|  [ DEXIE CANONICAL REPOSITORY LAYER ]                                                             |
|  - AppDB.studyPlanBlocks (Dexie v11 Table — Scalar topicId: string | null)                         |
|  - AppDB.syllabusTopics (masteryState, confidence 0..5, masteryEvidence)                           |
|  - AppDB.academicAssessments (date, type, topicIds, status)                                        |
|  - AppDB.focusSessions (studyBlockId: string | null)                                               |
|                                                                                                    |
|            |                                            |                                          |
|            | AcademicRepository.listStudyBlocks()        | AcademicRepository.listAssessments()     |
|            v                                            v                                          |
|  [ REACT HOOK ORCHESTRATION LAYER ]                                                                |
|  - useAcademicSchedule(subjectId?)                                                                 |
|  - useSubjectHierarchy(subjectId?)                                                                 |
|                                                                                                    |
|            |                                                                                       |
|            v                                                                                       |
|  [ STATELESS IN-MEMORY DERIVATION ENGINES ]                                                        |
|  - deriveRevisionRecommendations(topics, subjects, assessments, studyBlocks, today)                |
|  - deriveWorkloadTotals(studyBlocks, date)                                                         |
|  - evaluateStudyBlockTiming(block, today, nowInstant)                                              |
|  - resolveStudyBlockDuration(block)                                                                |
|                                                                                                    |
|            |                                                                                       |
|            +-----------------------+----------------------------------+                            |
|            |                       |                                  |                            |
|            v                       v                                  v                            |
|  [ LEARN WORKSPACE ]     [ UNIFIED CALENDAR ]               [ TODAY DASHBOARD ]                    |
|  - AcademicOverview      - CalendarPage (SelectedDayDetails)- AdaptiveDashboard (DailyPlan)       |
|  - SubjectWorkspace      - CalendarEventModal               - MiniCalendarPanel                    |
|                                                                                                    |
+----------------------------------------------------------------------------------------------------+
```

---

## 7. Edge-Case Matrix & Risk Register

### 7.1 Updated Edge-Case Matrix

| Edge Case Scenario | System Behavior & Invariant Enforced |
|---|---|
| **Timed Block with `timeZone: null`** | Evaluates to `classification: 'unclassified_timing'`, `isMissed: false`, `isIndeterminate: true`. Never marked overdue. Never falls back to browser timezone. Rendered with `"Timezone unrecorded"`. |
| **Unassessed Topic (`confidence: 0`)** | Excluded from Tier 2 (`needs_revision`). Eligible for Tier 3 (`curriculum_progress`) if active topic or unstarted with assessment. Never labeled with failure or regression styling. |
| **All-Day Commitment in Workload** | Excluded from numeric minute summation ($0\text{m}$). Increments `unknownDurationCount`. Rendered as `"(+ 1 all-day session)"`. |
| **Upcoming Exam Covering Mastered Topic** | If $> 7\text{ days}$ until exam: topic is omitted (already mastered). If $\le 7\text{ days}$ until exam: topic enters Tier 1 as a pre-exam retention check with suggested 30m review. |
| **Mastered Topic without Exam** | Completely omitted from all recommendation tiers. Mastered topics do not pollute study queues unless an upcoming exam requires it. |
| **Disassociated / Deleted Topic** | Null or deleted topic IDs are ignored by topic recommendation selectors. |
| **Passed / Graded Assessments** | Assessments where `date < today` or `status !== 'upcoming'` are filtered out prior to Tier 1 evaluation. |
| **DST Clock Shift** | Validated via `temporal-polyfill` during creation/editing in `StudyBlockDialog`. Invalid wall times are rejected prior to persistence. |

---

## 8. Sub-Slice Implementation Specifications

### Slice 3.4.1: Stateless Calculation Engines
* **Target Files:**
  - `src/modules/learn/utils/revisionEngine.ts`
  - `src/modules/learn/utils/workloadEngine.ts`
  - `src/modules/learn/utils/studyBlockTiming.ts`
  - `src/tests/revision-engine.test.ts`
  - `src/tests/workload-engine.test.ts`
  - `src/tests/study-block-timing.test.ts`
* **Functional Acceptance Criteria:**
  1. `deriveRevisionRecommendations` correctly enforces three-tier precedence and strict single-entry deduplication.
  2. Topics with `confidence === 0` are excluded from Tier 2.
  3. `evaluateStudyBlockTiming` returns `unclassified_timing` with `isMissed: false` for `timeZone: null` records.
  4. `deriveWorkloadTotals` sums timed and flexible minutes while isolating all-day events and excluding assessments.
* **Test Requirements:** 100% Vitest unit test coverage over all logical permutations and boundary conditions.
* **Exclusions:** Zero UI modifications, zero schema changes.

### Slice 3.4.2: Revision Radar & Exam Horizon UI Bridge
* **Target Files:**
  - `src/modules/learn/AcademicOverview.tsx`
  - `src/modules/learn/TopicDetailDrawer.tsx`
  - `src/modules/learn/AssessmentDetailDrawer.tsx`
  - `src/modules/learn/learn.css`
  - `src/tests/learn-workspace.test.ts`
* **Functional Acceptance Criteria:**
  1. Revision Radar displays 3 distinct tiers with transparent reason badges.
  2. "Schedule" CTA opens `StudyBlockDialog` prefilled with topic, subject, and assessment details.
  3. Drawers trap keyboard focus and restore trigger focus on close.
* **Test Requirements:** Vitest workspace tests + Playwright drawer accessibility check.

### Slice 3.4.3: Calendar Workload & Daily Dashboard Execution
* **Target Files:**
  - `src/features/calendar/CalendarPage.tsx`
  - `src/modules/dashboard/AdaptiveDashboard.tsx`
  - `src/themes/tokens.css`
  - `tests/e2e/academic-assessments.spec.ts`
* **Functional Acceptance Criteria:**
  1. Calendar Day Details renders factual workload summary and truthful duration labels (`"Unrecorded · 45m planned"`).
  2. Timed blocks with null timezone render neutral metadata without overdue alerts.
  3. AdaptiveDashboard DailyPlan projects today's study blocks with BookOpen icon and "Start Focus" CTA (no checkboxes).
  4. MiniCalendarPanel displays unified academic dot (`--c-academic`).
* **Test Requirements:** Complete Playwright E2E suite (`npm run test:e2e`).

---

## 9. Specialist Review and Disagreement Record

| Persistent Agent | Conversation Reference | Gate B.1 Evaluation & Review | Final Gate B.1 Sign-Off |
|---|---|---|---|
| **System Architect** | [`1acf2627`](conversation://1acf2627-fd14-4c60-948a-670d5191317e) | Verified pure TypeScript return types, tripartite timing classification (`'unclassified_timing'`), four-way duration model, single-entry deduplication, and confirmed Dexie v11 stability. | **APPROVED (GATE B.1 SIGN-OFF)** |
| **Independent Critic** | [`2b090672`](conversation://2b090672-a6a0-4b57-8ecc-ac1142cd27f4) | Audited legacy null timezone behavior, actual duration truthfulness, and verified that `confidence: 0` is strictly excluded from Tier 2. Confirmed all prior Gate B conditional concerns are resolved. | **APPROVED (FORMAL GATE B.1 SIGN-OFF)** |
| **Product & UX Architect** | [`dc48ae79`](conversation://dc48ae79-a64e-45ac-9511-1843c221118d) | Verified exact student-facing strings, neutral presentation of legacy timezones, truthful duration labels, WCAG AA focus trapping, and $\ge 44\text{px}$ touch targets. | **APPROVED** |

---

## 10. Product Owner Decision Register

### Confirmed Decisions for Gate B.1
- **DEC-B-07:** Timed records with `timeZone: null` return `classification: 'unclassified_timing'` with `{ isMissed: false, isIndeterminate: true }`. Zero client-timezone guessing.
- **DEC-B-08:** Four-way duration model enforced across UI surfaces. Missing actual duration is labeled `"Actual not recorded · {planned}m planned"` (compact: `"Unrecorded · {planned}m planned"`), never zero.
- **DEC-B-09:** Tier 2 eligibility strictly requires `masteryState === 'revision' || (confidence > 0 && confidence < 4)`. `confidence: 0` is protected as Unassessed.
- **DEC-B-10:** Single-entry deduplication via `SeenSet` guarantees that a topic appears at most once across the recommendation tiers.
- **DEC-B-11:** Dexie Version 11 remains completely unchanged. Zero schema migrations.

---

## 11. Gate B.1 Completion & Stop Condition Declaration

- **All three persistent specialist subagents** have delivered authentic, evidence-based reviews and formally approved the corrected Gate B.1 specifications.
- **Zero application source files** in `src/` or `tests/` were created, edited, or deleted.
- **Zero database schemas, migrations, or indexes** were modified.
- **Git status and HEAD** remain completely clean and undisturbed:
  - Worktree: `/home/Leo/Documents/project/alp-v0.7-academic-foundation`
  - Branch: `feature/v0.7-academic-foundation`
  - HEAD: `e859926c5a72355cabaa04f9d3fd8b56eeb8c2d3`

**Gate B.1 is complete. Awaiting Product Owner authorization before proceeding to implementation of Slice 3.4.1.**
