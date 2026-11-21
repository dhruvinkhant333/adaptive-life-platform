import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { FocusSessionSchema, DateKeySchema, type Task } from '../data/schemas';
import { BackupFileSchema } from '../data/schemas/backup';
import { dailyTaskProgress } from '../utils/dailyProgress';
import { createSession } from '../utils/timer';

const task = (id: string, dueDate: string | null, status: Task['status'], completedAt: number | null = null): Task => ({
  id, title: id, planningStatus: 'planned', priority: 'medium', category: 'personal', dueDate, status, completedAt,
  subtasks: [], createdAt: 1, updatedAt: 1, projectId: null, startDate: null, description: '', tags: [],
  subjectId: null, topicId: null, assessmentId: null,
});

describe('date validation', () => {
  it('accepts leap days and rejects impossible calendar dates', () => {
    expect(DateKeySchema.safeParse('2024-02-29').success).toBe(true);
    for (const date of ['2025-02-29', '2026-02-30', '2026-04-31', '2026-13-01', '0000-01-01']) {
      expect(DateKeySchema.safeParse(date).success, date).toBe(false);
    }
  });
  it('rejects a task with an impossible due date at the repository boundary', async () => {
    const repos = createRepositories(new AppDB(`date-${Math.random()}`));
    await expect(repos.tasks.create({ title: 'Impossible date', dueDate: '2026-02-30' })).rejects.toThrow();
  });
});

describe('daily task progress', () => {
  it('uses tasks planned for the selected date, independently reports completed, overdue and undated tasks', () => {
    const today = '2026-11-06';
    const completedToday = new Date(2026, 10, 6, 12).getTime();
    const summary = dailyTaskProgress([
      task('today-open', today, 'open'),
      task('today-done', today, 'done', completedToday),
      task('overdue', '2026-11-05', 'open'),
      task('tomorrow', '2026-11-07', 'open'),
      task('undated', null, 'open'),
      task('done-unplanned', null, 'done', completedToday),
    ], today);
    expect(summary.scheduledToday.map((item) => item.id)).toEqual(['today-open', 'today-done']);
    expect(summary.completedScheduledToday.map((item) => item.id)).toEqual(['today-done']);
    expect(summary.completedToday.map((item) => item.id)).toEqual(['today-done', 'done-unplanned']);
    expect(summary.overdue.map((item) => item.id)).toEqual(['overdue']);
    expect(summary.withoutDueDate.map((item) => item.id)).toEqual(['undated']);
    expect(summary.withoutAnyDates.map((item) => item.id)).toEqual(['undated']);
    expect(summary.percentage).toBe(50);
    expect(dailyTaskProgress([task('undated-only', null, 'open')], today).percentage).toBe(0);
  });
});

describe('focus session migration', () => {
  it('upgrades version 1 records with nullable linked record fields', async () => {
    const name = `focus-v1-${Math.random()}`;
    const legacy = new Dexie(name);
    legacy.version(1).stores({ focusSessions: 'id, status, startedAt' });
    await legacy.table('focusSessions').put({
      id: 'legacy-session', startedAt: 100, durationMs: 60_000, status: 'paused', pausedAt: 20_000,
      pausedTotalMs: 0, completedAt: null, confirmedFocus: null,
    });
    legacy.close();

    const upgraded = new AppDB(name);
    const repos = createRepositories(upgraded);
    const session = await repos.focus.getActive();
    expect(session).toMatchObject({ id: 'legacy-session', status: 'paused', linkedTaskId: null, subjectId: null });
    upgraded.close();
  });
  it('validates linked task and subject fields while retaining old-record defaults', () => {
    const session = createSession(60_000, 10, 'task-1', 'subject-2');
    expect(FocusSessionSchema.parse(session)).toMatchObject({ id: session.id, linkedTaskId: 'task-1', subjectId: 'subject-2' });
    const legacy = { ...session, linkedTaskId: undefined, subjectId: undefined };
    expect(FocusSessionSchema.parse(legacy)).toMatchObject({ linkedTaskId: null, subjectId: null });
  });
});

describe('local JSON backup', () => {
  it('exports versioned validated records and imports them without overwriting duplicates', async () => {
    const source = createRepositories(new AppDB(`backup-source-${Math.random()}`));
    const sourceTask = await source.tasks.create({ title: 'Backup task' });
    const habit = await source.habits.create({ name: 'Walk' });
    await source.habitLogs.toggle(habit.id, '2026-11-06');
    await source.preferences.save({ theme: 'light', preset: 'academic', showCompletedTasks: true, showCompletedByContext: { allTasks: true } });
    const backup = await source.backup.exportData();
    expect(BackupFileSchema.parse(backup)).toMatchObject({
      format: 'adaptive-life-platform-backup', version: 11,
      data: { habitSchedules: [expect.objectContaining({ habitId: habit.id, type: 'daily' })] },
    });
    expect(backup.data.tasks[0].title).toBe('Backup task');

    const target = createRepositories(new AppDB(`backup-target-${Math.random()}`));
    await target.tasks.create({ title: 'Keep existing' });
    const preview = await target.backup.previewImport(backup);
    expect(preview.added).toMatchObject({ tasks: 1, habits: 1, habitLogs: 1, preferences: 1 });
    const first = await target.backup.importData(backup);
    expect(first.added.tasks).toBe(1);
    expect(await target.preferences.get()).toMatchObject({ showCompletedTasks: true, showCompletedByContext: { allTasks: true } });
    await target.tasks.update(sourceTask.id, { title: 'Do not replace' });
    const second = await target.backup.importData(backup);
    expect(second.skippedDuplicates.tasks).toBe(1);
    expect((await target.tasks.list()).find((item) => item.id === sourceTask.id)?.title).toBe('Do not replace');
  });
  it('rejects malformed or date-invalid backup records without writing any records', async () => {
    const target = createRepositories(new AppDB(`backup-invalid-${Math.random()}`));
    const invalid = {
      format: 'adaptive-life-platform-backup', version: 1, exportedAt: new Date().toISOString(),
      data: { tasks: [{ ...task('bad-date', '2026-02-30', 'open') }], habits: [], habitLogs: [], focusSessions: [], preferences: [], layouts: [] },
    };
    await expect(target.backup.importData(invalid)).rejects.toThrow();
    expect(await target.tasks.list()).toEqual([]);
  });
  it('skips orphaned habit logs and an imported active session that would conflict with an existing timer', async () => {
    const source = createRepositories(new AppDB(`backup-conflict-source-${Math.random()}`));
    await source.focus.save(createSession(60_000, 10));
    const backup = await source.backup.exportData();
    const withOrphan = {
      ...backup,
      data: {
        ...backup.data,
        habitLogs: [{ id: 'missing-habit:2026-11-06', habitId: 'missing-habit', date: '2026-11-06', createdAt: 1 }],
      },
    };

    const target = createRepositories(new AppDB(`backup-conflict-target-${Math.random()}`));
    const existing = createSession(60_000, 20);
    await target.focus.save(existing);
    const preview = await target.backup.previewImport(withOrphan);
    expect(preview.skippedReferences.habitLogs).toBe(1);
    expect(preview.skippedConflicts.focusSessions).toBe(1);
    const report = await target.backup.importData(withOrphan);
    expect(report.added.focusSessions).toBe(0);
    expect((await target.focus.getActive())?.id).toBe(existing.id);
  });
});
