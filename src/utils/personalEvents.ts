import { DateKeySchema, type PersonalEvent } from '../data/schemas';

export type PersonalEventOccurrence = {
  eventId: string;
  event: PersonalEvent;
  startDate: string;
  endDate: string;
};

const dayNumber = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);
  return Math.floor(parsed.getTime() / 86_400_000);
};

function dateFromDayNumber(day: number): string {
  const date = new Date(day * 86_400_000);
  return DateKeySchema.parse([
    String(date.getUTCFullYear()).padStart(4, '0'),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-'));
}

function yearlyStartDate(year: number, month: number, day: number): string {
  const clampedDay = month === 2 && day === 29 && !DateKeySchema.safeParse(`${year}-02-29`).success
    ? 28
    : day;
  return DateKeySchema.parse(`${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`);
}

/**
 * Date ranges are inclusive. February 29 recurrences use February 28 in
 * non-leap years. Timed events do not support yearly recurrence.
 */
export function personalEventOccurrences(
  event: PersonalEvent,
  fromDate: string,
  toDate: string,
): PersonalEventOccurrence[] {
  const from = DateKeySchema.parse(fromDate);
  const to = DateKeySchema.parse(toDate);
  if (from > to) throw new Error('Event range start must not follow its end.');
  if (!event.recurrence) {
    return event.startDate <= to && event.endDate >= from
      ? [{ eventId: event.id, event, startDate: event.startDate, endDate: event.endDate }]
      : [];
  }

  const duration = dayNumber(event.endDate) - dayNumber(event.startDate);
  const firstYear = Math.max(Number(event.startDate.slice(0, 4)), Number(from.slice(0, 4)) - 1);
  const lastYear = Number(to.slice(0, 4));
  const occurrences: PersonalEventOccurrence[] = [];
  for (let year = firstYear; year <= lastYear; year++) {
    const startDate = yearlyStartDate(year, event.recurrence.month, event.recurrence.day);
    if (startDate < event.startDate) continue;
    const endDate = dateFromDayNumber(dayNumber(startDate) + duration);
    if (startDate <= to && endDate >= from) {
      occurrences.push({ eventId: event.id, event, startDate, endDate });
    }
  }
  return occurrences;
}

export function personalEventOccursWithin(event: PersonalEvent, fromDate: string, toDate: string): boolean {
  return personalEventOccurrences(event, fromDate, toDate).length > 0;
}
