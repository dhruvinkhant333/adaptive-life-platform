import { z } from 'zod';
import { Temporal } from 'temporal-polyfill';
import { DateKeySchema } from './dateKey';

export const StudyPlanBlockTypeSchema = z.enum([
  'study',            // General conceptual study
  'revision',         // Active recall / review of regressed topic
  'assignment_work',  // Work on an assignment deliverable
  'exam_prep',        // Intensive exam preparation
]);
export type StudyPlanBlockType = z.infer<typeof StudyPlanBlockTypeSchema>;

export const StudyPlanBlockStatusSchema = z.enum([
  'scheduled',           // Upcoming planned block
  'in_progress',         // Active focus timer running
  'completed',           // Planned study duration completed
  'partially_completed', // Some focus time recorded, but under target threshold
  'missed',              // Scheduled time passed with 0 minutes completed
  'cancelled',           // User dismissed or cancelled
]);
export type StudyPlanBlockStatus = z.infer<typeof StudyPlanBlockStatusSchema>;

export const StudyPlanBlockSchedulingModeSchema = z.enum([
  'date_only', // Dated intention without reserved time slot
  'all_day',   // Explicit full-day commitment occupying the all-day calendar lane
  'timed',     // Reserved clock interval with start and end times
]);
export type StudyPlanBlockSchedulingMode = z.infer<typeof StudyPlanBlockSchedulingModeSchema>;

export function parseTimeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function calculateIntervalMinutes(startTime: string, endTime: string): number {
  return parseTimeToMinutes(endTime) - parseTimeToMinutes(startTime);
}

export function validateWallTimeInTimeZone(
  date: string,
  time: string,
  timeZone: string,
): { valid: boolean; error?: string } {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    return { valid: false, error: `Invalid IANA timezone identifier: ${timeZone}` };
  }
  try {
    const [year, month, day] = date.split('-').map(Number);
    const [hour, minute] = time.split(':').map(Number);
    Temporal.ZonedDateTime.from(
      { year, month, day, hour, minute, timeZone },
      { disambiguation: 'reject' },
    );
    return { valid: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      valid: false,
      error: `The local time ${time} on ${date} is invalid or ambiguous in ${timeZone} due to Daylight Saving Time (${msg}).`,
    };
  }
}

const BaseStudyPlanBlockSchema = z.object({
  id: z.string().trim().min(1, 'Block ID is required'),
  subjectId: z.string().trim().min(1, 'Subject ID is required'),
  topicId: z.string().trim().min(1).nullable().default(null),
  assessmentId: z.string().trim().min(1).nullable().default(null),
  title: z.string().trim().min(1, 'Title is required').max(200),
  date: DateKeySchema,
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Start time must be 24-hour HH:mm').nullable().default(null),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'End time must be 24-hour HH:mm').nullable().default(null),
  plannedDurationMinutes: z.number().int().min(5, 'Minimum planned duration is 5 minutes').max(480, 'Maximum planned duration is 480 minutes (8 hours)').default(45),
  actualMinutes: z.number().int().min(0, 'Actual minutes cannot be negative').default(0),
  blockType: StudyPlanBlockTypeSchema.default('study'),
  status: StudyPlanBlockStatusSchema.default('scheduled'),
  schedulingMode: StudyPlanBlockSchedulingModeSchema.optional(),
  timeZone: z.string().min(1).nullable().default(null),
  notes: z.string().trim().max(1000).default(''),
  completedAt: z.number().int().nullable().default(null),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

/**
 * StudyPlanBlockSchema
 * Represents an intentional study or revision time block scheduled onto the calendar.
 */
export const StudyPlanBlockSchema = BaseStudyPlanBlockSchema.transform((b) => {
  let mode = b.schedulingMode;
  if (!mode) {
    mode = (b.startTime !== null && b.endTime !== null) ? 'timed' : 'date_only';
  }
  return {
    ...b,
    schedulingMode: mode,
  };
}).superRefine((b, ctx) => {
  if (b.schedulingMode === 'timed') {
    if (!b.startTime || !b.endTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'Timed study blocks must specify both startTime and endTime',
        path: ['startTime'],
      });
      return;
    }
    if (b.endTime <= b.startTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'End time must follow start time within the same day',
        path: ['endTime'],
      });
      return;
    }
    const interval = calculateIntervalMinutes(b.startTime, b.endTime);
    if (b.plannedDurationMinutes !== interval) {
      ctx.addIssue({
        code: 'custom',
        message: `Timed study block planned duration (${b.plannedDurationMinutes}m) must equal the reserved interval (${interval}m)`,
        path: ['plannedDurationMinutes'],
      });
    }
    // Note: Persisted schema accepts timeZone: null for legacy records migrated from v10.
    if (b.timeZone) {
      const startCheck = validateWallTimeInTimeZone(b.date, b.startTime, b.timeZone);
      if (!startCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          message: startCheck.error ?? 'Invalid start time in timezone',
          path: ['startTime'],
        });
      }
      const endCheck = validateWallTimeInTimeZone(b.date, b.endTime, b.timeZone);
      if (!endCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          message: endCheck.error ?? 'Invalid end time in timezone',
          path: ['endTime'],
        });
      }
    }
  } else {
    // date_only or all_day
    if (b.startTime !== null || b.endTime !== null) {
      ctx.addIssue({
        code: 'custom',
        message: `${b.schedulingMode} blocks must not have start or end times`,
        path: ['startTime'],
      });
    }
  }
  if (b.updatedAt < b.createdAt) {
    ctx.addIssue({
      code: 'custom',
      message: 'updatedAt cannot be earlier than createdAt',
      path: ['updatedAt'],
    });
  }
});
export type StudyPlanBlock = z.infer<typeof StudyPlanBlockSchema>;

