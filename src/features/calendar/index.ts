import type { Repositories } from '../../data/repositories/types';
import { DateKeySchema } from '../../data/schemas';
import { addDays, toDateKey, weekStartDateKey } from '../../utils/dates';
import {
  projectHabitDays, projectPersonalEvents, projectTask, sortCalendarEntries, summarizeWeeklyTargets,
} from './projections';
import {
  CalendarCategorySchema, CalendarRangeRequestSchema, type CalendarCategory, type CalendarEntry,
  type CalendarRangeRequest, type CalendarRangeResult, type HabitCalendarEntry,
} from './types';

const ALL_CATEGORIES: CalendarCategory[] = CalendarCategorySchema.options;

/** Project source records into a reproducible inclusive calendar range without persisting copies. */
export async function getCalendarRange(
  repositories: Pick<Repositories, 'tasks' | 'habits' | 'habitLogs' | 'habitSchedules' | 'personalEvents'>,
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
  const [tasks, events, habits] = await Promise.all([
    tasksPromise,
    eventsPromise,
    withHabits ? repositories.habits.listForCalendar() : Promise.resolve([]),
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
  const entries: CalendarEntry[] = [
    ...tasks.map(projectTask).filter((entry): entry is NonNullable<typeof entry> =>
      !!entry && entry.startDate <= parsed.to && entry.endDate >= parsed.from,
    ),
    ...(withHabits ? projectHabitDays(
      habits, logs, schedules, parsed.from, parsed.to, asOf, scheduleRange.firstEffectiveFromByHabit,
    ) : []),
    ...(has('personalEvents') ? projectPersonalEvents(events, parsed.from, parsed.to) : []),
  ];
  const habitDays = entries.filter((entry): entry is HabitCalendarEntry => entry.sourceType === 'habit');
  const weeklyHabitSummaries = withHabits
    ? summarizeWeeklyTargets(habits, logs, schedules, parsed.from, parsed.to, asOf)
    : [];
  return {
    range: { from: parsed.from, to: parsed.to },
    categories,
    entries: sortCalendarEntries(entries),
    habitDays: sortCalendarEntries(habitDays) as HabitCalendarEntry[],
    weeklyHabitSummaries,
  };
}

export * from './types';
export {
  projectHabitDays, projectPersonalEvents, projectTask, sortCalendarEntries, summarizeWeeklyTargets,
} from './projections';
