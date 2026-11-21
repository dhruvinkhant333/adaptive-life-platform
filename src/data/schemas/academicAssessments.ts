import { z } from 'zod';
import { DateKeySchema } from './dateKey';
import { validateWallTimeInTimeZone } from './studyPlanBlocks';

export const AcademicAssessmentTypeSchema = z.enum([
  'exam',          // Major midterm or final examination
  'quiz',          // Short in-class or online quiz
  'assignment',    // Actionable submission milestone
  'project',       // Capstone or term project presentation/code
  'presentation',  // Oral presentation / viva
  'lab',           // Laboratory practical exam or evaluation
]);
export type AcademicAssessmentType = z.infer<typeof AcademicAssessmentTypeSchema>;

export const AcademicAssessmentStatusSchema = z.enum(['upcoming', 'completed', 'graded']);
export type AcademicAssessmentStatus = z.infer<typeof AcademicAssessmentStatusSchema>;

/**
 * AcademicAssessmentSchema
 * Represents a grade-bearing evaluation or academic milestone.
 */
export const AcademicAssessmentSchema = z.object({
  id: z.string().trim().min(1, 'Assessment ID is required'),
  subjectId: z.string().trim().min(1, 'Subject ID is required'),
  title: z.string().trim().min(1, 'Assessment title is required').max(200),
  type: AcademicAssessmentTypeSchema.default('exam'),
  date: DateKeySchema,
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Start time must be 24-hour HH:mm').nullable().default(null),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'End time must be 24-hour HH:mm').nullable().default(null),
  timeZone: z.string().min(1).nullable().default(null),
  location: z.string().trim().max(200).nullable().default(null),
  weightage: z.number().min(0, 'Weightage cannot be negative').max(100, 'Weightage cannot exceed 100%').nullable().default(null),
  unitIds: z.array(z.string().trim().min(1)).default([]),
  topicIds: z.array(z.string().trim().min(1)).default([]),
  status: AcademicAssessmentStatusSchema.default('upcoming'),
  score: z.number().min(0, 'Score cannot be negative').nullable().default(null),
  maxScore: z.number().min(0, 'Max score cannot be negative').nullable().default(null),
  description: z.string().trim().max(2000).default(''),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).refine((a) => {
  if (a.time && a.endTime) {
    return a.endTime > a.time;
  }
  return true;
}, {
  message: 'End time must follow start time',
  path: ['endTime'],
}).refine((a) => {
  if (a.score !== null && a.maxScore !== null) {
    return a.score <= a.maxScore;
  }
  return true;
}, {
  message: 'Score cannot exceed maxScore',
  path: ['score'],
}).refine((a) => a.updatedAt >= a.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
}).superRefine((a, ctx) => {
  if (a.time && a.timeZone) {
    const startCheck = validateWallTimeInTimeZone(a.date, a.time, a.timeZone);
    if (!startCheck.valid) {
      ctx.addIssue({
        code: 'custom',
        message: startCheck.error ?? 'Invalid time in timezone',
        path: ['time'],
      });
    }
    if (a.endTime) {
      const endCheck = validateWallTimeInTimeZone(a.date, a.endTime, a.timeZone);
      if (!endCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          message: endCheck.error ?? 'Invalid endTime in timezone',
          path: ['endTime'],
        });
      }
    }
  }
});
export type AcademicAssessment = z.infer<typeof AcademicAssessmentSchema>;

export const AcademicAssessmentInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  subjectId: AcademicAssessmentSchema.shape.subjectId,
  title: AcademicAssessmentSchema.shape.title,
  type: AcademicAssessmentTypeSchema.default('exam'),
  date: DateKeySchema,
  time: AcademicAssessmentSchema.shape.time.default(null),
  endTime: AcademicAssessmentSchema.shape.endTime.default(null),
  timeZone: AcademicAssessmentSchema.shape.timeZone.default(null),
  location: AcademicAssessmentSchema.shape.location.default(null),
  weightage: AcademicAssessmentSchema.shape.weightage.default(null),
  unitIds: z.array(z.string().trim().min(1)).default([]),
  topicIds: z.array(z.string().trim().min(1)).default([]),
  status: AcademicAssessmentStatusSchema.default('upcoming'),
  score: AcademicAssessmentSchema.shape.score.default(null),
  maxScore: AcademicAssessmentSchema.shape.maxScore.default(null),
  description: AcademicAssessmentSchema.shape.description.default(''),
}).refine((a) => {
  if (a.time && a.endTime) {
    return a.endTime > a.time;
  }
  return true;
}, {
  message: 'End time must follow start time',
  path: ['endTime'],
}).refine((a) => {
  if (a.score !== null && a.maxScore !== null) {
    return a.score <= a.maxScore;
  }
  return true;
}, {
  message: 'Score cannot exceed maxScore',
  path: ['score'],
}).superRefine((a, ctx) => {
  if (a.time) {
    if (!a.timeZone) {
      ctx.addIssue({
        code: 'custom',
        message: 'Timed academic assessments must specify a valid IANA timezone',
        path: ['timeZone'],
      });
      return;
    }
    const startCheck = validateWallTimeInTimeZone(a.date, a.time, a.timeZone);
    if (!startCheck.valid) {
      ctx.addIssue({
        code: 'custom',
        message: startCheck.error ?? 'Invalid time in timezone',
        path: ['time'],
      });
    }
    if (a.endTime) {
      const endCheck = validateWallTimeInTimeZone(a.date, a.endTime, a.timeZone);
      if (!endCheck.valid) {
        ctx.addIssue({
          code: 'custom',
          message: endCheck.error ?? 'Invalid endTime in timezone',
          path: ['endTime'],
        });
      }
    }
  }
});
export type AcademicAssessmentInput = z.input<typeof AcademicAssessmentInputSchema>;

export const AcademicAssessmentUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Assessment title is required').max(200).optional(),
  type: AcademicAssessmentTypeSchema.optional(),
  date: DateKeySchema.optional(),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Start time must be 24-hour HH:mm').nullable().optional(),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'End time must be 24-hour HH:mm').nullable().optional(),
  timeZone: z.string().min(1).nullable().optional(),
  location: z.string().trim().max(200).nullable().optional(),
  weightage: z.number().min(0, 'Weightage cannot be negative').max(100, 'Weightage cannot exceed 100%').nullable().optional(),
  unitIds: z.array(z.string().trim().min(1)).optional(),
  topicIds: z.array(z.string().trim().min(1)).optional(),
  status: AcademicAssessmentStatusSchema.optional(),
  score: z.number().min(0, 'Score cannot be negative').nullable().optional(),
  maxScore: z.number().min(0, 'Max score cannot be negative').nullable().optional(),
  description: z.string().trim().max(2000).optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one field is required to update');
export type AcademicAssessmentUpdate = z.infer<typeof AcademicAssessmentUpdateSchema>;
