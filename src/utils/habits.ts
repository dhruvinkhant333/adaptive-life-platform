import type { Habit, HabitLog, HabitSchedule } from '../data/schemas';
import { addDays } from './dates';
import { effectiveHabitSchedule, habitScheduleAppliesOnDate, legacyHabitSchedule } from './habitSchedules';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function habitScheduleForDate(
  habitId: string,
  schedules: readonly HabitSchedule[],
  date: string,
): HabitSchedule | undefined {
  return effectiveHabitSchedule(schedules.filter((schedule) => schedule.habitId === habitId), date);
}

export function habitIsScheduledOnDate(habitId: string, schedules: readonly HabitSchedule[], date: string): boolean {
  const schedule = habitScheduleForDate(habitId, schedules, date);
  return schedule?.type === 'weeklyTarget' || !!schedule && habitScheduleAppliesOnDate(schedule, date);
}

export function habitScheduleSummary(schedule: HabitSchedule): string {
  if (schedule.type === 'daily') return 'Every day';
  if (schedule.type === 'weeklyTarget') return `${schedule.weeklyTarget} check-ins per week`;
  return [...schedule.weekdays].sort((a, b) => a - b).map((weekday) => WEEKDAYS[weekday - 1]).join(', ');
}

export function weeklyProgress(
  habit: Habit,
  logs: HabitLog[],
  weekStart: string,
  schedules: readonly HabitSchedule[] = [],
  today = addDays(weekStart, 6),
) {
  const end = addDays(weekStart, 6);
  const lastElapsedDate = today < end ? today : end;
  const datedSchedules = schedules.filter((schedule) => schedule.habitId === habit.id);
  if (!datedSchedules.length) datedSchedules.push(legacyHabitSchedule(habit, weekStart));
  const currentSchedule = habitScheduleForDate(habit.id, datedSchedules, today);
  const completionDates = new Set(logs.filter((log) =>
    log.habitId === habit.id && log.date >= weekStart && log.date <= lastElapsedDate,
  ).map((log) => log.date));

  if (currentSchedule?.type === 'weeklyTarget') {
    const done = [...completionDates].filter((date) =>
      habitIsScheduledOnDate(habit.id, datedSchedules, date),
    ).length;
    return { done, target: currentSchedule.weeklyTarget, scheduled: currentSchedule.weeklyTarget, ratio: Math.min(1, done / currentSchedule.weeklyTarget) };
  }

  const scheduledDates: string[] = [];
  for (let date = weekStart; date <= lastElapsedDate; date = addDays(date, 1)) {
    const schedule = habitScheduleForDate(habit.id, datedSchedules, date);
    if (schedule && schedule.type !== 'weeklyTarget' && habitScheduleAppliesOnDate(schedule, date)) {
      scheduledDates.push(date);
    }
  }
  const done = scheduledDates.filter((date) => completionDates.has(date)).length;
  const target = scheduledDates.length;
  return { done, target, scheduled: target, ratio: target ? done / target : 0 };
}

/** Consecutive logged days ending today (or yesterday, so a streak is not lost before today is logged). */
export function currentStreak(habitId: string, logs: HabitLog[], today: string): number {
  const days = new Set(logs.filter((log) => log.habitId === habitId).map((log) => log.date));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(cursor)) { count++; cursor = addDays(cursor, -1); }
  return count;
}
