import type {
  FocusSession, Habit, HabitInput, HabitLog, HabitSchedule, HabitScheduleRule, HabitUpdate, Layout, Preferences,
  Project, ProjectInput, ProjectUpdate, Routine, RoutineInput, RoutineItem, RoutineUpdate, Task, TaskInput,
  PersonalEvent, PersonalEventInput, PersonalEventUpdate,
  NoteRecord, NoteCreateInput, NoteUpdateInput, NoteType,
  AcademicProfile, AcademicProfileInput, AcademicProfileUpdate,
  Subject, SubjectInput, SubjectUpdate,
  SyllabusUnit, SyllabusUnitInput, SyllabusUnitUpdate,
  SyllabusTopic, SyllabusTopicInput, SyllabusTopicUpdate,
  TopicMasteryTransitionInput,
  AcademicAssessment, AcademicAssessmentInput, AcademicAssessmentUpdate,
  StudyPlanBlock, StudyPlanBlockInput, StudyPlanBlockUpdate,
} from '../schemas';
import type { BackupFile, ImportReport } from '../schemas/backup';

/** Domain logic depends only on these interfaces, so a SQLite implementation can replace Dexie later. */
export interface TaskDeletionSnapshot {
  task: Task;
  linkedFocusSessions: FocusSession[];
  linkedNotes: Array<{ note: NoteRecord; detachedUpdatedAt: number }>;
  todayFocus: Preferences['todayFocus'];
}

export interface TaskRepository {
  list(): Promise<Task[]>;
  /** Returns tasks whose inclusive start/due date interval overlaps the requested range. */
  listWithinRange(fromDate: string, toDate: string): Promise<Task[]>;
  create(input: TaskInput): Promise<Task>;
  update(id: string, patch: Partial<Pick<Task, 'title' | 'planningStatus' | 'priority' | 'category' | 'dueDate' | 'projectId' | 'startDate' | 'description' | 'tags' | 'subtasks' | 'subjectId' | 'topicId' | 'assessmentId'>>): Promise<Task>;
  setStatus(id: string, status: Task['status']): Promise<Task>;
  toggleSubtask(id: string, subtaskId: string): Promise<Task>;
  /** Removes a task atomically while preserving linked focus and Today-focus relationships for Undo. */
  remove(id: string): Promise<TaskDeletionSnapshot | null>;
  restore(snapshot: TaskDeletionSnapshot): Promise<void>;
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
  get(id: string): Promise<Habit | undefined>;
  list(): Promise<Habit[]>;
  listArchived(): Promise<Habit[]>;
  /** One read of active and archived habits for historical calendar projections. */
  listForCalendar(): Promise<Habit[]>;
  create(input: HabitInput): Promise<Habit>;
  /** Metadata only; schedule and legacy schedule projections change through HabitScheduleRepository. */
  update(id: string, patch: HabitUpdate): Promise<Habit>;
  archive(id: string): Promise<Habit>;
  restore(id: string): Promise<Habit>;
}
export interface HabitScheduleRepository {
  /** Schedule history is authoritative; Habit.frequency and weeklyTarget project today's effective schedule. */
  listForHabit(habitId: string): Promise<HabitSchedule[]>;
  /** Returns intersecting periods and each requested habit's true first effective date in batched reads. */
  listOverlappingRange(
    fromDate: string,
    toDate: string,
    habitIds: readonly string[],
  ): Promise<HabitScheduleCalendarRange>;
  getEffective(habitId: string, date: string): Promise<HabitSchedule | undefined>;
  createInitial(habitId: string, rule: HabitScheduleRule, effectiveFrom: string): Promise<HabitSchedule>;
  scheduleFutureChange(habitId: string, rule: HabitScheduleRule, effectiveFrom: string): Promise<HabitSchedule>;
  applyEffectiveChange(habitId: string, rule: HabitScheduleRule, effectiveFrom?: string): Promise<HabitSchedule>;
}
export interface HabitScheduleCalendarRange {
  schedules: HabitSchedule[];
  firstEffectiveFromByHabit: Readonly<Record<string, string>>;
}
export interface RoutineRepository {
  create(input: RoutineInput): Promise<Routine>;
  get(id: string): Promise<Routine | undefined>;
  list(): Promise<Routine[]>;
  listArchived(): Promise<Routine[]>;
  update(id: string, patch: RoutineUpdate): Promise<Routine>;
  archive(id: string): Promise<Routine>;
  restore(id: string): Promise<Routine>;
  listItems(routineId: string): Promise<RoutineItem[]>;
  addHabit(routineId: string, habitId: string): Promise<RoutineItem>;
  removeHabit(routineId: string, habitId: string): Promise<void>;
  reorderHabits(routineId: string, habitIds: string[]): Promise<RoutineItem[]>;
}
export interface HabitLogRepository {
  listBetween(fromDate: string, toDate: string): Promise<HabitLog[]>;
  listForHabit(habitId: string): Promise<HabitLog[]>;
  /** Adds the day's log or removes it. Returns true when the habit is now complete for that date. */
  toggle(habitId: string, date: string): Promise<boolean>;
  /** Sets a dated check-in directly; false removes that date's log. */
  setForDate(habitId: string, date: string, checked: boolean): Promise<boolean>;
}
export interface PersonalEventRepository {
  create(input: PersonalEventInput): Promise<PersonalEvent>;
  get(id: string): Promise<PersonalEvent | undefined>;
  list(): Promise<PersonalEvent[]>;
  /** Inclusive date range; recurring events remain a single stored record. */
  listWithin(fromDate: string, toDate: string): Promise<PersonalEvent[]>;
  update(id: string, patch: PersonalEventUpdate): Promise<PersonalEvent>;
  delete(id: string): Promise<void>;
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
export interface NoteRepository {
  get(id: string): Promise<NoteRecord | undefined>;
  list(filter?: { type?: NoteType; pinned?: boolean }): Promise<NoteRecord[]>;
  create(input: NoteCreateInput): Promise<NoteRecord>;
  update(id: string, patch: NoteUpdateInput): Promise<NoteRecord>;
  delete(id: string): Promise<void>;
  listOrphaned(): Promise<NoteRecord[]>;
  addChecklistItem(noteId: string, text: string): Promise<NoteRecord>;
  updateChecklistItem(noteId: string, itemId: string, text: string): Promise<NoteRecord>;
  toggleChecklistItem(noteId: string, itemId: string): Promise<NoteRecord>;
  deleteChecklistItem(noteId: string, itemId: string): Promise<NoteRecord>;
  reorderChecklistItems(noteId: string, orderedItemIds: string[]): Promise<NoteRecord>;
}
export interface BackupRepository {
  exportData(): Promise<BackupFile>;
  previewImport(input: unknown): Promise<ImportReport>;
  importData(input: unknown): Promise<ImportReport>;
}
export interface AcademicRepository {
  getProfile(): Promise<AcademicProfile | undefined>;
  getProfileById(id: string): Promise<AcademicProfile | undefined>;
  saveProfile(input: AcademicProfileInput): Promise<AcademicProfile>;
  updateProfile(id: string, patch: AcademicProfileUpdate): Promise<AcademicProfile>;
  deleteProfile(id: string): Promise<void>;

