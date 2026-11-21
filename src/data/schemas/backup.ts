import { z } from 'zod';
import {
  FocusSessionSchema, HabitLogSchema, HabitScheduleSchema, HabitSchema, LayoutSchema, PreferencesSchema,
  PersonalEventSchema, ProjectSchema, RoutineItemSchema, RoutineSchema, TaskSchema, TaskV1Schema,
  NoteRecordSchema, AcademicProfileSchema, SubjectSchema, SyllabusUnitSchema, SyllabusTopicSchema,
  AcademicAssessmentSchema, StudyPlanBlockSchema,
} from './index';

export const BACKUP_FORMAT = 'adaptive-life-platform-backup';
export const BACKUP_VERSION = 11;

const LegacyPreferencesSchema = PreferencesSchema.omit({ showCompletedTasks: true, showCompletedByContext: true });
const PreferencesV4Schema = PreferencesSchema.omit({ showCompletedByContext: true });
const HabitV5Schema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(100),
  frequency: z.enum(['daily', 'weekly']),
  weeklyTarget: z.number().int().min(1).max(7),
  archived: z.boolean(),
  createdAt: z.number(),
});

export const BackupDataV1Schema = z.object({
  tasks: z.array(TaskV1Schema),
  habits: z.array(HabitV5Schema),
  habitLogs: z.array(HabitLogSchema),
  focusSessions: z.array(FocusSessionSchema),
  preferences: z.array(LegacyPreferencesSchema).max(1),
  layouts: z.array(LayoutSchema),
});

export const BackupFileV1Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  exportedAt: z.string().datetime(),
  data: BackupDataV1Schema,
});

export const BackupDataV2Schema = z.object({
  tasks: z.array(TaskSchema),
  projects: z.array(ProjectSchema),
  habits: z.array(HabitV5Schema),
  habitLogs: z.array(HabitLogSchema),
  focusSessions: z.array(FocusSessionSchema),
  preferences: z.array(LegacyPreferencesSchema).max(1),
  layouts: z.array(LayoutSchema),
});

export const BackupFileV2Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(2),
  exportedAt: z.string().datetime(),
  data: BackupDataV2Schema,
});

export const BackupDataV3Schema = BackupDataV2Schema;
export const BackupFileV3Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(3),
  exportedAt: z.string().datetime(),
  data: BackupDataV3Schema,
});

export const BackupDataV4Schema = z.object({
  ...BackupDataV2Schema.shape,
  preferences: z.array(PreferencesV4Schema).max(1),
});
export const BackupFileV4Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(4),
  exportedAt: z.string().datetime(),
  data: BackupDataV4Schema,
});

export const BackupDataV5Schema = z.object({
  ...BackupDataV2Schema.shape,
  preferences: z.array(PreferencesSchema).max(1),
});
export const BackupFileV5Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(5),
  exportedAt: z.string().datetime(),
  data: BackupDataV5Schema,
});

export const BackupDataV6Schema = z.object({
  ...BackupDataV2Schema.shape,
  habits: z.array(HabitSchema),
  preferences: z.array(PreferencesSchema).max(1),
  habitSchedules: z.array(HabitScheduleSchema),
  routines: z.array(RoutineSchema),
  routineItems: z.array(RoutineItemSchema),
});
export const BackupFileV6Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(6),
  exportedAt: z.string().datetime(),
  data: BackupDataV6Schema,
});
export const BackupDataV7Schema = BackupDataV6Schema.extend({
  personalEvents: z.array(PersonalEventSchema),
});
export const BackupFileV7Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(7),
  exportedAt: z.string().datetime(),
  data: BackupDataV7Schema,
});
export const BackupDataV8Schema = BackupDataV7Schema.extend({
  notes: z.array(NoteRecordSchema),
});
export const BackupFileV8Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(8),
  exportedAt: z.string().datetime(),
  data: BackupDataV8Schema,
});
export const BackupDataV9Schema = BackupDataV8Schema.extend({
  academicProfiles: z.array(AcademicProfileSchema).default([]),
  subjects: z.array(SubjectSchema).default([]),
  syllabusUnits: z.array(SyllabusUnitSchema).default([]),
  syllabusTopics: z.array(SyllabusTopicSchema).default([]),
});
export const BackupFileV9Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(9),
  exportedAt: z.string().datetime(),
  data: BackupDataV9Schema,
});
export const BackupDataV10Schema = BackupDataV9Schema.extend({
  academicAssessments: z.array(AcademicAssessmentSchema).default([]),
  studyPlanBlocks: z.array(StudyPlanBlockSchema).default([]),
});
export const BackupFileV10Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(10),
  exportedAt: z.string().datetime(),
  data: BackupDataV10Schema,
});
export const BackupDataV11Schema = BackupDataV10Schema;
export const BackupDataSchema = BackupDataV11Schema;
export const BackupFileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string().datetime(),
  data: BackupDataSchema,
});
export const BackupImportFileSchema = z.discriminatedUnion('version', [
  BackupFileV1Schema, BackupFileV2Schema, BackupFileV3Schema, BackupFileV4Schema, BackupFileV5Schema,
  BackupFileV6Schema, BackupFileV7Schema, BackupFileV8Schema, BackupFileV9Schema, BackupFileV10Schema, BackupFileSchema,
]);

