import Dexie from 'dexie';
import { describe, expect, it, vi } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { createTaskStore } from '../stores/taskStore';
import {
  BackupFileSchema, BackupFileV1Schema,
} from '../data/schemas/backup';
import { DateKeySchema, ProjectSchema, TaskSchema } from '../data/schemas';
import { createSession } from '../utils/timer';
import { projectProgress } from '../utils/projectProgress';

let databaseNumber = 0;
const fresh = () => createRepositories(new AppDB(`project-foundation-${++databaseNumber}-${Math.random()}`));
const oldTask = {
  id: 'existing-task', title: 'Keep this task', priority: 'high' as const, category: 'work' as const,
  dueDate: '2026-11-12', status: 'open' as const, completedAt: null,
  subtasks: [
    { id: 'legacy-subtask-done', title: 'Already complete', done: true },
    { id: 'legacy-subtask-open', title: 'Still pending', done: false },
  ],
  createdAt: 100, updatedAt: 200,
};
const oldHabit = {
  id: 'existing-habit', name: 'Walk', frequency: 'daily' as const, weeklyTarget: 7,
  archived: false, createdAt: 100,
};

describe('project and task data foundation', () => {
  it('upgrades v2 databases through v3-v6 without losing existing records or IDs', async () => {
    const name = `project-migration-${Math.random()}`;
    const legacy = new Dexie(name);
    legacy.version(1).stores({
      tasks: 'id, status, dueDate, category, createdAt',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt',
      preferences: 'id',
      layouts: 'id, presetKey',
    });
    legacy.version(2).stores({
      tasks: 'id, status, dueDate, category, createdAt',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
    });
    await legacy.table('tasks').put(oldTask);
    await legacy.table('habits').put(oldHabit);
    await legacy.table('habitLogs').put({ id: 'existing-habit:2026-11-06', habitId: 'existing-habit', date: '2026-11-06', createdAt: 300 });
    await legacy.table('focusSessions').put({
      ...createSession(60_000, 400, null), id: 'existing-focus',
    });
    await legacy.table('preferences').put({
      id: 'prefs', theme: 'light', accent: '#3B82F6', density: 'comfortable', fontScale: 1,
      reducedMotion: false, hiddenModules: [], preset: 'balanced',
    });
    await legacy.table('layouts').put({
      id: 'preset:balanced', name: 'Balanced', presetKey: 'balanced', widgets: [], updatedAt: 500,
    });
    legacy.close();

    const migrated = new AppDB(name);
    await migrated.open();
    expect(await migrated.tasks.get('existing-task')).toEqual({
      ...oldTask, planningStatus: 'planned', projectId: null, startDate: null, description: '', tags: [],
      subjectId: null, topicId: null, assessmentId: null,
    });
    expect(await migrated.habits.get('existing-habit')).toEqual({ ...oldHabit, description: '', updatedAt: oldHabit.createdAt });
    expect(await migrated.habitLogs.get('existing-habit:2026-11-06')).toMatchObject({ habitId: 'existing-habit' });
    expect(await migrated.habitSchedules.get('legacy:existing-habit')).toMatchObject({
      id: 'legacy:existing-habit', habitId: oldHabit.id, type: 'daily', effectiveFrom: '2026-11-06', effectiveTo: null,
    });
    expect(await migrated.focusSessions.get('existing-focus')).toMatchObject({ id: 'existing-focus' });
    expect(await migrated.preferences.get('prefs')).toMatchObject({ theme: 'light', preset: 'balanced', showCompletedTasks: false });
    expect(await migrated.layouts.get('preset:balanced')).toMatchObject({ id: 'preset:balanced' });
    expect(await migrated.projects.count()).toBe(0);
    expect(migrated.tasks.schema.indexes.map((index) => index.name)).toEqual(expect.arrayContaining([
      'status', 'dueDate', 'category', 'createdAt', 'projectId', 'startDate', 'planningStatus', '[planningStatus+status]', '[projectId+status]', '[projectId+dueDate]',
    ]));
    migrated.close();
  });

  it('upgrades a realistic v1 database through v2-v6 without losing existing records', async () => {
    const name = `project-migration-v1-${Math.random()}`;
    const legacy = new Dexie(name);
    legacy.version(1).stores({
      tasks: 'id, status, dueDate, category, createdAt',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt',
      preferences: 'id',
      layouts: 'id, presetKey',
    });
    await legacy.table('tasks').put(oldTask);
    await legacy.table('habits').put(oldHabit);
    const habitLog = { id: 'existing-habit:2026-11-06', habitId: 'existing-habit', date: '2026-11-06', createdAt: 300 };
    await legacy.table('habitLogs').put(habitLog);
    const focusSession = {
      id: 'v1-focus', startedAt: 400, durationMs: 60_000, status: 'paused', pausedAt: 20_000,
      pausedTotalMs: 0, completedAt: null, confirmedFocus: null,
    };
    await legacy.table('focusSessions').put(focusSession);
    const preferences = {
      id: 'prefs', theme: 'light', accent: '#3B82F6', density: 'compact', fontScale: 1.1,
      reducedMotion: true, hiddenModules: [], preset: 'academic',
    };
    await legacy.table('preferences').put(preferences);
    const layout = {
      id: 'custom:legacy', name: 'Legacy layout', presetKey: null, widgets: [], updatedAt: 500,
    };
    await legacy.table('layouts').put(layout);
    legacy.close();

    const migrated = new AppDB(name);
    await migrated.open();
    expect(await migrated.tasks.get(oldTask.id)).toEqual({
      ...oldTask, planningStatus: 'planned', projectId: null, startDate: null, description: '', tags: [],
      subjectId: null, topicId: null, assessmentId: null,
    });
    expect(await migrated.habits.get(oldHabit.id)).toEqual({ ...oldHabit, description: '', updatedAt: oldHabit.createdAt });
    expect(await migrated.habitLogs.get(habitLog.id)).toEqual(habitLog);
    expect(await migrated.habitSchedules.get(`legacy:${oldHabit.id}`)).toMatchObject({
      type: 'daily', effectiveFrom: habitLog.date, effectiveTo: null,
    });
    expect(await migrated.focusSessions.get(focusSession.id)).toEqual({
      ...focusSession, linkedTaskId: null, subjectId: null, topicId: null, studyBlockId: null,
    });
    expect(await migrated.preferences.get('prefs')).toEqual({ ...preferences, showCompletedTasks: false });
    expect(await migrated.layouts.get(layout.id)).toEqual(layout);
    expect(await migrated.projects.count()).toBe(0);
    migrated.close();
  });

  it('backfills the completed-task preference for existing v4 preference records', async () => {
    const name = `preferences-v4-migration-${Math.random()}`;
    const legacy = new Dexie(name);
    legacy.version(4).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
    });
    const oldPreferences = {
      id: 'prefs', theme: 'light', accent: '#3B82F6', density: 'compact', fontScale: 1.1,
      reducedMotion: true, hiddenModules: [], preset: 'academic',
    };
    await legacy.table('preferences').put(oldPreferences);
    legacy.close();

    const migrated = new AppDB(name);
    await migrated.open();
    expect(await migrated.preferences.get('prefs')).toEqual({ ...oldPreferences, showCompletedTasks: false });
    migrated.close();
  });

  it('validates project names, descriptions, colors, and archive timestamps', () => {
    const valid = {
      id: 'project-1', name: '  Product launch  ', description: '  Ship the first release  ',
      color: '#34A853', status: 'active' as const, createdAt: 1, updatedAt: 1, archivedAt: null,
    };
    expect(ProjectSchema.parse(valid)).toMatchObject({ name: 'Product launch', description: 'Ship the first release' });
    expect(ProjectSchema.safeParse({ ...valid, name: '   ' }).success).toBe(false);
    expect(ProjectSchema.safeParse({ ...valid, color: 'blue' }).success).toBe(false);
    expect(ProjectSchema.safeParse({ ...valid, status: 'archived' }).success).toBe(false);
  });

  it('creates, reads, lists, and updates projects through the repository', async () => {
    const repos = fresh();
    const project = await repos.projects.create({ name: '  Home  ' });
    expect(project).toMatchObject({
      name: 'Home', description: '', color: '#3B82F6', status: 'active', archivedAt: null,
    });
    expect(await repos.projects.get(project.id)).toEqual(project);
    expect(await repos.projects.list()).toEqual([project]);
    expect(await repos.projects.update(project.id, { description: 'Weekend plans', color: '#123456' }))
      .toMatchObject({ description: 'Weekend plans', color: '#123456' });
  });

  it('archives projects without removing or unlinking their tasks', async () => {
    const repos = fresh();
    const project = await repos.projects.create({ name: 'Long-running project' });
    const task = await repos.tasks.create({ title: 'Keep linked', projectId: project.id });
    const archived = await repos.projects.archive(project.id);
    expect(archived).toMatchObject({ status: 'archived', archivedAt: expect.any(Number) });
    expect(await repos.projects.archive(project.id)).toEqual(archived);
    expect(await repos.tasks.list()).toContainEqual(expect.objectContaining({ id: task.id, projectId: project.id }));
    await expect(repos.tasks.create({ title: 'New task for archived project', projectId: project.id }))
      .rejects.toThrow('Project is archived');
    await expect(repos.projects.get(project.id)).resolves.toMatchObject({ status: 'archived' });
  });

  it('restores an archived project without changing its task relationships', async () => {
    const repos = fresh();
    const project = await repos.projects.create({ name: 'Restore project' });
    const task = await repos.tasks.create({ title: 'Historical task', projectId: project.id });
    await repos.projects.archive(project.id);
    const restored = await repos.projects.restore(project.id);
    expect(restored).toMatchObject({ status: 'active', archivedAt: null });
    expect(await repos.projects.restore(project.id)).toEqual(restored);
    expect(await repos.tasks.list()).toContainEqual(expect.objectContaining({ id: task.id, projectId: project.id }));
  });

  it('derives project progress from linked top-level tasks only', async () => {
    const repos = fresh();
    const project = await repos.projects.create({ name: 'Progress project' });
    await repos.tasks.create({ title: 'Open task', projectId: project.id, subtasks: ['A', 'B'] });
    const completed = await repos.tasks.create({ title: 'Completed task', projectId: project.id });
    await repos.tasks.setStatus(completed.id, 'done');
    await repos.tasks.create({ title: 'Unassigned task' });
    expect(projectProgress(project.id, await repos.tasks.list())).toEqual({ total: 2, completed: 1, percent: 50 });
    expect(projectProgress('empty-project', await repos.tasks.list())).toEqual({ total: 0, completed: 0, percent: 0 });
  });

  it('restores a removed historical task to its archived project through undo', async () => {
    const repos = fresh();
    const project = await repos.projects.create({ name: 'Archived project with history' });
    const task = await repos.tasks.create({ title: 'Restore historical task', projectId: project.id });
    const store = createTaskStore(repos.tasks);
    await store.getState().load();
    await store.getState().remove(task.id);
    await repos.projects.archive(project.id);
    await store.getState().undoRemove();
    expect(await repos.tasks.list()).toContainEqual(expect.objectContaining({ id: task.id, projectId: project.id }));
    expect(await repos.projects.get(project.id)).toMatchObject({ status: 'archived' });
  });

  it('validates task-project links on create and reassignment', async () => {
    const repos = fresh();
    await expect(repos.tasks.create({ title: 'Orphan task', projectId: 'missing-project' })).rejects.toThrow('Project not found');
    const project = await repos.projects.create({ name: 'Valid project' });
    const task = await repos.tasks.create({ title: 'Assigned task', projectId: project.id });
    const unassignedTask = await repos.tasks.create({ title: 'Unassigned task' });
    await expect(repos.tasks.update(task.id, { projectId: null })).resolves.toMatchObject({ projectId: null });
    await expect(repos.tasks.update(task.id, { projectId: project.id })).resolves.toMatchObject({ projectId: project.id });
    await expect(repos.tasks.update(task.id, { projectId: 'missing-project' })).rejects.toThrow('Project not found');
    expect(await repos.tasks.list()).toContainEqual(expect.objectContaining({ id: task.id, projectId: project.id }));
    await repos.projects.archive(project.id);
    await expect(repos.tasks.create({ title: 'New task for archived project', projectId: project.id }))
      .rejects.toThrow('Project is archived');
    await expect(repos.tasks.update(unassignedTask.id, { projectId: project.id }))
      .rejects.toThrow('Project is archived');
    await expect(repos.tasks.list()).resolves.toContainEqual(expect.objectContaining({
      id: unassignedTask.id, projectId: null,
    }));
    await expect(repos.tasks.update(task.id, { description: 'Existing task remains editable' }))
      .resolves.toMatchObject({ projectId: project.id });
  });

  it('normalizes task tags and validates start dates without timezone conversion', async () => {
    const repos = fresh();
    const task = await repos.tasks.create({
      title: 'Tagged task', startDate: '2026-02-28', dueDate: '2026-02-20',
      tags: ['  Work  ', 'work', 'Deep   Focus'],
    });
    expect(task).toMatchObject({ startDate: '2026-02-28', dueDate: '2026-02-20', tags: ['work', 'deep focus'] });
    expect(DateKeySchema.safeParse('2026-02-30').success).toBe(false);
    expect(TaskSchema.safeParse({ ...task, startDate: '2026-02-30' }).success).toBe(false);
    expect(TaskSchema.parse(oldTask)).toMatchObject({
      id: oldTask.id, projectId: null, startDate: null, description: '', tags: [],
    });
  });

  it('imports v1 backups with defaulted task fields and retained records', async () => {
    const repos = fresh();
    const oldBackup = {
      format: 'adaptive-life-platform-backup',
      version: 1,
      exportedAt: '2026-11-06T00:00:00.000Z',
      data: {
        tasks: [oldTask], habits: [oldHabit],
        habitLogs: [{ id: 'existing-habit:2026-11-06', habitId: 'existing-habit', date: '2026-11-06', createdAt: 300 }],
        focusSessions: [], preferences: [], layouts: [],
      },
    };
    expect(BackupFileV1Schema.parse(oldBackup).version).toBe(1);
    const report = await repos.backup.importData(oldBackup);
    expect(report.added).toMatchObject({ tasks: 1, projects: 0, habits: 1, habitLogs: 1 });
    expect(await repos.tasks.list()).toContainEqual(expect.objectContaining({
      ...oldTask, projectId: null, startDate: null, description: '', tags: [],
    }));
    expect(await repos.habits.list()).toContainEqual({ ...oldHabit, description: '', updatedAt: oldHabit.createdAt });
    expect(await repos.habitSchedules.listForHabit(oldHabit.id)).toHaveLength(1);
  });

  it('exports and imports v6 backups with projects, schedules, routines and preferences', async () => {
    const source = fresh();
    const project = await source.projects.create({ name: 'Backup project', description: 'Retain the relationship' });
    const task = await source.tasks.create({
      title: 'Exported task', projectId: project.id, startDate: '2026-11-06',
      description: 'Task details', tags: ['Planning'], subtasks: ['Prepare notes', 'Review plan'],
    });
    await source.projects.archive(project.id);
    const habit = await source.habits.create({ name: 'Walk' });
    await source.habitLogs.toggle(habit.id, '2026-11-06');
    const routine = await source.routines.create({ name: 'Morning', orderingMode: 'ordered' });
    const item = await source.routines.addHabit(routine.id, habit.id);
    const focusSession = { ...createSession(60_000, 500, task.id), status: 'completed' as const, completedAt: 60_500 };
    await source.focus.save(focusSession);
    await source.preferences.save({
      theme: 'light', showCompletedTasks: true,
      showCompletedByContext: { allTasks: false, 'project:backup': true },
    });
    const layout = {
      id: 'custom:backup-layout', name: 'Backup layout', presetKey: null as null, widgets: [], updatedAt: 700,
    };
    await source.layouts.save(layout);
    const savedLayout = await source.layouts.get(layout.id);
    const backup = await source.backup.exportData();
    expect(BackupFileSchema.parse(backup)).toMatchObject({
      version: 11,
      data: {
        projects: [expect.objectContaining({ id: project.id, status: 'archived' })],
        tasks: [expect.objectContaining({
          id: task.id, planningStatus: 'planned', projectId: project.id, startDate: '2026-11-06',
          description: 'Task details', tags: ['planning'], subtasks: task.subtasks,
        })],
        habits: [expect.objectContaining({ id: habit.id })],
        habitLogs: [expect.objectContaining({ id: `${habit.id}:2026-11-06` })],
        habitSchedules: [expect.objectContaining({ habitId: habit.id, type: 'daily' })],
        routines: [expect.objectContaining({ id: routine.id, orderingMode: 'ordered' })],
        routineItems: [expect.objectContaining({ id: item.id, routineId: routine.id, habitId: habit.id })],
        focusSessions: [expect.objectContaining({ id: focusSession.id, linkedTaskId: task.id, status: 'completed' })],
        preferences: [expect.objectContaining({
          id: 'prefs', theme: 'light', showCompletedTasks: true,
          showCompletedByContext: { allTasks: false, 'project:backup': true },
        })],
        layouts: [expect.objectContaining({ id: layout.id, name: layout.name })],
      },
    });

    const target = fresh();
    const report = await target.backup.importData(backup);
    expect(report.added).toMatchObject({ projects: 1, tasks: 1, habits: 1, habitLogs: 1, focusSessions: 1, preferences: 1 });
    expect(await target.projects.get(project.id)).toEqual(await source.projects.get(project.id));
    expect(await target.tasks.list()).toContainEqual(task);
    expect(await target.habits.list()).toContainEqual(habit);
    expect(await target.habitLogs.listForHabit(habit.id)).toEqual(await source.habitLogs.listForHabit(habit.id));
    expect(await target.habitSchedules.listForHabit(habit.id)).toEqual(await source.habitSchedules.listForHabit(habit.id));
    expect(await target.routines.get(routine.id)).toEqual(routine);
    expect(await target.routines.listItems(routine.id)).toEqual([item]);
    expect(await target.focus.listCompleted()).toContainEqual(focusSession);
    expect(await target.preferences.get()).toMatchObject({
      theme: 'light', showCompletedTasks: true,
      showCompletedByContext: { allTasks: false, 'project:backup': true },
    });
    expect(await target.layouts.get(layout.id)).toEqual(savedLayout);
  });

  it('rolls back project inserts when a later backup table insert fails', async () => {
    const source = fresh();
    const project = await source.projects.create({ name: 'Atomic import project' });
    await source.tasks.create({ title: 'Atomic import task', projectId: project.id });
    const backup = await source.backup.exportData();

    const targetDb = new AppDB(`project-import-rollback-${Math.random()}`);
    const target = createRepositories(targetDb);
    const insertProjects = vi.spyOn(targetDb.projects, 'bulkAdd');
    const failTasks = vi.spyOn(targetDb.tasks, 'bulkAdd').mockRejectedValue(new Error('Injected task insert failure'));
    await expect(target.backup.importData(backup)).rejects.toThrow('Injected task insert failure');
    expect(insertProjects).toHaveBeenCalledOnce();
    expect(await target.projects.list()).toEqual([]);
    expect(await target.tasks.list()).toEqual([]);
    insertProjects.mockRestore();
    failTasks.mockRestore();
    targetDb.close();
  });

  it('reports and skips tasks with missing project references in v2 backups', async () => {
    const repos = fresh();
    const invalidLinkBackup = {
      format: 'adaptive-life-platform-backup',
      version: 2,
      exportedAt: '2026-11-06T00:00:00.000Z',
      data: {
        projects: [], tasks: [{ ...oldTask, projectId: 'not-in-backup-or-database', startDate: null, description: '', tags: [] }],
        habits: [], habitLogs: [], focusSessions: [], preferences: [], layouts: [],
      },
    };
    const preview = await repos.backup.previewImport(invalidLinkBackup);
    expect(preview.skippedReferences.tasks).toBe(1);
    const report = await repos.backup.importData(invalidLinkBackup);
    expect(report.skippedReferences.tasks).toBe(1);
    expect(await repos.tasks.list()).toEqual([]);
    await expect(repos.backup.importData({
      ...invalidLinkBackup,
      data: { ...invalidLinkBackup.data, projects: [{ id: 'bad', name: 'Bad', description: '', color: 'red', status: 'active', createdAt: 1, updatedAt: 1, archivedAt: null }] },
    })).rejects.toThrow();
    expect(await repos.projects.list()).toEqual([]);
  });

  it('keeps repeated imports additive and reports duplicate tasks and projects', async () => {
    const source = fresh();
    const project = await source.projects.create({ name: 'Duplicate-safe project' });
    const task = await source.tasks.create({ title: 'Duplicate-safe task', projectId: project.id });
    const backup = await source.backup.exportData();
    const target = fresh();
    await target.backup.importData(backup);
    await target.projects.update(project.id, { name: 'Keep local project name' });
    await target.tasks.update(task.id, { title: 'Keep local task title' });

    const repeated = await target.backup.importData(backup);
    expect(repeated.skippedDuplicates).toMatchObject({ projects: 1, tasks: 1 });
    expect(await target.projects.get(project.id)).toMatchObject({ name: 'Keep local project name' });
    expect(await target.tasks.list()).toContainEqual(expect.objectContaining({ id: task.id, title: 'Keep local task title' }));
  });
});
