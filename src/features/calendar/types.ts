import { z } from 'zod';
import { DateKeySchema, type HabitSchedule, type PersonalEvent, type PlanningStatus, type Task } from '../../data/schemas';

export const CalendarCategorySchema = z.enum(['tasks', 'habits', 'personalEvents']);
export type CalendarCategory = z.infer<typeof CalendarCategorySchema>;

export const CalendarRangeRequestSchema = z.object({
  from: DateKeySchema,
  to: DateKeySchema,
  categories: z.array(CalendarCategorySchema).optional(),
});
export type CalendarRangeRequest = z.input<typeof CalendarRangeRequestSchema>;

export type CalendarEntryBase = {
  id: string;
  sourceId: string;
  title: string;
  description?: string;
  category: CalendarCategory;
  startDate: string;
  endDate: string;
  allDay: boolean;
  startAt?: string;
  endAt?: string;
  timeZone?: string;
  color?: string;
};

export type TaskCalendarEntry = CalendarEntryBase & {
  sourceType: 'task';
  category: 'tasks';
  sourceCategory: Task['category'];
  status: Task['status'];
  planningStatus: PlanningStatus;
  priority: Task['priority'];
};

export type HabitDayState =
  | 'completed-scheduled'
  | 'missed-past-scheduled'
  | 'scheduled-today'
  | 'future-scheduled'
  | 'rest-day'
  | 'before-schedule-start'
  | 'unscheduled-check-in'
  | 'flexible-weekly-target'
  | 'completed-flexible-check-in';

export type HabitCalendarEntry = CalendarEntryBase & {
  sourceType: 'habit';
  category: 'habits';
  sourceCategory: HabitSchedule['type'] | null;
  status: HabitDayState;
  scheduleType: HabitSchedule['type'] | null;
  archived: boolean;
  isFuture: boolean;
  checkedIn: boolean;
};

export type PersonalEventCalendarEntry = CalendarEntryBase & {
  sourceType: 'personalEvent';
  category: 'personalEvents';
  sourceCategory: PersonalEvent['category'];
  eventCategory: PersonalEvent['category'];
  recurrenceOccurrenceDate?: string;
};

export type CalendarEntry = TaskCalendarEntry | HabitCalendarEntry | PersonalEventCalendarEntry;

export type WeeklyHabitSummary = {
  habitId: string;
  habitName: string;
  weekStart: string;
  weekEnd: string;
  target: number;
  completed: number;
  remaining: number;
  achieved: boolean;
};

export type CalendarRangeResult = {
  range: { from: string; to: string };
  categories: CalendarCategory[];
  entries: CalendarEntry[];
  habitDays: HabitCalendarEntry[];
  weeklyHabitSummaries: WeeklyHabitSummary[];
};
