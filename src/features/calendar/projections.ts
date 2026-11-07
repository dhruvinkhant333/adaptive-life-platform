import type {
  Habit, HabitLog, HabitSchedule, PersonalEvent, Task,
} from '../../data/schemas';
import { addDays, weekStartDateKey } from '../../utils/dates';
import { habitScheduleAppliesOnDate, validateHabitScheduleHistory } from '../../utils/habitSchedules';
import { weeklyProgress } from '../../utils/habits';
import { personalEventOccurrences } from '../../utils/personalEvents';
import type {
  CalendarEntry, HabitCalendarEntry, HabitDayState, PersonalEventCalendarEntry, TaskCalendarEntry,
  WeeklyHabitSummary,
} from './types';

export function projectTask(task: Task): TaskCalendarEntry | undefined {
  if (!task.startDate && !task.dueDate) return undefined;
  const first = task.startDate ?? task.dueDate;
  const last = task.dueDate ?? task.startDate;
  if (!first || !last) return undefined;
  return {
    id: `task:${task.id}`,
    sourceType: 'task',
    sourceId: task.id,
    title: task.title,
    ...(task.description ? { description: task.description } : {}),
    category: 'tasks',
    sourceCategory: task.category,
    startDate: first <= last ? first : last,
    endDate: first <= last ? last : first,
    allDay: true,
    status: task.status,
    planningStatus: task.planningStatus,
    priority: task.priority,
  };
}

export function projectHabitDays(
  habits: readonly Habit[],
  logs: readonly HabitLog[],
  schedules: readonly HabitSchedule[],
  from: string,
  to: string,
  today: string,
  firstEffectiveFromByHabit: Readonly<Record<string, string>> = {},
): HabitCalendarEntry[] {
  const logsByHabit = new Map<string, Set<string>>();
  for (const log of logs) {
    const dates = logsByHabit.get(log.habitId) ?? new Set<string>();
    dates.add(log.date);
    logsByHabit.set(log.habitId, dates);
  }
  const schedulesByHabit = new Map<string, HabitSchedule[]>();
  for (const schedule of schedules) {
    const items = schedulesByHabit.get(schedule.habitId) ?? [];
    items.push(schedule);
    schedulesByHabit.set(schedule.habitId, items);
  }
  for (const [habitId, items] of schedulesByHabit) {
    schedulesByHabit.set(habitId, validateHabitScheduleHistory(items));
  }

  const result: HabitCalendarEntry[] = [];
  for (const habit of habits) {
    const history = schedulesByHabit.get(habit.id) ?? [];
    const firstScheduleDate = firstEffectiveFromByHabit[habit.id] ?? history[0]?.effectiveFrom;
    const checkIns = logsByHabit.get(habit.id) ?? new Set<string>();
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const checkedIn = checkIns.has(date);
      if (habit.archived && !checkedIn) continue;

      const schedule = scheduleEffectiveOnDate(history, date);
      let status: HabitDayState;
      if (!schedule) {
        status = checkedIn
          ? 'unscheduled-check-in'
          : firstScheduleDate && date < firstScheduleDate
            ? 'before-schedule-start'
            : 'rest-day';
      } else if (schedule.type === 'weeklyTarget') {
        status = checkedIn ? 'completed-flexible-check-in' : 'flexible-weekly-target';
      } else if (!habitScheduleAppliesOnDate(schedule, date)) {
        status = checkedIn ? 'unscheduled-check-in' : 'rest-day';
      } else if (checkedIn) {
        status = 'completed-scheduled';
      } else if (habit.archived) {
        continue;
      } else if (date > today) {
        status = 'future-scheduled';
      } else if (date < today) {
        status = 'missed-past-scheduled';
      } else {
        status = 'scheduled-today';
      }

      result.push({
        id: `habit:${habit.id}:${date}`,
        sourceType: 'habit',
        sourceId: habit.id,
        title: habit.name,
        ...(habit.description ? { description: habit.description } : {}),
        category: 'habits',
        sourceCategory: schedule?.type ?? null,
        startDate: date,
        endDate: date,
        allDay: true,
        status,
        scheduleType: schedule?.type ?? null,
        archived: habit.archived,
        isFuture: date > today,
        checkedIn,
      });
    }
  }
  return result;
}