  listSubjects(profileId?: string): Promise<Subject[]>;
  getSubject(id: string): Promise<Subject | undefined>;
  createSubject(input: SubjectInput): Promise<Subject>;
  updateSubject(id: string, patch: SubjectUpdate): Promise<Subject>;
  deleteSubject(id: string): Promise<void>;

  listUnits(subjectId: string): Promise<SyllabusUnit[]>;
  getUnit(id: string): Promise<SyllabusUnit | undefined>;
  createUnit(input: SyllabusUnitInput): Promise<SyllabusUnit>;
  updateUnit(id: string, patch: SyllabusUnitUpdate): Promise<SyllabusUnit>;
  deleteUnit(id: string): Promise<void>;
  reorderUnits(subjectId: string, orderedUnitIds: string[]): Promise<SyllabusUnit[]>;

  listTopics(unitId: string): Promise<SyllabusTopic[]>;
  listTopicsForSubject(subjectId: string): Promise<SyllabusTopic[]>;
  getTopic(id: string): Promise<SyllabusTopic | undefined>;
  createTopic(input: SyllabusTopicInput): Promise<SyllabusTopic>;
  updateTopic(id: string, patch: SyllabusTopicUpdate): Promise<SyllabusTopic>;
  deleteTopic(id: string): Promise<void>;
  reorderTopics(unitId: string, orderedTopicIds: string[]): Promise<SyllabusTopic[]>;
  moveTopic(topicId: string, targetUnitId: string, targetPosition?: number): Promise<SyllabusTopic>;

  setTopicMastery(topicId: string, input: TopicMasteryTransitionInput): Promise<SyllabusTopic>;
  setTopicConfidence(topicId: string, confidence: number): Promise<SyllabusTopic>;

  getSubjectHierarchy(subjectId: string): Promise<{
    subject: Subject;
    units: Array<SyllabusUnit & { topics: SyllabusTopic[] }>;
  } | undefined>;

  // --- Academic Assessment ---
  listAssessments(subjectId?: string): Promise<AcademicAssessment[]>;
  listAssessmentsWithin(fromDate: string, toDate: string): Promise<AcademicAssessment[]>;
  getAssessment(id: string): Promise<AcademicAssessment | undefined>;
  createAssessment(input: AcademicAssessmentInput): Promise<AcademicAssessment>;
  updateAssessment(id: string, patch: AcademicAssessmentUpdate): Promise<AcademicAssessment>;
  deleteAssessment(id: string): Promise<void>;

  // --- Study Plan Block ---
  listStudyBlocks(subjectId?: string): Promise<StudyPlanBlock[]>;
  listStudyBlocksWithin(fromDate: string, toDate: string): Promise<StudyPlanBlock[]>;
  getStudyBlock(id: string): Promise<StudyPlanBlock | undefined>;
  createStudyBlock(input: StudyPlanBlockInput): Promise<StudyPlanBlock>;
  updateStudyBlock(id: string, patch: StudyPlanBlockUpdate): Promise<StudyPlanBlock>;
  deleteStudyBlock(id: string): Promise<void>;
  recalculateStudyBlockActuals(studyBlockId: string): Promise<StudyPlanBlock | null>;
}
export interface Repositories {
  tasks: TaskRepository;
  projects: ProjectRepository;
  habits: HabitRepository;
  habitSchedules: HabitScheduleRepository;
  routines: RoutineRepository;
  personalEvents: PersonalEventRepository;
  habitLogs: HabitLogRepository;
  focus: FocusSessionRepository;
  preferences: PreferenceRepository;
  layouts: LayoutRepository;
  notes: NoteRepository;
  backup: BackupRepository;
  academic: AcademicRepository;
}
