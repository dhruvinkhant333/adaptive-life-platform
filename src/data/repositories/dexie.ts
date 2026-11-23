  import { AppDB } from '../db';
import {
  DateKeySchema, FocusSessionSchema, HabitInputSchema, HabitLogSchema, HabitScheduleSchema,
  HabitSchema, HabitUpdateSchema, LayoutSchema, PreferencesSchema, ProjectInputSchema, ProjectSchema,
  PersonalEventInputSchema, PersonalEventSchema, PersonalEventUpdateSchema, ProjectUpdateSchema,
  RoutineInputSchema, RoutineItemSchema, RoutineSchema, RoutineUpdateSchema, TaskInputSchema,
  TaskSchema, NoteRecordSchema, NoteCreateInputSchema, NoteUpdateInputSchema,
  type HabitSchedule, type HabitScheduleRule, type PersonalEvent, type Preferences, type Project, type Task,
  type ChecklistItem, type Layout,
} from '../schemas';
import {
  BACKUP_FORMAT, BACKUP_VERSION, BackupFileSchema, BackupDataSchema, BackupImportFileSchema,
  type BackupCounts, type BackupData, type ImportReport,
} from '../schemas/backup';
import { newId } from '../../utils/id';
import { addDays, toDateKey } from '../../utils/dates';
import { createHabitSchedule, effectiveHabitSchedule, legacyFieldsForSchedule, legacyHabitSchedule, validateHabitScheduleHistory } from '../../utils/habitSchedules';
import { personalEventOccursWithin } from '../../utils/personalEvents';
import { deriveCanonicalLayout } from '../../utils/layoutEngine';
import type { Repositories, TaskDeletionSnapshot } from './types';
import { createAcademicRepository, recalculateStudyBlockActualsInternal } from './academicDexie';

