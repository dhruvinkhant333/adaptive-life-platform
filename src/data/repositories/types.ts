import type { FocusSession, Habit, HabitInput, HabitLog, Layout, Preferences, Project, ProjectInput, ProjectUpdate, Task, TaskInput } from '../schemas';
import type { BackupFile, ImportReport } from '../schemas/backup';

/** Domain logic depends only on these interfaces, so a SQLite implementation can replace Dexie later. */
export interface TaskRepository {
  list(): Promise<Task[]>;
  create(input: TaskInput): Promise<Task>;
  update(id: string, patch: Partial<Pick<Task, 'title' | 'planningStatus' | 'priority' | 'category' | 'dueDate' | 'projectId' | 'startDate' | 'description' | 'tags' | 'subtasks'>>): Promise<Task>;
  setStatus(id: string, status: Task['status']): Promise<Task>;
  toggleSubtask(id: string, subtaskId: string): Promise<Task>;
  remove(id: string): Promise<void>;
  restore(task: Task): Promise<void>;
}
export interface ProjectRepository {
  create(input: ProjectInput): Promise<Project>;
  get(id: string): Promise<Project | undefined>;
  list(): Promise<Project[]>;
  update(id: string, patch: ProjectUpdate): Promise<Project>;
  archive(id: string): Promise<Project>;
  restore(id: string): Promise<Project>;
}
export interface HabitRepository {
  list(): Promise<Habit[]>;
  create(input: HabitInput): Promise<Habit>;
  archive(id: string): Promise<void>;
}
export interface HabitLogRepository {
  listBetween(fromDate: string, toDate: string): Promise<HabitLog[]>;
  listForHabit(habitId: string): Promise<HabitLog[]>;
  /** Adds the day's log or removes it. Returns true when the habit is now complete for that date. */
  toggle(habitId: string, date: string): Promise<boolean>;
}
export interface FocusSessionRepository {
  save(session: FocusSession): Promise<void>;
  getActive(): Promise<FocusSession | undefined>;
  listCompleted(): Promise<FocusSession[]>;
}
export interface PreferenceRepository {
  get(): Promise<Preferences>;
  save(patch: Partial<Omit<Preferences, 'id'>>): Promise<Preferences>;
}
export interface LayoutRepository {
  get(id: string): Promise<Layout | undefined>;
  save(layout: Layout): Promise<void>;
  remove(id: string): Promise<void>;
  listCustom(): Promise<Layout[]>;
}
export interface BackupRepository {
  exportData(): Promise<BackupFile>;
  previewImport(input: unknown): Promise<ImportReport>;
  importData(input: unknown): Promise<ImportReport>;
}
export interface Repositories {
  tasks: TaskRepository;
  projects: ProjectRepository;
  habits: HabitRepository;
  habitLogs: HabitLogRepository;
  focus: FocusSessionRepository;
  preferences: PreferenceRepository;
  layouts: LayoutRepository;
  backup: BackupRepository;
}
