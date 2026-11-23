import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { PreferencesSchema } from '../data/schemas';
import { createSession } from '../utils/timer';
import { toDateKey } from '../utils/dates';
import { createTaskStore } from '../stores/taskStore';
import { currentStreak, weeklyProgress } from '../utils/habits';
import { setShowCompletedForContext, showCompletedForContext } from '../utils/planning';

let n = 0;
const fresh = () => { const name = `t-${++n}-${Math.random()}`; const db = new AppDB(name); return { name, db, repos: createRepositories(db) }; };

describe('tasks', () => {
  it('creates, completes, reopens, edits, deletes and undoes', async () => {
    const { repos } = fresh();
    const store = createTaskStore(repos.tasks);
    const t = await store.getState().add({ title: 'Revise unit 3', priority: 'high', category: 'academic', subtasks: ['Notes'] });
    expect(store.getState().tasks[0].status).toBe('open');
    await store.getState().toggle(t.id);
    expect(store.getState().tasks[0].status).toBe('done');
    expect(store.getState().tasks[0].completedAt).not.toBeNull();
    expect(store.getState().tasks[0].updatedAt).toBeGreaterThanOrEqual(t.updatedAt);
    await store.getState().toggle(t.id);
    expect(store.getState().tasks[0].status).toBe('open');
    expect(store.getState().tasks[0].completedAt).toBeNull();
    await store.getState().toggleSubtask(t.id, t.subtasks[0].id);
    expect(store.getState().tasks[0].subtasks[0].done).toBe(true);
    await store.getState().edit(t.id, { title: 'Revise unit 4', dueDate: '2026-11-10' });
    expect(store.getState().tasks[0].title).toBe('Revise unit 4');

    const focusSession = createSession(25 * 60_000, Date.now(), t.id);
    await repos.focus.save(focusSession);
    const focusDate = toDateKey();
    await repos.preferences.save({ todayFocus: { date: focusDate, taskIds: [t.id] } });
    const linkedNote = await repos.notes.create({ type: 'quickNote', title: 'Task context', taskId: t.id, content: 'Keep this note.' });

    await store.getState().remove(t.id);
    expect(store.getState().tasks).toHaveLength(0);
    expect(await repos.focus.getActive()).toMatchObject({ id: focusSession.id, linkedTaskId: null });
    expect((await repos.preferences.get()).todayFocus?.taskIds).toEqual([]);
    expect(await repos.notes.get(linkedNote.id)).toMatchObject({ id: linkedNote.id, taskId: null, content: 'Keep this note.' });

    await store.getState().undoRemove();
    expect(store.getState().tasks).toHaveLength(1);
    expect(await repos.focus.getActive()).toMatchObject({ id: focusSession.id, linkedTaskId: t.id });
    expect((await repos.preferences.get()).todayFocus).toEqual({ date: focusDate, taskIds: [t.id] });
    expect(await repos.notes.get(linkedNote.id)).toMatchObject({ id: linkedNote.id, taskId: t.id, content: 'Keep this note.' });
  });
  it('rejects an empty title and a malformed date', async () => {
    const { repos } = fresh();
    await expect(repos.tasks.create({ title: '   ' })).rejects.toThrow();
    await expect(repos.tasks.create({ title: 'x', dueDate: '10/11/2026' })).rejects.toThrow();
  });
});

describe('habits', () => {
  it('derives progress from dated logs and supports undo', async () => {
    const { repos } = fresh();
    const h = await repos.habits.create({ name: 'Read', frequency: 'daily' });
    expect(await repos.habitLogs.toggle(h.id, '2026-11-02')).toBe(true);
    await repos.habitLogs.toggle(h.id, '2026-11-03');
    await repos.habitLogs.toggle(h.id, '2026-11-04');
    const logs = await repos.habitLogs.listBetween('2026-11-02', '2026-11-08');
    expect(weeklyProgress(h, logs, '2026-11-02')).toMatchObject({ done: 3, target: 7 });
    expect(currentStreak(h.id, logs, '2026-11-04')).toBe(3);
    expect(await repos.habitLogs.toggle(h.id, '2026-11-04')).toBe(false);
    const after = await repos.habitLogs.listForHabit(h.id);
    expect(after).toHaveLength(2);
    expect(currentStreak(h.id, after, '2026-11-04')).toBe(2);
  });
});

