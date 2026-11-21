import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { BackupFileSchema } from '../data/schemas/backup';
import type { Task } from '../data/schemas';
import { calendarDaysBetween, DEFAULT_TASK_FILTERS, filterAndSortTasks, selectOverdueTasks, selectTodayTasks, selectUpcomingTasks, setShowCompletedForContext, showCompletedForContext, weeklyAgenda } from '../utils/planning';
import { monthGridStartKey, toDateKey } from '../utils/dates';

let count = 0;
const fresh = () => createRepositories(new AppDB(`planning-${++count}-${Math.random()}`));
const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id, title: id, planningStatus: 'planned', priority: 'medium', category: 'personal', dueDate: null,
  status: 'open', completedAt: null, subtasks: [], createdAt: 1, updatedAt: 1,
  projectId: null, startDate: null, description: '', tags: [],
  subjectId: null, topicId: null, assessmentId: null, ...patch,
});

describe('explicit planning state', () => {
  it('captures an inbox task and moves it to the plan without changing completion state', async () => {
    const repos = fresh();
    const captured = await repos.tasks.create({ title: 'Unsorted', planningStatus: 'inbox' });
    expect(captured).toMatchObject({ planningStatus: 'inbox', status: 'open', projectId: null, dueDate: null });
    await repos.tasks.update(captured.id, { planningStatus: 'planned', priority: 'high' });
    await repos.tasks.setStatus(captured.id, 'done');
    expect(await repos.tasks.update(captured.id, { planningStatus: 'inbox' })).toMatchObject({ planningStatus: 'inbox', status: 'done' });
  });

  it('migrates existing v3 tasks to planned while preserving task records and IDs', async () => {
    const name = `planning-v3-${Math.random()}`;
    const legacy = new Dexie(name);
    legacy.version(3).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, [projectId+status], [projectId+dueDate]',
      habits: 'id, archived', habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId', preferences: 'id', layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
    });
    const previousTask = {
      id: 'existing-v3', title: 'Keep my task', priority: 'high', category: 'work', dueDate: '2026-11-08',
      status: 'open', completedAt: null, subtasks: [{ id: 'sub-1', title: 'Existing subtask', done: true }],
      createdAt: 5, updatedAt: 9, projectId: null, startDate: '2026-11-07', description: 'Existing notes', tags: ['work'],
    };
    await legacy.table('tasks').put(previousTask);
    legacy.close();

    const migrated = new AppDB(name);
    await migrated.open();
    expect(await migrated.tasks.get(previousTask.id)).toEqual({
      ...previousTask,
      planningStatus: 'planned',
      subjectId: null,
      topicId: null,
      assessmentId: null,
    });
    expect(migrated.tasks.schema.indexes.map((index) => index.name)).toContain('planningStatus');
    migrated.close();
  });
});

