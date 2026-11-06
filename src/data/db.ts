import Dexie, { type Table } from 'dexie';
import type { FocusSession, Habit, HabitLog, Layout, Preferences, Project, Task } from './schemas';

/**
 * Migration strategy: never edit a released version. To change a schema, add
 * `this.version(n+1).stores({...}).upgrade(tx => ...)` and keep earlier versions listed,
 * so Dexie upgrades existing browsers step by step. Zod schemas then validate on read.
 */
export class AppDB extends Dexie {
  tasks!: Table<Task, string>;
  habits!: Table<Habit, string>;
  habitLogs!: Table<HabitLog, string>;
  focusSessions!: Table<FocusSession, string>;
  preferences!: Table<Preferences, string>;
  layouts!: Table<Layout, string>;
  projects!: Table<Project, string>;

  constructor(name = 'adaptive-life') {
    super(name);
    this.version(1).stores({
      tasks: 'id, status, dueDate, category, createdAt',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt',
      preferences: 'id',
      layouts: 'id, presetKey',
    });
    this.version(2).stores({
      tasks: 'id, status, dueDate, category, createdAt',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
    }).upgrade((transaction) =>
      transaction.table('focusSessions').toCollection().modify((session: Record<string, unknown>) => {
        session.linkedTaskId ??= null;
        session.subjectId ??= null;
      }),
    );
    this.version(3).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, [projectId+status], [projectId+dueDate]',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
    }).upgrade((transaction) =>
      transaction.table('tasks').toCollection().modify((task: Record<string, unknown>) => {
        task.projectId ??= null;
        task.startDate ??= null;
        task.description ??= '';
        task.tags ??= [];
      }),
    );
    this.version(4).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
    }).upgrade((transaction) =>
      transaction.table('tasks').toCollection().modify((task: Record<string, unknown>) => {
        task.planningStatus ??= 'planned';
      }),
    );
    this.version(5).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
    }).upgrade((transaction) =>
      transaction.table('preferences').toCollection().modify((preferences: Record<string, unknown>) => {
        preferences.showCompletedTasks ??= false;
      }),
    );
  }
}
