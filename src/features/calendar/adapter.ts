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
  // Academic & Study Block metadata
  assessmentType?: string;
  weightage?: number | null;
  score?: number | null;
  maxScore?: number | null;
  blockType?: string;
  schedulingMode?: string;
  plannedDurationMinutes?: number;
  actualMinutes?: number;
  subjectId?: string | null;
  subjectName?: string;
  subjectCode?: string;
  subjectColor?: string;
  topicId?: string | null;
  topicName?: string;
  assessmentId?: string | null;
  assessmentTitle?: string;
  isTimed?: boolean;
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

  // Academic assessment statuses & types
  upcoming: 'Upcoming',
  graded: 'Graded',
  exam: 'Exam',
  quiz: 'Quiz',
  assignment: 'Assignment',
  project: 'Project',
  presentation: 'Presentation',
  lab: 'Lab',

  // Study plan block statuses & types
  scheduled: 'Scheduled',
  partially_completed: 'Partially completed',
  missed: 'Missed',
  cancelled: 'Cancelled',
  study: 'Study',
  revision: 'Revision',
  assignment_work: 'Assignment work',
  exam_prep: 'Exam prep',
};

const eventClassNames = (entry: CalendarEntry | CalendarEventMetadata) => [
  `calendar-event-${entry.category}`,
  entry.sourceType === 'weeklyHabitSummary' ? 'calendar-event-habit-summary' : `calendar-event-${entry.sourceType}`,
  'status' in entry && entry.status ? `calendar-event-status-${entry.status}` : '',
  'assessmentType' in entry && entry.assessmentType ? `calendar-event-assessment-${entry.assessmentType}` : '',
  'blockType' in entry && entry.blockType ? `calendar-event-block-${entry.blockType}` : '',
  'schedulingMode' in entry && entry.schedulingMode ? `calendar-event-mode-${entry.schedulingMode}` : '',
  entry.sourceType === 'academicAssessment' && !('isTimed' in entry && entry.isTimed) ? 'calendar-event-milestone' : '',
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
    ...('assessmentType' in entry ? { assessmentType: entry.assessmentType } : {}),
    ...('weightage' in entry ? { weightage: entry.weightage } : {}),
    ...('score' in entry ? { score: entry.score } : {}),
    ...('maxScore' in entry ? { maxScore: entry.maxScore } : {}),
    ...('blockType' in entry ? { blockType: entry.blockType } : {}),
    ...('schedulingMode' in entry ? { schedulingMode: entry.schedulingMode } : {}),
    ...('plannedDurationMinutes' in entry ? { plannedDurationMinutes: entry.plannedDurationMinutes } : {}),
    ...('actualMinutes' in entry ? { actualMinutes: entry.actualMinutes } : {}),
    ...('subjectId' in entry ? { subjectId: entry.subjectId } : {}),
    ...('subjectName' in entry ? { subjectName: entry.subjectName } : {}),
    ...('subjectCode' in entry ? { subjectCode: entry.subjectCode } : {}),
    ...('subjectColor' in entry ? { subjectColor: entry.subjectColor } : {}),
    ...('topicId' in entry && entry.topicId ? { topicId: entry.topicId } : {}),
    ...('topicName' in entry && entry.topicName ? { topicName: entry.topicName } : {}),
    ...('assessmentId' in entry && entry.assessmentId ? { assessmentId: entry.assessmentId } : {}),
    ...('assessmentTitle' in entry && entry.assessmentTitle ? { assessmentTitle: entry.assessmentTitle } : {}),
    ...('isTimed' in entry ? { isTimed: entry.isTimed } : {}),
  };
}

function toEvent(entry: CalendarEntry): EventInput {
  const isTimedPersonalEvent = entry.sourceType === 'personalEvent' && !entry.allDay;
  const isTimedAssessment = entry.sourceType === 'academicAssessment' && entry.isTimed;
  const isTimedStudyBlock = entry.sourceType === 'studyPlanBlock' && entry.schedulingMode === 'timed';

  let title = entry.title;
  if (entry.sourceType === 'academicAssessment') {
    const weightageSuffix = entry.weightage !== null && entry.weightage !== undefined ? ` · ${entry.weightage}%` : '';
    const subjectPrefix = entry.subjectCode ? `${entry.subjectCode}: ` : '';
    title = `${subjectPrefix}${entry.title}${weightageSuffix}`;
  } else if (entry.sourceType === 'studyPlanBlock') {
    const subjectPrefix = entry.subjectCode ? `${entry.subjectCode}: ` : '';
    title = `${subjectPrefix}${entry.title} (${entry.plannedDurationMinutes}m)`;
  } else if (entry.sourceType !== 'personalEvent' && 'status' in entry && entry.status) {
    const displayStatus = statusLabel[entry.status];
    if (displayStatus) {
      title = `${entry.title} · ${displayStatus}`;
    }
  }

  const isTimed = isTimedPersonalEvent || isTimedAssessment || isTimedStudyBlock;

  return {
    id: entry.id,
    title,
    ...(isTimed && entry.startAt
      ? { start: entry.startAt, end: entry.endAt ?? entry.startAt, allDay: false }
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

  // In accordance with Section 3.A: date_only study blocks do not occupy the all-day lane.
  // They appear in the "Anytime" section of the selected day details.
  const nonHabitEvents = result.entries
    .filter((entry) => entry.sourceType !== 'habit')
    .filter((entry) => !(entry.sourceType === 'studyPlanBlock' && entry.schedulingMode === 'date_only'))
    .map(toEvent);

  return [...nonHabitEvents, ...habitGroups, ...result.weeklyHabitSummaries.map(weeklySummaryEvent)]
    .sort((left, right) => String(left.start).localeCompare(String(right.start)) || String(left.id).localeCompare(String(right.id)));
}
