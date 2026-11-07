import { describe, expect, it } from 'vitest';
import type { Task } from '../data/schemas';
import { completedTasksThisWeek, focusForDate, resolveFocusTasks, toggleFocusTask } from '../utils/dashboardMetrics';
import { dailyTaskProgress } from '../utils/dailyProgress';
import { defaultWidgets } from '../data/presets';
import { availableWidgets } from '../features/customization/layoutOps';
import { PreferencesSchema } from '../data/schemas';
import { DEFAULT_PREFERENCES } from '../data/repositories/dexie';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';

const task = (id: string, updates: Partial<Task> = {}): Task => ({
  id, title: id, planningStatus: 'planned', priority: 'medium', category: 'personal', dueDate: null,
  status: 'open', completedAt: null, subtasks: [], createdAt: 1, updatedAt: 1,
  projectId: null, startDate: null, description: '', tags: [], ...updates,
});

describe('Today’s Focus selections', () => {
  it('allows up to three unique open planned tasks in user order and supports removal and replacement', () => {
    const candidates = [task('one'), task('two'), task('three'), task('four')];
    let focus = focusForDate(null, '2026-11-09');
    for (const [index, item] of candidates.slice(0, 3).entries()) {
      focus = toggleFocusTask(focus, item, true);
      expect(focus.taskIds).toHaveLength(index + 1);
    }
    expect(focus.taskIds).toEqual(['one', 'two', 'three']);
    expect(toggleFocusTask(focus, candidates[0], true)).toBe(focus);
    expect(toggleFocusTask({ date: focus.date, taskIds: ['one', 'two'] }, candidates[0], true).taskIds).toEqual(['one', 'two']);
    expect(toggleFocusTask(focus, candidates[3], true)).toEqual(focus);
    focus = toggleFocusTask(focus, candidates[1], false);
    focus = toggleFocusTask(focus, candidates[3], true);
    expect(focus.taskIds).toEqual(['one', 'three', 'four']);
  });

  it('rejects Inbox and completed additions, resets on date change, retains completed selections and ignores stale IDs', () => {
    let focus = focusForDate({ date: '2026-11-09', taskIds: ['kept', 'deleted'] }, '2026-11-09');
    expect(focusForDate(focus, '2026-11-10')).toEqual({ date: '2026-11-10', taskIds: [] });
    const inbox = task('inbox', { planningStatus: 'inbox' });
    const done = task('done', { status: 'done', completedAt: 1 });
    expect(toggleFocusTask(focus, inbox, true)).toEqual(focus);
    expect(toggleFocusTask(focus, done, true)).toEqual(focus);
    expect(resolveFocusTasks(focus, [task('kept', { status: 'done', completedAt: 4 })])).toMatchObject([{ id: 'kept', status: 'done' }]);
  });

  it('validates a maximum of three persisted selections', () => {
    expect(() => focusForDate({ date: '2026-11-09', taskIds: ['1', '2', '3', '4'] }, '2026-11-09'))
      .not.toThrow();
    expect(focusForDate({ date: '2026-11-09', taskIds: ['1', '2', '3', '4'] }, '2026-11-09').taskIds).toHaveLength(3);
    expect(() => PreferencesSchema.parse({ ...DEFAULT_PREFERENCES, todayFocus: { date: '2026-11-09', taskIds: ['a', 'a'] } })).toThrow();
    expect(() => PreferencesSchema.parse({ ...DEFAULT_PREFERENCES, todayFocus: { date: '2026-11-09', taskIds: ['a', 'b', 'c', 'd'] } })).toThrow();
  });
});

describe('daily overview and weekly task activity', () => {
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
