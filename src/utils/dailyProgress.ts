import type { Task } from '../data/schemas';
import { toDateKey } from './dates';
import { selectOverdueTasks, selectTodayTasks } from './planning';

export interface DailyTaskProgress {
  scheduledToday: Task[];
  completedScheduledToday: Task[];
  completedToday: Task[];
  overdue: Task[];
  withoutDueDate: Task[];
  withoutAnyDates: Task[];
  percentage: number;
}

/** Progress is completed tasks among planned tasks due or starting on the requested day. */
export function dailyTaskProgress(tasks: Task[], date: string): DailyTaskProgress {
  const scheduledToday = selectTodayTasks(tasks, date, true);
  const completedScheduledToday = scheduledToday.filter((task) => task.status === 'done');
  const completedToday = tasks.filter(
    (task) => task.status === 'done' && task.completedAt !== null && toDateKey(task.completedAt) === date,
  );
  const overdue = selectOverdueTasks(tasks, date);
  const withoutDueDate = tasks.filter((task) => task.status === 'open' && task.dueDate === null);
  const withoutAnyDates = withoutDueDate.filter((task) => task.startDate === null);

  return {
    scheduledToday,
    completedScheduledToday,
    completedToday,
    overdue,
    withoutDueDate,
    withoutAnyDates,
    percentage: scheduledToday.length === 0 ? 0 : Math.round((completedScheduledToday.length / scheduledToday.length) * 100),
  };
}
