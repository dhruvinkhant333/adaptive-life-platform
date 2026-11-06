import { z } from 'zod';
import {
  FocusSessionSchema, HabitLogSchema, HabitSchema, LayoutSchema, PreferencesSchema, ProjectSchema, TaskSchema, TaskV1Schema,
} from './index';

export const BACKUP_FORMAT = 'adaptive-life-platform-backup';
export const BACKUP_VERSION = 2;

export const BackupDataV1Schema = z.object({
  tasks: z.array(TaskV1Schema),
  habits: z.array(HabitSchema),
  habitLogs: z.array(HabitLogSchema),
  focusSessions: z.array(FocusSessionSchema),
  preferences: z.array(PreferencesSchema).max(1),
  layouts: z.array(LayoutSchema),
});

export const BackupFileV1Schema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  exportedAt: z.string().datetime(),
  data: BackupDataV1Schema,
});

export const BackupDataSchema = z.object({
  tasks: z.array(TaskSchema),
  projects: z.array(ProjectSchema),
  habits: z.array(HabitSchema),
  habitLogs: z.array(HabitLogSchema),
  focusSessions: z.array(FocusSessionSchema),
  preferences: z.array(PreferencesSchema).max(1),
  layouts: z.array(LayoutSchema),
});

export const BackupFileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string().datetime(),
  data: BackupDataSchema,
});
export const BackupImportFileSchema = z.discriminatedUnion('version', [BackupFileV1Schema, BackupFileSchema]);

export type BackupDataV1 = z.infer<typeof BackupDataV1Schema>;
export type BackupData = z.infer<typeof BackupDataSchema>;
export type BackupFileV1 = z.infer<typeof BackupFileV1Schema>;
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
