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
  today: string;        // Local YYYY-MM-DD
  nowInstant?: string;  // Optional ISO-8601 UTC instant for deterministic testing
}

/**
 * Pure evaluation of study block overdue status respecting scheduling modes and timezones.
 * Zero Dexie database writes.
 */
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

export type ActualDurationKind = 'recorded_positive' | 'recorded_zero' | 'unrecorded';

export interface StudyBlockDurationModel {
  plannedDurationMinutes: number;
  actualDurationMinutes: number | null; // null represents unrecorded/unavailable
  actualDurationKind: ActualDurationKind;
  isRecorded: boolean;
  displayActualLabel: string; // e.g. "45m actual", "0m actual", or "Actual not recorded"
}

/**
 * Resolves truthful duration accounting semantics.
 * Decouples schema default actualMinutes: 0 from student-facing display.
 */
export function resolveStudyBlockDuration(block: {
  plannedDurationMinutes: number;
  actualMinutes?: number | null;
  status?: string;
  completedAt?: number | null;
}): StudyBlockDurationModel {
  const planned = block.plannedDurationMinutes;
  const actual = block.actualMinutes ?? 0;

  if (actual > 0) {
    return {
      plannedDurationMinutes: planned,
      actualDurationMinutes: actual,
      actualDurationKind: 'recorded_positive',
      isRecorded: true,
      displayActualLabel: `${actual}m actual`,
    };
  }

  if (
    (!block.status || block.status === 'scheduled') &&
    actual === 0 &&
    (block.completedAt === null || block.completedAt === undefined)
  ) {
    return {
      plannedDurationMinutes: planned,
      actualDurationMinutes: null,
      actualDurationKind: 'unrecorded',
      isRecorded: false,
      displayActualLabel: 'Actual not recorded',
    };
  }

  if (block.status === 'completed' && block.completedAt && actual === 0) {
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

/**
 * Formats truthful duration accounting strings across Calendar, Dashboard, and Subject Workspace.
 */
export function formatDurationAccounting(
  plannedMinutes: number,
  actualMinutes?: number | null,
  status?: string,
  variant: 'full' | 'compact' = 'compact',
): string {
  const model = resolveStudyBlockDuration({
    plannedDurationMinutes: plannedMinutes,
    actualMinutes,
    status,
  });

  if (model.actualDurationKind === 'recorded_positive') {
    return `${model.actualDurationMinutes}m actual · ${plannedMinutes}m planned`;
  }

  if (model.actualDurationKind === 'recorded_zero') {
    return `0m actual · ${plannedMinutes}m planned`;
  }

  const unrecordedLabel = variant === 'compact' ? 'Unrecorded' : 'Actual not recorded';
  return `${unrecordedLabel} · ${plannedMinutes}m planned`;
}
