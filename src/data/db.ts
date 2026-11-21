import Dexie, { type Table } from 'dexie';
import {
  DateKeySchema, HabitSchema,
  type FocusSession, type Habit, type HabitLog, type HabitSchedule, type Layout,
  type NoteRecord, type PersonalEvent, type Preferences, type Project, type Routine,
  type RoutineItem, type Task,
  type AcademicProfile, type Subject, type SyllabusUnit, type SyllabusTopic,
  type AcademicAssessment, type StudyPlanBlock,
} from './schemas';
import { toDateKey } from '../utils/dates';
import { legacyHabitSchedule } from '../utils/habitSchedules';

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
  habitSchedules!: Table<HabitSchedule, string>;
  routines!: Table<Routine, string>;
  routineItems!: Table<RoutineItem, string>;
  personalEvents!: Table<PersonalEvent, string>;
  notes!: Table<NoteRecord, string>;
  academicProfiles!: Table<AcademicProfile, string>;
  subjects!: Table<Subject, string>;
  syllabusUnits!: Table<SyllabusUnit, string>;
  syllabusTopics!: Table<SyllabusTopic, string>;
  academicAssessments!: Table<AcademicAssessment, string>;
  studyPlanBlocks!: Table<StudyPlanBlock, string>;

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
    this.version(6).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
    }).upgrade(async (transaction) => {
      const habitTable = transaction.table('habits');
      const logTable = transaction.table('habitLogs');
      const scheduleTable = transaction.table('habitSchedules');
      const [habits, logs] = await Promise.all([habitTable.toArray(), logTable.toArray()]);
      const logsByHabit = new Map<string, string[]>();
      for (const log of logs as Array<{ habitId: string; date: string }>) {
        const dates = logsByHabit.get(log.habitId) ?? [];
        dates.push(DateKeySchema.parse(log.date));
        logsByHabit.set(log.habitId, dates);
      }
      const schedules = (habits as Array<Record<string, unknown>>).map((row) => {
        const habit = HabitSchema.parse(row);
        const dates = logsByHabit.get(habit.id) ?? [];
        const effectiveFrom = dates.sort()[0] ?? DateKeySchema.parse(toDateKey(habit.createdAt));
        return legacyHabitSchedule(habit, effectiveFrom);
      });
      await habitTable.toCollection().modify((habit: Record<string, unknown>) => {
        habit.description ??= '';
        habit.updatedAt ??= habit.createdAt;
      });
      if (schedules.length) await scheduleTable.bulkAdd(schedules);
    });
    this.version(7).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
      personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
    });
    this.version(8).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
      personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
      notes: 'id, type, pinned, color, createdAt, updatedAt, [type+updatedAt], [type+pinned]',
    });
    this.version(9).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId, subjectId, topicId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
      personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
      notes: 'id, type, pinned, color, subjectId, topicId, createdAt, updatedAt, [type+updatedAt], [type+pinned], [subjectId+topicId]',

      academicProfiles: 'id, currentSemester, createdAt, updatedAt',
      subjects: 'id, profileId, semester, status, createdAt, updatedAt, [profileId+semester], [profileId+status]',
      syllabusUnits: 'id, subjectId, unitNumber, createdAt, [subjectId+unitNumber]',
      syllabusTopics: 'id, unitId, subjectId, position, masteryState, [unitId+position], [subjectId+masteryState]',
    }).upgrade(async (transaction) => {
      await transaction.table('focusSessions').toCollection().modify((session: Record<string, unknown>) => {
        session.topicId ??= null;
      });
      await transaction.table('notes').toCollection().modify((note: Record<string, unknown>) => {
        note.topicId ??= null;
      });
    });
    this.version(10).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, subjectId, topicId, assessmentId, [planningStatus+status], [projectId+status], [projectId+dueDate], [subjectId+status], [assessmentId+status]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId, subjectId, topicId, studyBlockId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
      personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
      notes: 'id, type, pinned, color, subjectId, topicId, createdAt, updatedAt, [type+updatedAt], [type+pinned], [subjectId+topicId]',

      academicProfiles: 'id, currentSemester, createdAt, updatedAt',
      subjects: 'id, profileId, semester, status, createdAt, updatedAt, [profileId+semester], [profileId+status]',
      syllabusUnits: 'id, subjectId, unitNumber, createdAt, [subjectId+unitNumber]',
      syllabusTopics: 'id, unitId, subjectId, position, masteryState, [unitId+position], [subjectId+masteryState]',

      academicAssessments: 'id, subjectId, date, type, status, createdAt, [subjectId+date], [subjectId+status], [subjectId+type]',
      studyPlanBlocks: 'id, subjectId, topicId, assessmentId, date, status, blockType, createdAt, [subjectId+date], [date+status], [topicId+status]',
    }).upgrade(async (transaction) => {
      await transaction.table('focusSessions').toCollection().modify((session: Record<string, unknown>) => {
        session.studyBlockId ??= null;
      });
      await transaction.table('tasks').toCollection().modify((task: Record<string, unknown>) => {
        task.subjectId ??= null;
        task.topicId ??= null;
        task.assessmentId ??= null;
      });
    });
    this.version(11).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, subjectId, topicId, assessmentId, [planningStatus+status], [projectId+status], [projectId+dueDate], [subjectId+status], [assessmentId+status]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId, subjectId, topicId, studyBlockId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
      personalEvents: 'id, startDate, endDate, category, type, timeZone, recurrence.type',
      notes: 'id, type, pinned, color, subjectId, topicId, createdAt, updatedAt, [type+updatedAt], [type+pinned], [subjectId+topicId]',

      academicProfiles: 'id, currentSemester, createdAt, updatedAt',
      subjects: 'id, profileId, semester, status, createdAt, updatedAt, [profileId+semester], [profileId+status]',
      syllabusUnits: 'id, subjectId, unitNumber, createdAt, [subjectId+unitNumber]',
      syllabusTopics: 'id, unitId, subjectId, position, masteryState, [unitId+position], [subjectId+masteryState]',

      academicAssessments: 'id, subjectId, date, type, status, createdAt, [subjectId+date], [subjectId+status], [subjectId+type]',
      studyPlanBlocks: 'id, subjectId, topicId, assessmentId, date, status, blockType, schedulingMode, createdAt, [subjectId+date], [date+status], [topicId+status], [schedulingMode+date]',
    }).upgrade(async (transaction) => {
      await transaction.table('studyPlanBlocks').toCollection().modify((block: Record<string, unknown>) => {
        if (block.startTime && block.endTime) {
          block.schedulingMode ??= 'timed';
        } else {
          block.schedulingMode ??= 'date_only';
        }
        block.timeZone ??= null;
      });
    });
  }
}