export const DEFAULT_PREFERENCES: Preferences = {
  id: 'prefs', theme: 'light', accent: '#168C78', density: 'comfortable', fontScale: 1,
  reducedMotion: false, hiddenModules: [], preset: 'balanced', showCompletedTasks: false, showCompletedByContext: {}, todayFocus: null,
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
  const getHabit = async (id: string) => {
    const row = await db.habits.get(id);
    if (!row) throw new Error(`Habit not found: ${id}`);
    return HabitSchema.parse(row);
  };
  const getRoutine = async (id: string) => {
    const row = await db.routines.get(id);
    if (!row) throw new Error(`Routine not found: ${id}`);
    return RoutineSchema.parse(row);
  };
  const getHabitSchedules = async (habitId: string) =>
    validateHabitScheduleHistory((await db.habitSchedules.where('habitId').equals(habitId).toArray()).map((row) => HabitScheduleSchema.parse(row)));
  const changeHabitSchedule = async (
    habitId: string,
    rule: HabitScheduleRule,
    effectiveFrom: string,
    futureOnly: boolean,
  ) => db.transaction('rw', [db.habits, db.habitSchedules], async () => {
    const date = DateKeySchema.parse(effectiveFrom);
    const today = toDateKey();
    if (date < today || futureOnly && date <= today) {
      throw new Error(futureOnly ? 'A future schedule change must start after today.' : 'Schedule changes cannot be backdated.');
    }
    const habit = await getHabit(habitId);
    if (habit.archived) throw new Error('Archived habits cannot have schedule changes.');
    const history = await getHabitSchedules(habitId);
    const affectedIndex = history.findIndex((schedule) =>
      schedule.effectiveFrom <= date && (schedule.effectiveTo === null || date <= schedule.effectiveTo),
    );
    const affected = history[affectedIndex];
    if (!affected) throw new Error(`No schedule period covers ${date}.`);
    const createdAt = Date.now();
    let nextSchedule: HabitSchedule;
    let nextHistory: HabitSchedule[];
    if (affected.effectiveFrom === date) {
      nextSchedule = createHabitSchedule(habitId, rule, date, {
        id: affected.id, effectiveTo: affected.effectiveTo, createdAt: affected.createdAt,
      });
      nextHistory = history.map((schedule, index) => index === affectedIndex ? nextSchedule : schedule);
      validateHabitScheduleHistory(nextHistory);
      await db.habitSchedules.put(nextSchedule);
    } else {
      const previousEnd = addDays(date, -1);
      if (previousEnd < affected.effectiveFrom) {
        throw new Error('Schedule change would create an empty schedule period.');
      }
      nextSchedule = createHabitSchedule(habitId, rule, date, {
        id: newId(), effectiveTo: affected.effectiveTo, createdAt,
      });
      const shortened = { ...affected, effectiveTo: previousEnd };
      nextHistory = history.flatMap((schedule, index) => index === affectedIndex
        ? [shortened, nextSchedule]
        : [schedule]);
      validateHabitScheduleHistory(nextHistory);
      await db.habitSchedules.put(shortened);
      await db.habitSchedules.add(nextSchedule);
    }
    const effectiveToday = effectiveHabitSchedule(nextHistory, today);
    if (!effectiveToday) throw new Error(`Habit has no schedule effective today (${today}).`);
    const effectiveRule: HabitScheduleRule = effectiveToday.type === 'daily'
      ? { type: 'daily' }
      : effectiveToday.type === 'weeklyTarget'
        ? { type: 'weeklyTarget', weeklyTarget: effectiveToday.weeklyTarget }
        : { type: 'selectedWeekdays', weekdays: effectiveToday.weekdays };
    const updatedHabit = HabitSchema.parse({ ...habit, ...legacyFieldsForSchedule(effectiveRule), updatedAt: createdAt });
    await db.habits.put(updatedHabit);
    return nextSchedule;
  });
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
    habitSchedules: await db.habitSchedules.toArray(),
    routines: await db.routines.toArray(),
    routineItems: await db.routineItems.toArray(),
    personalEvents: await db.personalEvents.toArray(),
    notes: await db.notes.toArray(),
    academicProfiles: await db.academicProfiles.toArray(),
    subjects: await db.subjects.toArray(),
    syllabusUnits: await db.syllabusUnits.toArray(),
    syllabusTopics: await db.syllabusTopics.toArray(),
    academicAssessments: await db.academicAssessments.toArray(),
    studyPlanBlocks: await db.studyPlanBlocks.toArray(),
  });
  const createImportPlan = async (data: BackupData): Promise<{ report: ImportReport; rows: BackupData }> => {
    const [
      existingTasks, existingProjects, existingHabits, existingLogs, existingSchedules, existingRoutines,
      existingRoutineItems, existingFocus, existingPreferences, existingLayouts, existingPersonalEvents,
      existingNotes, existingProfiles, existingSubjects, existingUnits, existingTopics,
      existingAssessments, existingStudyBlocks,
    ] = await Promise.all([
      db.tasks.toArray(), db.projects.toArray(), db.habits.toArray(), db.habitLogs.toArray(), db.habitSchedules.toArray(),
      db.routines.toArray(), db.routineItems.toArray(), db.focusSessions.toArray(), db.preferences.toArray(), db.layouts.toArray(),
      db.personalEvents.toArray(), db.notes.toArray(), db.academicProfiles.toArray(), db.subjects.toArray(),
      db.syllabusUnits.toArray(), db.syllabusTopics.toArray(),
      db.academicAssessments.toArray(), db.studyPlanBlocks.toArray(),
    ]);
    const idSet = (records: readonly { id: string }[]) => new Set(records.map((record) => record.id));
    const existing = {
      tasks: idSet(existingTasks), projects: idSet(existingProjects), habits: idSet(existingHabits), habitLogs: idSet(existingLogs),
      habitSchedules: idSet(existingSchedules), routines: idSet(existingRoutines), routineItems: idSet(existingRoutineItems),
      focusSessions: idSet(existingFocus), preferences: idSet(existingPreferences), layouts: idSet(existingLayouts),
      personalEvents: idSet(existingPersonalEvents), notes: idSet(existingNotes),
      academicProfiles: idSet(existingProfiles), subjects: idSet(existingSubjects),
      syllabusUnits: idSet(existingUnits), syllabusTopics: idSet(existingTopics),
      academicAssessments: idSet(existingAssessments), studyPlanBlocks: idSet(existingStudyBlocks),
    };
    const seen: Record<keyof BackupData, Set<string>> = {
      tasks: new Set(), projects: new Set(), habits: new Set(), habitLogs: new Set(), focusSessions: new Set(),
      habitSchedules: new Set(), routines: new Set(), routineItems: new Set(), preferences: new Set(), layouts: new Set(),
      personalEvents: new Set(), notes: new Set(),
      academicProfiles: new Set(), subjects: new Set(), syllabusUnits: new Set(), syllabusTopics: new Set(),
      academicAssessments: new Set(), studyPlanBlocks: new Set(),
    };
    const added = zeroCounts(), skippedDuplicates = zeroCounts(), skippedReferences = zeroCounts();
    const skippedConflicts = zeroCounts();
    const rows: BackupData = {
      tasks: [], projects: [], habits: [], habitLogs: [], focusSessions: [], preferences: [], layouts: [],
      habitSchedules: [], routines: [], routineItems: [],
      personalEvents: [], notes: [],
      academicProfiles: [], subjects: [], syllabusUnits: [], syllabusTopics: [],
      academicAssessments: [], studyPlanBlocks: [],
    };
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
    const importedSchedulesByHabit = new Map<string, typeof data.habitSchedules>();
    for (const schedule of data.habitSchedules) {
      const schedules = importedSchedulesByHabit.get(schedule.habitId) ?? [];
      schedules.push(schedule);
      importedSchedulesByHabit.set(schedule.habitId, schedules);
    }
    for (const schedules of importedSchedulesByHabit.values()) validateHabitScheduleHistory(schedules);
    const schedulesByHabit = new Map<string, HabitSchedule[]>();
    for (const schedule of existingSchedules) {
      const list = schedulesByHabit.get(schedule.habitId) ?? [];
      list.push(HabitScheduleSchema.parse(schedule));
      schedulesByHabit.set(schedule.habitId, list);
    }
    for (const schedule of [...data.habitSchedules].sort((a, b) =>
      a.habitId.localeCompare(b.habitId) || a.effectiveFrom.localeCompare(b.effectiveFrom),
    )) {
      if (existing.habitSchedules.has(schedule.id) || seen.habitSchedules.has(schedule.id)) {
        skippedDuplicates.habitSchedules++;
        continue;
      }
      seen.habitSchedules.add(schedule.id);
      if (!validHabitIds.has(schedule.habitId)) {
        skippedReferences.habitSchedules++;
        continue;
      }
      const history = schedulesByHabit.get(schedule.habitId) ?? [];
      const overlaps = history.some((period) =>
        (period.effectiveTo === null || period.effectiveTo >= schedule.effectiveFrom)
        && (schedule.effectiveTo === null || schedule.effectiveTo >= period.effectiveFrom),
      );
      if (overlaps) {
        skippedConflicts.habitSchedules++;
        continue;
      }
      validateHabitScheduleHistory([...history, schedule]);
      rows.habitSchedules.push(schedule);
      added.habitSchedules++;
      schedulesByHabit.set(schedule.habitId, [...history, schedule]);
    }
    for (const habit of rows.habits) {
      if (!habit.archived && !(schedulesByHabit.get(habit.id) ?? []).some((schedule) => schedule.effectiveTo === null)) {
        throw new Error(`Active habit backup is missing its current schedule: ${habit.id}`);
      }
    }
    const validTaskIds = new Set([...existing.tasks, ...rows.tasks.map((task) => task.id)]);
    const validBlockIds = new Set([...existing.studyPlanBlocks, ...rows.studyPlanBlocks.map((b) => b.id)]);
    let activeFocusAlreadyExists = existingFocus.some((session) => session.status === 'running' || session.status === 'paused');
    importRows('focusSessions', (row) => {
      if (row.linkedTaskId !== null && !validTaskIds.has(row.linkedTaskId)) return false;
      if (row.studyBlockId !== null && !validBlockIds.has(row.studyBlockId)) {
        row.studyBlockId = null;
      }
      if (row.status === 'running' || row.status === 'paused') {
        if (activeFocusAlreadyExists) {
          skippedConflicts.focusSessions++;
          return false;
        }
        activeFocusAlreadyExists = true;
      }
      return true;
    });
    importRows('routines');
    const validRoutineIds = new Set([...existing.routines, ...rows.routines.map((routine) => routine.id)]);
    const existingMemberships = new Set(existingRoutineItems.map((item) => `${item.routineId}\u0000${item.habitId}`));
    const addedMemberships = new Set<string>();
    for (const item of data.routineItems) {
      if (existing.routineItems.has(item.id) || seen.routineItems.has(item.id)) {
        skippedDuplicates.routineItems++;
        continue;
      }
      seen.routineItems.add(item.id);
      if (!validRoutineIds.has(item.routineId) || !validHabitIds.has(item.habitId)) {
        skippedReferences.routineItems++;
        continue;
      }
      const membership = `${item.routineId}\u0000${item.habitId}`;
      if (existingMemberships.has(membership) || addedMemberships.has(membership)) {
        skippedConflicts.routineItems++;
        continue;
      }
      addedMemberships.add(membership);
      rows.routineItems.push(item);
      added.routineItems++;
    }
    importRows('preferences');
    importRows('layouts');
    importRows('personalEvents');
    importRows('notes');
    importRows('academicProfiles');
    const validProfileIds = new Set([...existing.academicProfiles, ...rows.academicProfiles.map((p) => p.id)]);
    importRows('subjects', (row) => validProfileIds.has(row.profileId));
    const validSubjectIds = new Set([...existing.subjects, ...rows.subjects.map((s) => s.id)]);
    importRows('syllabusUnits', (row) => validSubjectIds.has(row.subjectId));
    const validUnitIds = new Set([...existing.syllabusUnits, ...rows.syllabusUnits.map((u) => u.id)]);
    importRows('syllabusTopics', (row) => validUnitIds.has(row.unitId) && validSubjectIds.has(row.subjectId));
    const validTopicIds = new Set([...existing.syllabusTopics, ...rows.syllabusTopics.map((t) => t.id)]);
    importRows('academicAssessments', (row) => validSubjectIds.has(row.subjectId));
    const validAssessmentIds = new Set([...existing.academicAssessments, ...rows.academicAssessments.map((a) => a.id)]);
    importRows('studyPlanBlocks', (row) =>
      validSubjectIds.has(row.subjectId) &&
      (row.topicId === null || validTopicIds.has(row.topicId)) &&
      (row.assessmentId === null || validAssessmentIds.has(row.assessmentId))
    );
    return { report: { added, skippedDuplicates, skippedReferences, skippedConflicts }, rows };
  };

  return {
    tasks: {
      list: async () => (await db.tasks.toArray()).map((r) => TaskSchema.parse(r)).sort((a, b) => b.createdAt - a.createdAt),
      listWithinRange: async (fromDate, toDate) => {
        const from = DateKeySchema.parse(fromDate);
        const to = DateKeySchema.parse(toDate);
        if (from > to) throw new Error('Task range start must not follow its end.');
        const [
          startsInRange,
          duesInRange,
          startsBeforeRange,
          duesAfterRange,
          startsAfterRange,
          duesBeforeRange,
        ] = await Promise.all([
          db.tasks.where('startDate').between(from, to, true, true).toArray(),
          db.tasks.where('dueDate').between(from, to, true, true).toArray(),
          db.tasks.where('startDate').below(from).count(),
          db.tasks.where('dueDate').above(to).count(),
          db.tasks.where('startDate').above(to).count(),
          db.tasks.where('dueDate').below(from).count(),
        ]);
        const normalSpanQuery = startsBeforeRange <= duesAfterRange
          ? db.tasks.where('startDate').below(from).toArray()
          : db.tasks.where('dueDate').above(to).toArray();
        const reversedSpanQuery = startsAfterRange <= duesBeforeRange
          ? db.tasks.where('startDate').above(to).toArray()
          : db.tasks.where('dueDate').below(from).toArray();
        const [normalSpans, reversedSpans] = await Promise.all([normalSpanQuery, reversedSpanQuery]);
        const candidates = new Map<string, Task>();
        for (const row of [...startsInRange, ...duesInRange, ...normalSpans, ...reversedSpans]) {
          const task = TaskSchema.parse(row);
          const firstEndpoint = task.startDate ?? task.dueDate;
          const lastEndpoint = task.dueDate ?? task.startDate;
          const start = firstEndpoint && lastEndpoint && firstEndpoint > lastEndpoint ? lastEndpoint : firstEndpoint;
          const end = firstEndpoint && lastEndpoint && firstEndpoint > lastEndpoint ? firstEndpoint : lastEndpoint;
          if (start && end && start <= to && end >= from) candidates.set(task.id, task);
        }
        return [...candidates.values()];
      },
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
      remove: async (id): Promise<TaskDeletionSnapshot | null> => db.transaction(
        'rw',
        [db.tasks, db.focusSessions, db.preferences, db.notes],
        async () => {
          const rawTask = await db.tasks.get(id);
          if (!rawTask) return null;

          const task = TaskSchema.parse(rawTask);
          const [focusRows, noteRows] = await Promise.all([
            db.focusSessions.where('linkedTaskId').equals(id).toArray(),
            db.notes.toArray(),
          ]);
          const linkedFocusSessions = focusRows.map((row) => FocusSessionSchema.parse(row));
          const linkedNotes = noteRows
            .map((row) => NoteRecordSchema.parse(row))
            .filter((note) => note.taskId === id)
            .map((note) => ({
              note,
              detachedUpdatedAt: Math.max(Date.now(), note.updatedAt + 1, note.createdAt),
            }));

          for (const session of linkedFocusSessions) {
            await db.focusSessions.put(FocusSessionSchema.parse({ ...session, linkedTaskId: null }));
          }
          for (const entry of linkedNotes) {
            await db.notes.put(NoteRecordSchema.parse({
              ...entry.note,
              taskId: null,
              updatedAt: entry.detachedUpdatedAt,
            }));
          }

          const preferences = await readPrefs();
          const todayFocus = preferences.todayFocus;
          if (todayFocus?.taskIds.includes(id)) {
            await db.preferences.put(PreferencesSchema.parse({
              ...preferences,
              todayFocus: { ...todayFocus, taskIds: todayFocus.taskIds.filter((taskId) => taskId !== id) },
            }));
          }

          await db.tasks.delete(id);
          return { task, linkedFocusSessions, linkedNotes, todayFocus };
        },
      ),
      restore: async (snapshot) => db.transaction(
        'rw',
        [db.tasks, db.projects, db.focusSessions, db.preferences, db.notes],
        async () => {
          const valid = TaskSchema.parse(snapshot.task);
          await validateTaskProject(valid.projectId, valid.projectId);
          await db.tasks.put(valid);

          for (const deletedSession of snapshot.linkedFocusSessions) {
            const current = await db.focusSessions.get(deletedSession.id);
            if (current && FocusSessionSchema.parse(current).linkedTaskId === null) {
              await db.focusSessions.put(FocusSessionSchema.parse({ ...current, linkedTaskId: valid.id }));
            }
          }

          for (const entry of snapshot.linkedNotes) {
            const current = await db.notes.get(entry.note.id);
            if (!current) continue;
            const note = NoteRecordSchema.parse(current);
            if (note.taskId === null && note.updatedAt === entry.detachedUpdatedAt) {
              await db.notes.put(NoteRecordSchema.parse({
                ...note,
                taskId: valid.id,
                updatedAt: Math.max(Date.now(), note.updatedAt + 1, note.createdAt),
              }));
            }
          }

          if (snapshot.todayFocus?.taskIds.includes(valid.id)) {
            const preferences = await readPrefs();
            const currentFocus = preferences.todayFocus;
            if (currentFocus?.date === snapshot.todayFocus.date && !currentFocus.taskIds.includes(valid.id)) {
              await db.preferences.put(PreferencesSchema.parse({
                ...preferences,
                todayFocus: { ...currentFocus, taskIds: [...currentFocus.taskIds, valid.id] },
              }));
            }
          }
        },
      ),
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
      get: async (id) => {
        const row = await db.habits.get(id);
        return row ? HabitSchema.parse(row) : undefined;
      },
      list: async () => (await db.habits.toArray()).map((r) => HabitSchema.parse(r)).filter((h) => !h.archived)
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      listArchived: async () => (await db.habits.toArray()).map((r) => HabitSchema.parse(r)).filter((h) => h.archived)
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      listForCalendar: async () => (await db.habits.toArray()).map((row) => HabitSchema.parse(row))
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      create: async (input) => {
        const parsed = HabitInputSchema.parse(input);
        const id = newId();
        const now = Date.now();
        const rule = parsed.schedule ?? (parsed.frequency === 'daily'
          ? { type: 'daily' as const }
          : { type: 'weeklyTarget' as const, weeklyTarget: parsed.weeklyTarget });
        const habit = HabitSchema.parse({
          ...parsed, ...legacyFieldsForSchedule(rule), id, archived: false, createdAt: now, updatedAt: now,
        });
        const schedule = createHabitSchedule(id, rule, toDateKey(now), { id: newId(), createdAt: now });
        await db.transaction('rw', [db.habits, db.habitSchedules], async () => {
          await db.habits.add(habit);
          await db.habitSchedules.add(schedule);
        });
        return habit;
      },
      update: async (id, patch) => db.transaction('rw', db.habits, async () => {
        const changes = HabitUpdateSchema.parse(patch);
        const current = await getHabit(id);
        const updated = HabitSchema.parse({ ...current, ...changes, updatedAt: Date.now() });
        await db.habits.put(updated);
        return updated;
      }),
      archive: async (id) => db.transaction('rw', db.habits, async () => {
        const current = await getHabit(id);
        if (current.archived) return current;
        const archived = HabitSchema.parse({ ...current, archived: true, updatedAt: Date.now() });
        await db.habits.put(archived);
        return archived;
      }),
      restore: async (id) => db.transaction('rw', db.habits, async () => {
        const current = await getHabit(id);
        if (!current.archived) return current;
        const restored = HabitSchema.parse({ ...current, archived: false, updatedAt: Date.now() });
        await db.habits.put(restored);
        return restored;
      }),
    },
    habitSchedules: {
      listForHabit: getHabitSchedules,
      listOverlappingRange: async (fromDate, toDate, habitIds) => {
        const from = DateKeySchema.parse(fromDate);
        const to = DateKeySchema.parse(toDate);
        if (from > to) throw new Error('Schedule range start must not follow its end.');
        const ids = [...new Set(habitIds)];
        if (!ids.length) return { schedules: [], firstEffectiveFromByHabit: {} };
        const [finiteOverlaps, startingInRange, habitHistory] = await Promise.all([
          db.habitSchedules.where('effectiveTo').aboveOrEqual(from).toArray(),
          db.habitSchedules.where('effectiveFrom').between(from, to, true, true).toArray(),
          db.habitSchedules.where('habitId').anyOf(ids).toArray(),
        ]);
        const wanted = new Set(ids);
        const history = habitHistory.map((row) => HabitScheduleSchema.parse(row));
        const firstEffectiveFromByHabit: Record<string, string> = {};
        for (const schedule of history) {
          const first = firstEffectiveFromByHabit[schedule.habitId];
          if (!first || schedule.effectiveFrom < first) {
            firstEffectiveFromByHabit[schedule.habitId] = schedule.effectiveFrom;
          }
        }
        const schedulesById = new Map<string, HabitSchedule>();
        for (const schedule of [
          ...finiteOverlaps.map((row) => HabitScheduleSchema.parse(row)),
          ...startingInRange.map((row) => HabitScheduleSchema.parse(row)),
          ...history.filter((schedule) => schedule.effectiveTo === null && schedule.effectiveFrom < from),
        ]) {
          if (wanted.has(schedule.habitId)
            && schedule.effectiveFrom <= to
            && (schedule.effectiveTo === null || schedule.effectiveTo >= from)) {
            schedulesById.set(schedule.id, schedule);
          }
        }
        return {
          schedules: [...schedulesById.values()].sort((a, b) =>
            a.habitId.localeCompare(b.habitId) || a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id.localeCompare(b.id),
          ),
          firstEffectiveFromByHabit,
        };
      },
      getEffective: async (habitId, date) => effectiveHabitSchedule(await getHabitSchedules(habitId), date),
      createInitial: async (habitId, rule, effectiveFrom) => db.transaction('rw', [db.habits, db.habitSchedules], async () => {
        const habit = await getHabit(habitId);
        if (habit.archived) throw new Error('Archived habits cannot receive an initial schedule.');
        if (await db.habitSchedules.where('habitId').equals(habitId).count()) {
          throw new Error(`Habit already has schedule history: ${habitId}`);
        }
        const schedule = createHabitSchedule(habitId, rule, effectiveFrom, { id: newId() });
        await db.habitSchedules.add(schedule);
        await db.habits.put(HabitSchema.parse({ ...habit, ...legacyFieldsForSchedule(rule), updatedAt: Date.now() }));
        return schedule;
      }),
      scheduleFutureChange: async (habitId, rule, effectiveFrom) => changeHabitSchedule(habitId, rule, effectiveFrom, true),
      applyEffectiveChange: async (habitId, rule, effectiveFrom = toDateKey()) => changeHabitSchedule(habitId, rule, effectiveFrom, false),
    },
    routines: {
      create: async (input) => {
        const parsed = RoutineInputSchema.parse(input);
        const now = Date.now();
        const routine = RoutineSchema.parse({
          ...parsed, id: newId(), archived: false, createdAt: now, updatedAt: now,
        });
        await db.routines.add(routine);
        return routine;
      },
      get: async (id) => {
        const row = await db.routines.get(id);
        return row ? RoutineSchema.parse(row) : undefined;
      },
      list: async () => (await db.routines.toArray()).map((row) => RoutineSchema.parse(row)).filter((routine) => !routine.archived)
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      listArchived: async () => (await db.routines.toArray()).map((row) => RoutineSchema.parse(row)).filter((routine) => routine.archived)
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      update: async (id, patch) => db.transaction('rw', db.routines, async () => {
        const changes = RoutineUpdateSchema.parse(patch);
        const current = await getRoutine(id);
        const updated = RoutineSchema.parse({ ...current, ...changes, updatedAt: Date.now() });
        await db.routines.put(updated);
        return updated;
      }),
      archive: async (id) => db.transaction('rw', db.routines, async () => {
        const current = await getRoutine(id);
        if (current.archived) return current;
        const archived = RoutineSchema.parse({ ...current, archived: true, updatedAt: Date.now() });
        await db.routines.put(archived);
        return archived;
      }),
      restore: async (id) => db.transaction('rw', db.routines, async () => {
        const current = await getRoutine(id);
        if (!current.archived) return current;
        const restored = RoutineSchema.parse({ ...current, archived: false, updatedAt: Date.now() });
        await db.routines.put(restored);
        return restored;
      }),
      listItems: async (routineId) => (await db.routineItems.where('routineId').equals(routineId).toArray())
        .map((row) => RoutineItemSchema.parse(row))
        .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
      addHabit: async (routineId, habitId) => db.transaction('rw', [db.routines, db.habits, db.routineItems], async () => {
        const routine = await getRoutine(routineId);
        if (routine.archived) throw new Error('Archived routines cannot receive habits.');
        await getHabit(habitId);
        const index = db.routineItems.where('[routineId+habitId]');
        if (await index.equals([routineId, habitId]).count()) {
          throw new Error('Habit is already a member of this routine.');
        }
        const items = await db.routineItems.where('routineId').equals(routineId).toArray();
        const now = Date.now();
        const item = RoutineItemSchema.parse({
          id: newId(), routineId, habitId, position: items.reduce((max, existing) => Math.max(max, existing.position), -1) + 1,
          createdAt: now, updatedAt: now,
        });
        await db.routineItems.add(item);
        return item;
      }),
      removeHabit: async (routineId, habitId) => db.transaction('rw', db.routineItems, async () => {
        const item = await db.routineItems.where('[routineId+habitId]').equals([routineId, habitId]).first();
        if (!item) return;
        await db.routineItems.delete(item.id);
        const remaining = await db.routineItems.where('routineId').equals(routineId).toArray();
        const reordered = remaining.sort((a, b) => a.position - b.position || a.createdAt - b.createdAt)
          .map((row, position) => RoutineItemSchema.parse({ ...row, position, updatedAt: Date.now() }));
        if (reordered.length) await db.routineItems.bulkPut(reordered);
      }),
      reorderHabits: async (routineId, habitIds) => db.transaction('rw', [db.routines, db.routineItems], async () => {
        await getRoutine(routineId);
        const items = await db.routineItems.where('routineId').equals(routineId).toArray();
        const itemByHabit = new Map(items.map((item) => [item.habitId, item]));
        if (new Set(habitIds).size !== habitIds.length || habitIds.length !== items.length || habitIds.some((id) => !itemByHabit.has(id))) {
          throw new Error('Reordering must include every routine habit exactly once.');
        }
        const now = Date.now();
        const reordered = habitIds.map((habitId, position) => {
          const item = itemByHabit.get(habitId);
          if (!item) throw new Error(`Habit is not a member of this routine: ${habitId}`);
          return RoutineItemSchema.parse({ ...item, position, updatedAt: now });
        });
        if (reordered.length) await db.routineItems.bulkPut(reordered);
        return reordered;
      }),
    },
    personalEvents: {
      create: async (input) => {
        const parsed = PersonalEventInputSchema.parse(input);
        const now = Date.now();
        const event = PersonalEventSchema.parse({ ...parsed, id: newId(), createdAt: now, updatedAt: now });
        await db.personalEvents.add(event);
        return event;
      },
      get: async (id) => {
        const row = await db.personalEvents.get(id);
        return row ? PersonalEventSchema.parse(row) : undefined;
      },
      list: async () => (await db.personalEvents.toArray()).map((row) => PersonalEventSchema.parse(row))
        .sort(comparePersonalEvents),
      listWithin: async (fromDate, toDate) => {
        const from = DateKeySchema.parse(fromDate);
        const to = DateKeySchema.parse(toDate);
        if (from > to) throw new Error('Event range start must not follow its end.');
        const [startsInRange, overlapsRangeStart, recurring] = await Promise.all([
          db.personalEvents.where('startDate').between(from, to, true, true).toArray(),
          db.personalEvents.where('endDate').aboveOrEqual(from).toArray()
            .then((rows) => rows.filter((row) => row.startDate < from)),
          db.personalEvents.where('recurrence.type').equals('yearly').toArray(),
        ]);
        const candidates = new Map<string, PersonalEvent>();
        for (const row of [...startsInRange, ...overlapsRangeStart, ...recurring]) {
          if (row.startDate <= to) candidates.set(row.id, PersonalEventSchema.parse(row));
        }
        return [...candidates.values()].filter((event) => personalEventOccursWithin(event, from, to))
          .sort(comparePersonalEvents);
      },
      update: async (id, patch) => db.transaction('rw', db.personalEvents, async () => {
        const changes = PersonalEventUpdateSchema.parse(patch);
        const row = await db.personalEvents.get(id);
        if (!row) throw new Error(`Personal event not found: ${id}`);
        const current = PersonalEventSchema.parse(row);
        const updated = PersonalEventSchema.parse({ ...current, ...changes, updatedAt: Date.now() });
        await db.personalEvents.put(updated);
        return updated;
      }),
      delete: (id) => db.personalEvents.delete(id),
    },
    habitLogs: {
      listBetween: async (from, to) => {
        const start = DateKeySchema.parse(from);
        const end = DateKeySchema.parse(to);
        if (start > end) throw new Error('Habit log range start must not follow its end.');
        return (await db.habitLogs.where('date').between(start, end, true, true).toArray())
          .map((row) => HabitLogSchema.parse(row));
      },
      listForHabit: async (habitId) => (await db.habitLogs.where('habitId').equals(habitId).toArray())
        .map((row) => HabitLogSchema.parse(row)).sort((a, b) => a.date.localeCompare(b.date)),
      toggle: (habitId, date) => db.transaction('rw', [db.habits, db.habitLogs], async () => {
        const validDate = DateKeySchema.parse(date);
        await getHabit(habitId);
        const id = `${habitId}:${validDate}`; // one log per habit per calendar day
        if (await db.habitLogs.get(id)) { await db.habitLogs.delete(id); return false; }
        await db.habitLogs.add(HabitLogSchema.parse({ id, habitId, date: validDate, createdAt: Date.now() }));
        return true;
      }),
      setForDate: async (habitId, date, checked) => db.transaction('rw', [db.habits, db.habitLogs], async () => {
        const validDate = DateKeySchema.parse(date);
        await getHabit(habitId);
        const id = `${habitId}:${validDate}`;
        if (checked) {
          if (!(await db.habitLogs.get(id))) {
            await db.habitLogs.add(HabitLogSchema.parse({ id, habitId, date: validDate, createdAt: Date.now() }));
          }
          return true;
        }
        await db.habitLogs.delete(id);
        return false;
      }),
    },
    focus: {
      save: async (s) => {
        const parsed = FocusSessionSchema.parse(s);
        await db.transaction('rw', [db.focusSessions, db.studyPlanBlocks], async () => {
          const existing = await db.focusSessions.get(parsed.id);
          await db.focusSessions.put(parsed);

          // 1. Detect block reassignment: recalculate old block if studyBlockId changed
          if (existing?.studyBlockId && existing.studyBlockId !== parsed.studyBlockId) {
            await recalculateStudyBlockActualsInternal(db, existing.studyBlockId);
          }

          // 2. Handle current block
          if (parsed.studyBlockId) {
            if (parsed.status === 'running') {
              const block = await db.studyPlanBlocks.get(parsed.studyBlockId);
              if (block && (block.status === 'scheduled' || block.status === 'partially_completed')) {
                await db.studyPlanBlocks.update(block.id, {
                  status: 'in_progress',
                  updatedAt: Date.now(),
                });
              }
            } else {
              await recalculateStudyBlockActualsInternal(db, parsed.studyBlockId);
            }
          }
        });
      },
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
    notes: {
      get: async (id) => {
        const row = await db.notes.get(id);
        return row ? NoteRecordSchema.parse(row) : undefined;
      },
      list: async (filter) => {
        let rows = await db.notes.toArray();
        if (filter?.type) {
          rows = rows.filter((r) => r.type === filter.type);
        }
        if (filter?.pinned !== undefined) {
          rows = rows.filter((r) => r.pinned === filter.pinned);
        }
        return rows.map((r) => NoteRecordSchema.parse(r)).sort((a, b) => b.updatedAt - a.updatedAt);
      },
      create: async (input) => {
        const validated = NoteCreateInputSchema.parse(input);
        const id = validated.id ?? `note_${newId()}`;
        const existing = await db.notes.get(id);
        if (existing) throw new Error(`Note with ID already exists: ${id}`);
        const now = Date.now();

        let candidate: unknown;
        if (validated.type === 'quickNote') {
          candidate = {
            id,
            type: 'quickNote',
            title: validated.title ?? '',
            content: validated.content ?? '',
            color: 'neutral',
            items: [],
            pinned: validated.pinned ?? false,
            projectId: validated.projectId ?? null,
            taskId: validated.taskId ?? null,
            subjectId: validated.subjectId ?? null,
            topicId: validated.topicId ?? null,
            createdAt: now,
            updatedAt: now,
          };
        } else if (validated.type === 'stickyNote') {
          candidate = {
            id,
            type: 'stickyNote',
            title: validated.title ?? '',
            content: validated.content ?? '',
            color: validated.color ?? 'yellow',
            items: [],
            pinned: validated.pinned ?? false,
            projectId: validated.projectId ?? null,
            taskId: validated.taskId ?? null,
            subjectId: validated.subjectId ?? null,
            topicId: validated.topicId ?? null,
            createdAt: now,
            updatedAt: now,
          };
        } else {
          candidate = {
            id,
            type: 'checklist',
            title: validated.title ?? '',
            content: '',
            color: 'neutral',
            items: (validated.items ?? []).map((it, idx) => ({
              id: it.id ?? newId(),
              text: it.text.trim(),
              done: it.done ?? false,
              position: idx,
              createdAt: now,
              completedAt: it.done ? now : null,
            })),
            pinned: validated.pinned ?? false,
            projectId: validated.projectId ?? null,
            taskId: validated.taskId ?? null,
            subjectId: validated.subjectId ?? null,
            topicId: validated.topicId ?? null,
            createdAt: now,
            updatedAt: now,
          };
        }
        const record = NoteRecordSchema.parse(candidate);
        await db.notes.add(record);
        return record;
      },
      update: async (id, patch) => db.transaction('rw', db.notes, async () => {
        const raw = await db.notes.get(id);
        if (!raw) throw new Error(`Note not found: ${id}`);
        const current = NoteRecordSchema.parse(raw);
        const validatedPatch = NoteUpdateInputSchema.parse(patch);

        const candidate = {
          ...current,
          ...validatedPatch,
          updatedAt: Math.max(Date.now(), current.createdAt),
        };
        const updated = NoteRecordSchema.parse(candidate);
        await db.notes.put(updated);
        return updated;
      }),
      delete: async (id) => db.transaction('rw', [db.notes, db.layouts], async () => {
        const raw = await db.notes.get(id);
        if (!raw) return;

        await db.notes.delete(id);
        const allLayouts = await db.layouts.toArray();
        const modified: Layout[] = [];

        for (const layout of allLayouts) {
          const hasRef = layout.widgets.some((w) => w.options?.noteId === id);
          if (hasRef) {
            const cleaned = layout.widgets.filter((w) => w.options?.noteId !== id);
            modified.push({
              ...layout,
              widgets: deriveCanonicalLayout(cleaned),
              version: 2,
              updatedAt: Date.now(),
            });
          }
        }
        if (modified.length > 0) {
          await db.layouts.bulkPut(modified);
        }
      }),
      listOrphaned: async () => db.transaction('r', [db.layouts, db.notes], async () => {
        const [allLayouts, allNotes] = await Promise.all([
          db.layouts.toArray(),
          db.notes.toArray(),
        ]);
        const attachedNoteIds = new Set<string>();
        for (const layout of allLayouts) {
          for (const widget of layout.widgets) {
            const noteId = widget.options?.noteId;
            if (typeof noteId === 'string' && noteId.length > 0) {
              attachedNoteIds.add(noteId);
            }
          }
        }
        return allNotes
          .filter((note) => !attachedNoteIds.has(note.id))
          .map((row) => NoteRecordSchema.parse(row))
          .sort((a, b) => b.updatedAt - a.updatedAt);
      }),
      addChecklistItem: async (noteId, text) => db.transaction('rw', db.notes, async () => {
        const raw = await db.notes.get(noteId);
        if (!raw) throw new Error(`Note not found: ${noteId}`);
        const note = NoteRecordSchema.parse(raw);
        if (note.type !== 'checklist') throw new Error(`Cannot add checklist item to non-checklist note: ${note.type}`);

        const trimmed = text.trim();
        if (!trimmed) throw new Error('Checklist item text cannot be empty');
        if (trimmed.length > 500) throw new Error('Checklist item text cannot exceed 500 characters');

        const now = Date.now();
        const newItem: ChecklistItem = {
          id: newId(),
          text: trimmed,
          done: false,
          position: note.items.length,
          createdAt: now,
          completedAt: null,
        };
        const candidate = {
          ...note,
          items: [...note.items, newItem],
          updatedAt: Math.max(now, note.createdAt),
        };
        const updated = NoteRecordSchema.parse(candidate);
        await db.notes.put(updated);
        return updated;
      }),
      updateChecklistItem: async (noteId, itemId, text) => db.transaction('rw', db.notes, async () => {
        const raw = await db.notes.get(noteId);
        if (!raw) throw new Error(`Note not found: ${noteId}`);
        const note = NoteRecordSchema.parse(raw);
        if (note.type !== 'checklist') throw new Error(`Cannot update checklist item in non-checklist note: ${note.type}`);

        const itemIndex = note.items.findIndex((it) => it.id === itemId);
        if (itemIndex === -1) throw new Error(`Checklist item not found: ${itemId}`);

        const trimmed = text.trim();
        if (!trimmed) throw new Error('Checklist item text cannot be empty');
        if (trimmed.length > 500) throw new Error('Checklist item text cannot exceed 500 characters');

        const now = Date.now();
        const updatedItems = [...note.items];
        updatedItems[itemIndex] = {
          ...updatedItems[itemIndex],
          text: trimmed,
        };
        const candidate = {
          ...note,
          items: updatedItems,
          updatedAt: Math.max(now, note.createdAt),
        };
        const updated = NoteRecordSchema.parse(candidate);
        await db.notes.put(updated);
        return updated;
      }),
      toggleChecklistItem: async (noteId, itemId) => db.transaction('rw', db.notes, async () => {
        const raw = await db.notes.get(noteId);
        if (!raw) throw new Error(`Note not found: ${noteId}`);
        const note = NoteRecordSchema.parse(raw);
        if (note.type !== 'checklist') throw new Error(`Cannot toggle checklist item in non-checklist note: ${note.type}`);

        const itemIndex = note.items.findIndex((it) => it.id === itemId);
        if (itemIndex === -1) throw new Error(`Checklist item not found: ${itemId}`);

        const now = Date.now();
        const item = note.items[itemIndex];
        const nextDone = !item.done;
        const updatedItems = [...note.items];
        updatedItems[itemIndex] = {
          ...item,
          done: nextDone,
          completedAt: nextDone ? now : null,
        };
        const candidate = {
          ...note,
          items: updatedItems,
          updatedAt: Math.max(now, note.createdAt),
        };
        const updated = NoteRecordSchema.parse(candidate);
        await db.notes.put(updated);
        return updated;
      }),
      deleteChecklistItem: async (noteId, itemId) => db.transaction('rw', db.notes, async () => {
        const raw = await db.notes.get(noteId);
        if (!raw) throw new Error(`Note not found: ${noteId}`);
        const note = NoteRecordSchema.parse(raw);
        if (note.type !== 'checklist') throw new Error(`Cannot delete checklist item in non-checklist note: ${note.type}`);

        const remaining = note.items.filter((it) => it.id !== itemId).map((it, idx) => ({ ...it, position: idx }));
        const now = Date.now();
        const candidate = {
          ...note,
          items: remaining,
          updatedAt: Math.max(now, note.createdAt),
        };
        const updated = NoteRecordSchema.parse(candidate);
        await db.notes.put(updated);
        return updated;
      }),
      reorderChecklistItems: async (noteId, orderedItemIds) => db.transaction('rw', db.notes, async () => {
        const raw = await db.notes.get(noteId);
        if (!raw) throw new Error(`Note not found: ${noteId}`);
        const note = NoteRecordSchema.parse(raw);
        if (note.type !== 'checklist') throw new Error(`Cannot reorder checklist items in non-checklist note: ${note.type}`);

        const currentIds = new Set(note.items.map((it) => it.id));
        if (
          orderedItemIds.length !== note.items.length ||
          new Set(orderedItemIds).size !== note.items.length ||
          orderedItemIds.some((id) => !currentIds.has(id))
        ) {
          throw new Error('Invalid reorder item IDs permutation');
        }
        const itemMap = new Map(note.items.map((it) => [it.id, it]));
        const reordered = orderedItemIds.map((id, idx) => ({
          ...itemMap.get(id)!,
          position: idx,
        }));
        const now = Date.now();
        const candidate = {
          ...note,
          items: reordered,
          updatedAt: Math.max(now, note.createdAt),
        };
        const updated = NoteRecordSchema.parse(candidate);
        await db.notes.put(updated);
        return updated;
      }),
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
        return db.transaction('rw', [
          db.tasks, db.projects, db.habits, db.habitLogs, db.habitSchedules, db.routines, db.routineItems,
          db.focusSessions, db.preferences, db.layouts, db.personalEvents, db.notes,
          db.academicProfiles, db.subjects, db.syllabusUnits, db.syllabusTopics,
          db.academicAssessments, db.studyPlanBlocks,
        ], async () => {
          const { report, rows } = await createImportPlan(data);
          await db.projects.bulkAdd(rows.projects);
          await db.tasks.bulkAdd(rows.tasks);
          await db.habits.bulkAdd(rows.habits);
          await db.habitLogs.bulkAdd(rows.habitLogs);
          await db.habitSchedules.bulkAdd(rows.habitSchedules);
          await db.routines.bulkAdd(rows.routines);
          await db.routineItems.bulkAdd(rows.routineItems);
          await db.focusSessions.bulkAdd(rows.focusSessions);
          await db.preferences.bulkAdd(rows.preferences);
          await db.layouts.bulkAdd(rows.layouts);
          await db.personalEvents.bulkAdd(rows.personalEvents);
          await db.notes.bulkAdd(rows.notes);
          await db.academicProfiles.bulkAdd(rows.academicProfiles);
          await db.subjects.bulkAdd(rows.subjects);
          await db.syllabusUnits.bulkAdd(rows.syllabusUnits);
          await db.syllabusTopics.bulkAdd(rows.syllabusTopics);
          await db.academicAssessments.bulkAdd(rows.academicAssessments);
          await db.studyPlanBlocks.bulkAdd(rows.studyPlanBlocks);
          return report;
        });
      },
    },
    academic: createAcademicRepository(db),
  };
}

