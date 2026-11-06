import { AppDB } from '../db';
import {
  FocusSessionSchema, HabitInputSchema, HabitLogSchema, HabitSchema, LayoutSchema, PreferencesSchema,
  ProjectInputSchema, ProjectSchema, ProjectUpdateSchema, TaskInputSchema, TaskSchema, type Preferences, type Project, type Task,
} from '../schemas';
import {
  BACKUP_FORMAT, BACKUP_VERSION, BackupFileSchema, BackupDataSchema, BackupImportFileSchema,
  type BackupCounts, type BackupData, type ImportReport,
} from '../schemas/backup';
import { newId } from '../../utils/id';
import type { Repositories } from './types';

export const DEFAULT_PREFERENCES: Preferences = {
  id: 'prefs', theme: 'dark', accent: '#3B82F6', density: 'comfortable', fontScale: 1,
  reducedMotion: false, hiddenModules: [], preset: 'balanced', showCompletedTasks: false, showCompletedByContext: {},
};

export function createRepositories(db: AppDB): Repositories {
  const getTask = async (id: string): Promise<Task> => {
    const row = await db.tasks.get(id);
    if (!row) throw new Error(`Task not found: ${id}`);
    return TaskSchema.parse(row);
  };
  const getProject = async (id: string): Promise<Project> => {
    const row = await db.projects.get(id);
    if (!row) throw new Error(`Project not found: ${id}`);
    return ProjectSchema.parse(row);
  };
  const validateTaskProject = async (projectId: string | null, previousProjectId: string | null = null) => {
    if (projectId === null) return;
    const project = await getProject(projectId);
    if (project.status === 'archived' && projectId !== previousProjectId) {
      throw new Error(`Project is archived and cannot receive new tasks: ${projectId}`);
    }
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
    projects: await db.projects.toArray(),
  });
  const createImportPlan = async (data: BackupData): Promise<{ report: ImportReport; rows: BackupData }> => {
    const [existingTasks, existingProjects, existingHabits, existingLogs, existingFocus, existingPreferences, existingLayouts] = await Promise.all([
      db.tasks.toArray(), db.projects.toArray(), db.habits.toArray(), db.habitLogs.toArray(), db.focusSessions.toArray(),
      db.preferences.toArray(), db.layouts.toArray(),
    ]);
    const idSet = (records: readonly { id: string }[]) => new Set(records.map((record) => record.id));
    const existing = {
      tasks: idSet(existingTasks), projects: idSet(existingProjects), habits: idSet(existingHabits), habitLogs: idSet(existingLogs),
      focusSessions: idSet(existingFocus), preferences: idSet(existingPreferences), layouts: idSet(existingLayouts),
    };
    const seen: Record<keyof BackupData, Set<string>> = {
      tasks: new Set(), projects: new Set(), habits: new Set(), habitLogs: new Set(), focusSessions: new Set(),
      preferences: new Set(), layouts: new Set(),
    };
    const added = zeroCounts(), skippedDuplicates = zeroCounts(), skippedReferences = zeroCounts();
    const skippedConflicts = zeroCounts();
    const rows: BackupData = { tasks: [], projects: [], habits: [], habitLogs: [], focusSessions: [], preferences: [], layouts: [] };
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
    importRows('projects');
    const validProjectIds = new Set([...existing.projects, ...rows.projects.map((project) => project.id)]);
    importRows('tasks', (row) => row.projectId === null || validProjectIds.has(row.projectId));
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
        await db.transaction('rw', [db.tasks, db.projects], async () => {
          await validateTaskProject(task.projectId);
          await db.tasks.put(task);
        });
        return task;
      },
      update: async (id, patch) => db.transaction('rw', [db.tasks, db.projects], async () => {
        const current = await getTask(id);
        const next = { ...current, ...patch };
        await validateTaskProject(next.projectId, current.projectId);
        return putTask(next);
      }),
      setStatus: async (id, status) =>
        putTask({ ...(await getTask(id)), status, completedAt: status === 'done' ? Date.now() : null }),
      toggleSubtask: async (id, subtaskId) => {
        const t = await getTask(id);
        return putTask({ ...t, subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)) });
      },
      remove: (id) => db.tasks.delete(id),
      restore: async (task) => db.transaction('rw', [db.tasks, db.projects], async () => {
        const valid = TaskSchema.parse(task);
        await validateTaskProject(valid.projectId, valid.projectId);
        await db.tasks.put(valid);
      }),
    },
    projects: {
      create: async (input) => {
        const { name, description, color } = ProjectInputSchema.parse(input);
        const now = Date.now();
        const project = ProjectSchema.parse({
          id: newId(), name, description, color, status: 'active', createdAt: now, updatedAt: now, archivedAt: null,
        });
        await db.projects.add(project);
        return project;
      },
      get: async (id) => {
        const row = await db.projects.get(id);
        return row ? ProjectSchema.parse(row) : undefined;
      },
      list: async () => (await db.projects.toArray())
        .map((row) => ProjectSchema.parse(row))
        .sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name)),
      update: async (id, patch) => {
        const changes = ProjectUpdateSchema.parse(patch);
        return db.transaction('rw', db.projects, async () => {
          const current = await getProject(id);
          const updated = ProjectSchema.parse({ ...current, ...changes, updatedAt: Date.now() });
          await db.projects.put(updated);
          return updated;
        });
      },
      archive: async (id) => db.transaction('rw', [db.projects, db.tasks], async () => {
        const current = await getProject(id);
        if (current.status === 'archived') return current;
        const now = Date.now();
        const archived = ProjectSchema.parse({ ...current, status: 'archived', archivedAt: now, updatedAt: now });
        await db.projects.put(archived);
        return archived;
      }),
      restore: async (id) => db.transaction('rw', db.projects, async () => {
        const current = await getProject(id);
        if (current.status === 'active') return current;
        const now = Date.now();
        const restored = ProjectSchema.parse({ ...current, status: 'active', archivedAt: null, updatedAt: now });
        await db.projects.put(restored);
        return restored;
      }),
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
        const data = parseBackupData(input);
        return (await createImportPlan(data)).report;
      },
      importData: async (input) => {
        const data = parseBackupData(input);
        return db.transaction('rw', [db.tasks, db.projects, db.habits, db.habitLogs, db.focusSessions, db.preferences, db.layouts], async () => {
          const { report, rows } = await createImportPlan(data);
          await db.projects.bulkAdd(rows.projects);
          await db.tasks.bulkAdd(rows.tasks);
          await db.habits.bulkAdd(rows.habits);
          await db.habitLogs.bulkAdd(rows.habitLogs);
          await db.focusSessions.bulkAdd(rows.focusSessions);
          await db.preferences.bulkAdd(rows.preferences);
          await db.layouts.bulkAdd(rows.layouts);
          return report;
        });
      },
    },
  };
}

