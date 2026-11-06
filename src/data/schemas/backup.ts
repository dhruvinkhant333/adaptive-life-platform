import { z } from 'zod';
import {
  FocusSessionSchema, HabitLogSchema, HabitSchema, LayoutSchema, PreferencesSchema, TaskSchema,
} from './index';

export const BACKUP_FORMAT = 'adaptive-life-platform-backup';
export const BACKUP_VERSION = 1;

export const BackupDataSchema = z.object({
  tasks: z.array(TaskSchema),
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

export type BackupData = z.infer<typeof BackupDataSchema>;
export type BackupFile = z.infer<typeof BackupFileSchema>;

export const BackupCountsSchema = z.object({
  tasks: z.number().int().nonnegative(),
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
