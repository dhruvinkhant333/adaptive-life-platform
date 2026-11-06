import type { Task } from '../data/schemas';
import { toDateKey } from './dates';

export interface DailyTaskProgress {
  scheduledToday: Task[];
  completedScheduledToday: Task[];
  completedToday: Task[];
  overdue: Task[];
  withoutDueDate: Task[];
  percentage: number;
}

/** Progress is completed tasks among tasks whose due date is the requested day. */
export function dailyTaskProgress(tasks: Task[], date: string): DailyTaskProgress {
  const scheduledToday = tasks.filter((task) => task.dueDate === date);
  const completedScheduledToday = scheduledToday.filter((task) => task.status === 'done');
  const completedToday = tasks.filter(
    (task) => task.status === 'done' && task.completedAt !== null && toDateKey(task.completedAt) === date,
  );
  const overdue = tasks.filter((task) => task.status === 'open' && task.dueDate !== null && task.dueDate < date);
  const withoutDueDate = tasks.filter((task) => task.dueDate === null);

  return {
    scheduledToday,
    completedScheduledToday,
    completedToday,
    overdue,
    withoutDueDate,
    percentage: scheduledToday.length === 0 ? 0 : Math.round((completedScheduledToday.length / scheduledToday.length) * 100),
  };
}
