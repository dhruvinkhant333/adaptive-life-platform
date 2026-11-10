import type { Habit, HabitLog, HabitSchedule, Project, Task } from '../data/schemas';
import { addDays, toDateKey, weekStartDateKey } from './dates';
import { dailyTaskProgress } from './dailyProgress';
import { currentStreak, habitIsScheduledOnDate, habitScheduleForDate, weeklyProgress } from './habits';
import { projectProgress } from './projectProgress';

export function deriveDashboardMetrics(tasks: Task[], habits: Habit[], schedules: HabitSchedule[], logs: HabitLog[], todayKey: string) {
  const taskProgress = dailyTaskProgress(tasks, todayKey);
  const scheduledHabits = habits.filter((habit) =>
    habitIsScheduledOnDate(habit.id, schedules, todayKey) && habitScheduleForDate(habit.id, schedules, todayKey)?.type !== 'weeklyTarget',
  );
  const doneHabits = scheduledHabits.filter((habit) => logs.some((log) => log.habitId === habit.id && log.date === todayKey)).length;
  const flexibleHabits = habits.filter((habit) => habitScheduleForDate(habit.id, schedules, todayKey)?.type === 'weeklyTarget');
  const weeklyTasks = completedTasksThisWeek(tasks, new Date(`${todayKey}T12:00:00`));
  return { taskProgress, scheduledHabits, doneHabits, flexibleHabits, weeklyTasks };
}

export type TodayFocus = { date: string; taskIds: string[] };

export function focusForDate(focus: TodayFocus | null | undefined, date: string): TodayFocus {
  return focus?.date === date ? { date, taskIds: [...new Set(focus.taskIds)] } : { date, taskIds: [] };
}

export function toggleFocusTask(focus: TodayFocus, task: Task, selected: boolean): TodayFocus {
  if (selected && focus.taskIds.includes(task.id)) return focus;
  const ids = focus.taskIds.filter((id) => id !== task.id);
  if (!selected) return { ...focus, taskIds: ids };
  if (task.status !== 'open' || task.planningStatus !== 'planned') return focus;
  return { ...focus, taskIds: [...ids, task.id] };
}

export function resolveFocusTasks(focus: TodayFocus, tasks: readonly Task[]): Task[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  return focus.taskIds.flatMap((id) => {
    const task = byId.get(id);
    return task && task.planningStatus === 'planned' ? [task] : [];
  });
}

export function completedTasksThisWeek(tasks: readonly Task[], today: Date | number = new Date()) {
  const todayKey = toDateKey(today);
  const from = weekStartDateKey(todayKey);
  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));
  const counts = Object.fromEntries(days.map((day) => [day, 0])) as Record<string, number>;
  for (const task of tasks) {
    if (task.status !== 'done' || task.completedAt === null) continue;
    const date = toDateKey(task.completedAt);
    if (date in counts) counts[date] += 1;
  }
  return days.map((date) => ({ date, count: counts[date] }));
}

export interface ProjectOverviewItem {
  project: Project;
  total: number;
  completed: number;
  percent: number;
}

export function projectOverviewSummary(
  projects: readonly Project[],
  tasks: readonly Task[],
): ProjectOverviewItem[] {
  return projects
    .filter((project) => project.status === 'active')
    .map((project) => {
      const progress = projectProgress(project.id, tasks);
      return {
        project,
        total: progress.total,
        completed: progress.completed,
        percent: progress.percent,
      };
    });
}

export interface HabitConsistencyItem {
  habit: Habit;
  streak: number;
  weeklyDone: number;
  weeklyTarget: number;
  weeklyRatio: number;
}

export function habitConsistencySummary(
  habits: readonly Habit[],
  schedules: readonly HabitSchedule[],
  logs: readonly HabitLog[],
  todayKey: string,
): HabitConsistencyItem[] {
  const activeHabits = habits.filter((habit) => !habit.archived);
  const weekStart = weekStartDateKey(todayKey);
  return activeHabits.map((habit) => {
    const streak = currentStreak(habit.id, logs as HabitLog[], todayKey);
    const progress = weeklyProgress(habit, logs as HabitLog[], weekStart, schedules, todayKey);
    return {
      habit,
      streak,
      weeklyDone: progress.done,
      weeklyTarget: progress.target,
      weeklyRatio: progress.ratio,
    };
  });
}