function scheduleEffectiveOnDate(schedules: readonly HabitSchedule[], date: string): HabitSchedule | undefined {
  return schedules.find((schedule) =>
    schedule.effectiveFrom <= date && (schedule.effectiveTo === null || schedule.effectiveTo >= date),
  );
}

export function summarizeWeeklyTargets(
  habits: readonly Habit[],
  logs: readonly HabitLog[],
  schedules: readonly HabitSchedule[],
  from: string,
  to: string,
  today: string,
): WeeklyHabitSummary[] {
  const schedulesByHabit = new Map<string, HabitSchedule[]>();
  for (const schedule of schedules) {
    const items = schedulesByHabit.get(schedule.habitId) ?? [];
    items.push(schedule);
    schedulesByHabit.set(schedule.habitId, items);
  }
  const logsByHabit = new Map<string, HabitLog[]>();
  for (const log of logs) {
    if (log.date > today) continue;
    const items = logsByHabit.get(log.habitId) ?? [];
    items.push(log);
    logsByHabit.set(log.habitId, items);
  }

  const summaries: WeeklyHabitSummary[] = [];
  for (let weekStart = weekStartDateKey(from); weekStart <= to; weekStart = addDays(weekStart, 7)) {
    const weekEnd = addDays(weekStart, 6);
    for (const habit of habits) {
      if (habit.archived && weekEnd >= today) continue;
      const history = schedulesByHabit.get(habit.id) ?? [];
      const validatedHistory = validateHabitScheduleHistory(history);
      let lastWeeklyTargetDate: string | undefined;
      for (let date = weekStart; date <= weekEnd; date = addDays(date, 1)) {
        if (scheduleEffectiveOnDate(validatedHistory, date)?.type === 'weeklyTarget') lastWeeklyTargetDate = date;
      }
      if (!lastWeeklyTargetDate) continue;

      const progress = weeklyProgress(
        habit,
        logsByHabit.get(habit.id) ?? [],
        weekStart,
        validatedHistory,
        lastWeeklyTargetDate,
      );
      if (progress.target <= 0) continue;
      const completed = progress.done;
      summaries.push({
        habitId: habit.id,
        habitName: habit.name,
        weekStart,
        weekEnd,
        target: progress.target,
        completed,
        remaining: Math.max(0, progress.target - completed),
        achieved: completed >= progress.target,
      });
    }
  }
  return summaries.sort((left, right) =>
    left.weekStart.localeCompare(right.weekStart) || left.habitId.localeCompare(right.habitId),
  );
}

export function projectPersonalEvents(
  events: readonly PersonalEvent[],
  from: string,
  to: string,
): PersonalEventCalendarEntry[] {
  const entries: PersonalEventCalendarEntry[] = [];
  for (const event of events) {
    for (const occurrence of personalEventOccurrences(event, from, to)) {
      const recurring = event.recurrence !== null;
      entries.push({
        id: recurring ? `personal-event:${event.id}:${occurrence.startDate}` : `personal-event:${event.id}`,
        sourceType: 'personalEvent',
        sourceId: event.id,
        title: event.title,
        ...(event.description ? { description: event.description } : {}),
        category: 'personalEvents',
        sourceCategory: event.category,
        eventCategory: event.category,
        startDate: occurrence.startDate,
        endDate: occurrence.endDate,
        allDay: event.type === 'allDay',
        ...(event.type === 'timed' ? {
          startAt: event.startAt,
          endAt: event.endAt,
          timeZone: event.timeZone,
        } : {}),
        ...(event.color ? { color: event.color } : {}),
        ...(recurring ? { recurrenceOccurrenceDate: occurrence.startDate } : {}),
      });
    }
  }
  return entries;
}

export function sortCalendarEntries(entries: readonly CalendarEntry[]): CalendarEntry[] {
  return [...entries].sort((left, right) =>
    left.startDate.localeCompare(right.startDate)
      || Number(right.allDay) - Number(left.allDay)
      || (left.allDay || right.allDay
        ? 0
        : Date.parse(left.startAt ?? '') - Date.parse(right.startAt ?? ''))
      || left.sourceType.localeCompare(right.sourceType)
      || left.id.localeCompare(right.id),
  );
}