describe('date-based planning selectors', () => {
  const today = '2026-11-06';

  it('selects tasks due or starting today without treating undated or inbox tasks as today', () => {
    const tasks = [
      task('due-today', { dueDate: today }),
      task('starts-today', { startDate: today, dueDate: '2026-11-09' }),
      task('done-today', { dueDate: today, status: 'done', completedAt: new Date(2026, 10, 6, 12).getTime() }),
      task('inbox-today', { planningStatus: 'inbox', dueDate: today }),
      task('unassigned', { projectId: null }),
    ];
    expect(selectTodayTasks(tasks, today).map((item) => item.id)).toEqual(['due-today', 'starts-today']);
    expect(selectTodayTasks(tasks, today, true).map((item) => item.id)).toEqual(['due-today', 'starts-today', 'done-today']);
  });

  describe('context-specific completed visibility', () => {
    it('keeps task-list and individual-project settings independent', () => {
      const preferences = {
        id: 'prefs' as const, theme: 'dark' as const, accent: '#3B82F6', density: 'comfortable' as const,
        fontScale: 1, reducedMotion: false, hiddenModules: [], preset: 'balanced' as const,
        showCompletedTasks: false, showCompletedByContext: {}, todayFocus: null,
      };
      const allTasks = {
        ...preferences,
        showCompletedByContext: setShowCompletedForContext(preferences, 'allTasks', true),
      };
      expect(showCompletedForContext(allTasks, 'allTasks')).toBe(true);
      expect(showCompletedForContext(allTasks, 'project:alpha')).toBe(false);

      const projectA = {
        ...allTasks,
        showCompletedByContext: setShowCompletedForContext(allTasks, 'project:alpha', true),
      };
      expect(showCompletedForContext(projectA, 'project:alpha')).toBe(true);
      expect(showCompletedForContext(projectA, 'project:beta')).toBe(false);
      expect(showCompletedForContext(projectA, 'allTasks')).toBe(true);

      const projectB = {
        ...projectA,
        showCompletedByContext: setShowCompletedForContext(projectA, 'project:beta', true),
      };
      expect(showCompletedForContext(projectB, 'project:alpha')).toBe(true);
      expect(showCompletedForContext(projectB, 'project:beta')).toBe(true);
    });

    it('uses one preference key for Today dashboard and Today planning', () => {
      const preferences = {
        id: 'prefs' as const, theme: 'dark' as const, accent: '#3B82F6', density: 'comfortable' as const,
        fontScale: 1, reducedMotion: false, hiddenModules: [], preset: 'balanced' as const,
        showCompletedTasks: false, showCompletedByContext: {}, todayFocus: null,
      };
      const enabled = {
        ...preferences,
        showCompletedByContext: setShowCompletedForContext(preferences, 'today', true),
      };
      expect(showCompletedForContext(enabled, 'today')).toBe(true);
    });
  });

  it('excludes completed and inbox tasks from overdue counts and reports date-only lateness', () => {
    const tasks = [
      task('late', { dueDate: '2026-11-03' }),
      task('completed-late', { dueDate: '2026-11-01', status: 'done' }),
      task('inbox-late', { dueDate: '2026-11-01', planningStatus: 'inbox' }),
    ];
    expect(selectOverdueTasks(tasks, today).map((item) => item.id)).toEqual(['late']);
    expect(calendarDaysBetween('2026-11-03', today)).toBe(3);
    expect(toDateKey(new Date(2026, 10, 6, 0, 15))).toBe(today);
  });

  it('includes completed tasks in date views only when requested, without including Inbox records', () => {
    const tasks = [
      task('completed-upcoming', { dueDate: '2026-11-08', status: 'done' }),
      task('completed-overdue', { dueDate: '2026-11-03', status: 'done' }),
      task('inbox-overdue', { dueDate: '2026-11-03', planningStatus: 'inbox', status: 'done' }),
    ];
    expect(selectUpcomingTasks(tasks, today)).toEqual([]);
    expect(selectUpcomingTasks(tasks, today, 7, true).map((item) => item.id)).toEqual(['completed-upcoming']);
    expect(selectOverdueTasks(tasks, today)).toEqual([]);
    expect(selectOverdueTasks(tasks, today, true).map((item) => item.id)).toEqual(['completed-overdue']);
  });

  it('limits upcoming to future schedules and respects the seven-day boundary', () => {
    const tasks = [
      task('tomorrow', { dueDate: '2026-11-07' }),
      task('last-day', { startDate: '2026-11-12' }),
      task('outside-week', { dueDate: '2026-11-13' }),
      task('no-date'),
      task('completed-future', { dueDate: '2026-11-08', status: 'done' }),
    ];
    expect(selectUpcomingTasks(tasks, today).map((item) => item.id)).toEqual(['tomorrow', 'last-day']);
    expect(selectUpcomingTasks(tasks, today, 'all').map((item) => item.id)).toEqual(['tomorrow', 'last-day', 'outside-week']);
  });

  it('uses a rolling inclusive seven-date range for both Upcoming selectors', () => {
    const tasks = [task('last-day', { dueDate: '2026-11-14' }), task('next-day', { dueDate: '2026-11-15' })];
    expect(selectUpcomingTasks(tasks, '2026-11-08').map(({ id }) => id)).toEqual(['last-day']);
    expect(weeklyAgenda(tasks, '2026-11-08').map(({ date }) => date)).toEqual([
      '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14',
    ]);
    expect(weeklyAgenda(tasks, '2026-11-08').map(({ open }) => open)).toEqual([0, 0, 0, 0, 0, 0, 1]);
  });

  it('starts month grids on Monday across Sunday starts, leap years and year transitions', () => {
    expect(monthGridStartKey('2023-01-01')).toBe('2022-12-26'); // Sunday start
    expect(monthGridStartKey('2024-01-01')).toBe('2024-01-01'); // Monday start
    expect(monthGridStartKey('2024-02-29')).toBe('2024-01-29'); // Leap February
    expect(monthGridStartKey('2025-01-01')).toBe('2024-12-30'); // Year transition
  });

  it('builds a seven-day agenda with task counts and no duplicate task entries', () => {
    const days = weeklyAgenda([
      task('today-start', { startDate: today, dueDate: '2026-11-09' }),
      task('today-done', { dueDate: today, status: 'done' }),
      task('tomorrow', { dueDate: '2026-11-07' }),
    ], today);
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ date: today, open: 1, completed: 1 });
    expect(days[1]).toMatchObject({ date: '2026-11-07', open: 1, completed: 0 });
    expect(days.flatMap((day) => day.tasks).map((item) => item.id)).toHaveLength(3);
  });
});

