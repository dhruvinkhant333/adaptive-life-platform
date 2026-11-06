import type { FocusSession, Habit, HabitLog, Layout, Preferences, PresetKey, Project, Task, WidgetConfig } from '../data/schemas';

export interface AppData {
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  habitLogs: HabitLog[];
  preferences: Preferences;
  widgets: WidgetConfig[];
  customLayouts: Layout[];
  activeFocus: FocusSession | null;
  completedFocus: FocusSession[];
  loading: boolean;
  error: string | null;
  refreshTasks(): Promise<void>;
  refreshProjects(): Promise<void>;
  refreshHabits(): Promise<void>;
  refreshAll(): Promise<void>;
  addHabit(name: string, frequency: Habit['frequency'], weeklyTarget: number): Promise<void>;
  toggleHabit(id: string): Promise<void>;
  updatePreferences(patch: Partial<Omit<Preferences, 'id'>>): Promise<void>;
  switchPreset(preset: PresetKey): Promise<void>;
  setWidgets(widgets: WidgetConfig[]): Promise<void>;
  restoreWidgets(): Promise<void>;
  savePersonalLayout(name: string): Promise<void>;
  loadPersonalLayout(id: string): Promise<void>;
  startFocus(durationMinutes: number, linkedTaskId?: string | null): Promise<void>;
  pauseFocus(): Promise<void>;
  resumeFocus(): Promise<void>;
  resetFocus(): Promise<void>;
  refreshFocus(): Promise<void>;
  showError(message: string): void;
}