function parseBackupData(input: unknown): BackupData {
  const backup = BackupImportFileSchema.parse(input);
  if (backup.version === 11) return backup.data;
  if (backup.version === 10) return BackupDataSchema.parse({
    ...backup.data,
    studyPlanBlocks: backup.data.studyPlanBlocks.map((b) => ({
      ...b,
      schedulingMode: (b.startTime && b.endTime) ? 'timed' : 'date_only',
      timeZone: b.timeZone ?? null,
    })),
  });
  if (backup.version === 9) return BackupDataSchema.parse({
    ...backup.data,
    academicAssessments: [],
    studyPlanBlocks: [],
  });
  if (backup.version === 8) return BackupDataSchema.parse({
    ...backup.data,
    academicProfiles: [],
    subjects: [],
    syllabusUnits: [],
    syllabusTopics: [],
    academicAssessments: [],
    studyPlanBlocks: [],
  });
  if (backup.version === 7) return BackupDataSchema.parse({
    ...backup.data,
    notes: [],
    academicProfiles: [],
    subjects: [],
    syllabusUnits: [],
    syllabusTopics: [],
    academicAssessments: [],
    studyPlanBlocks: [],
  });
  if (backup.version === 6) return BackupDataSchema.parse({
    ...backup.data,
    personalEvents: [],
    notes: [],
    academicProfiles: [],
    subjects: [],
    syllabusUnits: [],
    syllabusTopics: [],
    academicAssessments: [],
    studyPlanBlocks: [],
  });
  const data = backup.data;
  const taskRecords = backup.version === 1
    ? data.tasks.map((task) => ({
      ...task, planningStatus: 'planned' as const, projectId: null, startDate: null, description: '', tags: [],
      subjectId: null, topicId: null, assessmentId: null,
    }))
    : backup.version === 2
      ? data.tasks.map((task) => ({ ...task, planningStatus: 'planned' as const, subjectId: null, topicId: null, assessmentId: null }))
      : data.tasks.map((task) => ({ ...task, subjectId: null, topicId: null, assessmentId: null }));
  const preferences = backup.version <= 3
    ? data.preferences.map((record) => ({ ...record, showCompletedTasks: false, showCompletedByContext: {} }))
    : backup.version === 4
      ? data.preferences.map((record) => ({ ...record, showCompletedByContext: {} }))
      : data.preferences;
  const habits = data.habits.map((record) => HabitSchema.parse(record));
  const logs = data.habitLogs.map((record) => HabitLogSchema.parse(record));
  const schedules = habits.map((habit) => {
    const earliestLog = logs.filter((log) => log.habitId === habit.id)
      .map((log) => DateKeySchema.parse(log.date)).sort()[0];
    const effectiveFrom = earliestLog ?? DateKeySchema.parse(toDateKey(habit.createdAt));
    return legacyHabitSchedule(habit, effectiveFrom);
  });
  return BackupDataSchema.parse({
    ...data,
    projects: 'projects' in data ? data.projects : [],
    tasks: taskRecords,
    habits,
    habitLogs: logs,
    preferences,
    habitSchedules: schedules,
    routines: [],
    routineItems: [],
    personalEvents: [],
    notes: [],
    academicProfiles: [],
    subjects: [],
    syllabusUnits: [],
    syllabusTopics: [],
    academicAssessments: [],
    studyPlanBlocks: [],
  });
}

function zeroCounts(): BackupCounts {
  return {
    tasks: 0, projects: 0, habits: 0, habitLogs: 0, habitSchedules: 0, routines: 0, routineItems: 0,
    personalEvents: 0, notes: 0, focusSessions: 0, preferences: 0, layouts: 0,
    academicProfiles: 0, subjects: 0, syllabusUnits: 0, syllabusTopics: 0,
    academicAssessments: 0, studyPlanBlocks: 0,
  };
}

function comparePersonalEvents(left: PersonalEvent, right: PersonalEvent): number {
  return left.startDate.localeCompare(right.startDate)
    || (left.type === 'timed' ? left.startAt : '').localeCompare(right.type === 'timed' ? right.startAt : '')
    || left.title.localeCompare(right.title);
}