export type BackupDataV1 = z.infer<typeof BackupDataV1Schema>;
export type BackupDataV2 = z.infer<typeof BackupDataV2Schema>;
export type BackupDataV3 = z.infer<typeof BackupDataV3Schema>;
export type BackupDataV4 = z.infer<typeof BackupDataV4Schema>;
export type BackupDataV5 = z.infer<typeof BackupDataV5Schema>;
export type BackupDataV6 = z.infer<typeof BackupDataV6Schema>;
export type BackupDataV7 = z.infer<typeof BackupDataV7Schema>;
export type BackupDataV8 = z.infer<typeof BackupDataV8Schema>;
export type BackupDataV9 = z.infer<typeof BackupDataV9Schema>;
export type BackupDataV10 = z.infer<typeof BackupDataV10Schema>;
export type BackupData = z.infer<typeof BackupDataSchema>;
export type BackupFileV1 = z.infer<typeof BackupFileV1Schema>;
export type BackupFileV2 = z.infer<typeof BackupFileV2Schema>;
export type BackupFileV3 = z.infer<typeof BackupFileV3Schema>;
export type BackupFileV4 = z.infer<typeof BackupFileV4Schema>;
export type BackupFileV5 = z.infer<typeof BackupFileV5Schema>;
export type BackupFileV6 = z.infer<typeof BackupFileV6Schema>;
export type BackupFileV7 = z.infer<typeof BackupFileV7Schema>;
export type BackupFileV8 = z.infer<typeof BackupFileV8Schema>;
export type BackupFileV9 = z.infer<typeof BackupFileV9Schema>;
export type BackupFileV10 = z.infer<typeof BackupFileV10Schema>;
export type BackupFile = z.infer<typeof BackupFileSchema>;
export type BackupImportFile = z.infer<typeof BackupImportFileSchema>;

export const BackupCountsSchema = z.object({
  tasks: z.number().int().nonnegative(),
  projects: z.number().int().nonnegative(),
  habits: z.number().int().nonnegative(),
  habitLogs: z.number().int().nonnegative(),
  habitSchedules: z.number().int().nonnegative(),
  routines: z.number().int().nonnegative(),
  routineItems: z.number().int().nonnegative(),
  personalEvents: z.number().int().nonnegative(),
  notes: z.number().int().nonnegative(),
  focusSessions: z.number().int().nonnegative(),
  preferences: z.number().int().nonnegative(),
  layouts: z.number().int().nonnegative(),
  academicProfiles: z.number().int().nonnegative(),
  subjects: z.number().int().nonnegative(),
  syllabusUnits: z.number().int().nonnegative(),
  syllabusTopics: z.number().int().nonnegative(),
  academicAssessments: z.number().int().nonnegative(),
  studyPlanBlocks: z.number().int().nonnegative(),
});
export type BackupCounts = z.infer<typeof BackupCountsSchema>;

export const ImportReportSchema = z.object({
  added: BackupCountsSchema,
  skippedDuplicates: BackupCountsSchema,
  skippedReferences: BackupCountsSchema,
  skippedConflicts: BackupCountsSchema,
});
export type ImportReport = z.infer<typeof ImportReportSchema>;
