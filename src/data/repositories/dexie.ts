import { AppDB } from '../db';
import {
  FocusSessionSchema, HabitInputSchema, HabitLogSchema, HabitSchema, LayoutSchema, PreferencesSchema,
  TaskInputSchema, TaskSchema, type Preferences, type Task,
} from '../schemas';
import { BACKUP_FORMAT, BACKUP_VERSION, BackupFileSchema, BackupDataSchema, type BackupCounts, type BackupData, type ImportReport } from '../schemas/backup';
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
  const readBackupData = async (): Promise<BackupData> => BackupDataSchema.parse({
    tasks: await db.tasks.toArray(),
    habits: await db.habits.toArray(),
    habitLogs: await db.habitLogs.toArray(),
    focusSessions: await db.focusSessions.toArray(),
    preferences: [await readPrefs()],
    layouts: await db.layouts.toArray(),
  });
  const createImportPlan = async (data: BackupData): Promise<{ report: ImportReport; rows: BackupData }> => {
    const [existingTasks, existingHabits, existingLogs, existingFocus, existingPreferences, existingLayouts] = await Promise.all([
      db.tasks.toArray(), db.habits.toArray(), db.habitLogs.toArray(), db.focusSessions.toArray(),
      db.preferences.toArray(), db.layouts.toArray(),
    ]);
    const idSet = (records: readonly { id: string }[]) => new Set(records.map((record) => record.id));
    const existing = {
      tasks: idSet(existingTasks), habits: idSet(existingHabits), habitLogs: idSet(existingLogs),
      focusSessions: idSet(existingFocus), preferences: idSet(existingPreferences), layouts: idSet(existingLayouts),
    };
    const seen: Record<keyof BackupData, Set<string>> = {
      tasks: new Set(), habits: new Set(), habitLogs: new Set(), focusSessions: new Set(),
      preferences: new Set(), layouts: new Set(),
    };
    const added = zeroCounts(), skippedDuplicates = zeroCounts(), skippedReferences = zeroCounts();
    const skippedConflicts = zeroCounts();
    const rows: BackupData = { tasks: [], habits: [], habitLogs: [], focusSessions: [], preferences: [], layouts: [] };
    const importRows = <K extends keyof BackupData>(key: K, referencesExist: (row: BackupData[K][number]) => boolean = () => true) => {
      for (const row of data[key]) {
        const id = row.id;
        if (existing[key].has(id) || seen[key].has(id)) {
          skippedDuplicates[key]++;
          continue;
        }
        seen[key].add(id);
        if (!referencesExist(row)) {
          skippedReferences[key]++;
          continue;
        }
        rows[key].push(row as never);
        added[key]++;
      }
    };
    importRows('tasks');
    importRows('habits');
    const validHabitIds = new Set([...existing.habits, ...rows.habits.map((habit) => habit.id)]);
    importRows('habitLogs', (row) => validHabitIds.has(row.habitId));
    const validTaskIds = new Set([...existing.tasks, ...rows.tasks.map((task) => task.id)]);
    let activeFocusAlreadyExists = existingFocus.some((session) => session.status === 'running' || session.status === 'paused');
    importRows('focusSessions', (row) => {
      if (row.linkedTaskId !== null && !validTaskIds.has(row.linkedTaskId)) return false;
      if (row.status === 'running' || row.status === 'paused') {
        if (activeFocusAlreadyExists) {
          skippedConflicts.focusSessions++;
          return false;
        }
        activeFocusAlreadyExists = true;
      }
      return true;
    });
    importRows('preferences');
    importRows('layouts');
    return { report: { added, skippedDuplicates, skippedReferences, skippedConflicts }, rows };
  };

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
    backup: {
      exportData: async () => BackupFileSchema.parse({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data: await readBackupData(),
      }),
      previewImport: async (input) => {
        const backup = BackupFileSchema.parse(input);
        return (await createImportPlan(backup.data)).report;
      },
      importData: async (input) => {
        const backup = BackupFileSchema.parse(input);
        return db.transaction('rw', [db.tasks, db.habits, db.habitLogs, db.focusSessions, db.preferences, db.layouts], async () => {
          const { report, rows } = await createImportPlan(backup.data);
          await Promise.all([
            db.tasks.bulkAdd(rows.tasks),
            db.habits.bulkAdd(rows.habits),
            db.habitLogs.bulkAdd(rows.habitLogs),
            db.focusSessions.bulkAdd(rows.focusSessions),
            db.preferences.bulkAdd(rows.preferences),
            db.layouts.bulkAdd(rows.layouts),
          ]);
          return report;
        });
      },
    },
  };
}

function zeroCounts(): BackupCounts {
  return { tasks: 0, habits: 0, habitLogs: 0, focusSessions: 0, preferences: 0, layouts: 0 };
}
