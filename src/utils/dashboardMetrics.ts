import type { Task } from '../data/schemas';
import { addDays, toDateKey, weekStartDateKey } from './dates';

export type TodayFocus = { date: string; taskIds: string[] };

export function focusForDate(focus: TodayFocus | null | undefined, date: string): TodayFocus {
  return focus?.date === date ? { date, taskIds: [...new Set(focus.taskIds)].slice(0, 3) } : { date, taskIds: [] };
}

export function toggleFocusTask(focus: TodayFocus, task: Task, selected: boolean): TodayFocus {
  if (selected && focus.taskIds.includes(task.id)) return focus;
  const ids = focus.taskIds.filter((id) => id !== task.id);
  if (!selected) return { ...focus, taskIds: ids };
  if (task.status !== 'open' || task.planningStatus !== 'planned' || ids.length >= 3) return focus;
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
