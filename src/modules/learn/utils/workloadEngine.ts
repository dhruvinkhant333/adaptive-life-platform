import type { StudyPlanBlock } from '../../../data/schemas';
import { calculateIntervalMinutes } from '../../../data/schemas/studyPlanBlocks';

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

export function formatMinutesToHours(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours === 0) return `${remaining}m`;
  if (remaining === 0) return `${hours}h`;
  return `${hours}h ${remaining}m`;
}

/**
 * Factual workload aggregation engine.
 * Sums only explicitly known planned durations and isolates all-day events.
 * Strictly excludes academic assessments from study minute summations.
 */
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
      // All-day blocks represent full-day commitments; we do NOT invent minutes.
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
