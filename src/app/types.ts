import type {
  FocusSession, Habit, HabitInput, HabitLog, HabitSchedule, HabitScheduleRule, HabitUpdate, Layout, Preferences,
  PresetKey, Project, Task, WidgetConfig,
  NoteRecord, NoteCreateInput, NoteUpdateInput,
  Subject, SyllabusTopic,
} from '../data/schemas';
import type { CalendarRangeRequest, CalendarRangeResult } from '../features/calendar';

export interface AppData {
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  archivedHabits: Habit[];
  habitLogs: HabitLog[];
  habitSchedules: HabitSchedule[];
  notes: NoteRecord[];
  preferences: Preferences;
  widgets: WidgetConfig[];
  customLayouts: Layout[];
  activeFocus: FocusSession | null;
  completedFocus: FocusSession[];
  academicSubjects: Subject[];
  academicTopics: Array<SyllabusTopic & { subjectName?: string }>;
  academicRevision: number;
  loading: boolean;
  error: string | null;
  refreshTasks(): Promise<void>;
  refreshProjects(): Promise<void>;
  refreshHabits(): Promise<void>;
  refreshNotes(): Promise<void>;
  refreshAcademic(): Promise<void>;
  refreshTaskRelationships(): Promise<void>;
  refreshAll(): Promise<void>;
  createHabit(input: HabitInput): Promise<void>;
  addHabit(name: string, frequency: Habit['frequency'], weeklyTarget: number): Promise<void>;
  updateHabit(id: string, patch: HabitUpdate): Promise<void>;
  scheduleHabit(id: string, rule: HabitScheduleRule, effectiveFrom: string): Promise<void>;
  archiveHabit(id: string): Promise<void>;
  restoreHabit(id: string): Promise<void>;
  setHabitCheckIn(id: string, checked: boolean): Promise<void>;
  toggleHabit(id: string): Promise<void>;
  createNote(input: NoteCreateInput): Promise<NoteRecord>;
  updateNote(id: string, patch: NoteUpdateInput): Promise<NoteRecord>;
  deleteNote(id: string): Promise<void>;
  addChecklistItem(noteId: string, text: string): Promise<NoteRecord>;
  updateChecklistItem(noteId: string, itemId: string, text: string): Promise<NoteRecord>;
  toggleChecklistItem(noteId: string, itemId: string): Promise<NoteRecord>;
  deleteChecklistItem(noteId: string, itemId: string): Promise<NoteRecord>;
  reorderChecklistItems(noteId: string, orderedItemIds: string[]): Promise<NoteRecord>;
  listOrphanedNotes(): Promise<NoteRecord[]>;
  updatePreferences(patch: Partial<Omit<Preferences, 'id'>>): Promise<void>;
  switchPreset(preset: PresetKey): Promise<void>;
  setWidgets(widgets: WidgetConfig[]): Promise<void>;
  restoreWidgets(): Promise<void>;
  savePersonalLayout(name: string): Promise<void>;
  loadPersonalLayout(id: string): Promise<void>;
  startFocus(durationMinutes: number, linkedTaskId?: string | null, subjectId?: string | null, topicId?: string | null, studyBlockId?: string | null): Promise<void>;
  pauseFocus(): Promise<void>;
  resumeFocus(): Promise<void>;
  resetFocus(): Promise<void>;
  finishFocusEarly(): Promise<void>;
  reviewFocusSession(id: string, focused: boolean): Promise<void>;
  refreshFocus(): Promise<void>;
  showError(message: string): void;
  getCalendarRange(request: CalendarRangeRequest): Promise<CalendarRangeResult>;
}