describe('combined task filters and sorting', () => {
  const tasks = [
    task('Zebra', { priority: 'high', category: 'work', tags: ['deep focus'], dueDate: '2026-11-09', projectId: 'p1', createdAt: 3 }),
    task('Alpha', { priority: 'high', category: 'work', tags: ['deep focus'], dueDate: '2026-11-08', projectId: 'p1', createdAt: 2 }),
    task('Other', { priority: 'low', category: 'personal', projectId: 'p2' }),
  ];

  it('combines project, priority, category, tag and date filters', () => {
    const filters = {
      ...DEFAULT_TASK_FILTERS, projectId: 'p1', priority: 'high' as const, category: 'work' as const,
      tag: 'focus', dueFrom: '2026-11-08', dueTo: '2026-11-09',
    };
    expect(filterAndSortTasks(tasks, filters, 'dueDate').map((item) => item.id)).toEqual(['Alpha', 'Zebra']);
  });

  it('sorts by title, due date, priority and recency without changing the source collection', () => {
    const source = [...tasks];
    expect(filterAndSortTasks(tasks, { ...DEFAULT_TASK_FILTERS, completion: 'all', planningStatus: 'all' }, 'title').map((item) => item.id)).toEqual(['Alpha', 'Other', 'Zebra']);
    expect(filterAndSortTasks(tasks, { ...DEFAULT_TASK_FILTERS, completion: 'all', planningStatus: 'all' }, 'priority').map((item) => item.id)).toEqual(['Zebra', 'Alpha', 'Other']);
    expect(tasks).toEqual(source);
  });
});

