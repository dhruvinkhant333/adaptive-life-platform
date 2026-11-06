import type { Habit, HabitLog } from '../data/schemas';
import { addDays } from './dates';

export function weeklyProgress(habit: Habit, logs: HabitLog[], weekStart: string) {
  const end = addDays(weekStart, 6);
  const done = logs.filter((l) => l.habitId === habit.id && l.date >= weekStart && l.date <= end).length;
  const target = habit.frequency === 'daily' ? 7 : habit.weeklyTarget;
  return { done, target, ratio: Math.min(1, done / target) };
}
/** Consecutive logged days ending today (or yesterday, so a streak is not lost before today is logged). */
export function currentStreak(habitId: string, logs: HabitLog[], today: string): number {
  const days = new Set(logs.filter((l) => l.habitId === habitId).map((l) => l.date));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) { n++; cursor = addDays(cursor, -1); }
  return n;
}
