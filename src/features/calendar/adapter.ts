import type { EventInput } from '@fullcalendar/react';
import { addDays } from '../../utils/dates';
import type { CalendarEntry, CalendarRangeResult, HabitCalendarEntry } from './types';

export type CalendarEventMetadata = {
  sourceType: CalendarEntry['sourceType'] | 'weeklyHabitSummary';
  sourceId: string;
  category: CalendarEntry['category'];
  sourceCategory?: CalendarEntry['sourceCategory'];
  eventCategory?: string;
  status?: string;
  startAt?: string;
  endAt?: string;
  timeZone?: string;
  startDate: string;
  endDate: string;
  recurrenceOccurrenceDate?: string;
  weeklyTarget?: number;
  weeklyCompleted?: number;
  habitCount?: number;
  habitIds?: string[];
  habitNames?: string[];
  habitStatuses?: string[];
};

export const statusLabel: Record<string, string> = {
  open: 'Open',
  done: 'Completed',
  achieved: 'Achieved',
  'in-progress': 'In progress',
  'habit-group': 'Multiple habit states',
  'completed-scheduled': 'Completed',
  'completed-flexible-check-in': 'Checked in',
  'before-schedule-start': 'Not started',
  'rest-day': 'Rest day',
  'unscheduled-check-in': 'Unscheduled check-in',
  'missed-past-scheduled': 'Missed',
  'scheduled-today': 'Scheduled today',
  'future-scheduled': 'Scheduled',
  'flexible-weekly-target': 'Flexible check-in',
};

const eventClassNames = (entry: CalendarEntry | CalendarEventMetadata) => [
  `calendar-event-${entry.category}`,
  entry.sourceType === 'weeklyHabitSummary' ? 'calendar-event-habit-summary' : `calendar-event-${entry.sourceType}`,
  'status' in entry && entry.status ? `calendar-event-status-${entry.status}` : '',
].filter(Boolean);

function metadata(entry: CalendarEntry): CalendarEventMetadata {
  const status = 'status' in entry ? entry.status : undefined;
  return {
    sourceType: entry.sourceType,
    sourceId: entry.sourceId,
    category: entry.category,
    sourceCategory: entry.sourceCategory,
    ...('eventCategory' in entry ? { eventCategory: entry.eventCategory } : {}),
    ...(status ? { status } : {}),
    ...(entry.timeZone ? { timeZone: entry.timeZone } : {}),
    ...(entry.startAt ? { startAt: entry.startAt } : {}),
    ...(entry.endAt ? { endAt: entry.endAt } : {}),
    startDate: entry.startDate,
    endDate: entry.endDate,
    ...('recurrenceOccurrenceDate' in entry && entry.recurrenceOccurrenceDate ? { recurrenceOccurrenceDate: entry.recurrenceOccurrenceDate } : {}),
  };
}

function toEvent(entry: CalendarEntry): EventInput {
  const isTimedPersonalEvent = entry.sourceType === 'personalEvent' && !entry.allDay;
  const displayStatus = 'status' in entry && entry.status ? statusLabel[entry.status] : undefined;
  const title = displayStatus && entry.sourceType !== 'personalEvent'
    ? `${entry.title} · ${displayStatus}`
    : entry.title;
  return {
    id: entry.id,
    title,
    ...(isTimedPersonalEvent
      ? { start: entry.startAt, end: entry.endAt, allDay: false }
      : { start: entry.startDate, end: addDays(entry.endDate, 1), allDay: true }),
    classNames: eventClassNames(entry),
    ...(entry.color ? { backgroundColor: entry.color, borderColor: entry.color } : {}),
    extendedProps: { ...metadata(entry), description: entry.description ?? '', displayTitle: entry.title },
  };
}

function weeklySummaryEvent(summary: CalendarRangeResult['weeklyHabitSummaries'][number]): EventInput {
  const summaryMetadata: CalendarEventMetadata = {
    sourceType: 'weeklyHabitSummary',
    sourceId: summary.habitId,
    category: 'habits',
    startDate: summary.weekStart,
    endDate: summary.weekEnd,
    weeklyTarget: summary.target,
    weeklyCompleted: summary.completed,
    status: summary.achieved ? 'achieved' : 'in-progress',
  };
  return {
    id: `habit-summary:${summary.habitId}:${summary.weekStart}`,
    title: `${summary.habitName} · ${summary.completed}/${summary.target} this week`,
    start: summary.weekStart,
    // List view renders multi-day events under every covered date. Anchor the
    // weekly objective to its week start while retaining the full week in metadata.
    end: addDays(summary.weekStart, 1),
    allDay: true,
    classNames: eventClassNames(summaryMetadata),
    extendedProps: summaryMetadata,
  };
}

function habitGroupEvent(entries: HabitCalendarEntry[]): EventInput {
  const names = [...new Set(entries.map((entry) => entry.title))];
  const statuses = [...new Set(entries.map((entry) => statusLabel[entry.status] ?? entry.status))];
  const startDate = entries[0].startDate;
  const title = entries.length === 1
    ? `${names[0]} · ${statuses[0]}`
    : `${entries.length} habits · ${statuses.join(', ')}`;
  return {
    id: `habit-day:${startDate}`,
    title,
    start: startDate,
    end: addDays(startDate, 1),
    allDay: true,
    classNames: ['calendar-event-habits', 'calendar-event-habit-group'],
    extendedProps: {
      sourceType: 'habit',
      sourceId: entries[0].sourceId,
      category: 'habits',
      sourceCategory: entries.length === 1 ? entries[0].sourceCategory : null,
      startDate,
      endDate: startDate,
      habitCount: entries.length,
      habitIds: entries.map((entry) => entry.sourceId),
      habitNames: names,
      habitStatuses: statuses,
      status: entries.length === 1 ? entries[0].status : 'habit-group',
    } satisfies CalendarEventMetadata,
  };
}

/** Convert inclusive ALP date spans to FullCalendar's exclusive all-day ends once. */
export function calendarEntriesToEvents(result: CalendarRangeResult): EventInput[] {
  const habitEntries = result.entries.filter((entry): entry is HabitCalendarEntry =>
    entry.sourceType === 'habit'
      && entry.scheduleType !== 'weeklyTarget'
      && entry.sourceCategory !== 'weeklyTarget',
  );
  const habitGroups = [...habitEntries.reduce((groups, entry) => {
    const group = groups.get(entry.startDate) ?? [];
    group.push(entry);
    groups.set(entry.startDate, group);
    return groups;
  }, new Map<string, HabitCalendarEntry[]>()).values()].map(habitGroupEvent);
  const events = result.entries
    .filter((entry) => entry.sourceType !== 'habit')
    .map(toEvent);
  return [...events, ...habitGroups, ...result.weeklyHabitSummaries.map(weeklySummaryEvent)]
    .sort((left, right) => String(left.start).localeCompare(String(right.start)) || String(left.id).localeCompare(String(right.id)));
}