export const StudyPlanBlockInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  subjectId: BaseStudyPlanBlockSchema.shape.subjectId,
  topicId: BaseStudyPlanBlockSchema.shape.topicId.default(null),
  assessmentId: BaseStudyPlanBlockSchema.shape.assessmentId.default(null),
  title: BaseStudyPlanBlockSchema.shape.title,
  date: DateKeySchema,
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Start time must be 24-hour HH:mm').nullable().optional().default(null),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'End time must be 24-hour HH:mm').nullable().optional().default(null),
  plannedDurationMinutes: z.number().int().min(5).max(480).optional(),
  actualMinutes: BaseStudyPlanBlockSchema.shape.actualMinutes.default(0),
  blockType: StudyPlanBlockTypeSchema.default('study'),
  status: StudyPlanBlockStatusSchema.default('scheduled'),
  schedulingMode: StudyPlanBlockSchedulingModeSchema.optional(),
  timeZone: z.string().min(1).nullable().optional().default(null),
  notes: BaseStudyPlanBlockSchema.shape.notes.default(''),
  completedAt: BaseStudyPlanBlockSchema.shape.completedAt.default(null),
}).transform((input) => {
  let mode = input.schedulingMode;
  if (!mode) {
    mode = (input.startTime !== null && input.endTime !== null) ? 'timed' : 'date_only';
  }
  let duration = input.plannedDurationMinutes;
  if (mode === 'timed' && input.startTime && input.endTime && duration === undefined) {
    duration = calculateIntervalMinutes(input.startTime, input.endTime);
  }
  return {
    ...input,
    schedulingMode: mode,
    plannedDurationMinutes: duration ?? 45,
  };
}).superRefine((b, ctx) => {
  if (b.schedulingMode === 'timed') {
    if (!b.startTime || !b.endTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'Timed study blocks must specify both startTime and endTime',
        path: ['startTime'],
      });
      return;
    }
    if (b.endTime <= b.startTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'End time must follow start time within the same day',
        path: ['endTime'],
      });
      return;
    }
    const interval = calculateIntervalMinutes(b.startTime, b.endTime);
    if (b.plannedDurationMinutes !== interval) {
      ctx.addIssue({
        code: 'custom',
        message: `Timed study block planned duration (${b.plannedDurationMinutes}m) must equal the reserved interval (${interval}m)`,
        path: ['plannedDurationMinutes'],
      });
    }
    if (!b.timeZone) {
      ctx.addIssue({
        code: 'custom',
        message: 'Timed study blocks must specify a valid IANA timezone',
        path: ['timeZone'],
      });
      return;
    }
    const startCheck = validateWallTimeInTimeZone(b.date, b.startTime, b.timeZone);
    if (!startCheck.valid) {
      ctx.addIssue({
        code: 'custom',
        message: startCheck.error ?? 'Invalid start time in timezone',
        path: ['startTime'],
      });
    }
    const endCheck = validateWallTimeInTimeZone(b.date, b.endTime, b.timeZone);
    if (!endCheck.valid) {
      ctx.addIssue({
        code: 'custom',
        message: endCheck.error ?? 'Invalid end time in timezone',
        path: ['endTime'],
      });
    }
  } else {
    if (b.startTime !== null || b.endTime !== null) {
      ctx.addIssue({
        code: 'custom',
        message: `${b.schedulingMode} blocks must not have start or end times`,
        path: ['startTime'],
      });
    }
  }
});
export type StudyPlanBlockInput = z.input<typeof StudyPlanBlockInputSchema>;

export const StudyPlanBlockUpdateSchema = z.object({
  topicId: BaseStudyPlanBlockSchema.shape.topicId.optional(),
  assessmentId: BaseStudyPlanBlockSchema.shape.assessmentId.optional(),
  title: BaseStudyPlanBlockSchema.shape.title.optional(),
  date: DateKeySchema.optional(),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  plannedDurationMinutes: z.number().int().min(5).max(480).optional(),
  actualMinutes: BaseStudyPlanBlockSchema.shape.actualMinutes.optional(),
  blockType: StudyPlanBlockTypeSchema.optional(),
  status: StudyPlanBlockStatusSchema.optional(),
  schedulingMode: StudyPlanBlockSchedulingModeSchema.optional(),
  timeZone: z.string().min(1).nullable().optional(),
  notes: BaseStudyPlanBlockSchema.shape.notes.optional(),
  completedAt: BaseStudyPlanBlockSchema.shape.completedAt.optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one field is required to update');
export type StudyPlanBlockUpdate = z.infer<typeof StudyPlanBlockUpdateSchema>;
