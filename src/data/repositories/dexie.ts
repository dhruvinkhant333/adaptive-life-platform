import { AppDB } from '../db';
import {
  FocusSessionSchema, HabitInputSchema, HabitLogSchema, HabitSchema, LayoutSchema, PreferencesSchema,
  TaskInputSchema, TaskSchema, type Preferences, type Task,
} from '../schemas';
import { newId } from '../../utils/id';
import type { Repositories } from './types';

export const DEFAULT_PREFERENCES: Preferences = {
  id: 'prefs', theme: 'dark', accent: '#3B82F6', density: 'comfortable', fontScale: 1,
  reducedMotion: false, hiddenModules: [], preset: 'balanced',
};

export function createRepositories(db: AppDB): Repositories {
  const getTask = async (id: string): Promise<Task> => {
    const row = await db.tasks.get(id);
    if (!row) throw new Error(`Task not found: ${id}`);
    return TaskSchema.parse(row);
  };
  const putTask = async (task: Task): Promise<Task> => {
    const valid = TaskSchema.parse({ ...task, updatedAt: Date.now() });
    await db.tasks.put(valid);
    return valid;
  };
  const readPrefs = async () => PreferencesSchema.parse({ ...DEFAULT_PREFERENCES, ...(await db.preferences.get('prefs')) });

  return {
    tasks: {
      list: async () => (await db.tasks.toArray()).map((r) => TaskSchema.parse(r)).sort((a, b) => b.createdAt - a.createdAt),
      create: async (input) => {
        const { subtasks, ...rest } = TaskInputSchema.parse(input);
        const now = Date.now();
        const task = TaskSchema.parse({
          ...rest, id: newId(), status: 'open', completedAt: null, createdAt: now, updatedAt: now,
          subtasks: subtasks.map((title) => ({ id: newId(), title, done: false })),
        });
        await db.tasks.put(task);
        return task;
      },
      update: async (id, patch) => putTask({ ...(await getTask(id)), ...patch }),
      setStatus: async (id, status) =>
        putTask({ ...(await getTask(id)), status, completedAt: status === 'done' ? Date.now() : null }),
      toggleSubtask: async (id, subtaskId) => {
        const t = await getTask(id);
        return putTask({ ...t, subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)) });
      },
      remove: (id) => db.tasks.delete(id),
      restore: async (task) => { await db.tasks.put(TaskSchema.parse(task)); },
    },
    habits: {
      list: async () => (await db.habits.toArray()).map((r) => HabitSchema.parse(r)).filter((h) => !h.archived),
      create: async (input) => {
        const habit = HabitSchema.parse({ ...HabitInputSchema.parse(input), id: newId(), archived: false, createdAt: Date.now() });
        await db.habits.put(habit);
        return habit;
      },
      archive: async (id) => { await db.habits.update(id, { archived: true }); },
    },
    habitLogs: {
      listBetween: async (from, to) => (await db.habitLogs.where('date').between(from, to, true, true).toArray()).map((r) => HabitLogSchema.parse(r)),
      listForHabit: async (habitId) => (await db.habitLogs.where('habitId').equals(habitId).toArray()).map((r) => HabitLogSchema.parse(r)),
      toggle: (habitId, date) =>
        db.transaction('rw', db.habitLogs, async () => {
          const id = `${habitId}:${date}`; // one log per habit per day makes toggling idempotent
          if (await db.habitLogs.get(id)) { await db.habitLogs.delete(id); return false; }
          await db.habitLogs.put(HabitLogSchema.parse({ id, habitId, date, createdAt: Date.now() }));
          return true;
        }),
    },
    focus: {
      save: async (s) => { await db.focusSessions.put(FocusSessionSchema.parse(s)); },
      getActive: async () => {
        const rows = await db.focusSessions.where('status').anyOf('running', 'paused').toArray();
        const latest = rows.sort((a, b) => b.startedAt - a.startedAt)[0];
        return latest ? FocusSessionSchema.parse(latest) : undefined;
      },
      listCompleted: async () =>
        (await db.focusSessions.where('status').equals('completed').toArray()).map((r) => FocusSessionSchema.parse(r)).sort((a, b) => b.startedAt - a.startedAt),
    },
    preferences: {
      get: readPrefs,
      save: async (patch) => {
        const next = PreferencesSchema.parse({ ...(await readPrefs()), ...patch, id: 'prefs' });
        await db.preferences.put(next);
        return next;
      },
    },
    layouts: {
      get: async (id) => { const r = await db.layouts.get(id); return r ? LayoutSchema.parse(r) : undefined; },
      save: async (layout) => { await db.layouts.put(LayoutSchema.parse({ ...layout, updatedAt: Date.now() })); },
      remove: (id) => db.layouts.delete(id),
      listCustom: async () => (await db.layouts.toArray()).map((r) => LayoutSchema.parse(r)).filter((l) => l.presetKey === null),
    },
  };
}
