import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog, HabitSchedule, Project, Task } from '../data/schemas';
import {
  completedTasksThisWeek,
  deriveDashboardMetrics,
  focusForDate,
  habitConsistencySummary,
  projectOverviewSummary,
  resolveFocusTasks,
  toggleFocusTask,
} from '../utils/dashboardMetrics';
import { dailyTaskProgress } from '../utils/dailyProgress';
import { defaultWidgets } from '../data/presets';
import { availableWidgets } from '../features/customization/layoutOps';
import { PreferencesSchema } from '../data/schemas';
import { DEFAULT_PREFERENCES } from '../data/repositories/dexie';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import type { AppData } from '../app/types';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WidgetContent } from '../modules/dashboard/Dashboard';
import { HabitConsistencyWidget, ProjectOverviewWidget, WeeklyProgressWidget } from '../modules/dashboard/widgets';
import { MemoryRouter } from 'react-router-dom';

const task = (id: string, updates: Partial<Task> = {}): Task => ({
  id, title: id, planningStatus: 'planned', priority: 'medium', category: 'personal', dueDate: null,
  status: 'open', completedAt: null, subtasks: [], createdAt: 1, updatedAt: 1,
  projectId: null, startDate: null, description: '', tags: [],
  subjectId: null, topicId: null, assessmentId: null, ...updates,
});

describe('Today’s Focus selections', () => {
  it('marks any number of unique open planned tasks in user order and supports removal', () => {
    const candidates = ['one', 'two', 'three', 'four', 'five'].map((id) => task(id));
    let focus = focusForDate(null, '2026-11-09');
    for (const item of candidates) focus = toggleFocusTask(focus, item, true);
    expect(focus.taskIds).toEqual(['one', 'two', 'three', 'four', 'five']);
    expect(toggleFocusTask(focus, candidates[0], true)).toBe(focus);
    focus = toggleFocusTask(focus, candidates[1], false);
    expect(focus.taskIds).toEqual(['one', 'three', 'four', 'five']);
  });

  it('rejects Inbox and completed additions, resets on date change, retains completed selections and ignores stale IDs', () => {
    const focus = focusForDate({ date: '2026-11-09', taskIds: ['kept', 'deleted'] }, '2026-11-09');
    expect(focusForDate(focus, '2026-11-10')).toEqual({ date: '2026-11-10', taskIds: [] });
    const inbox = task('inbox', { planningStatus: 'inbox' });
    const done = task('done', { status: 'done', completedAt: 1 });
    expect(toggleFocusTask(focus, inbox, true)).toEqual(focus);
    expect(toggleFocusTask(focus, done, true)).toEqual(focus);
    expect(resolveFocusTasks(focus, [task('kept', { status: 'done', completedAt: 4 })])).toMatchObject([{ id: 'kept', status: 'done' }]);
  });

  it('preserves any number of unique persisted markers without imposing an arbitrary cap', () => {
    const taskIds = ['a', 'b', 'c', 'd', 'e'];
    expect(focusForDate({ date: '2026-11-09', taskIds }, '2026-11-09').taskIds).toEqual(taskIds);
    expect(PreferencesSchema.parse({
      ...DEFAULT_PREFERENCES, todayFocus: { date: '2026-11-09', taskIds },
    }).todayFocus?.taskIds).toEqual(taskIds);
    expect(() => PreferencesSchema.parse({
      ...DEFAULT_PREFERENCES, todayFocus: { date: '2026-11-09', taskIds: ['a', 'a'] },
    })).toThrow();
  });
});

