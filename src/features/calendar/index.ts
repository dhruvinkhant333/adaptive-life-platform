import type { Repositories } from '../../data/repositories/types';
import { DateKeySchema, type Subject } from '../../data/schemas';
import { addDays, toDateKey, weekStartDateKey } from '../../utils/dates';
import {
  projectAcademicAssessment,
  projectHabitDays,
  projectPersonalEvents,
  projectStudyPlanBlock,
  projectTask,
  sortCalendarEntries,
  summarizeWeeklyTargets,
} from './projections';
import {
  CalendarCategorySchema,
  CalendarRangeRequestSchema,
  type CalendarCategory,
  type CalendarEntry,
  type CalendarRangeRequest,
  type CalendarRangeResult,
  type HabitCalendarEntry,
} from './types';

const ALL_CATEGORIES: CalendarCategory[] = CalendarCategorySchema.options;

/** Project source records into a reproducible inclusive calendar range without persisting copies. */
export async function getCalendarRange(
  repositories: Pick<Repositories, 'tasks' | 'habits' | 'habitLogs' | 'habitSchedules' | 'personalEvents'> & {
    academic?: Repositories['academic'];
  },
  request: CalendarRangeRequest,
  today = toDateKey(),
): Promise<CalendarRangeResult> {
  const parsed = CalendarRangeRequestSchema.parse(request);
  if (parsed.from > parsed.to) throw new Error('Calendar range start must not follow its end.');
  const asOf = DateKeySchema.parse(today);
  const categories = [...new Set(parsed.categories ?? ALL_CATEGORIES)];
  const has = (category: CalendarCategory) => categories.includes(category);
  const withHabits = has('habits');

  const summaryFrom = withHabits ? weekStartDateKey(parsed.from) : parsed.from;
  const summaryTo = withHabits ? addDays(weekStartDateKey(parsed.to), 6) : parsed.to;
  const tasksPromise = has('tasks')
    ? repositories.tasks.listWithinRange(parsed.from, parsed.to)
    : Promise.resolve([]);
  const eventsPromise = has('personalEvents')
    ? repositories.personalEvents.listWithin(parsed.from, parsed.to)
    : Promise.resolve([]);

  const academic = repositories.academic;
  const assessmentsPromise = (has('academicAssessments') && academic)
    ? academic.listAssessmentsWithin(parsed.from, parsed.to)
    : Promise.resolve([]);
  const studyBlocksPromise = (has('studyPlanBlocks') && academic)
    ? academic.listStudyBlocksWithin(parsed.from, parsed.to)
    : Promise.resolve([]);
  const subjectsPromise = academic ? academic.listSubjects() : Promise.resolve([] as Subject[]);

  const [tasks, events, habits, assessments, studyBlocks, subjects] = await Promise.all([
    tasksPromise,
    eventsPromise,
    withHabits ? repositories.habits.listForCalendar() : Promise.resolve([]),
    assessmentsPromise,
    studyBlocksPromise,
    subjectsPromise,
  ]);

  const [logs, scheduleRange] = withHabits && habits.length
    ? await Promise.all([
      repositories.habitLogs.listBetween(summaryFrom, summaryTo),
      repositories.habitSchedules.listOverlappingRange(
        summaryFrom,
        summaryTo,
        habits.map((habit) => habit.id),
      ),
    ])
    : [[], { schedules: [], firstEffectiveFromByHabit: {} }] as const;
  const schedules = scheduleRange.schedules;

  // Filter tasks if subjectId is specified
  const filteredTasks = parsed.subjectId
    ? tasks.filter((t) => !t.subjectId || t.subjectId === parsed.subjectId)
    : tasks;

  // Filter assessments if subjectId is specified
  const filteredAssessments = parsed.subjectId
    ? assessments.filter((a) => a.subjectId === parsed.subjectId)
    : assessments;

  // Filter study blocks if subjectId is specified
  const filteredStudyBlocks = parsed.subjectId
    ? studyBlocks.filter((b) => b.subjectId === parsed.subjectId)
    : studyBlocks;

  const entries: CalendarEntry[] = [
    ...filteredTasks.map(projectTask).filter((entry): entry is NonNullable<typeof entry> =>
      !!entry && entry.startDate <= parsed.to && entry.endDate >= parsed.from,
    ),
    ...(withHabits ? projectHabitDays(
      habits, logs, schedules, parsed.from, parsed.to, asOf, scheduleRange.firstEffectiveFromByHabit,
    ) : []),
    ...(has('personalEvents') ? projectPersonalEvents(events, parsed.from, parsed.to) : []),
    ...(has('academicAssessments')
      ? filteredAssessments.map((a) => projectAcademicAssessment(a, subjects))
      : []),
    ...(has('studyPlanBlocks')
      ? filteredStudyBlocks.map((b) => projectStudyPlanBlock(b, subjects, [], filteredAssessments))
      : []),
  ];

  const habitDays = entries.filter((entry): entry is HabitCalendarEntry => entry.sourceType === 'habit');
  const weeklyHabitSummaries = withHabits
    ? summarizeWeeklyTargets(habits, logs, schedules, parsed.from, parsed.to, asOf)
    : [];

  return {
    range: { from: parsed.from, to: parsed.to },
    categories,
    subjectId: parsed.subjectId ?? null,
    entries: sortCalendarEntries(entries),
    habitDays: sortCalendarEntries(habitDays) as HabitCalendarEntry[],
    weeklyHabitSummaries,
    subjects,
  };
}

export * from './types';
export {
  projectAcademicAssessment,
  projectHabitDays,
  projectPersonalEvents,
  projectStudyPlanBlock,
  projectTask,
  sortCalendarEntries,
  summarizeWeeklyTargets,
} from './projections';
export { calendarEntriesToEvents, statusLabel, type CalendarEventMetadata } from './adapter';
