import type { Preferences, Task } from '../data/schemas';
import { addDays } from './dates';

export type TaskViewContext = 'allTasks' | 'inbox' | 'today' | 'upcoming' | 'overdue' | `project:${string}`;

export function showCompletedForContext(preferences: Preferences, context: TaskViewContext): boolean {
  return preferences.showCompletedByContext[context] ?? preferences.showCompletedTasks;
}

export function setShowCompletedForContext(preferences: Preferences, context: TaskViewContext, value: boolean): Record<string, boolean> {
  return { ...preferences.showCompletedByContext, [context]: value };
}

type Priority = Task['priority'];
type Category = Task['category'];
export type TaskSort = 'dueDate' | 'priority' | 'createdAt' | 'updatedAt' | 'title';
export interface TaskFilters {
  projectId: string;
  priority: Priority | 'all';
  category: Category | 'all';
  tag: string;
  completion: 'all' | 'open' | 'done';
  planningStatus: 'all' | 'inbox' | 'planned';
  dueFrom: string;
  dueTo: string;
}

export const DEFAULT_TASK_FILTERS: TaskFilters = {
  projectId: 'all', priority: 'all', category: 'all', tag: '',
  completion: 'all', planningStatus: 'planned', dueFrom: '', dueTo: '',
};

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

export function filterAndSortTasks(tasks: readonly Task[], filters: TaskFilters, sort: TaskSort): Task[] {
  const tag = filters.tag.trim().toLocaleLowerCase('en-US');
  const filtered = tasks.filter((task) =>
    (filters.projectId === 'all' || (filters.projectId === 'none' ? task.projectId === null : task.projectId === filters.projectId))
    && (filters.priority === 'all' || task.priority === filters.priority)
    && (filters.category === 'all' || task.category === filters.category)
    && (!tag || task.tags.some((item) => item.includes(tag)))
    && (filters.completion === 'all' || task.status === filters.completion)
    && (filters.planningStatus === 'all' || task.planningStatus === filters.planningStatus)
    && (!filters.dueFrom || (task.dueDate !== null && task.dueDate >= filters.dueFrom))
    && (!filters.dueTo || (task.dueDate !== null && task.dueDate <= filters.dueTo)),
  );
  return filtered.sort((a, b) => {
    switch (sort) {
      case 'priority': return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || newestFirst(a, b);
      case 'createdAt': return newestFirst(a, b);
      case 'updatedAt': return b.updatedAt - a.updatedAt || newestFirst(a, b);
      case 'title': return a.title.localeCompare(b.title);
      case 'dueDate': return (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31') || newestFirst(a, b);
    }
  });
}

export function selectTodayTasks(tasks: readonly Task[], date: string, includeCompleted = false): Task[] {
  return tasks.filter((task) =>
    task.planningStatus === 'planned'
    && (task.dueDate === date || task.startDate === date)
    && (includeCompleted || task.status === 'open'),
  );
}

export function selectOverdueTasks(tasks: readonly Task[], date: string, includeCompleted = false): Task[] {
  return tasks.filter((task) =>
    task.planningStatus === 'planned' && (includeCompleted || task.status === 'open') && task.dueDate !== null && task.dueDate < date,
  ).sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
}

export function nextScheduledDate(task: Task, after: string): string | null {
  const dates = [task.startDate, task.dueDate].filter((date): date is string => date !== null && date > after);
  return dates.sort()[0] ?? null;
}

export function selectUpcomingTasks(tasks: readonly Task[], today: string, days: number | 'all' = 7, includeCompleted = false): Task[] {
  // `days` counts calendar dates including the first date after today. Upcoming
  // tasks are strictly future-dated, so a seven-day window ends at today + 6.
  const lastDay = days === 'all' ? null : addDays(today, days - 1);
  return tasks.filter((task) => {
    if (task.planningStatus !== 'planned' || (!includeCompleted && task.status !== 'open')) return false;
    const date = nextScheduledDate(task, today);
    return date !== null && (lastDay === null || date <= lastDay);
  }).sort((a, b) => (nextScheduledDate(a, today) ?? '').localeCompare(nextScheduledDate(b, today) ?? ''));
}

export interface WeeklyAgendaDay {
  date: string;
  tasks: Task[];
  completed: number;
  open: number;
}

export function weeklyAgenda(tasks: readonly Task[], today: string): WeeklyAgendaDay[] {
  const end = addDays(today, 6); // Inclusive seven-date range: today through today + 6.
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index);
    const dayTasks = tasks.filter((task) => {
      if (task.planningStatus !== 'planned') return false;
      const scheduledDate = [task.dueDate, task.startDate]
        .filter((scheduled): scheduled is string => scheduled !== null && scheduled >= today && scheduled <= end)
        .sort()[0];
      return scheduledDate === date;
    });
    return {
      date,
      tasks: dayTasks,
      completed: dayTasks.filter((task) => task.status === 'done').length,
      open: dayTasks.filter((task) => task.status === 'open').length,
    };
  });
}

export function calendarDaysBetween(from: string, to: string): number {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  return Math.round((Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(fromYear, fromMonth - 1, fromDay)) / 86_400_000);
}

function newestFirst(a: Task, b: Task): number {
  return b.createdAt - a.createdAt;
}