describe('daily overview and weekly task activity', () => {
  it('derives non-zero task and habit metrics for dashboard widgets from current records', () => {
    const today = '2026-11-09';
    const scheduledHabit: Habit = { id: 'daily', name: 'Daily reading', description: '', frequency: 'daily', weeklyTarget: 7, archived: false, createdAt: 1, updatedAt: 1 };
    const flexibleHabit: Habit = { id: 'flexible', name: 'Weekly review', description: '', frequency: 'weekly', weeklyTarget: 3, archived: false, createdAt: 1, updatedAt: 1 };
    const schedules: HabitSchedule[] = [
      { id: 'daily-schedule', habitId: 'daily', type: 'daily', effectiveFrom: '2026-11-01', effectiveTo: null, createdAt: 1 },
      { id: 'flexible-schedule', habitId: 'flexible', type: 'weeklyTarget', weeklyTarget: 3, effectiveFrom: '2026-11-01', effectiveTo: null, createdAt: 1 },
    ];
    const logs: HabitLog[] = [{ id: 'daily-log', habitId: 'daily', date: today, createdAt: 2 }];
    const metrics = deriveDashboardMetrics([
      task('completed-today', { dueDate: today, status: 'done', completedAt: new Date(2026, 10, 9, 12).getTime() }),
      task('overdue-task', { dueDate: '2026-11-08' }),
      task('undated-task'),
    ], [scheduledHabit, flexibleHabit], schedules, logs, today);

    expect(metrics.taskProgress.completedScheduledToday.map(({ id }) => id)).toEqual(['completed-today']);
    expect(metrics.taskProgress.overdue.map(({ id }) => id)).toEqual(['overdue-task']);
    expect(metrics.taskProgress.withoutDueDate.map(({ id }) => id)).toEqual(['undated-task']);
    expect(metrics.scheduledHabits.map(({ id }) => id)).toEqual(['daily']);
    expect(metrics.doneHabits).toBe(1);
    expect(metrics.flexibleHabits.map(({ id }) => id)).toEqual(['flexible']);
    expect(metrics.weeklyTasks.find(({ date }) => date === today)?.count).toBe(1);

    const data = { activeFocus: null, habitLogs: logs, habitSchedules: schedules } as AppData;
    const widgetProps = {
      data, completedToday: metrics.taskProgress.completedScheduledToday.length, scheduledToday: metrics.taskProgress.scheduledToday.length,
      completedAnyToday: metrics.taskProgress.completedToday.length, overdueCount: metrics.taskProgress.overdue.length,
      undatedCount: metrics.taskProgress.withoutDueDate.length, noDatesCount: metrics.taskProgress.withoutAnyDates.length,
      doneHabits: metrics.doneHabits, flexibleHabits: metrics.flexibleHabits, scheduledHabits: metrics.scheduledHabits,
      weeklyTasks: metrics.weeklyTasks, todayKey: today, onQuickAdd: () => undefined,
    };
    const overview = renderToStaticMarkup(createElement(WidgetContent, {
      ...widgetProps, widget: { id: 'welcome', type: 'welcome', size: 'md', options: {} },
    }));
    const habits = renderToStaticMarkup(createElement(WidgetContent, {
      ...widgetProps, widget: { id: 'habits', type: 'habits', size: 'md', options: {} },
    }));
    expect(overview).toContain('1 tasks scheduled today; 1 completed from today’s plan.');
    expect(overview).toContain('Scheduled habits today: 1 of 1 checked in');
    expect(overview).toContain('Flexible weekly goals: 1');
    expect(habits).toContain('1/1 scheduled');
    expect(habits).toContain('Daily reading');
  });

  it('separates scheduled completion, completed today, overdue and open undated tasks', () => {
    const today = '2026-11-09';
    const result = dailyTaskProgress([
      task('today-open', { dueDate: today }),
      task('today-done', { dueDate: today, status: 'done', completedAt: new Date(2026, 10, 9, 12).getTime() }),
      task('done-other-day', { dueDate: '2026-11-30', status: 'done', completedAt: new Date(2026, 10, 9, 13).getTime() }),
      task('inbox-done', { planningStatus: 'inbox', status: 'done', completedAt: new Date(2026, 10, 9, 14).getTime() }),
      task('overdue', { dueDate: '2026-11-08' }),
      task('start-only', { startDate: '2026-11-10' }),
      task('no-dates'),
    ], today);
    expect(result.scheduledToday.map(({ id }) => id)).toEqual(['today-open', 'today-done']);
    expect(result.completedScheduledToday.map(({ id }) => id)).toEqual(['today-done']);
    expect(result.completedToday.map(({ id }) => id)).toEqual(['today-done', 'done-other-day', 'inbox-done']);
    expect(result.overdue.map(({ id }) => id)).toEqual(['overdue']);
    expect(result.withoutDueDate.map(({ id }) => id)).toEqual(['start-only', 'no-dates']);
    expect(result.withoutAnyDates.map(({ id }) => id)).toEqual(['no-dates']);
  });

  it('returns seven Monday-through-Sunday counts using local completion dates and handles an empty week', () => {
    const monday = new Date(2026, 10, 9, 0, 0);
    const values = completedTasksThisWeek([
      task('mon', { status: 'done', completedAt: new Date(2026, 10, 9, 0, 10).getTime() }),
      task('sun', { status: 'done', completedAt: new Date(2026, 10, 15, 23, 55).getTime() }),
      task('not-done', { completedAt: monday.getTime() }),
      task('last-week', { status: 'done', completedAt: new Date(2026, 10, 8, 23, 59).getTime() }),
    ], monday);
    expect(values.map(({ count }) => count)).toEqual([1, 0, 0, 0, 0, 0, 1]);
    expect(completedTasksThisWeek([], monday).map(({ count }) => count)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('dashboard widget defaults', () => {
  it('excludes disconnected samples from every new default and the widget picker', () => {
    for (const preset of ['minimal', 'balanced', 'academic', 'analyst', 'rpg'] as const) {
      expect(defaultWidgets(preset).map(({ type }) => type)).not.toEqual(expect.arrayContaining(['schedule', 'academic', 'stats', 'xp', 'quests', 'priorities']));
    }
    expect(availableWidgets([])).not.toEqual(expect.arrayContaining(['schedule', 'academic', 'stats', 'xp', 'quests', 'priorities']));
  });

  it('keeps existing layouts with unavailable widgets readable and unchanged', async () => {
    const db = new AppDB(`saved-layout-${Math.random()}`);
    const repos = createRepositories(db);
    const saved: Parameters<typeof repos.layouts.save>[0] = { id: 'custom:old', name: 'My layout', presetKey: null, updatedAt: 1, widgets: [
      { id: 'academic', type: 'academic' as const, size: 'md' as const, options: { section: 'study' } },
      { id: 'schedule', type: 'schedule' as const, size: 'sm' as const, options: { view: 'week' } },
      { id: 'xp', type: 'xp' as const, size: 'sm' as const, options: { style: 'quiet' } },
      { id: 'quests', type: 'quests' as const, size: 'md' as const, options: { count: 3 } },
    ] };
    await repos.layouts.save(saved);
    const loaded = await repos.layouts.get(saved.id);
    expect(loaded).toMatchObject({ id: saved.id, name: saved.name, presetKey: saved.presetKey, widgets: saved.widgets });
    expect(loaded?.updatedAt).toBeGreaterThanOrEqual(saved.updatedAt);
    db.close();
  });
});

describe('Phase A widgets: Project overview and Habit consistency', () => {
  const project = (id: string, updates: Partial<Project> = {}): Project => ({
    id,
    name: `Project ${id}`,
    description: `Description for ${id}`,
    color: '#3B82F6',
    status: 'active',
    createdAt: 100,
    updatedAt: 100,
    archivedAt: null,
    ...updates,
  });

  const habit = (id: string, updates: Partial<Habit> = {}): Habit => ({
    id,
    name: `Habit ${id}`,
    description: `Habit description ${id}`,
    frequency: 'daily',
    weeklyTarget: 7,
    archived: false,
    createdAt: 100,
    updatedAt: 100,
    ...updates,
  });

  describe('Project overview calculations and component', () => {
    it('accurately calculates progress and safely handles projects with zero tasks', () => {
      const activeP1 = project('p1', { name: 'Active Project 1', color: '#10B981' });
      const activeP2 = project('p2', { name: 'Zero Tasks Project', color: '#6366F1' });
      const archivedP = project('p3', { name: 'Archived Project', status: 'archived', archivedAt: 200 });

      const tasks = [
        task('t1', { projectId: 'p1', status: 'done', completedAt: 150 }),
        task('t2', { projectId: 'p1', status: 'done', completedAt: 160 }),
        task('t3', { projectId: 'p1', status: 'open' }),
        task('t4', { projectId: 'p3', status: 'open' }),
      ];

      const summary = projectOverviewSummary([activeP1, activeP2, archivedP], tasks);
      expect(summary).toHaveLength(2); // archived project excluded

      const p1Summary = summary.find((s) => s.project.id === 'p1');
      expect(p1Summary).toEqual({
        project: activeP1,
        total: 3,
        completed: 2,
        percent: 67, // Math.round(2/3 * 100)
      });

      const p2Summary = summary.find((s) => s.project.id === 'p2');
      expect(p2Summary).toEqual({
        project: activeP2,
        total: 0,
        completed: 0,
        percent: 0, // safe 0 without NaN
      });
    });

    it('renders ProjectOverviewWidget with progress, links, and empty states', () => {
      const activeP = project('alpha', { name: 'Alpha Project', color: '#EF4444' });
      const tasks = [
        task('t1', { projectId: 'alpha', status: 'done', completedAt: 100 }),
        task('t2', { projectId: 'alpha', status: 'open' }),
      ];

      // With active projects
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(ProjectOverviewWidget, { projects: [activeP], tasks })),
      );
      expect(html).toContain('Project overview');
      expect(html).toContain('Alpha Project');
      expect(html).toContain('50%');
      expect(html).toContain('1 of 2 tasks complete');
      expect(html).toContain('1 open');
      expect(html).toContain('/plan/projects/alpha');

      // Zero-task project rendering
      const zeroTaskP = project('empty-proj', { name: 'Empty Project' });
      const htmlZero = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(ProjectOverviewWidget, { projects: [zeroTaskP], tasks: [] })),
      );
      expect(htmlZero).toContain('Empty Project');
      expect(htmlZero).toContain('0%');
      expect(htmlZero).toContain('No tasks yet');

      // Empty state when no active projects
      const htmlEmpty = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(ProjectOverviewWidget, { projects: [], tasks: [] })),
      );
      expect(htmlEmpty).toContain('No active projects. Create a project in Plan to organize your work.');
      expect(htmlEmpty).toContain('/plan/projects');
    });
  });

  describe('Habit consistency calculations and component', () => {
    it('accurately calculates streaks and weekly adherence', () => {
      const today = '2026-11-10'; // Tuesday
      const h1 = habit('h1', { name: 'Morning Run' });
      const h2 = habit('h2', { name: 'Reading' });
      const archivedH = habit('h3', { name: 'Old Habit', archived: true });

      const schedules: HabitSchedule[] = [
        { id: 's1', habitId: 'h1', type: 'daily', effectiveFrom: '2026-11-01', effectiveTo: null, createdAt: 1 },
        { id: 's2', habitId: 'h2', type: 'weeklyTarget', weeklyTarget: 4, effectiveFrom: '2026-11-01', effectiveTo: null, createdAt: 1 },
      ];

      const logs: HabitLog[] = [
        { id: 'l1', habitId: 'h1', date: '2026-11-10', createdAt: 1 },
        { id: 'l2', habitId: 'h1', date: '2026-11-09', createdAt: 1 },
        { id: 'l3', habitId: 'h1', date: '2026-11-08', createdAt: 1 },
        { id: 'l4', habitId: 'h2', date: '2026-11-09', createdAt: 1 },
      ];

      const summary = habitConsistencySummary([h1, h2, archivedH], schedules, logs, today);
      expect(summary).toHaveLength(2); // archived habit excluded

      const h1Summary = summary.find((s) => s.habit.id === 'h1');
      expect(h1Summary?.streak).toBe(3); // 10, 09, 08 consecutive
      expect(h1Summary?.weeklyDone).toBe(2); // Monday Nov 9 and Tuesday Nov 10 are in this week
      expect(h1Summary?.weeklyTarget).toBe(2); // 2 days elapsed this week (Mon, Tue) for daily schedule
      expect(h1Summary?.weeklyRatio).toBe(1);

      const h2Summary = summary.find((s) => s.habit.id === 'h2');
      expect(h2Summary?.streak).toBe(1); // yesterday 09 logged, today 10 not logged
      expect(h2Summary?.weeklyDone).toBe(1);
      expect(h2Summary?.weeklyTarget).toBe(4);
      expect(h2Summary?.weeklyRatio).toBe(0.25);
    });

    it('renders HabitConsistencyWidget with streaks, adherence, and empty states', () => {
      const today = '2026-11-10';
      const activeH = habit('meditation', { name: 'Meditation' });
      const schedules: HabitSchedule[] = [
        { id: 's-med', habitId: 'meditation', type: 'daily', effectiveFrom: '2026-11-01', effectiveTo: null, createdAt: 1 },
      ];
      const logs: HabitLog[] = [
        { id: 'l1', habitId: 'meditation', date: today, createdAt: 1 },
        { id: 'l2', habitId: 'meditation', date: '2026-11-09', createdAt: 1 },
      ];

      // With habits and logs
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(HabitConsistencyWidget, { habits: [activeH], schedules, logs, todayKey: today })),
      );
      expect(html).toContain('Habit consistency');
      expect(html).toContain('Meditation');
      expect(html).toContain('2 days streak');
      expect(html).toContain('100%');
      expect(html).toContain('/habits');

      // Habits exist but no logs
      const htmlNoLogs = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(HabitConsistencyWidget, { habits: [activeH], schedules, logs: [], todayKey: today })),
      );
      expect(htmlNoLogs).toContain('0 days streak');
      expect(htmlNoLogs).toContain('0 of 2 this week');
      expect(htmlNoLogs).toContain('0%');

      // Empty state when no habits
      const htmlEmpty = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(HabitConsistencyWidget, { habits: [], schedules: [], logs: [], todayKey: today })),
      );
      expect(htmlEmpty).toContain('No active habits. Create a habit to start building a consistent routine.');
    });
  });

  describe('WeeklyProgressWidget visual polish and rendering', () => {
    it('renders Monday through Sunday rows with is-today highlighting and empty state', () => {
      const today = '2026-11-10';
      const weeklyTasks = [
        { date: '2026-11-09', count: 3 },
        { date: '2026-11-10', count: 1 },
        { date: '2026-11-11', count: 0 },
        { date: '2026-11-12', count: 0 },
        { date: '2026-11-13', count: 0 },
        { date: '2026-11-14', count: 0 },
        { date: '2026-11-15', count: 0 },
      ];

      const html = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(WeeklyProgressWidget, { weeklyTasks, todayKey: today })),
      );
      expect(html).toContain('Weekly progress');
      expect(html).toContain('4 completed');
      expect(html).toContain('is-today');
      expect(html).toContain('aria-label="Tuesday task completions"');
      expect(html).toContain('/plan');

      // Empty week
      const emptyTasks = weeklyTasks.map((w) => ({ ...w, count: 0 }));
      const htmlEmpty = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(WeeklyProgressWidget, { weeklyTasks: emptyTasks, todayKey: today })),
      );
      expect(htmlEmpty).toContain('No tasks completed this week yet. That can change whenever it suits you.');
    });
  });
});
