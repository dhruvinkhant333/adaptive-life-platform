import { z } from 'zod';
import {
  FocusSessionSchema, HabitLogSchema, HabitSchema, LayoutSchema, PreferencesSchema, ProjectSchema, TaskSchema, TaskV1Schema,
} from './index';

export const BACKUP_FORMAT = 'adaptive-life-platform-backup';
export const BACKUP_VERSION = 5;

const LegacyPreferencesSchema = PreferencesSchema.omit({ showCompletedTasks: true, showCompletedByContext: true });
const PreferencesV4Schema = PreferencesSchema.omit({ showCompletedByContext: true });

export const BackupDataV1Schema = z.object({
  tasks: z.array(TaskV1Schema),
  habits: z.array(HabitSchema),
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
  habits: z.array(HabitSchema),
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

export const BackupDataSchema = z.object({
  ...BackupDataV2Schema.shape,
  preferences: z.array(PreferencesSchema).max(1),
});
export const BackupFileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string().datetime(),
  data: BackupDataSchema,
});
export const BackupImportFileSchema = z.discriminatedUnion('version', [
  BackupFileV1Schema, BackupFileV2Schema, BackupFileV3Schema, BackupFileV4Schema, BackupFileSchema,
]);

export type BackupDataV1 = z.infer<typeof BackupDataV1Schema>;
export type BackupDataV2 = z.infer<typeof BackupDataV2Schema>;
export type BackupDataV3 = z.infer<typeof BackupDataV3Schema>;
export type BackupDataV4 = z.infer<typeof BackupDataV4Schema>;
export type BackupData = z.infer<typeof BackupDataSchema>;
export type BackupFileV1 = z.infer<typeof BackupFileV1Schema>;
export type BackupFileV2 = z.infer<typeof BackupFileV2Schema>;
export type BackupFileV3 = z.infer<typeof BackupFileV3Schema>;
export type BackupFileV4 = z.infer<typeof BackupFileV4Schema>;
export type BackupFile = z.infer<typeof BackupFileSchema>;
export type BackupImportFile = z.infer<typeof BackupImportFileSchema>;

export const BackupCountsSchema = z.object({
  tasks: z.number().int().nonnegative(),
  projects: z.number().int().nonnegative(),
  habits: z.number().int().nonnegative(),
  habitLogs: z.number().int().nonnegative(),
  focusSessions: z.number().int().nonnegative(),
  preferences: z.number().int().nonnegative(),
  layouts: z.number().int().nonnegative(),
});
export type BackupCounts = z.infer<typeof BackupCountsSchema>;

export const ImportReportSchema = z.object({
  added: BackupCountsSchema,
  skippedDuplicates: BackupCountsSchema,
  skippedReferences: BackupCountsSchema,
  skippedConflicts: BackupCountsSchema,
});
export type ImportReport = z.infer<typeof ImportReportSchema>;