function parseBackupData(input: unknown): BackupData {
  const backup = BackupImportFileSchema.parse(input);
  if (backup.version === 1) {
    return BackupDataSchema.parse({
      ...backup.data,
      projects: [],
      tasks: backup.data.tasks.map((task) => ({
        ...task, planningStatus: 'planned', projectId: null, startDate: null, description: '', tags: [],
      })),
      preferences: backup.data.preferences.map((preferences) => ({ ...preferences, showCompletedTasks: false })),
    });
  }
  if (backup.version === 2) {
    return BackupDataSchema.parse({
      ...backup.data,
      tasks: backup.data.tasks.map((task) => ({ ...task, planningStatus: 'planned' })),
      preferences: backup.data.preferences.map((preferences) => ({ ...preferences, showCompletedTasks: false })),
    });
  }
  if (backup.version === 3) {
    return BackupDataSchema.parse({
      ...backup.data,
      preferences: backup.data.preferences.map((preferences) => ({ ...preferences, showCompletedTasks: false, showCompletedByContext: {} })),
    });
  }
  if (backup.version === 4) {
    return BackupDataSchema.parse({
      ...backup.data,
      preferences: backup.data.preferences.map((preferences) => ({ ...preferences, showCompletedByContext: {} })),
    });
  }
  return backup.data;
}

function zeroCounts(): BackupCounts {
  return { tasks: 0, projects: 0, habits: 0, habitLogs: 0, focusSessions: 0, preferences: 0, layouts: 0 };
}