describe('backup compatibility for planning state', () => {
  it('exports v3 and imports v2 tasks as planned while retaining all existing data', async () => {
    const source = fresh();
    const project = await source.projects.create({ name: 'Legacy backup project' });
    const linked = await source.tasks.create({ title: 'Legacy linked task', projectId: project.id, planningStatus: 'planned' });
    const inbox = await source.tasks.create({ title: 'New inbox task', planningStatus: 'inbox' });
    const habit = await source.habits.create({ name: 'Read' });
    await source.habitLogs.toggle(habit.id, '2026-11-06');
    const exported = await source.backup.exportData();
    expect(BackupFileSchema.parse(exported)).toMatchObject({ version: 11, data: { tasks: expect.arrayContaining([expect.objectContaining({ planningStatus: 'planned' }), expect.objectContaining({ planningStatus: 'inbox' })]) } });

    const { tasks: oldTasks, ...data } = exported.data;
    const v2 = {
      ...exported, version: 2 as const, data: {
        ...data,
        tasks: oldTasks.map(({ planningStatus: _planningStatus, ...oldTask }) => oldTask),
      },
    };
    const target = fresh();
    await target.backup.importData(v2);
    expect(await target.tasks.list()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: linked.id, planningStatus: 'planned', projectId: project.id }),
      expect.objectContaining({ id: inbox.id, planningStatus: 'planned', projectId: null }),
    ]));
    expect(await target.habits.list()).toContainEqual(habit);
    expect(await target.habitLogs.listForHabit(habit.id)).toEqual(await source.habitLogs.listForHabit(habit.id));
  });

  it('imports v1, v2 and v3 backups without the preference using the false default', async () => {
    const source = fresh();
    await source.preferences.save({ showCompletedTasks: true });
    const current = await source.backup.exportData();
    const { showCompletedTasks: _showCompletedTasks, showCompletedByContext: _showCompletedByContext, todayFocus: _todayFocus, ...legacyPreferences } = current.data.preferences[0];
    const v1Task = current.data.tasks.map(({ planningStatus: _planningStatus, projectId: _projectId, startDate: _startDate, description: _description, tags: _tags, ...taskRecord }) => taskRecord);
    const v2Tasks = current.data.tasks.map(({ planningStatus: _planningStatus, ...taskRecord }) => taskRecord);

    const oldBackups = [
      { ...current, version: 1 as const, data: { ...current.data, projects: undefined, tasks: v1Task, preferences: [legacyPreferences] } },
      { ...current, version: 2 as const, data: { ...current.data, tasks: v2Tasks, preferences: [legacyPreferences] } },
      { ...current, version: 3 as const, data: { ...current.data, preferences: [legacyPreferences] } },
    ];
    for (const backup of oldBackups) {
      const target = fresh();
      await target.backup.importData(backup);
      expect(await target.preferences.get()).toMatchObject({ showCompletedTasks: false });
    }
  });

  it('imports v4 global preferences as fallback and round-trips v5 context preferences', async () => {
    const source = fresh();
    const habit = await source.habits.create({ name: 'Legacy backup habit', frequency: 'weekly', weeklyTarget: 3 });
    const habitLog = await source.habitLogs.setForDate(habit.id, '2026-11-06', true);
    const sourcePreferences = await source.preferences.save({
      showCompletedTasks: true,
      showCompletedByContext: { allTasks: false, 'project:alpha': true, today: true },
    });
    const current = await source.backup.exportData();
    expect(current.version).toBe(11);
    const { showCompletedByContext: _contextPreferences, todayFocus: _todayFocus, ...v4Preferences } = current.data.preferences[0];
    const v4 = { ...current, version: 4 as const, data: { ...current.data, preferences: [v4Preferences] } };
    const legacyTarget = fresh();
    const v4Report = await legacyTarget.backup.importData(v4);
    const importedV4 = await legacyTarget.preferences.get();
    expect(importedV4.showCompletedByContext).toEqual({});
    expect(importedV4.todayFocus).toBeNull();
    expect(showCompletedForContext(importedV4, 'allTasks')).toBe(true);
    expect(v4Report.added.habitSchedules).toBe(1);
    expect(await legacyTarget.habitSchedules.listForHabit(habit.id)).toMatchObject([
      { type: 'weeklyTarget', weeklyTarget: 3, effectiveFrom: '2026-11-06' },
    ]);
    expect(habitLog).toBe(true);
    expect(await legacyTarget.habitLogs.listForHabit(habit.id)).toHaveLength(1);

    const { habitSchedules: _schedules, routines: _routines, routineItems: _items, ...v5Data } = current.data;
    const v5 = { ...current, version: 5 as const, data: v5Data };
    const legacyV5Target = fresh();
    const v5Report = await legacyV5Target.backup.importData(v5);
    expect(v5Report.added.habitSchedules).toBe(1);
    expect(await legacyV5Target.habitSchedules.listForHabit(habit.id)).toMatchObject([
      { type: 'weeklyTarget', weeklyTarget: 3, effectiveFrom: '2026-11-06' },
    ]);
    expect(await legacyV5Target.habitLogs.listForHabit(habit.id)).toEqual(await source.habitLogs.listForHabit(habit.id));
    expect(await legacyV5Target.routines.list()).toEqual([]);

    const target = fresh();
    await target.backup.importData(current);
    expect(await target.preferences.get()).toEqual(sourcePreferences);
  });
});