describe('persistence across reload', () => {
  it('persists independent completed visibility contexts across reload', async () => {
    const { name, db, repos } = fresh();
    const defaults = await repos.preferences.get();
    expect(defaults).toMatchObject({ showCompletedTasks: false, showCompletedByContext: {} });
    const changed = await repos.preferences.save({
      showCompletedByContext: setShowCompletedForContext(defaults, 'allTasks', true),
    });
    expect(showCompletedForContext(changed, 'allTasks')).toBe(true);
    expect(showCompletedForContext(changed, 'project:one')).toBe(false);
    db.close();

    const again = createRepositories(new AppDB(name));
    const reloaded = await again.preferences.get();
    expect(showCompletedForContext(reloaded, 'allTasks')).toBe(true);
    expect(showCompletedForContext(reloaded, 'project:one')).toBe(false);
    expect(await again.preferences.save({ showCompletedByContext: setShowCompletedForContext(reloaded, 'project:one', true) }))
      .toMatchObject({ showCompletedByContext: { allTasks: true, 'project:one': true } });
  });

  it('uses the legacy boolean when a stored preference has no context overrides', async () => {
    const oldPreferences = {
      id: 'prefs' as const, theme: 'dark' as const, accent: '#3B82F6', density: 'comfortable' as const,
      fontScale: 1, reducedMotion: false, hiddenModules: [], preset: 'balanced' as const, showCompletedTasks: true,
    };
    const parsed = PreferencesSchema.parse(oldPreferences);
    expect(parsed.showCompletedByContext).toEqual({});
    expect(parsed.todayFocus).toBeNull();
    expect(showCompletedForContext(parsed, 'allTasks')).toBe(true);
    expect(showCompletedForContext(parsed, 'project:one')).toBe(true);
    const projectOff = PreferencesSchema.parse({
      ...parsed, showCompletedByContext: setShowCompletedForContext(parsed, 'project:one', false),
    });
    expect(showCompletedForContext(projectOff, 'allTasks')).toBe(true);
    expect(showCompletedForContext(projectOff, 'project:one')).toBe(false);
  });

  it('keeps tasks and theme after the database is closed and reopened', async () => {
    const { name, db, repos } = fresh();
    await repos.tasks.create({ title: 'Survive reload' });
    await repos.preferences.save({ theme: 'light', accent: '#22C55E', showCompletedTasks: true });
    db.close();
    const again = createRepositories(new AppDB(name));
    expect((await again.tasks.list()).map((t) => t.title)).toEqual(['Survive reload']);
    expect(await again.preferences.get()).toMatchObject({ theme: 'light', accent: '#22C55E', preset: 'balanced', showCompletedTasks: true });
  });

  it('persists date-scoped focus task IDs globally across preset changes and reloads', async () => {
    const { name, db, repos } = fresh();
    await repos.preferences.save({ todayFocus: { date: '2026-11-09', taskIds: ['task-a', 'task-b'] } });
    await repos.preferences.save({ preset: 'analyst' });
    db.close();
    const reloaded = createRepositories(new AppDB(name));
    expect(await reloaded.preferences.get()).toMatchObject({ preset: 'analyst', todayFocus: { date: '2026-11-09', taskIds: ['task-a', 'task-b'] } });
    await reloaded.preferences.save({ todayFocus: { date: '2026-11-09', taskIds: ['a', 'b', 'c', 'd'] } });
    expect(await reloaded.preferences.get()).toMatchObject({ todayFocus: { date: '2026-11-09', taskIds: ['a', 'b', 'c', 'd'] } });
    await expect(reloaded.preferences.save({ todayFocus: { date: '2026-11-09', taskIds: ['a', 'b', 'a', 'd'] } })).rejects.toThrow();
  });
});
